/** Strict deep-link query sanitizer for /perp and /delta URL parameters. */

export function normalizeSymKey(raw) {
  const s = String(raw ?? '').trim()
  if (!s || s.length > 16 || !/^[A-Za-z0-9_-]{1,16}$/.test(s)) return ''
  if (/^k[A-Za-z0-9_-]+$/.test(s)) return `k${s.slice(1).toUpperCase()}`
  return s.toUpperCase()
}

function buildMarketLookup(validMarkets = []) {
  const map = new Map()
  for (const m of validMarkets) {
    const sym = typeof m === 'string' ? m : m?.symbol
    const key = normalizeSymKey(sym)
    if (!key) continue
    map.set(key, {
      symbol: typeof m === 'string' ? key : String(m.symbol),
      maxLeverage: Number.isFinite(Number(m?.maxLeverage)) && Number(m.maxLeverage) > 0
        ? Math.floor(Number(m.maxLeverage))
        : 50,
    })
  }
  return map
}

function boundedPositiveNumber(raw, minExclusive, maxInclusive) {
  if (raw === undefined || raw === null || raw === '') return null
  const n = Number(raw)
  if (!Number.isFinite(n) || n <= minExclusive || n > maxInclusive) return null
  return n
}

export function sanitizePerpQuery(query = {}, validMarkets = []) {
  const lookup = buildMarketLookup(validMarkets)
  const rawSym = Array.isArray(query?.sym) ? query.sym[0] : query?.sym
  const matched = lookup.get(normalizeSymKey(rawSym)) || null

  const rawSide = String(Array.isArray(query?.side) ? query.side[0] : (query?.side ?? '')).trim().toLowerCase()
  const side = rawSide === 'buy' || rawSide === 'long'
    ? 'buy'
    : (rawSide === 'sell' || rawSide === 'short' ? 'sell' : null)

  const risk = boundedPositiveNumber(Array.isArray(query?.risk) ? query.risk[0] : query?.risk, 0, 1_000_000)
  const tpUsd = boundedPositiveNumber(Array.isArray(query?.tpUsd) ? query.tpUsd[0] : query?.tpUsd, 0, 1_000_000)

  const rawLev = Array.isArray(query?.lev) ? query.lev[0] : query?.lev
  const parsedLev = boundedPositiveNumber(rawLev, 0, 1000)
  const maxLev = matched?.maxLeverage ?? 50
  const lev = parsedLev !== null ? Math.min(maxLev, Math.max(1, Math.round(parsedLev))) : null

  return {
    sym: matched ? matched.symbol : null,
    side,
    risk,
    tpUsd,
    lev,
  }
}

export function sanitizeDeltaQuery(query = {}, validMarkets = [], curatedPresets = []) {
  const lookup = buildMarketLookup(validMarkets)
  const rawPair = String(Array.isArray(query?.pair) ? query.pair[0] : (query?.pair ?? '')).trim().toLowerCase()
  const rawInv = String(Array.isArray(query?.inv) ? query.inv[0] : (query?.inv ?? '')).trim()
  const rawLong = Array.isArray(query?.long) ? query.long[0] : query?.long
  const rawShort = Array.isArray(query?.short) ? query.short[0] : query?.short

  const longMarket = lookup.get(normalizeSymKey(rawLong)) || null
  const shortMarket = lookup.get(normalizeSymKey(rawShort)) || null
  const hasExplicitPair = Boolean(longMarket && shortMarket && longMarket.symbol !== shortMarket.symbol)

  let pairId = null
  let inv = rawInv === '1'
  let longSym = null
  let shortSym = null

  if (hasExplicitPair) {
    longSym = longMarket.symbol
    shortSym = shortMarket.symbol
    const matchingPreset = curatedPresets.find(
      (pr) =>
        (normalizeSymKey(pr.longSym) === normalizeSymKey(longSym) && normalizeSymKey(pr.shortSym) === normalizeSymKey(shortSym)) ||
        (normalizeSymKey(pr.shortSym) === normalizeSymKey(longSym) && normalizeSymKey(pr.longSym) === normalizeSymKey(shortSym)),
    )
    if (matchingPreset) {
      pairId = matchingPreset.id
      inv = normalizeSymKey(matchingPreset.shortSym) === normalizeSymKey(longSym)
    }
  } else if (rawPair) {
    const preset = curatedPresets.find((pr) => pr.id === rawPair)
    if (!preset) return null
    pairId = preset.id
    longSym = inv ? preset.shortSym : preset.longSym
    shortSym = inv ? preset.longSym : preset.shortSym
  } else {
    return null
  }

  const parsedLev = boundedPositiveNumber(Array.isArray(query?.lev) ? query.lev[0] : query?.lev, 0, 100)
  const lev = parsedLev !== null ? Math.min(5, Math.max(1, Math.round(parsedLev))) : null

  const parsedAlloc = boundedPositiveNumber(Array.isArray(query?.alloc) ? query.alloc[0] : query?.alloc, 0, 10)
  const alloc = parsedAlloc !== null ? Math.min(1.0, Math.max(0.05, Number(parsedAlloc.toFixed(2)))) : null

  const rawStyle = String(Array.isArray(query?.style) ? query.style[0] : (query?.style ?? '')).trim().toLowerCase()
  const style = rawStyle === 'fok' || rawStyle === 'maker' ? rawStyle : null

  return { pairId, inv, longSym, shortSym, lev, alloc, style }
}
