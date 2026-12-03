import {
  FIB_LEVELS,
  formatChartPrice,
  formatChartTime,
  formatCompactUsd,
  tsToCandleIdx,
} from './OrderflowChartPrimitives.js'

export const AXIS_RIGHT_W = 64
export const DOM_TOTAL_W = 180
export const AXIS_BOTTOM_H = 24
export const PAD_TOP = 26

export function createViewMapper({ width, height, candles, viewStart, viewCount, minPx, maxPx, showDom = false }) {
  const rightReserve = showDom ? DOM_TOTAL_W : AXIS_RIGHT_W
  const plotW = Math.max(200, width - rightReserve)
  const plotH = Math.max(80, height - PAD_TOP - AXIS_BOTTOM_H)
  const plotLeft = 0
  const plotTop = PAD_TOP
  const plotRight = plotLeft + plotW
  const plotBottom = plotTop + plotH
  const safeSpan = Math.max(1e-9, maxPx - minPx)
  const stepMs =
    candles.length >= 2
      ? Math.max(1000, candles[candles.length - 1].t - candles[candles.length - 2].t)
      : 300_000

  const domLayout = showDom
    ? {
        barsLeft: plotRight,
        barsW: 116,
        priceAxisX: plotRight + 116,
        priceAxisW: 64,
      }
    : null

  const priceTagX = showDom ? plotRight + 116 : plotRight
  const priceTagW = showDom ? 64 : AXIS_RIGHT_W

  const idxToX = (idx) => plotLeft + ((idx - viewStart + 0.5) / Math.max(1, viewCount)) * plotW
  const xToIdx = (x) => viewStart + ((x - plotLeft) / plotW) * viewCount - 0.5
  const tsToX = (ts) => idxToX(tsToCandleIdx(candles, ts, stepMs))
  const xToTs = (x) => {
    if (!candles.length) return Date.now()
    const idx = xToIdx(x)
    const firstT = candles[0].t
    const lastIdx = candles.length - 1
    const lastT = candles[lastIdx].t
    if (idx <= 0) return firstT + idx * stepMs
    if (idx >= lastIdx) return lastT + (idx - lastIdx) * stepMs
    const lo = Math.floor(idx)
    const frac = idx - lo
    const nextT = Math.min(lastIdx, lo + 1)
    return candles[lo].t + frac * (candles[nextT].t - candles[lo].t)
  }
  const priceToY = (px) => plotBottom - ((px - minPx) / safeSpan) * plotH
  const yToPrice = (y) => minPx + ((plotBottom - y) / plotH) * safeSpan

  return {
    width,
    height,
    plotW,
    plotH,
    plotLeft,
    plotTop,
    plotRight,
    plotBottom,
    rightReserve,
    showDom,
    domLayout,
    priceTagX,
    priceTagW,
    stepMs,
    minPx,
    maxPx,
    idxToX,
    xToIdx,
    tsToX,
    xToTs,
    priceToY,
    yToPrice,
  }
}

function drawSierraMboDom(ctx, mapper, state) {
  const { width, height, plotH, plotTop, plotRight, plotBottom, minPx, maxPx, priceToY, domLayout } = mapper
  const { mboAsks = [], mboBids = [], liveMid = 0 } = state
  if (!domLayout) return

  const { barsLeft, barsW, priceAxisX, priceAxisW } = domLayout

  // Exact Liquidity Map deep canvas background
  ctx.fillStyle = '#0B0D12'
  ctx.fillRect(plotRight, 0, width - plotRight, height)

  // Clean header strip [0, plotTop]
  ctx.fillStyle = '#0E121B'
  ctx.fillRect(plotRight, 0, width - plotRight, plotTop)
  ctx.font = 'bold 9px ui-monospace, monospace'
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.fillStyle = '#94A3B8'
  ctx.fillText('DOM', barsLeft + barsW * 0.5, plotTop * 0.5)
  ctx.fillText('Price', priceAxisX + priceAxisW * 0.5, plotTop * 0.5)

  // Horizontal header border
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(plotRight, plotTop + 0.5)
  ctx.lineTo(width, plotTop + 0.5)
  ctx.stroke()

  // Clip DOM body strictly to [plotTop, plotBottom]
  ctx.save()
  ctx.beginPath()
  ctx.rect(barsLeft, plotTop, barsW, plotBottom - plotTop)
  ctx.clip()

  // Horizontal Liquidity-Map Engine: contiguous 5px bins + same-side 3-tap kernel + p98 norm
  const binH = 5
  const nBins = Math.max(24, Math.floor((plotH - 4) / binH))
  const rawAsk = new Float64Array(nBins)
  const rawBid = new Float64Array(nBins)

  const bestAskPx = mboAsks[0]?.price || 0
  const bestBidPx = mboBids[0]?.price || 0
  const bookMid = bestAskPx > 0 && bestBidPx > 0 ? (bestAskPx + bestBidPx) * 0.5 : (bestAskPx || bestBidPx || 0)
  const midPx = liveMid > 0 ? liveMid : (bookMid > 0 ? bookMid : (minPx + maxPx) * 0.5)
  const yMid = priceToY(midPx)
  const midBin = Math.max(0, Math.min(nBins - 1, Math.floor((yMid - (plotTop + 2)) / binH)))

  for (const r of mboAsks) {
    if (!r || !Number.isFinite(r.price) || r.price < minPx || r.price > maxPx || !(r.total_usd > 0)) continue
    const idx = Math.floor((priceToY(r.price) - (plotTop + 2)) / binH)
    if (idx < 0 || idx >= nBins) continue
    if (r.price >= midPx) rawAsk[Math.min(idx, midBin)] += r.total_usd
    else rawBid[Math.max(idx, midBin)] += r.total_usd
  }
  for (const r of mboBids) {
    if (!r || !Number.isFinite(r.price) || r.price < minPx || r.price > maxPx || !(r.total_usd > 0)) continue
    const idx = Math.floor((priceToY(r.price) - (plotTop + 2)) / binH)
    if (idx < 0 || idx >= nBins) continue
    if (r.price <= midPx) rawBid[Math.max(idx, midBin)] += r.total_usd
    else rawAsk[Math.min(idx, midBin)] += r.total_usd
  }

  // Same-side 3-tap micro-smoothing (fills discrete CLOB tick gaps cleanly without crossing Mid)
  const askBins = new Float64Array(nBins)
  const bidBins = new Float64Array(nBins)
  for (let i = 0; i <= midBin; i += 1) {
    const prev = i > 0 ? rawAsk[i - 1] : rawAsk[i]
    const next = i < midBin ? rawAsk[i + 1] : rawAsk[i]
    askBins[i] = prev * 0.22 + rawAsk[i] * 0.56 + next * 0.22
  }
  for (let i = midBin; i < nBins; i += 1) {
    const prev = i > midBin ? rawBid[i - 1] : rawBid[i]
    const next = i + 1 < nBins ? rawBid[i + 1] : rawBid[i]
    bidBins[i] = prev * 0.22 + rawBid[i] * 0.56 + next * 0.22
  }

  // Percentile-98 normalization (robust against distant outlier walls, identical to LiquidityHeatmap.vue)
  const nonZero = []
  for (let i = 0; i < nBins; i += 1) {
    if (askBins[i] > 0) nonZero.push(askBins[i])
    if (bidBins[i] > 0) nonZero.push(bidBins[i])
  }
  nonZero.sort((a, b) => a - b)
  const p98 = nonZero.length ? nonZero[Math.floor(nonZero.length * 0.98)] : 1
  const denom = Math.max(1, p98 * 1.1)
  const maxBarW = barsW * 0.88
  const barH = Math.max(2, binH - 0.8)

  // 1. Solid Horizontal Bars ONLY (#ff3232 Asks above Mid | #2ee89c Bids below Mid)
  for (let i = 0; i <= midBin; i += 1) {
    const v = askBins[i]
    if (v <= 0) continue
    const bw = Math.max(2, Math.min(1, v / denom) * maxBarW)
    const yTop = plotTop + 2 + i * binH
    ctx.fillStyle = '#ff3232'
    ctx.fillRect(priceAxisX - 2 - bw, yTop, bw, barH)
  }
  for (let i = midBin; i < nBins; i += 1) {
    const v = bidBins[i]
    if (v <= 0) continue
    const bw = Math.max(2, Math.min(1, v / denom) * maxBarW)
    const yTop = plotTop + 2 + i * binH
    ctx.fillStyle = '#2ee89c'
    ctx.fillRect(priceAxisX - 2 - bw, yTop, bw, barH)
  }

  // 2. Central Dashed Mid Separator across DOM lane
  if (mboAsks.length === 0 && mboBids.length === 0) {
    ctx.font = '10px ui-monospace, monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = 'rgba(148, 163, 184, 0.55)'
    ctx.fillText('Syncing L2…', barsLeft + barsW * 0.5, plotTop + plotH * 0.5)
  }

  if (yMid >= plotTop && yMid <= plotBottom) {
    ctx.save()
    ctx.setLineDash([4, 4])
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(barsLeft, Math.floor(yMid) + 0.5)
    ctx.lineTo(priceAxisX, Math.floor(yMid) + 0.5)
    ctx.stroke()
    ctx.restore()
  }

  ctx.restore()

  // Crisp Vertical Column Separators
  ctx.lineWidth = 1
  ctx.strokeStyle = 'rgba(255,255,255,0.14)'
  ctx.beginPath()
  ctx.moveTo(plotRight + 0.5, 0)
  ctx.lineTo(plotRight + 0.5, height)
  ctx.moveTo(priceAxisX + 0.5, 0)
  ctx.lineTo(priceAxisX + 0.5, plotBottom)
  ctx.stroke()
}

