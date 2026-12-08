// Zero-Trust JSON-RPC Proxy for Dedicated Helius / Solana Mainnet RPC
// Enforces Strict Same-Origin + HttpOnly Session + Rate Limit + Singleflight/LRU Micro-Cache + Failover
import { cachedCoalesce, createLruCache, createSingleflight } from './_lib/cache.js';
import { enforceApiGuard } from './_lib/security.js';

export const ALLOWED_METHODS = new Set([
  'getLatestBlockhash',
  'getAccountInfo',
  'getMultipleAccounts',
  'getBalance',
  'getTokenAccountsByOwner',
  'getTokenAccountBalance',
  'getRecentPrioritizationFees',
  'getFeeForMessage',
  'simulateTransaction',
  'sendTransaction',
  'getSignatureStatuses',
  'getTransaction',
  'getAddressLookupTable',
  'getSlot',
  'getEpochInfo',
  'getMinimumBalanceForRentExemption',
]);

const METHOD_TTL_MS = {
  getSlot: 800,
  getLatestBlockhash: 2_000,
  getRecentPrioritizationFees: 3_000,
  getEpochInfo: 15_000,
  getMinimumBalanceForRentExemption: 300_000,
  getAddressLookupTable: 300_000,
  getAccountInfo: 1_000,
  getMultipleAccounts: 1_000,
  getBalance: 2_000,
  getTokenAccountsByOwner: 2_000,
  getTokenAccountBalance: 2_000,
  getTransaction: 60_000,
};

const MAX_BODY_BYTES = 65_536;
const MAX_BATCH_SIZE = 5;
const UPSTREAM_TIMEOUT_MS = 8_000;
const PUBLIC_FALLBACK_RPC = 'https://solana-rpc.publicnode.com';

const rpcCache = createLruCache({ maxEntries: 512 });
const rpcSingleflight = createSingleflight();

export function resetRpcCache() {
  rpcCache.clear();
}

function isValidSingleCall(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  if (item.jsonrpc !== '2.0') return false;
  if (typeof item.method !== 'string' || !ALLOWED_METHODS.has(item.method)) return false;
  return true;
}

export function isAllowedRpcRequest(body) {
  if (!body || typeof body !== 'object') return false;
  if (Array.isArray(body)) {
    if (body.length === 0 || body.length > MAX_BATCH_SIZE) return false;
    return body.every(isValidSingleCall);
  }
  return isValidSingleCall(body);
}

function getUpstreamRpcUrl() {
  const heliusKey = process.env.HELIUS_API_KEY;
  if (heliusKey && typeof heliusKey === 'string' && heliusKey.trim().length > 0) {
    return `https://mainnet.helius-rpc.com/?api-key=${encodeURIComponent(heliusKey.trim())}`;
  }
  return PUBLIC_FALLBACK_RPC;
}

