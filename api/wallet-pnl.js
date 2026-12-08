// Read-Only Solana Wallet On-Chain Auditor & TFX Score (0-100) Engine
// Strict Guard + Singleflight/LRU Cache + Helius Enhanced Transactions with Public RPC Fallback
import { cachedCoalesce, createLruCache, createSingleflight } from './_lib/cache.js';
import { enforceApiGuard } from './_lib/security.js';

const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const PHOENIX_PROGRAM_IDS = new Set([
  'PhoeNiXZ8ByJGLkxNfZRnkUfjvmuYqLR89jjFHGqdXY',
  'EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih',
  'F1ightu9cujFYo34k9CabifLrJT8qzfDVM2Q7BqhJn2W',
]);
const LAMPORTS_PER_SOL = 1_000_000_000;
const PUBLIC_FALLBACK_RPC = 'https://solana-rpc.publicnode.com';

const pnlCache = createLruCache({ maxEntries: 512 });
const pnlSingleflight = createSingleflight();

function computeTfxScore({ winRatePct, sharpe, maxDdPct, verifiedTrades, phoenixTrades }) {
  const wrScore = Math.min(35, Math.max(0, (winRatePct / 70) * 35));
  const sharpeScore = Math.min(30, Math.max(0, (sharpe / 2.5) * 30));
  const ddPenalty = Math.min(25, Math.max(0, (maxDdPct / 25) * 25));
  const ddScore = 25 - ddPenalty;
  const activityScore = Math.min(10, (Math.min(verifiedTrades, 30) / 30) * 7 + (phoenixTrades > 0 ? 3 : 0));
  return Math.max(0, Math.min(100, Math.round(wrScore + sharpeScore + ddScore + activityScore)));
}

function analyzeHeliusTransactions(wallet, txs) {
  const tradeReturns = [];
  let phoenixTrades = 0;
  let totalVolumeUsd = 0;

  for (const tx of txs) {
    if (!tx || tx.transactionError) continue;
    const isPhoenix =
      tx.source === 'PHOENIX' ||
      (Array.isArray(tx.instructions) && tx.instructions.some((ix) => PHOENIX_PROGRAM_IDS.has(ix?.programId)));
    const isSwap = tx.type === 'SWAP' || isPhoenix;
    if (!isSwap) continue;

    if (isPhoenix) phoenixTrades++;

    let usdcDelta = 0;
    let absUsdcFlow = 0;
    if (Array.isArray(tx.tokenTransfers)) {
      for (const tr of tx.tokenTransfers) {
        if (tr?.mint !== USDC_MINT) continue;
        const amt = Number(tr.tokenAmount || 0);
        if (!Number.isFinite(amt) || amt <= 0) continue;
        if (tr.toUserAccount === wallet) {
          usdcDelta += amt;
          absUsdcFlow += amt;
        } else if (tr.fromUserAccount === wallet) {
          usdcDelta -= amt;
          absUsdcFlow += amt;
        }
      }
    }

    if (absUsdcFlow > 0) {
      totalVolumeUsd += absUsdcFlow;
      tradeReturns.push(usdcDelta);
    } else if (Array.isArray(tx.nativeTransfers)) {
      let solDelta = 0;
      for (const nt of tx.nativeTransfers) {
        const sol = Number(nt?.amount || 0) / LAMPORTS_PER_SOL;
        if (nt?.toUserAccount === wallet) solDelta += sol;
        else if (nt?.fromUserAccount === wallet) solDelta -= sol;
      }
      if (Math.abs(solDelta) > 0.005) {
        tradeReturns.push(solDelta * 150);
      }
    }
  }

  const verifiedTrades = tradeReturns.length;
  const wins = tradeReturns.filter((r) => r > 0).length;
  const winRatePct = verifiedTrades > 0 ? (wins / verifiedTrades) * 100 : 0;

  const mean = verifiedTrades > 0 ? tradeReturns.reduce((a, b) => a + b, 0) / verifiedTrades : 0;
  const variance =
    verifiedTrades > 1
      ? tradeReturns.reduce((s, r) => s + Math.pow(r - mean, 2), 0) / (verifiedTrades - 1)
      : 0;
  const std = Math.sqrt(variance);
  const sharpe = std > 0 ? Math.max(-3, Math.min(5, (mean / std) * Math.sqrt(Math.min(verifiedTrades, 30)))) : 0;

  let equity = 1000;
  let peak = 1000;
  let maxDdPct = 0;
  for (const r of tradeReturns) {
    equity = Math.max(1, equity + r);
    if (equity > peak) peak = equity;
    const dd = ((peak - equity) / peak) * 100;
    if (dd > maxDdPct) maxDdPct = dd;
  }

  const netPnlUsd = tradeReturns.reduce((a, b) => a + b, 0);
  const tfxScore = computeTfxScore({ winRatePct, sharpe, maxDdPct, verifiedTrades, phoenixTrades });

  return {
    verifiedTrades,
    phoenixTrades,
    winRatePct: Number(winRatePct.toFixed(1)),
    sharpe: Number(sharpe.toFixed(2)),
    maxDdPct: Number(maxDdPct.toFixed(1)),
    netPnlUsd: Number(netPnlUsd.toFixed(2)),
    totalVolumeUsd: Number(totalVolumeUsd.toFixed(2)),
    tfxScore,
    eligibleForTfxAlpha: tfxScore >= 70 && verifiedTrades >= 10,
  };
}