export function drawLayer0(ctx, mapper, state) {
  const { width, height, plotW, plotH, plotTop, plotRight, plotBottom, priceTagX, showDom, minPx, maxPx, idxToX, priceToY } = mapper
  const { candles, viewStart, viewCount, timeframe, liveMid = 0, showHvnWalls, volumeProfile } = state

  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = '#07090D'
  ctx.fillRect(0, 0, width, height)

  // Draw Horizontal Liquidity-Map DOM before price axis labels
  if (showDom) {
    drawSierraMboDom(ctx, mapper, state)
  }

  // Horizontal price grid + Collision-Free Y-axis labels
  const yMidGuard = liveMid > 0 && liveMid >= minPx && liveMid <= maxPx ? priceToY(liveMid) : -999
  const gridSteps = 7
  ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace'
  ctx.textBaseline = 'middle'
  for (let i = 0; i <= gridSteps; i += 1) {
    const frac = i / gridSteps
    const px = minPx + frac * (maxPx - minPx)
    const y = Math.floor(priceToY(px)) + 0.5
    ctx.strokeStyle = 'rgba(255,255,255,0.032)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(plotRight, y)
    ctx.stroke()

    if (Math.abs(y - yMidGuard) >= 18) {
      ctx.fillStyle = '#A1A1AA'
      ctx.textAlign = 'left'
      ctx.fillText(formatChartPrice(px), priceTagX + 6, y)
    }
  }

  // Vertical time grid + X-axis labels
  const startIdx = Math.max(0, Math.floor(viewStart))
  const endIdx = Math.min(candles.length - 1, Math.ceil(viewStart + viewCount))
  const labelStride = Math.max(1, Math.floor(viewCount / 7))
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  for (let i = startIdx; i <= endIdx; i += labelStride) {
    const x = Math.floor(idxToX(i)) + 0.5
    if (x < 28 || x > plotRight - 28) continue
    ctx.strokeStyle = 'rgba(255,255,255,0.024)'
    ctx.beginPath()
    ctx.moveTo(x, plotTop)
    ctx.lineTo(x, plotBottom)
    ctx.stroke()

    ctx.fillStyle = '#71717A'
    ctx.fillText(formatChartTime(candles[i].t, timeframe), x, plotBottom + 6)
  }

  // HVN Structural Liquidity Walls (Last 200 Candles -> Up to 10 Distinct Walls)
  if (showHvnWalls && volumeProfile?.bins?.length) {
    const zones = Array.isArray(volumeProfile.hvn_zones) ? volumeProfile.hvn_zones : []
    const usedTagYs = []

    for (const z of zones.slice(0, 10)) {
      if (z.price_high < minPx || z.price_low > maxPx) continue
      const yTop = Math.max(plotTop, priceToY(z.price_high))
      const yBot = Math.min(plotBottom, priceToY(z.price_low))
      const yMid = priceToY(z.price_mid)
      const bandH = Math.max(7, yBot - yTop)
      const wallAlpha = 0.08 + Math.min(1, z.prominence || 0.5) * 0.14

      if (z.is_poc) {
        ctx.fillStyle = 'rgba(234, 179, 8, 0.16)'
        ctx.fillRect(0, yTop, plotRight, bandH)
        ctx.save()
        ctx.setLineDash([5, 3])
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.68)'
        ctx.lineWidth = 1.25
        ctx.beginPath()
        ctx.moveTo(0, Math.floor(yMid) + 0.5)
        ctx.lineTo(plotRight, Math.floor(yMid) + 0.5)
        ctx.stroke()
        ctx.restore()
      } else {
        const bullNode = z.delta_pct >= 0
        ctx.fillStyle = bullNode ? `rgba(16, 185, 129, ${wallAlpha.toFixed(3)})` : `rgba(244, 63, 94, ${wallAlpha.toFixed(3)})`
        ctx.fillRect(0, yTop, plotRight, bandH)
        ctx.strokeStyle = bullNode ? 'rgba(52, 211, 153, 0.34)' : 'rgba(251, 113, 133, 0.34)'
        ctx.lineWidth = 0.9
        ctx.beginPath()
        ctx.moveTo(0, Math.floor(yTop) + 0.5)
        ctx.lineTo(plotRight, Math.floor(yTop) + 0.5)
        ctx.moveTo(0, Math.floor(yBot) + 0.5)
        ctx.lineTo(plotRight, Math.floor(yBot) + 0.5)
        ctx.stroke()
      }

      if (yMid >= plotTop + 12 && yMid <= plotBottom - 12 && !usedTagYs.some((py) => Math.abs(py - yMid) < 28)) {
        usedTagYs.push(yMid)
        const tag = z.is_poc ? `POC $${formatChartPrice(z.price_mid)}` : `HVN $${formatChartPrice(z.price_mid)}`
        ctx.font = 'bold 9px ui-monospace, monospace'
        const tw = ctx.measureText(tag).width + 8
        const lx = Math.max(8, plotRight - tw - 6)
        ctx.fillStyle = 'rgba(7, 9, 13, 0.82)'
        ctx.fillRect(lx, yMid - 7.5, tw, 15)
        ctx.fillStyle = z.is_poc ? '#FDE047' : z.delta_pct >= 0 ? '#6EE7B7' : '#FDA4AF'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(tag, lx + 4, yMid)
      }
    }

    // Subtle right-anchored Volume Profile histogram
    const maxBarW = Math.min(48, plotW * 0.075)
    const binH = Math.max(2, plotH / volumeProfile.bins.length - 0.8)
    for (const bin of volumeProfile.bins) {
      if (bin.price < minPx || bin.price > maxPx || bin.pct_of_max <= 0) continue
      const y = priceToY(bin.price) - binH * 0.5
      const totalW = (bin.pct_of_max / 100) * maxBarW
      ctx.fillStyle = bin.is_hvn ? 'rgba(56, 189, 248, 0.18)' : 'rgba(148, 163, 184, 0.08)'
      ctx.fillRect(plotRight - totalW, y, totalW, binH)
    }
  }

  // Axis separator borders
  ctx.strokeStyle = 'rgba(255,255,255,0.1)'
  ctx.lineWidth = 1
  ctx.beginPath()
  if (!showDom) {
    ctx.moveTo(plotRight + 0.5, 0)
    ctx.lineTo(plotRight + 0.5, height)
  }
  ctx.moveTo(0, plotBottom + 0.5)
  ctx.lineTo(width, plotBottom + 0.5)
  ctx.stroke()
}

