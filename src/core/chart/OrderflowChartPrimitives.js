// Pure coordinate transforms, hit-testing, magnet snapping, and drawing storage for PhoenixOrderflowChart.

export const DRAWING_TOOL_GROUPS = [
  {
    id: 'cursor_group',
    label: 'Cursor',
    defaultTool: 'cursor',
    tools: [
      { id: 'cursor', label: 'Crosshair / Move' },
      { id: 'eraser', label: 'Eraser (Click to delete)' },
    ],
  },
  {
    id: 'lines_group',
    label: 'Trend Lines',
    defaultTool: 'trend',
    tools: [
      { id: 'trend', label: 'Trend Line' },
      { id: 'ray', label: 'Ray' },
      { id: 'info_line', label: 'Info Line (Δ$, Δ%, Bars)' },
      { id: 'extended', label: 'Extended Line' },
      { id: 'hline', label: 'Horizontal Line (S/R)' },
      { id: 'hray', label: 'Horizontal Ray' },
      { id: 'vline', label: 'Vertical Line' },
      { id: 'cross_line', label: 'Cross Line' },
      { id: 'channel', label: 'Parallel Channel' },
    ],
  },
  {
    id: 'fib_group',
    label: 'Fibonacci & Pitchfork',
    defaultTool: 'fib',
    tools: [
      { id: 'fib', label: 'Fib Retracement' },
      { id: 'fib_ext', label: 'Fib Extension' },
      { id: 'pitchfork', label: 'Pitchfork' },
    ],
  },
  {
    id: 'shapes_group',
    label: 'Shapes & Brush',
    defaultTool: 'rect',
    tools: [
      { id: 'rect', label: 'Rectangle (O/D Zone)' },
      { id: 'brush', label: 'Brush (Freehand)' },
      { id: 'highlighter', label: 'Highlighter' },
      { id: 'circle', label: 'Circle / Ellipse' },
      { id: 'triangle', label: 'Triangle' },
      { id: 'arrow', label: 'Arrow' },
    ],
  },
  {
    id: 'text_group',
    label: 'Annotations',
    defaultTool: 'text',
    tools: [
      { id: 'text', label: 'Text' },
      { id: 'callout', label: 'Callout (Arrow Note)' },
      { id: 'price_note', label: 'Price Label' },
    ],
  },
  {
    id: 'position_group',
    label: 'Position & Range',
    defaultTool: 'long_rr',
    tools: [
      { id: 'long_rr', label: 'Long Position (R:R)' },
      { id: 'short_rr', label: 'Short Position (R:R)' },
      { id: 'price_range', label: 'Price Range' },
      { id: 'date_range', label: 'Date Range' },
      { id: 'date_price_range', label: 'Date & Price Range' },
    ],
  },
  {
    id: 'measure_group',
    label: 'Ruler / Measure',
    defaultTool: 'measure',
    tools: [
      { id: 'measure', label: 'Measure (Δ$, Δ%, Bars)' },
    ],
  },
]

export const DRAWING_TOOLS = DRAWING_TOOL_GROUPS.flatMap((g) => g.tools)

export const DRAWING_COLORS = [
  '#38BDF8',
  '#2EE89C',
  '#FF3232',
  '#FACC15',
  '#A855F7',
  '#FB923C',
  '#F472B6',
  '#E2E8F0',
]

export const FIB_LEVELS = [
  { ratio: 0, color: '#94A3B8', label: '0.000' },
  { ratio: 0.236, color: '#38BDF8', label: '0.236' },
  { ratio: 0.382, color: '#34D399', label: '0.382' },
  { ratio: 0.5, color: '#FACC15', label: '0.500' },
  { ratio: 0.618, color: '#FB923C', label: '0.618' },
  { ratio: 0.786, color: '#F472B6', label: '0.786' },
  { ratio: 1, color: '#94A3B8', label: '1.000' },
  { ratio: 1.618, color: '#A855F7', label: '1.618' },
]

export const DEFAULT_INDICATOR_SPECS = []

export const INDICATOR_PALETTE = [
  '#38BDF8',
  '#F59E0B',
  '#A855F7',
  '#EC4899',
  '#2DD4BF',
  '#F97316',
  '#60A5FA',
  '#E2E8F0',
]

export function drawingsStorageKey(symbol) {
  return `tfx_chart_drawings_${String(symbol || 'SOL').toUpperCase()}_v1`
}

export function indicatorsStorageKey() {
  return 'tfx_chart_indicators_v3'
}

