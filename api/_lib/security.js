// Zero-dependency API Security Guard: Strict Same-Origin, HttpOnly HMAC Session, Bounded Rate Limit
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const SESSION_TTL_SEC = 1800;
const MAX_RATE_KEYS = 10_000;
const PROD_COOKIE_NAME = '__Host-tfx_sid';
const DEV_COOKIE_NAME = 'tfx_sid';
const rateBuckets = new Map();

function isProd() {
  return process.env.VERCEL_ENV === 'production';
}

function getReqHost(req) {
  const raw = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '').split(',')[0].trim();
  return raw.split(':')[0].toLowerCase();
}

function parseAllowedHosts(reqHost) {
  const hosts = new Set(['targetsfi.com', 'targetsfi.app']);
  if (reqHost) hosts.add(reqHost);

  const extra = String(process.env.ALLOWED_ORIGINS || '').trim();
  if (extra) {
    for (const entry of extra.split(',')) {
      const trimmed = entry.trim();
      if (!trimmed) continue;
      try {
        const u = trimmed.includes('://') ? new URL(trimmed) : new URL(`https://${trimmed}`);
        if (u.hostname) hosts.add(u.hostname.toLowerCase());
      } catch {
        // Ignore malformed entry
      }
    }
  }
  return hosts;
}

function isHostInAllowlist(hostname, allowedHosts) {
  const h = String(hostname || '').toLowerCase();
  if (!h) return false;
  if (allowedHosts.has(h)) return true;
  if (h.endsWith('.targetsfi.com') || h.endsWith('.targetsfi.app')) return true;
  return false;
}

function isUrlAllowed(rawUrl, reqHost, allowedHosts) {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    const isLocalHost = reqHost === 'localhost' || reqHost === '127.0.0.1';
    if (parsed.protocol !== 'https:' && !(isLocalHost && parsed.protocol === 'http:' && (host === 'localhost' || host === '127.0.0.1'))) {
      return false;
    }
    return isHostInAllowlist(host, allowedHosts);
  } catch {
    return false;
  }
}

export function isOriginAllowed(req, { requireOrigin = false } = {}) {
  if (!isProd()) return true;

  const reqHost = getReqHost(req);
  const allowedHosts = parseAllowedHosts(reqHost);
  const origin = String(req?.headers?.origin || '').trim();

  if (origin) {
    return isUrlAllowed(origin, reqHost, allowedHosts);
  }

  if (requireOrigin) return false;

  const secFetchSite = String(req?.headers?.['sec-fetch-site'] || '').trim().toLowerCase();
  if (secFetchSite === 'same-origin') return true;

  const referer = String(req?.headers?.referer || '').trim();
  if (referer) {
    return isUrlAllowed(referer, reqHost, allowedHosts);
  }

  return false;
}

function getSessionSecret() {
  const explicit = String(process.env.API_SESSION_SECRET || '').trim();
  if (explicit) {
    return createHash('sha256').update(explicit).digest();
  }

  const material = String(
    process.env.HELIUS_WEBHOOK_SECRET ||
      process.env.HELIUS_API_KEY ||
      process.env.TOKENS_XYZ_API_KEY ||
      ''
  ).trim();

  if (!material) {
    if (isProd()) return null;
    return createHash('sha256').update('targetsfi-local-dev-session-key').digest();
  }

  return createHmac('sha256', 'targetsfi-session-v1').update(material).digest();
}

function getUaHash(req) {
  const ua = String(req?.headers?.['user-agent'] || '');
  return createHash('sha256').update(ua).digest('hex').slice(0, 16);
}

function signToken(secret, expSec, nonceHex, uaHash) {
  return createHmac('sha256', secret).update(`${expSec}.${nonceHex}.${uaHash}`).digest('hex');
}

function parseCookies(cookieHeader) {
  const out = Object.create(null);
  if (typeof cookieHeader !== 'string' || !cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = val;
  }
  return out;
}