export function drawLayer1(ctx, mapper, state) {
  const { width, height, plotW, plotTop, plotRight, plotBottom, minPx, maxPx, idxToX, priceToY } = mapper
  const { candles, viewStart, viewCount, overlays, showHeavyAbsorption, bigTrades, absorptions } = state

  ctx.clearRect(0, 0, width, height)
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, plotTop, plotRight, plotBottom - plotTop)
  ctx.clip()

  const startIdx = Math.max(0, Math.floor(viewStart) - 1)
  const endIdx = Math.min(candles.length - 1, Math.ceil(viewStart + viewCount) + 1)
  const barPitch = plotW / Math.max(1, viewCount)
  const candleW = Math.max(3, Math.min(20, barPitch * 0.64))

  // 1. Crisp Candlesticks
  for (let i = startIdx; i <= endIdx; i += 1) {
    const c = candles[i]
    const cx = idxToX(i)
    const wickX = Math.floor(cx) + 0.5
    const yOpen = priceToY(c.o)
    const yClose = priceToY(c.c)
    const yHigh = priceToY(c.h)
    const yLow = priceToY(c.l)
    const bull = c.c >= c.o
    const col = bull ? '#0ECB81' : '#F6465D'

    ctx.strokeStyle = col
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(wickX, yHigh)
    ctx.lineTo(wickX, yLow)
    ctx.stroke()

    const top = Math.min(yOpen, yClose)
    const bodyH = Math.max(1.5, Math.abs(yClose - yOpen))
    ctx.fillStyle = col
    ctx.fillRect(cx - candleW * 0.5, top, candleW, bodyH)
  }

  // 2. Unlimited Rust Overlays
  const drawSeriesLine = (arr, stroke, lineWidth = 1.35, dashed = false) => {
    if (!Array.isArray(arr)) return
    ctx.save()
    ctx.strokeStyle = stroke
    ctx.lineWidth = lineWidth
    if (dashed) ctx.setLineDash([4, 3])
    ctx.beginPath()
    let started = false
    for (let i = startIdx; i <= endIdx; i += 1) {
      const val = arr[i]
      if (val === null || val === undefined || !Number.isFinite(val)) {
        started = false
        continue
      }
      const x = idxToX(i)
      const y = priceToY(val)
      if (!started) {
        ctx.moveTo(x, y)
        started = true
      } else {
        ctx.lineTo(x, y)
      }
    }
    ctx.stroke()
    ctx.restore()
  }

  for (const ov of overlays || []) {
    const strokeCol = ov.color || (ov.kind === 'vwap' ? '#C084FC' : '#38BDF8')
    if (ov.upper && ov.lower) {
      drawSeriesLine(ov.upper, `${strokeCol}68`, 1, true)
      drawSeriesLine(ov.lower, `${strokeCol}68`, 1, true)
    }
    if (ov.upper2 && ov.lower2) {
      drawSeriesLine(ov.upper2, `${strokeCol}35`, 1, true)
      drawSeriesLine(ov.lower2, `${strokeCol}35`, 1, true)
    }
    drawSeriesLine(ov.values, strokeCol, ov.kind === 'vwap' ? 1.65 : 1.25, false)
  }

  // 3. Heavy Absorption = PURE BUBBLES ONLY (Zero rays, zero diamonds, zero text boxes)
  if (showHeavyAbsorption) {
    const absPoints = []
    if (Array.isArray(absorptions) && absorptions.length) {
      for (const ab of absorptions) {
        if (ab.candle_idx < startIdx || ab.candle_idx > endIdx) continue
        if (ab.price < minPx || ab.price > maxPx) continue
        const x = idxToX(ab.candle_idx)
        const y = priceToY(ab.price)
        const r = Math.max(5.5, Math.min(18, 4.5 + Math.log10(Math.max(1000, ab.aggressive_usd) / 1000) * 3.6 + (ab.strength || 0.5) * 2.5))
        absPoints.push({ x, y })

        ctx.beginPath()
        ctx.arc(x, y, r, 0, Math.PI * 2)
        ctx.fillStyle = ab.is_buy_absorption ? 'rgba(16, 185, 129, 0.28)' : 'rgba(244, 63, 94, 0.28)'
        ctx.fill()
        ctx.lineWidth = 1.5
        ctx.strokeStyle = ab.is_buy_absorption ? 'rgba(52, 211, 153, 0.92)' : 'rgba(251, 113, 133, 0.92)'
        ctx.stroke()
      }
    }

    if (Array.isArray(bigTrades) && bigTrades.length) {
      const pxBucketStep = Math.max(1e-6, (maxPx - minPx) * 0.018)
      const clusters = new Map()
      for (const bt of bigTrades) {
        if (bt.candle_idx < startIdx || bt.candle_idx > endIdx) continue
        if (bt.price < minPx || bt.price > maxPx) continue
        const pBin = Math.round(bt.price / pxBucketStep)
        const key = `${bt.candle_idx}_${pBin}_${bt.is_buy ? 'B' : 'S'}`
        const cur = clusters.get(key)
        if (!cur) {
          clusters.set(key, {
            candle_idx: bt.candle_idx,
            price: bt.price,
            notional_usd: bt.notional_usd,
            is_buy: bt.is_buy,
          })
        } else {
          const nextUsd = cur.notional_usd + bt.notional_usd
          cur.price = (cur.price * cur.notional_usd + bt.price * bt.notional_usd) / nextUsd
          cur.notional_usd = nextUsd
        }
      }

      for (const bt of clusters.values()) {
        const x = idxToX(bt.candle_idx)
        const y = priceToY(bt.price)
        if (absPoints.some((p) => Math.hypot(p.x - x, p.y - y) < 8)) continue
        const r = Math.max(5, Math.min(16, 4.2 + Math.log10(Math.max(1000, bt.notional_usd) / 1000) * 3.5))

        ctx.beginPath()
        ctx.arc(x, y, r, 0, Math.PI * 2)
        ctx.fillStyle = bt.is_buy ? 'rgba(16, 185, 129, 0.22)' : 'rgba(244, 63, 94, 0.22)'
        ctx.fill()
        ctx.lineWidth = 1.35
        ctx.strokeStyle = bt.is_buy ? 'rgba(52, 211, 153, 0.88)' : 'rgba(251, 113, 133, 0.88)'
        ctx.stroke()
      }
    }
  }

  ctx.restore()
}