async function postUpstreamJson(upstream, payload) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const res = await fetch(upstream, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const text = await res.text();
    let parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
    return { status: res.status, ok: res.ok, text, parsed };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchWithFailover(payload) {
  const primary = getUpstreamRpcUrl();
  try {
    const res = await postUpstreamJson(primary, payload);
    if (res.status !== 429 && res.status < 500 && res.parsed !== null) {
      return res;
    }
    if (primary === PUBLIC_FALLBACK_RPC) return res;
  } catch {
    if (primary === PUBLIC_FALLBACK_RPC) throw new Error('Upstream unavailable');
  }
  return postUpstreamJson(PUBLIC_FALLBACK_RPC, payload);
}

async function resolveSingleRpcCall(call) {
  const ttlMs = METHOD_TTL_MS[call.method];
  const reqPayload = {
    jsonrpc: '2.0',
    id: 1,
    method: call.method,
    ...(call.params !== undefined ? { params: call.params } : {}),
  };

  if (!ttlMs) {
    const upstream = await fetchWithFailover(reqPayload);
    if (!upstream.parsed || typeof upstream.parsed !== 'object') {
      return {
        status: upstream.status || 502,
        envelope: { jsonrpc: '2.0', id: call.id ?? null, error: { code: -32603, message: 'Invalid upstream RPC response' } },
        cacheStatus: 'BYPASS',
      };
    }
    return {
      status: upstream.status,
      envelope: { ...upstream.parsed, id: call.id ?? null },
      cacheStatus: 'BYPASS',
    };
  }

  const cacheKey = `${call.method}:${JSON.stringify(call.params ?? [])}`;
  const { value, cacheStatus } = await cachedCoalesce({
    cache: rpcCache,
    singleflight: rpcSingleflight,
    key: cacheKey,
    ttlMs,
    staleMs: Math.max(ttlMs * 4, 10_000),
    shouldCache: (val) => {
      if (!val || val.error || val.status >= 400) return false;
      if (call.method === 'getTransaction' && val.result === null) return false;
      return val.result !== undefined;
    },
    fetcher: async () => {
      const upstream = await fetchWithFailover(reqPayload);
      if (!upstream.ok || !upstream.parsed || typeof upstream.parsed !== 'object') {
        throw new Error(`Upstream HTTP ${upstream.status}`);
      }
      if (upstream.parsed.error) {
        return { status: upstream.status, error: upstream.parsed.error };
      }
      return { status: upstream.status, result: upstream.parsed.result };
    },
  });

  if (value.error) {
    return {
      status: value.status || 200,
      envelope: { jsonrpc: '2.0', id: call.id ?? null, error: value.error },
      cacheStatus: 'BYPASS',
    };
  }

  return {
    status: value.status || 200,
    envelope: { jsonrpc: '2.0', id: call.id ?? null, result: value.result },
    cacheStatus,
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (
    !enforceApiGuard(req, res, {
      requireOrigin: true,
      requireSession: true,
      bucket: 'rpc',
      limit: 180,
      windowMs: 60_000,
    })
  ) {
    return;
  }

  let body = req.body;
  if (typeof body === 'string') {
    if (Buffer.byteLength(body, 'utf8') > MAX_BODY_BYTES) {
      return res.status(413).json({ error: 'Payload too large' });
    }
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: 'Invalid JSON payload' });
    }
  } else {
    const rawSize = Buffer.byteLength(JSON.stringify(body || {}), 'utf8');
    if (rawSize > MAX_BODY_BYTES) {
      return res.status(413).json({ error: 'Payload too large' });
    }
  }

  if (!isAllowedRpcRequest(body)) {
    return res.status(403).json({ error: 'RPC method not permitted' });
  }

  try {
    if (!Array.isArray(body)) {
      const resolved = await resolveSingleRpcCall(body);
      res.setHeader('X-Cache', resolved.cacheStatus);
      res.setHeader('Content-Type', 'application/json');
      return res.status(resolved.status).json(resolved.envelope);
    }

    const allBypass = body.every((item) => !METHOD_TTL_MS[item.method]);
    if (allBypass) {
      const upstream = await fetchWithFailover(body);
      res.setHeader('X-Cache', 'BYPASS');
      res.setHeader('Content-Type', 'application/json');
      if (!upstream.parsed || typeof upstream.parsed !== 'object') {
        return res.status(502).json({ error: 'Solana RPC returned invalid JSON' });
      }
      return res.status(upstream.status).json(upstream.parsed);
    }

    const results = await Promise.all(body.map(resolveSingleRpcCall));
    const statuses = results.map((r) => r.cacheStatus);
    const batchStatus = statuses.every((s) => s === 'HIT')
      ? 'HIT'
      : statuses.some((s) => s === 'STALE')
        ? 'STALE'
        : statuses.some((s) => s === 'HIT' || s === 'MISS')
          ? 'MISS'
          : 'BYPASS';

    res.setHeader('X-Cache', batchStatus);
    res.setHeader('Content-Type', 'application/json');
    return res.status(200).json(results.map((r) => r.envelope));
  } catch {
    return res.status(502).json({ error: 'Solana RPC temporarily unavailable' });
  }
}