export function loadSavedDrawings(symbol) {
  try {
    const raw = localStorage.getItem(drawingsStorageKey(symbol))
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function saveDrawings(symbol, drawings) {
  try {
    localStorage.setItem(drawingsStorageKey(symbol), JSON.stringify(drawings.slice(-200)))
  } catch {
    // ignore storage quota errors
  }
}

export function loadSavedIndicators() {
  try {
    const raw = localStorage.getItem(indicatorsStorageKey())
    const parsed = raw ? JSON.parse(raw) : null
    if (Array.isArray(parsed)) {
      return parsed.filter(Boolean).map((s) => {
        if (s.kind === 'ema' && (s.id === 'ema_9' || s.period === 9)) {
          return { ...s, id: 'ema_8', period: 8 }
        }
        if (s.kind === 'vwap' && (!s.color || s.color.toUpperCase() === '#EAB308')) {
          return { ...s, color: '#C084FC' }
        }
        return s
      })
    }
  } catch {
    // fall back to empty defaults
  }
  return DEFAULT_INDICATOR_SPECS.map((s) => ({ ...s }))
}

export function saveIndicators(specs) {
  try {
    localStorage.setItem(indicatorsStorageKey(), JSON.stringify(specs.slice(0, 32)))
  } catch {
    // ignore
  }
}

export function formatChartPrice(px) {
  const n = Number(px) || 0
  if (n >= 1000) return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  if (n >= 10) return n.toFixed(2)
  if (n >= 0.1) return n.toFixed(4)
  return n.toFixed(5)
}

export function formatChartTime(tsMs, tf) {
  if (!Number.isFinite(tsMs) || tsMs <= 0) return ''
  const d = new Date(tsMs)
  if (tf === '1d' || tf === '1w') {
    return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`
  }
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

export function formatCompactUsd(val) {
  const abs = Math.abs(Number(val) || 0)
  if (abs >= 1_000_000) return `${(abs / 1_000_000).toFixed(2)}M`
  if (abs >= 1_000) return `${(abs / 1_000).toFixed(1)}k`
  return Math.round(abs).toString()
}

export function formatMboQty(units) {
  const n = Math.abs(Number(units) || 0)
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`
  if (n >= 10) return String(Math.round(n))
  if (n >= 1) return String(Number(n.toFixed(1)))
  return String(Number(n.toFixed(2)))
}

/** Map timestamp to fractional index on candles array (works even past right edge). */
export function tsToCandleIdx(candles, tsMs, stepMs) {
  if (!candles.length) return 0
  const firstT = candles[0].t
  const lastIdx = candles.length - 1
  const lastT = candles[lastIdx].t
  if (tsMs <= firstT) return (tsMs - firstT) / stepMs
  if (tsMs >= lastT) return lastIdx + (tsMs - lastT) / stepMs
  let lo = 0
  let hi = lastIdx
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (candles[mid].t <= tsMs) lo = mid
    else hi = mid - 1
  }
  const baseT = candles[lo].t
  const nextT = candles[Math.min(lastIdx, lo + 1)].t
  const span = nextT > baseT ? nextT - baseT : stepMs
  return lo + (tsMs - baseT) / span
}

/** Snap pointer price to nearest candle OHLC or active Session Wall when Magnet mode is active. */
export function snapMagnetPrice({ candle, rawPrice, yAxisHeight, minPx, maxPx, walls = [] }) {
  if (!Number.isFinite(rawPrice) || maxPx <= minPx || yAxisHeight <= 0) return rawPrice
  const pxPerPixel = (maxPx - minPx) / yAxisHeight
  const maxSnapDist = pxPerPixel * 16
  let best = rawPrice
  let bestDist = maxSnapDist

  if (candle) {
    for (const p of [candle.o, candle.h, candle.l, candle.c]) {
      const d = Math.abs(p - rawPrice)
      if (d < bestDist) {
        bestDist = d
        best = p
      }
    }
  }
  for (const w of walls) {
    const d = Math.abs(w.price - rawPrice)
    if (d < bestDist) {
      bestDist = d
      best = w.price
    }
  }
  return best
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1
  const dy = y2 - y1
  const len2 = dx * dx + dy * dy
  if (len2 <= 1e-6) return Math.hypot(px - x1, py - y1)
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2))
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))
}