function drawPriceTag(ctx, xPos, tagW, y, label, bg, fg) {
  ctx.font = 'bold 9.5px ui-monospace, monospace'
  ctx.fillStyle = bg
  ctx.fillRect(xPos + 2, y - 8.5, tagW - 4, 17)
  ctx.fillStyle = fg
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, xPos + 5, y)
}

function drawSplitOrderPill(ctx, { x, y, leftText, rightText, accentColor, bgColor = 'rgba(11,15,23,0.94)', textColor = '#F8FAFC', rightColor = '#CBD5E1', plotRight }) {
  ctx.font = 'bold 10px ui-monospace, monospace'
  const h = 19
  const padX = 7
  const leftW = ctx.measureText(leftText).width + padX * 2
  const hasRight = Boolean(rightText)
  const rightW = hasRight ? ctx.measureText(rightText).width + padX * 2 : 0
  const closeW = 20
  const totalW = leftW + rightW + closeW
  const bx = Math.max(8, Math.min(plotRight - totalW - 8, x))
  const by = y - h * 0.5

  ctx.save()
  ctx.fillStyle = bgColor
  ctx.beginPath()
  ctx.roundRect(bx, by, totalW, h, 4)
  ctx.fill()
  ctx.strokeStyle = accentColor
  ctx.lineWidth = 1
  ctx.stroke()

  ctx.fillStyle = textColor
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(leftText, bx + padX, y + 0.5)

  let divX = bx + leftW
  if (hasRight) {
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'
    ctx.beginPath()
    ctx.moveTo(divX + 0.5, by + 3)
    ctx.lineTo(divX + 0.5, by + h - 3)
    ctx.stroke()
    ctx.fillStyle = rightColor
    ctx.fillText(rightText, divX + padX, y + 0.5)
    divX += rightW
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.16)'
  ctx.beginPath()
  ctx.moveTo(divX + 0.5, by + 3)
  ctx.lineTo(divX + 0.5, by + h - 3)
  ctx.stroke()
  ctx.fillStyle = '#CBD5E1'
  ctx.textAlign = 'center'
  ctx.fillText('✕', divX + closeW * 0.5, y + 0.5)
  ctx.restore()

  return {
    pillRect: { x: bx, y: by - 2, w: divX - bx, h: h + 4 },
    closeRect: { x: divX - 1, y: by - 2, w: closeW + 3, h: h + 4 },
  }
}

