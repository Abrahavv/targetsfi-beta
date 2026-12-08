// Read-Only Cached Proxy for Phoenix Exchange Snapshot (5-min TTL, 1-hour stale fallback)
// Eliminates per-browser 429 rate-limits on GET https://perp-api.phoenix.trade/v1/exchange/snapshot
import { createPhoenixClient } from '@ellipsis-labs/rise';
import { cachedCoalesce, createLruCache, createSingleflight } from './_lib/cache.js';
import { enforceApiGuard } from './_lib/security.js';

const snapCache = createLruCache({ maxEntries: 4 });
const snapSingleflight = createSingleflight();

export function serializeWithBigInt(obj) {
  return JSON.stringify(obj, (_, v) => (typeof v === 'bigint' ? `__bi:${v.toString()}` : v));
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
      bucket: 'phoenix-snap',
      limit: 120,
      windowMs: 60_000,
    })
  ) {
    return;
  }

  try {
    const { value, cacheStatus } = await cachedCoalesce({
      cache: snapCache,
      singleflight: snapSingleflight,
      key: 'exchange-snapshot-v1',
      ttlMs: 300_000,
      staleMs: 3_600_000,
      fetcher: async () => {
        const client = createPhoenixClient({ auth: false });
        let timer;
        try {
          const snap = await Promise.race([
            client.api.exchange().getSnapshot(),
            new Promise((_, rej) => {
              timer = setTimeout(() => rej(new Error('Phoenix snapshot timeout')), 6_000);
            }),
          ]);
          if (!snap || !Array.isArray(snap.markets) || snap.markets.length === 0) {
            throw new Error('Empty Phoenix exchange snapshot');
          }
          return serializeWithBigInt(snap);
        } finally {
          clearTimeout(timer);
        }
      },
    });

    res.setHeader('X-Cache', cacheStatus);
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'private, max-age=120');
    return res.status(200).send(value);
  } catch {
    return res.status(502).json({ error: 'Phoenix exchange snapshot temporarily unavailable' });
  }
}