async function rpcCall(url, method, params, timeoutMs = 4_500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    });
    if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
    const data = await res.json();
    if (data?.error) throw new Error('RPC error');
    return data.result;
  } finally {
    clearTimeout(timer);
  }
}

async function rpcCallWithFailover(primaryUrl, method, params) {
  try {
    return await rpcCall(primaryUrl, method, params, 4_500);
  } catch {
    if (primaryUrl === PUBLIC_FALLBACK_RPC) throw new Error('RPC unavailable');
    return rpcCall(PUBLIC_FALLBACK_RPC, method, params, 4_500);
  }
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (
    !enforceApiGuard(req, res, {
      requireOrigin: false,
      requireSession: true,
      bucket: 'wallet-pnl',
      limit: 30,
      windowMs: 60_000,
    })
  ) {
    return;
  }

  const rawWallet = req.query?.wallet;
  if (typeof rawWallet !== 'string' || !BASE58_RE.test(rawWallet.trim())) {
    return res.status(400).json({ error: 'Invalid Solana wallet address (Base58 required)' });
  }
  const wallet = rawWallet.trim();
  const heliusKey = process.env.HELIUS_API_KEY ? String(process.env.HELIUS_API_KEY).trim() : '';

  try {
    const { value, cacheStatus } = await cachedCoalesce({
      cache: pnlCache,
      singleflight: pnlSingleflight,
      key: `pnl:${wallet}`,
      ttlMs: 30_000,
      staleMs: 120_000,
      fetcher: async () => {
        const rpcUrl = heliusKey
          ? `https://mainnet.helius-rpc.com/?api-key=${encodeURIComponent(heliusKey)}`
          : PUBLIC_FALLBACK_RPC;

        const balRes = await rpcCallWithFailover(
          rpcUrl,
          'getBalance',
          [wallet, { commitment: 'confirmed' }]
        );
        const solBalance = Number(balRes?.value ?? 0) / LAMPORTS_PER_SOL;
        const slot = balRes?.context?.slot ?? null;

        if (heliusKey) {
          const heliusCtrl = new AbortController();
          const heliusTimer = setTimeout(() => heliusCtrl.abort(), 5_500);
          try {
            const txRes = await fetch(
              `https://api.helius.xyz/v0/addresses/${encodeURIComponent(wallet)}/transactions?api-key=${encodeURIComponent(heliusKey)}&limit=50`,
              { headers: { Accept: 'application/json' }, signal: heliusCtrl.signal }
            );
            if (txRes.ok) {
              const txs = await txRes.json();
              if (Array.isArray(txs)) {
                const metrics = analyzeHeliusTransactions(wallet, txs);
                return {
                  wallet,
                  mode: 'helius-live',
                  slot,
                  solBalance: Number(solBalance.toFixed(4)),
                  scannedTxs: txs.length,
                  ...metrics,
                  asOfTsMs: Date.now(),
                };
              }
            }
          } catch {
            // Fall through to standard RPC lite audit
          } finally {
            clearTimeout(heliusTimer);
          }
        }

        const sigs = await rpcCallWithFailover(
          rpcUrl,
          'getSignaturesForAddress',
          [wallet, { limit: 40, commitment: 'confirmed' }]
        );
          const list = Array.isArray(sigs) ? sigs : [];
          const okCount = list.filter((s) => !s.err).length;
          const successRate = list.length > 0 ? (okCount / list.length) * 100 : 0;
          const baseScore = Math.min(
            82,
            Math.round(successRate * 0.45 + Math.min(list.length, 40) * 0.8 + (solBalance >= 1 ? 10 : 4))
          );

          return {
            wallet,
            mode: 'solana-rpc-lite',
            slot,
            solBalance: Number(solBalance.toFixed(4)),
            scannedTxs: list.length,
            verifiedTrades: okCount,
            phoenixTrades: 0,
            winRatePct: Number(successRate.toFixed(1)),
            sharpe: 0,
            maxDdPct: 0,
            netPnlUsd: 0,
            totalVolumeUsd: 0,
            tfxScore: baseScore,
            eligibleForTfxAlpha: baseScore >= 70 && okCount >= 10,
            note: 'On-chain Solana RPC audit active. Configure HELIUS_API_KEY in Vercel for full swap decoding and USDC PnL.',
            asOfTsMs: Date.now(),
          };
      },
    });

    res.setHeader('X-Cache', cacheStatus);
    res.setHeader('Cache-Control', 'private, max-age=30');
    return res.status(200).json(value);
  } catch {
    return res.status(502).json({ error: 'Unable to query Solana network at this time' });
  }
}