export function drawLayer2(ctx, mapper, state) {
  const { width, height, plotTop, plotRight, plotBottom, priceTagX, priceTagW, showDom, domLayout, minPx, maxPx, idxToX, tsToX, priceToY } = mapper
  const {
    candles,
    liveMid,
    orderPlan,
    equityUsd = 0,
    domLimitPrice = null,
    openPositions = [],
    openOrders = [],
    showDraftPreview = true,
    draggingLiveOrder = null,
    drawings,
    draftDrawing,
    selectedDrawingId,
    hideDrawings = false,
    crosshair,
    magnetPoint,
  } = state

  const hitboxes = []
  const rightAxisTags = []

  ctx.clearRect(0, 0, width, height)
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, plotTop, plotRight, plotBottom - plotTop)
  ctx.clip()

  const applyLineStyle = (style) => {
    if (style === 'dashed') ctx.setLineDash([6, 4])
    else if (style === 'dotted') ctx.setLineDash([2, 3])
    else ctx.setLineDash([])
  }

  const drawHLine = (px, color, dashed = true, lineWidth = 1.15) => {
    if (!Number.isFinite(px) || px < minPx || px > maxPx) return null
    const y = Math.floor(priceToY(px)) + 0.5
    ctx.save()
    ctx.strokeStyle = color
    ctx.lineWidth = lineWidth
    if (dashed) ctx.setLineDash([5, 4])
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(plotRight, y)
    ctx.stroke()
    ctx.restore()
    return y
  }

  // 1. User Vector Drawings (Complete TradingView Suite)
  const allDrawings = hideDrawings ? [] : draftDrawing ? [...(drawings || []), draftDrawing] : (drawings || [])
  for (const d of allDrawings) {
    const isSel = d.id === selectedDrawingId
    const baseColor = d.color || '#38BDF8'
    const strokeCol = isSel ? '#93C5FD' : baseColor
    const lw = Math.max(1, Number(d.lineWidth) || 1.5)
    const x1 = tsToX(d.p1.ts)
    const y1 = priceToY(d.p1.price)
    const p2 = d.p2 || d.p1
    const x2 = tsToX(p2.ts)
    const y2 = priceToY(p2.price)

    ctx.save()
    applyLineStyle(d.lineStyle)

    if (d.type === 'hline') {
      const y = drawHLine(d.p1.price, isSel ? '#60A5FA' : (d.color || '#94A3B8'), d.lineStyle === 'dashed', lw)
      if (y !== null) {
        const text = `S/R $${formatChartPrice(d.p1.price)}`
        ctx.font = 'bold 9.5px ui-monospace, monospace'
        const tw = ctx.measureText(text).width + 10
        ctx.fillStyle = '#1E293B'
        ctx.fillRect(8, y - 9, tw, 18)
        ctx.fillStyle = '#F8FAFC'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(text, 13, y)
      }
      ctx.restore()
      continue
    }

    if (d.type === 'hray') {
      ctx.strokeStyle = strokeCol
      ctx.lineWidth = isSel ? lw + 0.5 : lw
      ctx.beginPath()
      ctx.moveTo(x1, y1)
      ctx.lineTo(plotRight, y1)
      ctx.stroke()
      ctx.font = 'bold 9.5px ui-monospace, monospace'
      ctx.fillStyle = '#1E293B'
      const lbl = `$${formatChartPrice(d.p1.price)}`
      ctx.fillRect(x1 + 6, y1 - 18, ctx.measureText(lbl).width + 8, 15)
      ctx.fillStyle = '#F8FAFC'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(lbl, x1 + 10, y1 - 10)
    } else if (d.type === 'vline') {
      ctx.strokeStyle = strokeCol
      ctx.lineWidth = isSel ? lw + 0.5 : lw
      ctx.beginPath()
      ctx.moveTo(Math.floor(x1) + 0.5, plotTop)
      ctx.lineTo(Math.floor(x1) + 0.5, plotBottom)
      ctx.stroke()
    } else if (d.type === 'cross_line') {
      ctx.strokeStyle = strokeCol
      ctx.lineWidth = isSel ? lw + 0.5 : lw
      ctx.beginPath()
      ctx.moveTo(Math.floor(x1) + 0.5, plotTop)
      ctx.lineTo(Math.floor(x1) + 0.5, plotBottom)
      ctx.moveTo(0, Math.floor(y1) + 0.5)
      ctx.lineTo(plotRight, Math.floor(y1) + 0.5)
      ctx.stroke()
    } else if (d.type === 'trend' || d.type === 'ray' || d.type === 'extended' || d.type === 'info_line' || d.type === 'arrow') {
      ctx.strokeStyle = strokeCol
      ctx.lineWidth = isSel ? lw + 0.5 : lw
      ctx.beginPath()
      if (d.type === 'ray') {
        const dx = x2 - x1
        const dy = y2 - y1
        const scale = Math.abs(dx) > 1e-3 ? Math.max(1, ((dx > 0 ? plotRight : 0) - x1) / dx) : 1
        ctx.moveTo(x1, y1)
        ctx.lineTo(x1 + dx * scale, y1 + dy * scale)
      } else if (d.type === 'extended') {
        const dx = x2 - x1
        const dy = y2 - y1
        if (Math.abs(dx) > 1e-3) {
          const tL = (0 - x1) / dx
          const tR = (plotRight - x1) / dx
          ctx.moveTo(x1 + dx * tL, y1 + dy * tL)
          ctx.lineTo(x1 + dx * tR, y1 + dy * tR)
        } else {
          ctx.moveTo(x1, plotTop)
          ctx.lineTo(x1, plotBottom)
        }
      } else {
        ctx.moveTo(x1, y1)
        ctx.lineTo(x2, y2)
      }
      ctx.stroke()

      if (d.type === 'arrow') {
        const ang = Math.atan2(y2 - y1, x2 - x1)
        const hl = 10
        ctx.setLineDash([])
        ctx.fillStyle = strokeCol
        ctx.beginPath()
        ctx.moveTo(x2, y2)
        ctx.lineTo(x2 - hl * Math.cos(ang - Math.PI / 6), y2 - hl * Math.sin(ang - Math.PI / 6))
        ctx.lineTo(x2 - hl * Math.cos(ang + Math.PI / 6), y2 - hl * Math.sin(ang + Math.PI / 6))
        ctx.closePath()
        ctx.fill()
      }

      if (d.type === 'info_line') {
        const dp = p2.price - d.p1.price
        const pct = d.p1.price > 0 ? (dp / d.p1.price) * 100 : 0
        const bars = Math.max(0, Math.round(Math.abs(p2.ts - d.p1.ts) / Math.max(1, mapper.stepMs)))
        const angDeg = Math.round((-Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI)
        const txt = `${dp >= 0 ? '+' : '-'}$${formatChartPrice(Math.abs(dp))} (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%) · ${bars}b · ${angDeg}°`
        ctx.setLineDash([])
        ctx.font = 'bold 9.5px ui-monospace, monospace'
        const tw = ctx.measureText(txt).width + 12
        const mx = (x1 + x2) * 0.5 - tw * 0.5
        const my = (y1 + y2) * 0.5 - 20
        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)'
        ctx.fillRect(mx, my, tw, 18)
        ctx.strokeStyle = strokeCol
        ctx.lineWidth = 1
        ctx.strokeRect(mx, my, tw, 18)
        ctx.fillStyle = '#F8FAFC'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(txt, mx + 6, my + 9)
      }
    } else if (d.type === 'channel') {
      const offsetY = Math.max(24, Math.abs(y2 - y1) * 0.45)
      ctx.fillStyle = 'rgba(56, 189, 248, 0.09)'
      ctx.beginPath()
      ctx.moveTo(x1, y1 - offsetY)
      ctx.lineTo(x2, y2 - offsetY)
      ctx.lineTo(x2, y2 + offsetY)
      ctx.lineTo(x1, y1 + offsetY)
      ctx.closePath()
      ctx.fill()

      ctx.strokeStyle = strokeCol
      ctx.lineWidth = isSel ? lw + 0.4 : lw
      ctx.beginPath()
      ctx.moveTo(x1, y1 - offsetY)
      ctx.lineTo(x2, y2 - offsetY)
      ctx.moveTo(x1, y1 + offsetY)
      ctx.lineTo(x2, y2 + offsetY)
      ctx.stroke()

      ctx.setLineDash([4, 4])
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(x1, y1)
      ctx.lineTo(x2, y2)
      ctx.stroke()
    } else if (d.type === 'rect') {
      const left = Math.min(x1, x2)
      const top = Math.min(y1, y2)
      const rw = Math.max(4, Math.abs(x2 - x1))
      const rh = Math.max(4, Math.abs(y2 - y1))
      ctx.fillStyle = 'rgba(56, 189, 248, 0.12)'
      ctx.fillRect(left, top, rw, rh)
      ctx.strokeStyle = strokeCol
      ctx.lineWidth = isSel ? lw + 0.5 : lw
      ctx.strokeRect(left, top, rw, rh)
    } else if (d.type === 'circle') {
      const cx = (x1 + x2) * 0.5
      const cy = (y1 + y2) * 0.5
      const rx = Math.max(4, Math.abs(x2 - x1) * 0.5)
      const ry = Math.max(4, Math.abs(y2 - y1) * 0.5)
      ctx.fillStyle = 'rgba(56, 189, 248, 0.1)'
      ctx.beginPath()
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = strokeCol
      ctx.lineWidth = isSel ? lw + 0.5 : lw
      ctx.stroke()
    } else if (d.type === 'triangle') {
      const topX = (x1 + x2) * 0.5
      ctx.fillStyle = 'rgba(168, 85, 247, 0.12)'
      ctx.beginPath()
      ctx.moveTo(topX, y1)
      ctx.lineTo(x2, y2)
      ctx.lineTo(x1, y2)
      ctx.closePath()
      ctx.fill()
      ctx.strokeStyle = strokeCol
      ctx.lineWidth = isSel ? lw + 0.5 : lw
      ctx.stroke()
    } else if ((d.type === 'brush' || d.type === 'highlighter') && Array.isArray(d.points) && d.points.length > 1) {
      ctx.strokeStyle = d.type === 'highlighter' ? (d.color ? `${d.color}55` : 'rgba(250, 204, 21, 0.35)') : strokeCol
      ctx.lineWidth = d.type === 'highlighter' ? 14 : isSel ? lw + 1 : lw + 0.5
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.beginPath()
      d.points.forEach((pt, idx) => {
        const px = tsToX(pt.ts)
        const py = priceToY(pt.price)
        if (idx === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      })
      ctx.stroke()
    } else if (d.type === 'text' || d.type === 'price_note') {
      ctx.setLineDash([])
      const label = d.type === 'price_note'
        ? `$${formatChartPrice(d.p1.price)}${d.text ? ` · ${d.text}` : ''}`
        : (d.text || 'Nota')
      ctx.font = 'bold 11px ui-sans-serif, system-ui, sans-serif'
      const tw = ctx.measureText(label).width + 14
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)'
      ctx.fillRect(x1, y1 - 11, tw, 22)
      ctx.strokeStyle = strokeCol
      ctx.lineWidth = isSel ? 1.5 : 1
      ctx.strokeRect(x1, y1 - 11, tw, 22)
      ctx.fillStyle = baseColor
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(label, x1 + 7, y1)
    } else if (d.type === 'callout') {
      ctx.setLineDash([])
      ctx.strokeStyle = strokeCol
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.moveTo(x1, y1)
      ctx.lineTo(x2, y2)
      ctx.stroke()
      ctx.fillStyle = strokeCol
      ctx.beginPath()
      ctx.arc(x1, y1, 3, 0, Math.PI * 2)
      ctx.fill()

      const label = d.text || `Callout $${formatChartPrice(d.p1.price)}`
      ctx.font = 'bold 10.5px ui-sans-serif, system-ui, sans-serif'
      const tw = ctx.measureText(label).width + 14
      ctx.fillStyle = 'rgba(15, 23, 42, 0.94)'
      ctx.fillRect(x2, y2 - 11, tw, 22)
      ctx.strokeStyle = strokeCol
      ctx.strokeRect(x2, y2 - 11, tw, 22)
      ctx.fillStyle = '#F8FAFC'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(label, x2 + 7, y2)
    } else if (d.type === 'fib' || d.type === 'fib_ext') {
      const left = Math.min(x1, x2)
      const right = Math.max(left + 60, Math.max(x1, x2))
      const topPx = d.p1.price
      const diffPx = p2.price - d.p1.price
      const levels = d.type === 'fib_ext'
        ? [
            ...FIB_LEVELS,
            { ratio: 2.0, color: '#38BDF8', label: '2.000' },
            { ratio: 2.618, color: '#F472B6', label: '2.618' },
          ]
        : FIB_LEVELS
      for (const fl of levels) {
        const lvlPx = topPx + diffPx * fl.ratio
        const fy = priceToY(lvlPx)
        ctx.strokeStyle = fl.color
        ctx.lineWidth = fl.ratio === 0.618 || fl.ratio === 0.5 || fl.ratio === 1.618 ? 1.5 : 1
        ctx.beginPath()
        ctx.moveTo(left, fy)
        ctx.lineTo(right, fy)
        ctx.stroke()
        ctx.fillStyle = fl.color
        ctx.font = 'bold 9.5px ui-monospace, monospace'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'bottom'
        ctx.fillText(`${fl.label} ($${formatChartPrice(lvlPx)})`, left + 4, fy - 2)
      }
    } else if (d.type === 'pitchfork') {
      const midX = (x1 + x2) * 0.5
      const midY = (y1 + y2) * 0.5
      const dx = x2 - x1
      const dy = y2 - y1
      const spreadY = Math.max(20, Math.abs(dy) * 0.65)
      ctx.strokeStyle = strokeCol
      ctx.lineWidth = lw
      ctx.beginPath()
      const targetX = dx >= 0 ? plotRight : 0
      ctx.moveTo(x1, y1)
      ctx.lineTo(targetX, y1 + (Math.abs(dx) > 1 ? ((targetX - x1) / dx) * dy : 0))
      ctx.moveTo(midX, midY - spreadY)
      ctx.lineTo(targetX, midY - spreadY + (Math.abs(dx) > 1 ? ((targetX - midX) / dx) * dy : 0))
      ctx.moveTo(midX, midY + spreadY)
      ctx.lineTo(targetX, midY + spreadY + (Math.abs(dx) > 1 ? ((targetX - midX) / dx) * dy : 0))
      ctx.moveTo(midX, midY - spreadY)
      ctx.lineTo(midX, midY + spreadY)
      ctx.stroke()
    } else if (d.type === 'price_range' || d.type === 'date_range' || d.type === 'date_price_range' || d.type === 'measure') {
      const left = Math.min(x1, x2)
      const top = Math.min(y1, y2)
      const rw = Math.max(4, Math.abs(x2 - x1))
      const rh = Math.max(4, Math.abs(y2 - y1))
      const dp = p2.price - d.p1.price
      const pct = d.p1.price > 0 ? (dp / d.p1.price) * 100 : 0
      const isUp = dp >= 0
      const boxFill = d.type === 'date_range'
        ? 'rgba(56, 189, 248, 0.14)'
        : isUp
          ? 'rgba(14, 203, 129, 0.15)'
          : 'rgba(246, 70, 93, 0.15)'
      const boxStroke = d.type === 'date_range' ? '#38BDF8' : isUp ? '#2EE89C' : '#FF3232'

      ctx.fillStyle = boxFill
      ctx.fillRect(left, top, rw, rh)
      ctx.strokeStyle = boxStroke
      ctx.lineWidth = 1.2
      ctx.strokeRect(left, top, rw, rh)

      const bars = Math.max(0, Math.round(Math.abs(p2.ts - d.p1.ts) / Math.max(1, mapper.stepMs)))
      const hrs = Math.abs(p2.ts - d.p1.ts) / 3_600_000
      const durStr = hrs >= 24 ? `${(hrs / 24).toFixed(1)}d` : `${hrs.toFixed(1)}h`
      const txt = d.type === 'date_range'
        ? `${bars} bars · ${durStr}`
        : d.type === 'price_range'
          ? `${dp >= 0 ? '+' : '-'}$${formatChartPrice(Math.abs(dp))} (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%)`
          : `${dp >= 0 ? '+' : '-'}$${formatChartPrice(Math.abs(dp))} (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%) · ${bars}b (${durStr})`

      ctx.setLineDash([])
      ctx.font = 'bold 10px ui-monospace, monospace'
      const tw = ctx.measureText(txt).width + 14
      const lx = left + rw * 0.5 - tw * 0.5
      const ly = isUp ? top - 24 : top + rh + 6
      ctx.fillStyle = boxStroke
      ctx.fillRect(lx, ly, tw, 18)
      ctx.fillStyle = '#090B0F'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(txt, lx + 7, ly + 9)
    } else if (d.type === 'long_rr' || d.type === 'short_rr') {
      const left = Math.min(x1, x2)
      const right = Math.max(left + 48, Math.max(x1, x2))
      const rw = right - left
      const yEntry = y1
      const yTp = priceToY(d.tpPrice)
      const ySl = priceToY(d.slPrice)

      ctx.fillStyle = 'rgba(14, 203, 129, 0.14)'
      ctx.fillRect(left, Math.min(yEntry, yTp), rw, Math.abs(yTp - yEntry))
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.75)'
      ctx.lineWidth = 1.15
      ctx.strokeRect(left, Math.min(yEntry, yTp), rw, Math.abs(yTp - yEntry))

      ctx.fillStyle = 'rgba(246, 70, 93, 0.14)'
      ctx.fillRect(left, Math.min(yEntry, ySl), rw, Math.abs(ySl - yEntry))
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.75)'
      ctx.strokeRect(left, Math.min(yEntry, ySl), rw, Math.abs(ySl - yEntry))

      const reward = Math.abs(d.tpPrice - d.p1.price)
      const risk = Math.max(1e-9, Math.abs(d.p1.price - d.slPrice))
      const rr = reward / risk
      const label = `${d.type === 'long_rr' ? 'LONG' : 'SHORT'} R:R ${rr.toFixed(2)}x`
      ctx.font = 'bold 10px ui-monospace, monospace'
      ctx.fillStyle = '#0B0E14'
      ctx.fillRect(left + 4, yEntry - 9, ctx.measureText(label).width + 12, 18)
      ctx.fillStyle = '#F8FAFC'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(label, left + 10, yEntry)
    }

    ctx.restore()

    if (isSel && d.type !== 'brush' && d.type !== 'highlighter') {
      const pts = d.type === 'long_rr' || d.type === 'short_rr'
        ? [[x1, y1], [x2, y1], [(x1 + x2) * 0.5, priceToY(d.tpPrice)], [(x1 + x2) * 0.5, priceToY(d.slPrice)]]
        : d.type === 'hline' || d.type === 'vline' || d.type === 'cross_line' || d.type === 'hray' || d.type === 'text' || d.type === 'price_note'
          ? [[x1, y1]]
          : [[x1, y1], [x2, y2]]
      for (const [hx, hy] of pts) {
        ctx.beginPath()
        ctx.arc(hx, hy, 4.5, 0, Math.PI * 2)
        ctx.fillStyle = '#FFFFFF'
        ctx.fill()
        ctx.strokeStyle = '#38BDF8'
        ctx.lineWidth = 1.5
        ctx.stroke()
      }
    }
  }

  // 2. Draft Order Plan Lines (% of Current Balance) & Live On-Chain Position + TP + SL
  const eqBase = Number(equityUsd) > 0 ? Number(equityUsd) : 0
  const hasLivePos = Array.isArray(openPositions) && openPositions.length > 0
  const orderItems = []
  if (showDraftPreview && orderPlan?.valid && eqBase > 0) {
    const entryTag = domLimitPrice > 0 ? 'LIMIT' : 'ENTRY'
    orderItems.push({ px: orderPlan.entry_px, label: `${entryTag} $${formatChartPrice(orderPlan.entry_px)}`, color: 'rgba(148,163,184,0.8)', bg: '#1E293B', fg: '#F8FAFC', dashed: true, w: 1 })
    orderItems.push({ px: orderPlan.est_liq_px, label: `LIQ $${formatChartPrice(orderPlan.est_liq_px)}`, color: 'rgba(249,115,22,0.75)', bg: '#431407', fg: '#FDBA74', dashed: true, w: 1 })
    const slPct = (Math.abs(orderPlan.max_risk_usd || 0) / eqBase) * 100
    orderItems.push({
      px: orderPlan.sl_px,
      label: `SL -${slPct.toFixed(2)}% (-$${Number(orderPlan.max_risk_usd || 0).toFixed(2)})`,
      color: '#FB7185',
      bg: '#4C0519',
      fg: '#FECDD3',
      dashed: false,
      w: 1.5,
      dragKind: 'sl',
    })
    if (Array.isArray(orderPlan.tp_levels)) {
      orderPlan.tp_levels.forEach((tp, idx) => {
        const isLast = idx === orderPlan.tp_levels.length - 1
        const tpPct = (Math.abs(tp.gross_pnl_usd || 0) / eqBase) * 100
        orderItems.push({
          px: tp.price_usd,
          label: `${tp.label} +${tpPct.toFixed(2)}% (+$${Number(tp.gross_pnl_usd || 0).toFixed(2)})`,
          color: '#34D399',
          bg: '#064E3B',
          fg: '#A7F3D0',
          dashed: false,
          w: isLast ? 1.5 : 1.15,
          dragKind: isLast ? 'tp' : null,
        })
      })
    }
  }

  const pills = []
  ctx.save()
  if (hasLivePos) ctx.globalAlpha = 0.42
  for (const item of orderItems) {
    const y = drawHLine(item.px, item.color, item.dashed, item.w)
    if (y !== null) {
      pills.push({ ...item, y, pillY: y })
    }
  }
  pills.sort((a, b) => a.y - b.y)
  for (let i = 1; i < pills.length; i += 1) {
    if (pills[i].pillY - pills[i - 1].pillY < 20) {
      pills[i].pillY = pills[i - 1].pillY + 20
    }
  }
  ctx.font = 'bold 9.5px ui-monospace, monospace'
  for (const p of pills) {
    if (p.pillY > plotBottom - 10) continue
    const tw = ctx.measureText(p.label).width + 10
    const bx = 8
    ctx.fillStyle = p.bg
    ctx.fillRect(bx, p.pillY - 8.5, tw, 17)
    ctx.strokeStyle = p.color
    ctx.lineWidth = 1
    ctx.strokeRect(bx, p.pillY - 8.5, tw, 17)
    ctx.fillStyle = p.fg
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(p.label, bx + 5, p.pillY)
    if (p.dragKind) {
      hitboxes.push({
        kind: 'drag-draft-line',
        lineKind: p.dragKind,
        lineY: p.y,
        rect: { x: bx - 2, y: p.pillY - 10, w: tw + 4, h: 20 },
      })
    }
  }
  ctx.restore()

  // 2B. Live On-Chain Position + TP + SL Lines & Phoenix/TradingView Split Pills
  const primaryPos = hasLivePos ? openPositions[0] : null
  for (const pos of openPositions || []) {
    const entry = Number(pos.entryPrice || 0)
    const yPos = drawHLine(entry, pos.side === 'LONG' ? '#10B981' : '#F43F5E', true, 1.35)
    if (yPos === null) continue
    const liveRef = liveMid > 0 ? liveMid : Number(pos.markPrice || entry)
    const livePnl = pos.side === 'LONG' ? (liveRef - entry) * pos.size : (entry - liveRef) * pos.size
    const sz = Number(pos.size || 0)
    const szStr = sz < 0.01 ? sz.toFixed(4) : sz < 1 ? sz.toFixed(3) : sz.toFixed(2)
    const leftText = `${pos.side === 'LONG' ? 'Long' : 'Short'}: ${szStr} ${pos.symbol} @ $${formatChartPrice(entry)}`
    const rightText = `PnL: ${livePnl >= 0 ? '+' : '-'}$${Math.abs(livePnl).toFixed(2)}`
    const accent = pos.side === 'LONG' ? '#10B981' : '#F43F5E'
    const rects = drawSplitOrderPill(ctx, {
      x: Math.max(16, plotRight * 0.14),
      y: yPos,
      leftText,
      rightText,
      accentColor: accent,
      rightColor: livePnl >= 0 ? '#34D399' : '#FB7185',
      plotRight,
    })
    rightAxisTags.push({
      y: yPos,
      label: formatChartPrice(entry),
      bg: pos.side === 'LONG' ? '#059669' : '#E11D48',
      fg: '#FFFFFF',
    })
    hitboxes.push({ kind: 'close-pos', rect: rects.closeRect, lineY: yPos, payload: pos })
  }

  for (const ord of openOrders || []) {
    const isDragged = draggingLiveOrder && String(draggingLiveOrder.order?.id) === String(ord.id)
    const px = isDragged ? Number(draggingLiveOrder.priceUsd || 0) : Number(ord.priceUsd || 0)
    if (!(px > 0)) continue
    const lblUpper = String(ord.label || '').toUpperCase()
    const isSl = ord.triggerRole === 'sl' || lblUpper.startsWith('SL')
    const isTp = !isSl && (ord.triggerRole === 'tp' || ord.reduceOnly || lblUpper.startsWith('TP'))
    const accent = isSl ? '#F43F5E' : isTp ? '#10B981' : '#38BDF8'
    const yOrd = drawHLine(px, accent, !isDragged, isDragged ? 1.8 : 1.25)
    if (yOrd === null) continue
    const estPnl = primaryPos
      ? (primaryPos.side === 'LONG' ? (px - primaryPos.entryPrice) * primaryPos.size : (primaryPos.entryPrice - px) * primaryPos.size)
      : null
    const kindPrefix = isSl ? 'SL · Cond' : isTp ? (ord.isConditional ? 'TP · OCO' : 'TP · Limit') : `Limit · ${ord.side || ''}`
    const leftText = `${kindPrefix} @ $${formatChartPrice(px)}`
    const rightText = estPnl !== null
      ? `Est. ${estPnl >= 0 ? '+' : '-'}$${Math.abs(estPnl).toFixed(2)}`
      : (ord.sizeLabel || '')
    const rects = drawSplitOrderPill(ctx, {
      x: Math.max(18, plotRight * 0.44),
      y: yOrd,
      leftText,
      rightText,
      accentColor: accent,
      rightColor: estPnl === null ? '#CBD5E1' : estPnl >= 0 ? '#34D399' : '#FB7185',
      plotRight,
    })
    rightAxisTags.push({
      y: yOrd,
      label: formatChartPrice(px),
      bg: isSl ? '#E11D48' : isTp ? '#059669' : '#0284C7',
      fg: '#FFFFFF',
    })
    hitboxes.push({ kind: 'cancel-order', rect: rects.closeRect, lineY: yOrd, payload: ord })
    hitboxes.push({ kind: 'drag-live-order', rect: rects.pillRect, lineY: yOrd, payload: ord })
  }

  // Subtle Live Mid Line across Chart
  if (liveMid > 0 && liveMid >= minPx && liveMid <= maxPx) {
    const yMid = Math.floor(priceToY(liveMid)) + 0.5
    ctx.save()
    ctx.setLineDash([3, 4])
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(0, yMid)
    ctx.lineTo(plotRight, yMid)
    ctx.stroke()
    ctx.restore()
  }

  // Magnet Dot + Crosshair inside chart
  if (magnetPoint) {
    const mx = idxToX(magnetPoint.candleIdx)
    const my = priceToY(magnetPoint.price)
    ctx.beginPath()
    ctx.arc(mx, my, 4, 0, Math.PI * 2)
    ctx.fillStyle = '#38BDF8'
    ctx.fill()
  }

  if (crosshair && crosshair.x >= 0 && crosshair.x <= plotRight && crosshair.y >= plotTop && crosshair.y <= plotBottom) {
    ctx.save()
    ctx.setLineDash([3, 3])
    ctx.strokeStyle = 'rgba(255,255,255,0.26)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(Math.floor(crosshair.x) + 0.5, plotTop)
    ctx.lineTo(Math.floor(crosshair.x) + 0.5, plotBottom)
    ctx.moveTo(0, Math.floor(crosshair.y) + 0.5)
    ctx.lineTo(plotRight, Math.floor(crosshair.y) + 0.5)
    ctx.stroke()
    ctx.restore()
  }

  ctx.restore()

  // Hover highlight inside DOM Bars
  if (showDom && domLayout && crosshair && crosshair.y >= plotTop && crosshair.y <= plotBottom) {
    const inBars = crosshair.x >= domLayout.barsLeft && crosshair.x < domLayout.priceAxisX
    if (inBars) {
      ctx.save()
      ctx.setLineDash([3, 3])
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(0, Math.floor(crosshair.y) + 0.5)
      ctx.lineTo(domLayout.priceAxisX, Math.floor(crosshair.y) + 0.5)
      ctx.stroke()
      ctx.restore()
    }
  }

  const yMidTag = liveMid > 0 && liveMid >= minPx && liveMid <= maxPx ? Math.floor(priceToY(liveMid)) + 0.5 : -999
  if (yMidTag > 0) {
    drawPriceTag(ctx, priceTagX, priceTagW, yMidTag, formatChartPrice(liveMid), '#FFFFFF', '#05070A')
  }
  for (const t of rightAxisTags) {
    if (t.y >= plotTop + 8 && t.y <= plotBottom - 8) {
      drawPriceTag(ctx, priceTagX, priceTagW, t.y, t.label, t.bg, t.fg)
    }
  }
  if (crosshair && crosshair.y >= plotTop && crosshair.y <= plotBottom) {
    if (Math.abs(crosshair.y - yMidTag) >= 14) {
      drawPriceTag(ctx, priceTagX, priceTagW, crosshair.y, formatChartPrice(crosshair.price), '#27272A', '#FAFAFA')
    }
    if (crosshair.x <= plotRight && candles[crosshair.candleIdx]) {
      const tLabel = formatChartTime(candles[crosshair.candleIdx].t, state.timeframe)
      ctx.font = 'bold 10px ui-monospace, monospace'
      const tw = ctx.measureText(tLabel).width + 10
      ctx.fillStyle = '#27272A'
      ctx.fillRect(crosshair.x - tw * 0.5, plotBottom + 2, tw, 18)
      ctx.fillStyle = '#FAFAFA'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(tLabel, crosshair.x, plotBottom + 11)
    }
  }
  return hitboxes
}

