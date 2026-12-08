// Zero-Trust Signed Helius Enhanced Webhook Indexer
import { createHash, timingSafeEqual } from 'node:crypto';
import { dbQuery, isDbConfigured } from './_lib/db.js';

export const PHOENIX_PROGRAM_ID = 'PhoeNiXZ8ByJGLkxNfZRnkUfjvmuYqLR89jjFHGqdXY';
export const PHOENIX_PERP_PROGRAM_ID = 'EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih';
export const PHOENIX_FLIGHT_PROGRAM_ID = 'F1ightu9cujFYo34k9CabifLrJT8qzfDVM2Q7BqhJn2W';
const PHOENIX_PROGRAM_IDS = new Set([
  PHOENIX_PROGRAM_ID,
  PHOENIX_PERP_PROGRAM_ID,
  PHOENIX_FLIGHT_PROGRAM_ID,
]);
export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const SIGNATURE_RE = /^[1-9A-HJ-NP-Za-km-z]{64,96}$/;
const MAX_WEBHOOK_BYTES = 262_144;
const BURN_DEST_ADDRESS = '1nc1nerator11111111111111111111111111111111';

function sha256Buffer(value) {
  return createHash('sha256').update(String(value)).digest();
}

function isSecretMatch(expectedSecret, authHeader) {
  if (typeof authHeader !== 'string' || !authHeader.trim()) return false;
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) return false;
  const expectedDigest = sha256Buffer(expectedSecret);
  const providedDigest = sha256Buffer(token);
  return timingSafeEqual(expectedDigest, providedDigest);
}

function resolveIsoTimestamp(rawTs) {
  const num = Number(rawTs);
  if (!Number.isFinite(num) || num <= 0) return new Date().toISOString();
  const ms = num > 1e12 ? num : num * 1000;
  return new Date(ms).toISOString();
}

export function classifyHeliusEvent(evt, config = {}) {
  if (!evt || typeof evt !== 'object') return { burn: null, fill: null };

  const signature = typeof evt.signature === 'string' && SIGNATURE_RE.test(evt.signature.trim())
    ? evt.signature.trim()
    : null;
  if (!signature) return { burn: null, fill: null };

  const slot = Number.isFinite(Number(evt.slot)) && Number(evt.slot) >= 0 ? Math.trunc(Number(evt.slot)) : 0;
  const tsIso = resolveIsoTimestamp(evt.timestamp);
  const transfers = Array.isArray(evt.tokenTransfers) ? evt.tokenTransfers : [];

  let burn = null;
  const burnTransfer = transfers.find(
    (t) =>
      (!t?.toUserAccount || t.toUserAccount === BURN_DEST_ADDRESS) &&
      (!config.tfxMint || t?.mint === config.tfxMint)
  );
  const isBurnEvent = evt.type === 'BURN' || Boolean(burnTransfer);
  if (isBurnEvent) {
    const rawAmountCandidate =
      evt.amountRaw ??
      evt.amount ??
      burnTransfer?.tokenAmount ??
      burnTransfer?.rawTokenAmount?.tokenAmount ??
      1;
    const parsedAmount = Math.trunc(Number(rawAmountCandidate));
    const amountRaw = Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : 1;
    const rate = Number(evt.entropyRateBps);
    const entropyRateBps = rate === 300 || rate === 600 || rate === 900 ? rate : null;
    const vaultType =
      evt.source === 'BLACKBOX'
        ? 'blackbox'
        : ['social', 'economic', 'blackbox', 'anti_spam'].includes(evt.vaultType)
          ? evt.vaultType
          : 'economic';

    burn = {
      signature,
      vault_type: vaultType,
      amount_raw: amountRaw,
      entropy_rate_bps: entropyRateBps,
      slot,
      burned_at: tsIso,
    };
  }

  let fill = null;
  const instructions = Array.isArray(evt.instructions) ? evt.instructions : [];
  const accountData = Array.isArray(evt.accountData) ? evt.accountData : [];
  const touchesPhoenix =
    evt.source === 'PHOENIX' ||
    instructions.some((ix) => PHOENIX_PROGRAM_IDS.has(ix?.programId)) ||
    accountData.some((acc) => PHOENIX_PROGRAM_IDS.has(acc?.account));
  const hasValidVaultPda = typeof evt.vaultPda === 'string' && BASE58_RE.test(evt.vaultPda);

  if (touchesPhoenix || hasValidVaultPda) {
    const vaultPda = hasValidVaultPda
      ? evt.vaultPda
      : typeof evt.feePayer === 'string' && BASE58_RE.test(evt.feePayer)
        ? evt.feePayer
        : PHOENIX_PROGRAM_ID;

    const usdcTransfer = transfers.find((t) => t?.mint === USDC_MINT);
    const notionalCandidate =
      evt.notionalUsdcMicro ??
      (usdcTransfer ? Math.round(Number(usdcTransfer.tokenAmount || 0) * 1_000_000) : 0);
    const notionalUsdcMicro =
      Number.isFinite(Number(notionalCandidate)) && Number(notionalCandidate) >= 0
        ? Math.trunc(Number(notionalCandidate))
        : 0;
    const pnlUsdcMicro = Number.isFinite(Number(evt.pnlUsdcMicro))
      ? Math.trunc(Number(evt.pnlUsdcMicro))
      : 0;

    fill = {
      signature,
      vault_pda: vaultPda,
      market: typeof evt.market === 'string' && evt.market.trim() ? evt.market.trim().slice(0, 32) : 'SOL/USDC',
      side: Number(evt.side) === -1 || evt.side === 'sell' ? -1 : 1,
      notional_usdc_micro: notionalUsdcMicro,
      pnl_usdc_micro: pnlUsdcMicro,
      slot,
      executed_at: tsIso,
    };
  }

  return { burn, fill };
}

