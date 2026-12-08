// Read-Only Zero-Trust Proxy for Helius / Solana Mainnet RPC
// Strict Guard + Singleflight/LRU Cache + Automatic Public RPC Failover
import { cachedCoalesce, createLruCache, createSingleflight } from './_lib/cache.js';
import { enforceApiGuard } from './_lib/security.js';

const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const SPL_TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const LAMPORTS_PER_SOL = 1_000_000_000;
const PUBLIC_FALLBACK_RPC = 'https://solana-rpc.publicnode.com';

const solanaRpcCache = createLruCache({ maxEntries: 512 });
const solanaRpcSingleflight = createSingleflight();

function getServerRpcUrl() {
  const heliusKey = process.env.HELIUS_API_KEY;
  if (heliusKey && typeof heliusKey === 'string' && heliusKey.trim().length > 0) {
    return `https://mainnet.helius-rpc.com/?api-key=${encodeURIComponent(heliusKey.trim())}`;
  }
  return PUBLIC_FALLBACK_RPC;
}

async function rpcCall(rpcUrl, method, params, signal) {
  const res = await fetch(rpcUrl, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  if (!res.ok) throw new Error(`Upstream HTTP ${res.status}`);
  const payload = await res.json();
  if (payload?.error) throw new Error('RPC returned error');
  return payload?.result;
}

async function queryWalletHoldings(rpcUrl, wallet, signal) {
  const [balRes, splRes, token22Res] = await Promise.all([
    rpcCall(rpcUrl, 'getBalance', [wallet, { commitment: 'confirmed' }], signal),
    rpcCall(
      rpcUrl,
      'getTokenAccountsByOwner',
      [wallet, { programId: SPL_TOKEN_PROGRAM }, { encoding: 'jsonParsed' }],
      signal
    ),
    rpcCall(
      rpcUrl,
      'getTokenAccountsByOwner',
      [wallet, { programId: TOKEN_2022_PROGRAM }, { encoding: 'jsonParsed' }],
      signal
    ),
  ]);
  return { balRes, splRes, token22Res };
}

function parseTokenAccounts(rpcResult, programLabel) {
  const accounts = Array.isArray(rpcResult?.value) ? rpcResult.value : [];
  const parsed = [];
  for (const acc of accounts) {
    const info = acc?.account?.data?.parsed?.info;
    const tokenAmt = info?.tokenAmount;
    const rawStr = tokenAmt?.amount;
    if (!info?.mint || !rawStr || rawStr === '0') continue;
    const uiAmount = Number(tokenAmt?.uiAmount ?? 0);
    if (!Number.isFinite(uiAmount) || uiAmount <= 0) continue;
    parsed.push({
      mint: info.mint,
      program: programLabel,
      amountRaw: rawStr,
      decimals: Number(tokenAmt?.decimals ?? 0),
      uiAmount,
    });
  }
  return parsed;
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
      bucket: 'solana-rpc',
      limit: 60,
      windowMs: 60_000,
    })
  ) {
    return;
  }

  const rawWallet = req.query?.wallet;
  if (typeof rawWallet !== 'string' || !BASE58_RE.test(rawWallet.trim())) {
    return res.status(400).json({ error: 'Invalid Solana wallet address' });
  }
  const wallet = rawWallet.trim();
  const primaryRpc = getServerRpcUrl();

  try {
    const { value, cacheStatus } = await cachedCoalesce({
      cache: solanaRpcCache,
      singleflight: solanaRpcSingleflight,
      key: `wallet:${wallet}`,
      ttlMs: 15_000,
      staleMs: 60_000,
      fetcher: async () => {
        const queryWithTimeout = async (url, ms) => {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), ms);
          try {
            return await queryWalletHoldings(url, wallet, controller.signal);
          } finally {
            clearTimeout(timer);
          }
        };

        let rpcResult;
        try {
          rpcResult = await queryWithTimeout(primaryRpc, 4_500);
        } catch {
          if (primaryRpc === PUBLIC_FALLBACK_RPC) throw new Error('RPC unavailable');
          rpcResult = await queryWithTimeout(PUBLIC_FALLBACK_RPC, 4_500);
        }

        const { balRes, splRes, token22Res } = rpcResult;
        const solLamports = Number(balRes?.value ?? 0);
        const solAmount = solLamports / LAMPORTS_PER_SOL;

        const holdings = [
          ...parseTokenAccounts(splRes, 'spl-token'),
          ...parseTokenAccounts(token22Res, 'token-2022'),
        ].sort((a, b) => b.uiAmount - a.uiAmount);

        const usdcHolding = holdings.find((h) => h.mint === USDC_MINT);
        const usdcBalance = usdcHolding ? usdcHolding.uiAmount : 0;

        const tfxMint = process.env.TFX_MINT ? String(process.env.TFX_MINT).trim() : null;
        const tfxHolding = tfxMint ? holdings.find((h) => h.mint === tfxMint) : null;
        const tfxBalance = tfxHolding ? tfxHolding.uiAmount : 0;

        const feeTier =
          tfxBalance >= 10_000
            ? { flowFeeBps: 5, tier: 'TFX-ZeroLock' }
            : { flowFeeBps: 15, tier: 'Standard' };

        return {
          wallet,
          slot: balRes?.context?.slot ?? null,
          solLamports,
          solAmount,
          usdcBalance,
          tfxMint,
          tfxBalance,
          feeTier,
          holdingsCount: holdings.length,
          holdings: holdings.slice(0, 50),
        };
      },
    });

    res.setHeader('X-Cache', cacheStatus);
    res.setHeader('Cache-Control', 'private, max-age=15');
    return res.status(200).json(value);
  } catch {
    return res.status(502).json({ error: 'Solana RPC temporarily unavailable' });
  }
}