export function drawSubPaneCanvas(ctx, { width, height, candles, viewStart, viewCount, pane, rightReserve = AXIS_RIGHT_W }) {
  const plotW = Math.max(80, width - rightReserve)
  const plotRight = plotW
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = '#07090D'
  ctx.fillRect(0, 0, width, height)

  const startIdx = Math.max(0, Math.floor(viewStart))
  const endIdx = Math.min(candles.length - 1, Math.ceil(viewStart + viewCount))
  if (endIdx < startIdx) return

  let minV = Infinity
  let maxV = -Infinity
  const collect = (arr) => {
    if (!arr) return
    for (let i = startIdx; i <= endIdx; i += 1) {
      const v = arr[i]
      if (v !== null && v !== undefined && Number.isFinite(v)) {
        if (v < minV) minV = v
        if (v > maxV) maxV = v
      }
    }
  }

  if (pane.kind === 'rsi') {
    minV = 0
    maxV = 100
  } else {
    collect(pane.primary)
    collect(pane.secondary)
    collect(pane.histogram)
    if (!Number.isFinite(minV) || !Number.isFinite(maxV)) {
      minV = -1
      maxV = 1
    }
    if (maxV === minV) {
      minV -= 1
      maxV += 1
    }
    const pad = (maxV - minV) * 0.1
    minV -= pad
    maxV += pad
  }

  const toY = (v) => height - 8 - ((v - minV) / Math.max(1e-9, maxV - minV)) * (height - 16)
  const idxToX = (idx) => ((idx - viewStart + 0.5) / Math.max(1, viewCount)) * plotW
  const barW = Math.max(2, Math.min(18, (plotW / Math.max(1, viewCount)) * 0.6))

  if (pane.kind === 'rsi') {
    for (const [lvl, col] of [[70, 'rgba(246,70,93,0.28)'], [30, 'rgba(14,203,129,0.28)']]) {
      const y = toY(lvl)
      ctx.strokeStyle = col
      ctx.setLineDash([4, 3])
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(plotRight, y)
      ctx.stroke()
      ctx.setLineDash([])
    }
  } else if (minV < 0 && maxV > 0) {
    const y0 = toY(0)
    ctx.strokeStyle = 'rgba(255,255,255,0.1)'
    ctx.beginPath()
    ctx.moveTo(0, y0)
    ctx.lineTo(plotRight, y0)
    ctx.stroke()
  }

  if (pane.histogram) {
    const yZero = toY(Math.max(minV, Math.min(maxV, 0)))
    for (let i = startIdx; i <= endIdx; i += 1) {
      const v = pane.histogram[i]
      if (v === null || v === undefined || !Number.isFinite(v)) continue
      const x = idxToX(i)
      const y = toY(v)
      ctx.fillStyle = v >= 0 ? 'rgba(14,203,129,0.42)' : 'rgba(246,70,93,0.42)'
      ctx.fillRect(x - barW * 0.5, Math.min(y, yZero), barW, Math.max(1, Math.abs(y - yZero)))
    }
  }

  const drawLine = (arr, color) => {
    if (!arr) return
    ctx.strokeStyle = color
    ctx.lineWidth = 1.35
    ctx.beginPath()
    let started = false
    for (let i = startIdx; i <= endIdx; i += 1) {
      const v = arr[i]
      if (v === null || v === undefined || !Number.isFinite(v)) {
        started = false
        continue
      }
      const x = idxToX(i)
      const y = toY(v)
      if (!started) {
        ctx.moveTo(x, y)
        started = true
      } else {
        ctx.lineTo(x, y)
      }
    }
    ctx.stroke()
  }

  drawLine(pane.primary, pane.kind === 'cvd' ? '#38BDF8' : pane.kind === 'rsi' ? '#C084FC' : '#38BDF8')
  drawLine(pane.secondary, '#F59E0B')

  ctx.strokeStyle = 'rgba(255,255,255,0.08)'
  ctx.beginPath()
  ctx.moveTo(plotRight + 0.5, 0)
  ctx.lineTo(plotRight + 0.5, height)
  ctx.stroke()

  const lastVal = pane.primary?.[endIdx]
  ctx.font = 'bold 10px ui-monospace, monospace'
  ctx.fillStyle = '#A1A1AA'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  if (lastVal !== null && lastVal !== undefined && Number.isFinite(lastVal)) {
    const txt = pane.kind === 'cvd' ? `${lastVal >= 0 ? '+' : '-'}$${formatCompactUsd(lastVal)}` : lastVal.toFixed(2)
    ctx.fillText(txt, plotRight + 7, height * 0.5)
  }
  ctx.fillStyle = '#E4E4E7'
  ctx.fillText(pane.label, 8, 12)
}
