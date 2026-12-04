// Read-Only Zero-Trust Proxy for Helius / Solana Mainnet RPC
// Never exposes HELIUS_API_KEY or raw upstream RPC URLs to clients

const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const SPL_TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const LAMPORTS_PER_SOL = 1_000_000_000;

function getServerRpcUrl() {
  const heliusKey = process.env.HELIUS_API_KEY;
  if (heliusKey && typeof heliusKey === 'string' && heliusKey.trim().length > 0) {
    return `https://mainnet.helius-rpc.com/?api-key=${encodeURIComponent(heliusKey.trim())}`;
  }
  return 'https://api.mainnet-beta.solana.com';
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
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 's-maxage=15, stale-while-revalidate=30');

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rawWallet = req.query?.wallet;
  if (typeof rawWallet !== 'string' || !BASE58_RE.test(rawWallet.trim())) {
    return res.status(400).json({ error: 'Invalid Solana wallet address' });
  }
  const wallet = rawWallet.trim();
  const rpcUrl = getServerRpcUrl();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);

  try {
    const [balRes, splRes, token22Res] = await Promise.all([
      rpcCall(rpcUrl, 'getBalance', [wallet, { commitment: 'confirmed' }], controller.signal),
      rpcCall(
        rpcUrl,
        'getTokenAccountsByOwner',
        [wallet, { programId: SPL_TOKEN_PROGRAM }, { encoding: 'jsonParsed' }],
        controller.signal
      ),
      rpcCall(
        rpcUrl,
        'getTokenAccountsByOwner',
        [wallet, { programId: TOKEN_2022_PROGRAM }, { encoding: 'jsonParsed' }],
        controller.signal
      ),
    ]);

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

    const feeTier = tfxBalance >= 10_000
      ? { flowFeeBps: 5, tier: 'TFX-ZeroLock' }
      : { flowFeeBps: 15, tier: 'Standard' };

    return res.status(200).json({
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
    });
  } catch {
    return res.status(502).json({ error: 'Solana RPC temporarily unavailable' });
  } finally {
    clearTimeout(timer);
  }
}
