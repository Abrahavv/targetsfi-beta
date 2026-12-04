// Client-side singleflight session bootstrap + same-origin credentialed fetch
const SESSION_REFRESH_MS = 25 * 60_000;

let sessionValidUntil = 0;
let inFlightSession = null;

export async function ensureApiSession(force = false) {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return false;
  const now = Date.now();
  if (!force && now < sessionValidUntil) return true;
  if (inFlightSession) return inFlightSession;

  inFlightSession = (async () => {
    try {
      const res = await fetch('/api/session', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        sessionValidUntil = Date.now() + SESSION_REFRESH_MS;
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      inFlightSession = null;
    }
  })();

  return inFlightSession;
}

export async function apiFetch(url, opts = {}) {
  await ensureApiSession(false);
  const res = await fetch(url, { credentials: 'same-origin', ...opts });
  if (res.status === 401) {
    const refreshed = await ensureApiSession(true);
    if (refreshed) {
      return fetch(url, { credentials: 'same-origin', ...opts });
    }
  }
  return res;
}
