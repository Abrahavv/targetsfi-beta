// Client wrapper for Tokens.xyz API v1 via /api/tokens (x-api-key injected server-side)

const REQUEST_TIMEOUT_MS = 6000

async function tokensRequest(path, { method = 'GET', query = null, body = null } = {}) {
  const cleanPath = String(path || '').replace(/^\/+/, '')
  const qs = query ? new URLSearchParams(query).toString() : ''
  const url = `/api/tokens/${cleanPath}${qs ? `?${qs}` : ''}`

  const opts = {
    method,
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  }

  if (method === 'POST') {
    opts.headers['Content-Type'] = 'application/json'
    opts.body = JSON.stringify(body || {})
  }

  const res = await fetch(url, opts)
  const payload = await res.json().catch(() => null)
  if (!res.ok) {
    throw new Error(payload?.error || payload?.message || `Tokens.xyz API ${res.status}`)
  }
  return payload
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
