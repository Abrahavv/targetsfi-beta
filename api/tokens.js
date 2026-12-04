// Hardened Tokens.xyz API v1 Proxy — Strict Guard + Singleflight/LRU Cache + Timeout
import { cachedCoalesce, createLruCache, createSingleflight } from './_lib/cache.js';
import { enforceApiGuard } from './_lib/security.js';

const SAFE_TOKENS_PATH_RE = /^[a-z0-9/_-]+$/i;
const ALLOWED_PATH_PREFIXES = ['health', 'assets/', 'news/'];
const MAX_POST_BODY_BYTES = 32_768;
const UPSTREAM_TIMEOUT_MS = 6_000;

const tokensCache = createLruCache({ maxEntries: 512 });
const tokensSingleflight = createSingleflight();

export function resetTokensCache() {
  tokensCache.clear();
}

async function fetchUpstreamTokens(targetUrl, fetchOpts) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const response = await fetch(targetUrl.toString(), { ...fetchOpts, signal: controller.signal });
    const contentType = response.headers.get('content-type') || 'application/json';
    const data = await response.text();
    return { status: response.status, ok: response.ok, contentType, data };
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (
    !enforceApiGuard(req, res, {
      requireOrigin: req.method === 'POST',
      requireSession: true,
      bucket: 'tokens',
      limit: 90,
      windowMs: 60_000,
    })
  ) {
    return;
  }

  const { path: rawPath, ...queryRest } = req.query || {};
  const apiPath = Array.isArray(rawPath) ? rawPath.join('/') : String(rawPath || '').replace(/^\/+/, '');

  const isAllowedPrefix = ALLOWED_PATH_PREFIXES.some((p) => apiPath === p || apiPath.startsWith(p));
  if (!apiPath || apiPath.includes('..') || !SAFE_TOKENS_PATH_RE.test(apiPath) || !isAllowedPrefix) {
    return res.status(400).json({ error: 'Invalid or disallowed API path' });
  }

  const searchParams = new URLSearchParams(queryRest).toString();
  const targetUrl = new URL(`https://api.tokens.xyz/v1/${apiPath}${searchParams ? '?' + searchParams : ''}`);
  if (targetUrl.hostname !== 'api.tokens.xyz') {
    return res.status(400).json({ error: 'Disallowed upstream host' });
  }

  const apiKey = process.env.TOKENS_XYZ_API_KEY;
  if (!apiKey && apiPath !== 'health') {
    return res.status(503).json({ error: 'TOKENS_XYZ_API_KEY not configured on server' });
  }

  const headers = {
    Accept: 'application/json',
    'User-Agent': 'TargetsFi-Proxy/1.0',
  };
  if (apiKey) headers['x-api-key'] = apiKey;

  const fetchOpts = { method: req.method, headers };
  let cacheKey = null;
  let ttlMs = 0;
  let staleMs = 0;

  if (req.method === 'POST') {
    headers['Content-Type'] = 'application/json';
    const serialized = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
    if (Buffer.byteLength(serialized, 'utf8') > MAX_POST_BODY_BYTES) {
      return res.status(413).json({ error: 'Request payload too large' });
    }
    fetchOpts.body = serialized;
    res.setHeader('Cache-Control', 'no-store');

    if (apiPath === 'assets/market-snapshots') {
      try {
        const parsed = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
        if (Array.isArray(parsed?.mints)) {
          const mints = [...new Set(parsed.mints.map((m) => String(m || '').trim()).filter(Boolean))].slice(0, 250).sort();
          cacheKey = `POST:snapshots:${mints.join(',')}`;
          ttlMs = 15_000;
          staleMs = 60_000;
          fetchOpts.body = JSON.stringify({ mints });
        }
      } catch {
        // Invalid JSON will fall through to upstream or fail cleanly
      }
    }
  } else {
    cacheKey = `GET:${targetUrl.pathname}${targetUrl.search}`;
    ttlMs = 20_000;
    staleMs = 120_000;
  }

  try {
    if (!cacheKey) {
      const upstream = await fetchUpstreamTokens(targetUrl, fetchOpts);
      res.setHeader('X-Cache', 'BYPASS');
      res.setHeader('Content-Type', upstream.contentType);
      return res.status(upstream.status).send(upstream.data);
    }

    const { value, cacheStatus } = await cachedCoalesce({
      cache: tokensCache,
      singleflight: tokensSingleflight,
      key: cacheKey,
      ttlMs,
      staleMs,
      shouldCache: (val) => Boolean(val && val.ok),
      fetcher: async () => {
        const upstream = await fetchUpstreamTokens(targetUrl, fetchOpts);
        if (upstream.status >= 500 || upstream.status === 429) {
          throw new Error(`Upstream HTTP ${upstream.status}`);
        }
        return upstream;
      },
    });

    res.setHeader('X-Cache', cacheStatus);
    res.setHeader('Content-Type', value.contentType);
    if (req.method === 'GET' && value.ok) {
      res.setHeader('Cache-Control', 'private, max-age=15');
    }
    return res.status(value.status).send(value.data);
  } catch {
    return res.status(502).json({ error: 'Upstream Tokens.xyz API unavailable' });
  }
}