export function issueSessionCookie(req, res) {
  const secret = getSessionSecret();
  if (!secret) {
    res.status(503).json({ error: 'Session signing secret not configured' });
    return false;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expSec = nowSec + SESSION_TTL_SEC;
  const nonceHex = randomBytes(12).toString('hex');
  const uaHash = getUaHash(req);
  const sigHex = signToken(secret, expSec, nonceHex, uaHash);
  const token = `${expSec}.${nonceHex}.${sigHex}`;

  const cookieName = isProd() ? PROD_COOKIE_NAME : DEV_COOKIE_NAME;
  const attrs = [
    `${cookieName}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${SESSION_TTL_SEC}`,
  ];
  if (isProd()) attrs.push('Secure');

  res.setHeader('Set-Cookie', attrs.join('; '));
  return true;
}

export function verifySessionCookie(req) {
  const secret = getSessionSecret();
  if (!secret) return false;

  const cookies = parseCookies(req?.headers?.cookie);
  const cookieName = isProd() ? PROD_COOKIE_NAME : DEV_COOKIE_NAME;
  const rawToken = cookies[cookieName] || (!isProd() ? cookies[PROD_COOKIE_NAME] : '');
  if (typeof rawToken !== 'string' || !rawToken) return false;

  const parts = rawToken.split('.');
  if (parts.length !== 3) return false;

  const [expStr, nonceHex, sigHex] = parts;
  if (!/^\d{10,13}$/.test(expStr) || !/^[a-f0-9]{24}$/.test(nonceHex) || !/^[a-f0-9]{64}$/.test(sigHex)) {
    return false;
  }

  const expSec = Number(expStr);
  const nowSec = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(expSec) || expSec <= nowSec) return false;

  const expectedSigHex = signToken(secret, expSec, nonceHex, getUaHash(req));
  const providedBuf = Buffer.from(sigHex, 'hex');
  const expectedBuf = Buffer.from(expectedSigHex, 'hex');
  if (providedBuf.length !== expectedBuf.length) return false;

  return timingSafeEqual(providedBuf, expectedBuf);
}

function getClientIp(req) {
  const raw =
    req?.headers?.['x-vercel-forwarded-for'] ||
    req?.headers?.['x-forwarded-for'] ||
    req?.socket?.remoteAddress ||
    'unknown';
  return String(raw).split(',')[0].trim() || 'unknown';
}

export function checkRateLimit(req, { bucket = 'default', limit = 60, windowMs = 60_000 } = {}) {
  const now = Date.now();
  const key = `${bucket}:${getClientIp(req)}`;
  let entry = rateBuckets.get(key);

  if (!entry || entry.resetAt <= now) {
    if (!entry && rateBuckets.size >= MAX_RATE_KEYS) {
      const oldestKey = rateBuckets.keys().next().value;
      if (oldestKey !== undefined) rateBuckets.delete(oldestKey);
    }
    entry = { count: 1, resetAt: now + windowMs };
    rateBuckets.set(key, entry);
    return { allowed: true, remaining: Math.max(0, limit - 1), retryAfterSec: 0 };
  }

  entry.count += 1;
  if (entry.count > limit) {
    const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  return { allowed: true, remaining: Math.max(0, limit - entry.count), retryAfterSec: 0 };
}

export function resetRateLimits() {
  rateBuckets.clear();
}

export function enforceApiGuard(
  req,
  res,
  { requireOrigin = false, requireSession = true, bucket = 'api', limit = 60, windowMs = 60_000 } = {}
) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Vary', 'Origin, Cookie');

  if (!isOriginAllowed(req, { requireOrigin })) {
    res.status(403).json({ error: 'Origin not allowed' });
    return false;
  }

  if (requireSession && isProd() && !verifySessionCookie(req)) {
    res.status(401).json({ error: 'Session required' });
    return false;
  }

  const rl = checkRateLimit(req, { bucket, limit, windowMs });
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSec));
    res.status(429).json({ error: 'Rate limit exceeded' });
    return false;
  }

  return true;
}
