// Zero-dependency O(1) Bounded LRU + Singleflight + Stale-on-Error Coalescing Cache

export function createLruCache({ maxEntries = 512 } = {}) {
  const store = new Map();

  return {
    get(key, now = Date.now()) {
      const entry = store.get(key);
      if (!entry) return { hit: 'miss', value: undefined };

      if (now <= entry.expiresAt) {
        // Refresh MRU position
        store.delete(key);
        store.set(key, entry);
        return { hit: 'fresh', value: entry.value };
      }

      if (now <= entry.staleUntil) {
        return { hit: 'stale', value: entry.value };
      }

      store.delete(key);
      return { hit: 'miss', value: undefined };
    },

    set(key, value, { ttlMs, staleMs = ttlMs * 3, now = Date.now() } = {}) {
      if (store.has(key)) store.delete(key);
      while (store.size >= maxEntries) {
        const lruKey = store.keys().next().value;
        if (lruKey === undefined) break;
        store.delete(lruKey);
      }
      store.set(key, {
        value,
        expiresAt: now + Math.max(0, ttlMs),
        staleUntil: now + Math.max(ttlMs, staleMs),
      });
    },

    clear() {
      store.clear();
    },

    get size() {
      return store.size;
    },
  };
}

export function createSingleflight() {
  const inFlight = new Map();

  return {
    run(key, fn) {
      const existing = inFlight.get(key);
      if (existing) return existing;

      const promise = Promise.resolve().then(fn).finally(() => {
        if (inFlight.get(key) === promise) {
          inFlight.delete(key);
        }
      });
      inFlight.set(key, promise);
      return promise;
    },

    get pendingCount() {
      return inFlight.size;
    },
  };
}

export async function cachedCoalesce({
  cache,
  singleflight,
  key,
  ttlMs,
  staleMs,
  fetcher,
  shouldCache = () => true,
}) {
  const cached = cache.get(key);
  if (cached.hit === 'fresh') {
    return { value: cached.value, cacheStatus: 'HIT' };
  }

  try {
    const value = await singleflight.run(key, async () => {
      // Double-check cache inside singleflight in case an earlier waiter populated it
      const inner = cache.get(key);
      if (inner.hit === 'fresh') return inner.value;
      const fresh = await fetcher();
      if (shouldCache(fresh)) {
        cache.set(key, fresh, { ttlMs, staleMs });
      }
      return fresh;
    });
    return { value, cacheStatus: 'MISS' };
  } catch (err) {
    const stale = cache.get(key);
    if (stale.hit === 'stale') {
      return { value: stale.value, cacheStatus: 'STALE' };
    }
    throw err;
  }
}
