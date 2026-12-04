// Session Handshake Endpoint: issues short-lived HttpOnly HMAC cookie to verified same-origin clients
import { enforceApiGuard, issueSessionCookie } from './_lib/security.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (
    !enforceApiGuard(req, res, {
      requireOrigin: true,
      requireSession: false,
      bucket: 'session',
      limit: 30,
      windowMs: 60_000,
    })
  ) {
    return;
  }

  if (!issueSessionCookie(req, res)) {
    return;
  }

  return res.status(200).json({ ok: true, ttlSec: 1800 });
}