export function buildBatchBurnInsert(burns) {
  if (!Array.isArray(burns) || burns.length === 0) return null;
  const values = [];
  const params = [];
  let idx = 1;
  for (const b of burns) {
    values.push(`($${idx}, $${idx + 1}, $${idx + 2}, $${idx + 3}, $${idx + 4}, $${idx + 5})`);
    params.push(b.signature, b.vault_type, b.amount_raw, b.entropy_rate_bps, b.slot, b.burned_at);
    idx += 6;
  }
  return {
    sql: `INSERT INTO tfx_burns (signature, vault_type, amount_raw, entropy_rate_bps, slot, burned_at)
VALUES ${values.join(', ')} ON CONFLICT (signature) DO NOTHING`,
    params,
  };
}

export function buildBatchFillInsert(fills) {
  if (!Array.isArray(fills) || fills.length === 0) return null;
  const values = [];
  const params = [];
  let idx = 1;
  for (const f of fills) {
    values.push(`($${idx}, $${idx + 1}, $${idx + 2}, $${idx + 3}, $${idx + 4}, $${idx + 5}, $${idx + 6}, $${idx + 7})`);
    params.push(
      f.signature,
      f.vault_pda,
      f.market,
      f.side,
      f.notional_usdc_micro,
      f.pnl_usdc_micro,
      f.slot,
      f.executed_at
    );
    idx += 8;
  }
  return {
    sql: `INSERT INTO verified_fills (signature, vault_pda, market, side, notional_usdc_micro, pnl_usdc_micro, slot, executed_at)
VALUES ${values.join(', ')} ON CONFLICT (signature) DO NOTHING`,
    params,
  };
}

export default async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const secret = process.env.HELIUS_WEBHOOK_SECRET;
  if (typeof secret !== 'string' || !secret.trim()) {
    return res.status(503).json({ error: 'Webhook secret not configured' });
  }

  const authHeader = req.headers?.authorization || req.headers?.Authorization || '';
  if (!isSecretMatch(secret.trim(), authHeader)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const rawSize = Buffer.byteLength(typeof req.body === 'string' ? req.body : JSON.stringify(req.body || []), 'utf8');
  if (rawSize > MAX_WEBHOOK_BYTES) {
    return res.status(413).json({ error: 'Webhook payload too large' });
  }

  let events = req.body;
  if (typeof events === 'string') {
    try {
      events = JSON.parse(events);
    } catch {
      return res.status(400).json({ error: 'Invalid JSON webhook payload' });
    }
  }
  if (!Array.isArray(events) || events.length > 100) {
    return res.status(400).json({ error: 'Invalid webhook payload' });
  }

  const config = {
    tfxMint: process.env.TFX_MINT ? String(process.env.TFX_MINT).trim() : null,
  };

  const burns = [];
  const fills = [];

  for (const evt of events) {
    const { burn, fill } = classifyHeliusEvent(evt, config);
    if (burn) burns.push(burn);
    if (fill) fills.push(fill);
  }

  let persisted = false;
  if (isDbConfigured() && (burns.length > 0 || fills.length > 0)) {
    const burnBatch = buildBatchBurnInsert(burns);
    const fillBatch = buildBatchFillInsert(fills);
    const writes = [];
    if (burnBatch) writes.push(dbQuery(burnBatch.sql, burnBatch.params));
    if (fillBatch) writes.push(dbQuery(fillBatch.sql, fillBatch.params));
    const results = await Promise.all(writes);
    persisted = results.some((r) => r !== null);
  }

  return res.status(200).json({
    ok: true,
    received: events.length,
    indexedBurns: burns.length,
    indexedFills: fills.length,
    persisted,
  });
}
