import { reactive } from 'vue'
import { getPhoenixClient } from '../phoenix/PhoenixPairEngine.js'

const CACHE_KEY = 'tfx_phoenix_icons_v1'
const CACHE_TTL_MS = 6 * 60 * 60 * 1000

// Instant Phoenix CDN defaults before live exchange snapshot resolves
export const coinIconMap = reactive({
  SOL: 'https://phoenixcdn.trade/logos/SOL/b82944495839f0a92b535eaa8923ea68283b875e8c444840b9eff4fac8819c01.svg',
  BTC: 'https://phoenixcdn.trade/logos/BTC/29e92755162f3146841609e71d09b81142196df38b3d7301c82d4cb51dd692dd.svg',
  ETH: 'https://phoenixcdn.trade/logos/ETH/b3e3b01e539aed5885ba95670767e8a88bb5c43f1db39c7cbeccec1aeb1899a7.svg',
  HYPE: 'https://phoenixcdn.trade/logos/HYPE/0ba96f4a860cc1ae0486a06c9a426be2ebe84bab967d473157fd3b5a24e28bc1.svg',
  QQQ: 'https://phoenixcdn.trade/logos/QQQ/f4a5b4182a4e0e6b5d0c8da0d35ac682f3c49b3ef50da92eaac93dfb7b1a4821.svg',
})

let fetchPromise = null

function loadCachedIcons() {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    const ts = Number(localStorage.getItem(`${CACHE_KEY}_ts`) || 0)
    if (!raw || Date.now() - ts > CACHE_TTL_MS) return false
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object') {
      Object.assign(coinIconMap, parsed)
      return true
    }
  } catch {}
  return false
}

export async function refreshCoinIconsFromApi(extraSymbols = []) {
  if (loadCachedIcons() && extraSymbols.every((s) => coinIconMap[s.toUpperCase()])) {
    return coinIconMap
  }
  if (fetchPromise) return fetchPromise

  fetchPromise = (async () => {
    try {
      const snap = await getPhoenixClient().api.exchange().getSnapshot()
      if (Array.isArray(snap?.markets)) {
        const fresh = {}
        for (const m of snap.markets) {
          const sym = String(m?.symbol || '').toUpperCase()
          const logoUri = m?.metadata?.logoUri
          if (sym && logoUri) fresh[sym] = logoUri
        }
        if (Object.keys(fresh).length > 0) {
          Object.assign(coinIconMap, fresh)
          try {
            localStorage.setItem(CACHE_KEY, JSON.stringify(fresh))
            localStorage.setItem(`${CACHE_KEY}_ts`, String(Date.now()))
          } catch {}
        }
      }
    } catch {}
    return coinIconMap
  })()

  try {
    return await fetchPromise
  } finally {
    fetchPromise = null
  }
}

export function getCoinIconUrl(symbol) {
  const sym = String(symbol || '').toUpperCase().replace(/-PERP$/i, '')
  return coinIconMap[sym] || null
}