/** Hit-test drawing objects in screen pixel coordinates; returns { id, handle?: 'p1'|'p2'|'tp'|'sl'|'body' } or null. */
export function hitTestDrawing(d, px, py, toX, toY, plotRight) {
  const thresh = 8
  if (d.type === 'hline') {
    const y = toY(d.p1.price)
    if (Math.abs(py - y) <= thresh) return { id: d.id, handle: 'body' }
    return null
  }
  if (d.type === 'vline') {
    const x = toX(d.p1.ts)
    if (Math.abs(px - x) <= thresh) return { id: d.id, handle: 'body' }
    return null
  }
  if (d.type === 'cross_line') {
    const x = toX(d.p1.ts)
    const y = toY(d.p1.price)
    if (Math.abs(px - x) <= thresh || Math.abs(py - y) <= thresh) return { id: d.id, handle: 'body' }
    return null
  }
  if (d.type === 'hray') {
    const x1 = toX(d.p1.ts)
    const y1 = toY(d.p1.price)
    if (Math.hypot(px - x1, py - y1) <= 9) return { id: d.id, handle: 'p1' }
    if (px >= x1 - 4 && Math.abs(py - y1) <= thresh) return { id: d.id, handle: 'body' }
    return null
  }
  if (d.type === 'text' || d.type === 'price_note') {
    const x1 = toX(d.p1.ts)
    const y1 = toY(d.p1.price)
    if (px >= x1 - 8 && px <= x1 + 140 && Math.abs(py - y1) <= 14) return { id: d.id, handle: 'body' }
    return null
  }
  if ((d.type === 'brush' || d.type === 'highlighter') && Array.isArray(d.points) && d.points.length > 1) {
    const t = d.type === 'highlighter' ? 14 : 9
    for (let i = 1; i < d.points.length; i += 1) {
      const a = d.points[i - 1]
      const b = d.points[i]
      if (distToSegment(px, py, toX(a.ts), toY(a.price), toX(b.ts), toY(b.price)) <= t) {
        return { id: d.id, handle: 'body' }
      }
    }
    return null
  }

  const x1 = toX(d.p1.ts)
  const y1 = toY(d.p1.price)
  const p2 = d.p2 || d.p1
  const x2 = toX(p2.ts)
  const y2 = toY(p2.price)

  if (Math.hypot(px - x1, py - y1) <= 9) return { id: d.id, handle: 'p1' }
  if (d.type !== 'long_rr' && d.type !== 'short_rr' && Math.hypot(px - x2, py - y2) <= 9) {
    return { id: d.id, handle: 'p2' }
  }

  if (d.type === 'trend' || d.type === 'info_line' || d.type === 'arrow' || d.type === 'callout') {
    if (distToSegment(px, py, x1, y1, x2, y2) <= thresh) return { id: d.id, handle: 'body' }
    if (d.type === 'callout' && px >= x2 - 10 && px <= x2 + 130 && Math.abs(py - y2) <= 16) {
      return { id: d.id, handle: 'body' }
    }
  } else if (d.type === 'ray') {
    const dx = x2 - x1
    const dy = y2 - y1
    const scale = Math.abs(dx) > 1e-3 ? Math.max(1, ((dx > 0 ? plotRight : 0) - x1) / dx) : 1
    if (distToSegment(px, py, x1, y1, x1 + dx * scale, y1 + dy * scale) <= thresh) {
      return { id: d.id, handle: 'body' }
    }
  } else if (d.type === 'extended') {
    const dx = x2 - x1
    const dy = y2 - y1
    if (Math.hypot(dx, dy) > 1e-3) {
      const tL = Math.abs(dx) > 1e-3 ? (0 - x1) / dx : -10
      const tR = Math.abs(dx) > 1e-3 ? (plotRight - x1) / dx : 10
      if (distToSegment(px, py, x1 + dx * tL, y1 + dy * tL, x1 + dx * tR, y1 + dy * tR) <= thresh) {
        return { id: d.id, handle: 'body' }
      }
    }
  } else if (
    d.type === 'rect' ||
    d.type === 'fib' ||
    d.type === 'fib_ext' ||
    d.type === 'pitchfork' ||
    d.type === 'channel' ||
    d.type === 'circle' ||
    d.type === 'triangle' ||
    d.type === 'price_range' ||
    d.type === 'date_range' ||
    d.type === 'date_price_range' ||
    d.type === 'measure'
  ) {
    const left = Math.min(x1, x2)
    const right = Math.max(x1, x2)
    const top = Math.min(y1, y2)
    const bot = Math.max(y1, y2)
    if (px >= left - 6 && px <= right + 6 && py >= top - 6 && py <= bot + 6) {
      return { id: d.id, handle: 'body' }
    }
  } else if (d.type === 'long_rr' || d.type === 'short_rr') {
    const left = Math.min(x1, x2)
    const right = Math.max(x1, x2)
    const yTp = toY(d.tpPrice)
    const ySl = toY(d.slPrice)
    const midX = (left + right) * 0.5
    if (Math.abs(px - midX) <= Math.max(24, (right - left) * 0.5) && Math.abs(py - yTp) <= 9) {
      return { id: d.id, handle: 'tp' }
    }
    if (Math.abs(px - midX) <= Math.max(24, (right - left) * 0.5) && Math.abs(py - ySl) <= 9) {
      return { id: d.id, handle: 'sl' }
    }
    if (Math.hypot(px - x2, py - y1) <= 10) return { id: d.id, handle: 'p2' }
    const top = Math.min(y1, yTp, ySl)
    const bot = Math.max(y1, yTp, ySl)
    if (px >= left - 4 && px <= right + 4 && py >= top - 4 && py <= bot + 4) {
      return { id: d.id, handle: 'body' }
    }
  }
  return null
}
