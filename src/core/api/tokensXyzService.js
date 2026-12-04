// Client wrapper for Tokens.xyz API v1 via /api/tokens (x-api-key injected server-side)
import { apiFetch } from './sessionGuard.js'

const REQUEST_TIMEOUT_MS = 6000
const GET_CACHE_TTL_MS = 10_000
const SNAPSHOT_CACHE_TTL_MS = 8_000
const MAX_CLIENT_CACHE = 128

const clientCache = new Map()
const inFlightRequests = new Map()

function readClientCache(key) {
  const entry = clientCache.get(key)
  if (!entry) return null
  if (Date.now() > entry.expiresAt) {
    clientCache.delete(key)
    return null
  }
  return entry.value
}

function writeClientCache(key, value, ttlMs) {
  if (clientCache.has(key)) clientCache.delete(key)
  while (clientCache.size >= MAX_CLIENT_CACHE) {
    const oldest = clientCache.keys().next().value
    if (oldest === undefined) break
    clientCache.delete(oldest)
  }
  clientCache.set(key, { value, expiresAt: Date.now() + ttlMs })
}

async function tokensRequest(path, { method = 'GET', query = null, body = null } = {}) {
  const cleanPath = String(path || '').replace(/^\/+/, '')
  const qs = query ? new URLSearchParams(query).toString() : ''
  const url = `/api/tokens/${cleanPath}${qs ? `?${qs}` : ''}`

  let cacheKey = null
  let ttlMs = 0
  if (method === 'GET') {
    cacheKey = `GET:${url}`
    ttlMs = GET_CACHE_TTL_MS
  } else if (method === 'POST' && cleanPath === 'assets/market-snapshots' && Array.isArray(body?.mints)) {
    const sorted = [...new Set(body.mints.map((m) => String(m || '').trim()).filter(Boolean))].slice(0, 250).sort()
    cacheKey = `POST:snapshots:${sorted.join(',')}`
    ttlMs = SNAPSHOT_CACHE_TTL_MS
  }

  if (cacheKey) {
    const cached = readClientCache(cacheKey)
    if (cached !== null) return cached
    const pending = inFlightRequests.get(cacheKey)
    if (pending) return pending
  }

  const exec = (async () => {
    const opts = {
      method,
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    }

    if (method === 'POST') {
      opts.headers['Content-Type'] = 'application/json'
      opts.body = JSON.stringify(body || {})
    }

    const res = await apiFetch(url, opts)
    const payload = await res.json().catch(() => null)
    if (!res.ok) {
      throw new Error(payload?.error || payload?.message || `Tokens.xyz API ${res.status}`)
    }
    if (cacheKey && ttlMs > 0) {
      writeClientCache(cacheKey, payload, ttlMs)
    }
    return payload
  })()

  if (!cacheKey) return exec

  inFlightRequests.set(cacheKey, exec)
  try {
    return await exec
  } finally {
    if (inFlightRequests.get(cacheKey) === exec) {
      inFlightRequests.delete(cacheKey)
    }
  }
}

export const tokensXyzApi = {
  health() {
    return tokensRequest('health')
  },

  searchAssets(q, limit = 10) {
    return tokensRequest('assets/search', { query: { q: String(q || ''), limit: String(limit) } })
  },

  resolveAsset({ ref, mint } = {}) {
    const query = mint ? { mint: String(mint) } : { ref: String(ref || '') }
    return tokensRequest('assets/resolve', { query })
  },

  getAssetDetail(assetId, include = 'profile,risk,markets') {
    const cleanId = encodeURIComponent(String(assetId || '').trim().toLowerCase())
    const query = include ? { include } : null
    return tokensRequest(`assets/${cleanId}`, { query })
  },

  getAssetOhlcv(assetId, params = {}) {
    const cleanId = encodeURIComponent(String(assetId || '').trim().toLowerCase())
    return tokensRequest(`assets/${cleanId}/ohlcv`, { query: params })
  },

  getCuratedAssets(limit = 250, offset = 0) {
    return tokensRequest('assets/curated', { query: { limit: String(limit), offset: String(offset) } })
  },

  getMarketSnapshots(mints = []) {
    return tokensRequest('assets/market-snapshots', {
      method: 'POST',
      body: { mints: Array.isArray(mints) ? mints.slice(0, 250) : [] },
    })
  },

  getRiskSummary(mint) {
    return tokensRequest('assets/risk-summary', { query: { mint: String(mint || '') } })
  },

  getNewsFeed(params = {}) {
    return tokensRequest('news/feed', { query: params })
  },
}
