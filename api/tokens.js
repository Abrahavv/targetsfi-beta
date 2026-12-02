// Hardened Tokens.xyz API v1 Proxy — Zero Trust path validation + server-only x-api-key + timeout

const SAFE_TOKENS_PATH_RE = /^[a-z0-9/_-]+$/i;
const ALLOWED_PATH_PREFIXES = ['health', 'assets/', 'news/'];
const MAX_POST_BODY_BYTES = 32_768;

export default async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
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

  const fetchOpts = {
    method: req.method,
    headers,
  };

  if (req.method === 'POST') {
    headers['Content-Type'] = 'application/json';
    const serialized = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
    if (Buffer.byteLength(serialized, 'utf8') > MAX_POST_BODY_BYTES) {
      return res.status(413).json({ error: 'Request payload too large' });
    }
    fetchOpts.body = serialized;
    res.setHeader('Cache-Control', 'no-store');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  fetchOpts.signal = controller.signal;

  try {
    const response = await fetch(targetUrl.toString(), fetchOpts);
    const contentType = response.headers.get('content-type') || 'application/json';
    const data = await response.text();

    res.status(response.status);
    res.setHeader('Content-Type', contentType);
    if (req.method === 'GET' && response.ok) {
      res.setHeader('Cache-Control', 's-maxage=20, stale-while-revalidate=60');
    }

    return res.send(data);
  } catch {
    return res.status(502).json({ error: 'Upstream Tokens.xyz API unavailable' });
  } finally {
    clearTimeout(timer);
  }
}
