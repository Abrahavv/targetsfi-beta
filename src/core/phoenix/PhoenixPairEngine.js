import {
  CondensedOrderFlags,
  Direction,
  OrderFlags,
  SelfTradeBehavior,
  Side,
  StopLossOrderKind,
  buildCancelConditionalOrderIx,
  buildCreateConditionalOrdersAccountIx,
  buildPlaceMarketOrderIx,
  buildPlaceMultiLimitOrderV2Ix,
  createPhoenixClient,
  encodeScaleSetTag,
} from '@ellipsis-labs/rise'
import {
  ComputeBudgetProgram,
  Connection,
  PublicKey,
  SystemProgram,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from '@solana/web3.js'
import { signWalletMessageBase58 } from '../domain/SolanaWalletService.js'
import { ensureWasmLoaded, getWasmSync, rustApi } from '../rust/targetsfiBridge.js'
import {
  MAINNET_RPC_URL as NATIVE_MAINNET_RPC_URL,
  PHOENIX_BUILDER_AUTHORITY,
  PHOENIX_FLIGHT_FEE_BPS,
  PHOENIX_FLIGHT_PROGRAM_ID,
  PUBLIC_FALLBACK_RPC_URL,
  calcUsdTickSize,
  computeProtectiveCloseTicks,
  estimatePriorityFeeMicroLamports,
  findActiveConditionalOrdersForMarket,
  getExchangeSnap,
  getLatestBlockhashWithFallback,
  maybeWrapWithFlight,
  resolvePhoenixLookupTables,
  resolvePhoenixProgramId,
} from './PhoenixNativeService.js'

export const PHOENIX_REFERRAL_CODE = '8199BEQA'
export const PHOENIX_REFERRAL_URL = `https://phoenix.trade/?code=${PHOENIX_REFERRAL_CODE}`
export const DEVNET_RPC_URL = 'https://api.devnet.solana.com'
export const MAINNET_RPC_URL = NATIVE_MAINNET_RPC_URL
export const SPL_MEMO_PROGRAM_ID = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr')

export function getPhoenixMarketReferralUrl(symbol = 'SOL') {
  return `https://phoenix.trade/trade/${encodeURIComponent(symbol)}?code=${PHOENIX_REFERRAL_CODE}`
}

export const CURATED_PAIR_PRESETS = [
  { id: 'btc-eth', longSym: 'BTC', shortSym: 'ETH', tag: 'Majors Ratio', thesis: 'Bitcoin vs Ethereum (Neutral to crypto beta)' },
  { id: 'gold-silver', longSym: 'GOLD', shortSym: 'SILVER', tag: 'Precious Metals', thesis: 'Gold vs Silver (Mint ratio mean reversion)' },
  { id: 'nvda-qqq', longSym: 'NVDA', shortSym: 'QQQ', tag: 'AI Alpha', thesis: 'Isolated NVIDIA alpha vs Nasdaq 100 drawdown' },
  { id: 'spcx-tsla', longSym: 'SPCX', shortSym: 'TSLA', tag: 'SpaceX Pre-IPO', thesis: 'SpaceX Pre-IPO vs Tesla (On-chain exclusive)' },
  { id: 'hype-sol', longSym: 'HYPE', shortSym: 'SOL', tag: 'DEX vs L1', thesis: 'HYPE relative strength vs Solana' },
]

export const CORE_SYMBOLS = ['SOL', 'ETH', 'BTC', 'GOLD', 'SILVER', 'NVDA', 'QQQ', 'SPCX', 'TSLA', 'HYPE']

export const FALLBACK_MARKETS = [
  { symbol: 'SOL', name: 'Solana', assetClass: 'crypto', priceUsd: 70.50, rawTickSize: 100, usdTickSize: 0.01, baseLotsDecimals: 2, takerFeeBps: 3.5, makerFeeBps: 0.5, maxLeverage: 25, marketPubkey: '71Si24E4uc3oCaPbPZTozC1ptSNNqygjjebxSmErSsC2', splinePubkey: '' },
  { symbol: 'ETH', name: 'Ethereum', assetClass: 'crypto', priceUsd: 1650.00, rawTickSize: 100, usdTickSize: 0.01, baseLotsDecimals: 3, takerFeeBps: 3.5, makerFeeBps: 0.5, maxLeverage: 50, marketPubkey: '', splinePubkey: '' },
  { symbol: 'BTC', name: 'Bitcoin', assetClass: 'crypto', priceUsd: 67050.0, rawTickSize: 1000, usdTickSize: 0.10, baseLotsDecimals: 4, takerFeeBps: 3.5, makerFeeBps: 0.5, maxLeverage: 50, marketPubkey: '', splinePubkey: '' },
  { symbol: 'GOLD', name: 'Gold', assetClass: 'commodities', priceUsd: 4130.00, rawTickSize: 100, usdTickSize: 0.01, baseLotsDecimals: 3, takerFeeBps: 3.5, makerFeeBps: 0.5, maxLeverage: 25, marketPubkey: '', splinePubkey: '' },
  { symbol: 'NVDA', name: 'NVIDIA', assetClass: 'equities', priceUsd: 138.50, rawTickSize: 100, usdTickSize: 0.01, baseLotsDecimals: 2, takerFeeBps: 3.5, makerFeeBps: 0.5, maxLeverage: 20, marketPubkey: '', splinePubkey: '' },
  { symbol: 'QQQ', name: 'Nasdaq 100', assetClass: 'equities', priceUsd: 605.00, rawTickSize: 100, usdTickSize: 0.01, baseLotsDecimals: 2, takerFeeBps: 3.5, makerFeeBps: 0.5, maxLeverage: 20, marketPubkey: '', splinePubkey: '' },
  { symbol: 'SPCX', name: 'SpaceX', assetClass: 'equities', priceUsd: 112.00, rawTickSize: 100, usdTickSize: 0.01, baseLotsDecimals: 2, takerFeeBps: 3.5, makerFeeBps: 0.5, maxLeverage: 10, marketPubkey: '', splinePubkey: '' },
  { symbol: 'TSLA', name: 'Tesla', assetClass: 'equities', priceUsd: 338.00, rawTickSize: 100, usdTickSize: 0.01, baseLotsDecimals: 2, takerFeeBps: 3.5, makerFeeBps: 0.5, maxLeverage: 20, marketPubkey: '', splinePubkey: '' },
  { symbol: 'HYPE', name: 'Hyperliquid', assetClass: 'crypto', priceUsd: 62.50, rawTickSize: 10, usdTickSize: 0.001, baseLotsDecimals: 2, takerFeeBps: 3.5, makerFeeBps: 0.5, maxLeverage: 20, marketPubkey: '', splinePubkey: '' },
]

let sharedPhoenixClient = null
let cachedExchangeSnapshot = null
let authenticatedWallet = ''
const phxRestCache = new Map()
const phxInFlight = new Map()

async function phxCached(key, ttlMs, fn) {
  const now = Date.now()
  const hit = phxRestCache.get(key)
  if (hit && now - hit.ts < ttlMs) return hit.val
  if (phxInFlight.has(key)) return phxInFlight.get(key)
  const p = (async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const val = await fn()
        phxRestCache.set(key, { ts: Date.now(), val })
        return val
      } catch (err) {
        const msg = String(err?.message || err || '')
        if (attempt === 0 && (msg.includes('429') || msg.includes('rate_limited'))) {
          await new Promise((r) => setTimeout(r, 450))
          continue
        }
        if (hit) return hit.val
        throw err
      }
    }
  })().finally(() => {
    phxInFlight.delete(key)
  })
  phxInFlight.set(key, p)
  return p
}

function getCachedOrderbook(client, symbol) {
  return phxCached(`ob:${symbol}`, 2_500, () => client.api.orderbook().getOrderbook(symbol))
}

function getCachedCandles(client, symbol, opts = { timeframe: '1h', limit: 72, enableExternalSource: true }) {
  return phxCached(`can:${symbol}:${opts.timeframe}:${opts.limit}`, 60_000, () => client.api.candles().getCandles(symbol, opts))
}

function getCachedFunding(client, symbol) {
  return phxCached(`fund:${symbol}`, 30_000, () => client.api.funding().getFundingOverviewBySymbol(symbol, { perMarketLimit: 6 }))
}

function getCachedFills(client, symbol) {
  return phxCached(`fills:${symbol}`, 10_000, () => client.api.trades().getMarketFills(symbol, { limit: 100 }))
}

export function getPhoenixClient() {
  if (!sharedPhoenixClient) {
    sharedPhoenixClient = createPhoenixClient({ auth: true })
  }
  return sharedPhoenixClient
}

function getReferralStorageKey(walletAddress) {
  return `tfx_phx_ref_${PHOENIX_REFERRAL_CODE}_${walletAddress}`
}

// ── 1. Exact 20-Session Mon–Fri Compounding Schedule (+0.48%/day -> +10%/mo) ──

export function computeTargetPerpCompounding({
  initialCapitalUsd = 1000,
  monthlyGoalPct = 10,
  sessions = 20,
}) {
  const rawCap = Number(initialCapitalUsd)
  const cap = Number.isFinite(rawCap) && rawCap > 0 ? rawCap : 1000
  const mDec = Math.min(1.0, Math.max(0.01, (Number(monthlyGoalPct) || 10) / 100))
  const n = Math.min(30, Math.max(5, Math.round(Number(sessions) || 20)))

  const dailyRate = Math.pow(1 + mDec, 1 / n) - 1
  const annualizedPct = (Math.pow(1 + mDec, 12) - 1) * 100

  const rows = []
  let eq = cap
  for (let d = 1; d <= n; d++) {
    const startEq = eq
    const targetUsd = startEq * dailyRate
    const endEq = startEq + targetUsd
    rows.push({
      day: d,
      startEquity: startEq,
      targetUsd,
      endEquity: endEq,
    })
    eq = endEq
  }

  return {
    initialCapitalUsd: cap,
    monthlyGoalPct: mDec * 100,
    sessions: n,
    dailyRateDec: dailyRate,
    dailyRatePct: dailyRate * 100,
    annualizedPct,
    finalEquityUsd: cap * (1 + mDec),
    rows,
  }
}

// ── 2. Fetch Core Phoenix Markets ─────────────────────────────────────────────

export async function fetchAllPhoenixMarkets() {
  const client = getPhoenixClient()
  try {
    const snap = await getExchangeSnap(client)
    if (Array.isArray(snap?.markets) && snap.markets.length > 0) {
      cachedExchangeSnapshot = snap
      const active = snap.markets
        .filter((m) => m.marketStatus === 'active' && CORE_SYMBOLS.includes(m.symbol))
        .map((m) => {
          const rawTick = Number(m.tickSize) || 100
          return {
            symbol: m.symbol,
            name: m.metadata?.name || m.displayName || m.symbol,
            assetClass: m.metadata?.assetClass || 'crypto',
            priceUsd: 0,
            rawTickSize: rawTick,
            usdTickSize: rawTick / 10_000,
            baseLotsDecimals: Number(m.baseLotsDecimals ?? 2),
            takerFeeBps: Number(((m.takerFee ?? 0.00035) * 10_000).toFixed(2)),
            makerFeeBps: Number(((m.makerFee ?? 0.00005) * 10_000).toFixed(2)),
            maxLeverage: Number(m.leverageTiers?.[0]?.maxLeverage || 20),
            marketPubkey: m.marketPubkey,
            splinePubkey: m.splinePubkey,
          }
        })
      return { live: true, markets: active }
    }
  } catch {
    // Fallback if offline
  }
  return { live: false, markets: FALLBACK_MARKETS.map((m) => ({ ...m })) }
}

// ── 3. L2 Orderbook Depth Walk (Exact VWAP & Slippage Impact) ─────────────────

function extractL2Book(ob) {
  const rawBids = Array.isArray(ob?.bids) ? ob.bids : []
  const rawAsks = Array.isArray(ob?.asks) ? ob.asks : []
  const bids = rawBids
    .slice(0, 25)
    .map((l) => [Number(l[0]), Number(l[1])])
    .filter((l) => Number.isFinite(l[0]) && Number.isFinite(l[1]) && l[0] > 0 && l[1] > 0)
  const asks = rawAsks
    .slice(0, 25)
    .map((l) => [Number(l[0]), Number(l[1])])
    .filter((l) => Number.isFinite(l[0]) && Number.isFinite(l[1]) && l[0] > 0 && l[1] > 0)

  if (bids.length === 0 || asks.length === 0) return null
  const bestBid = bids[0][0]
  const bestAsk = asks[0][0]
  const mid = (bestBid + bestAsk) / 2
  return {
    bestBid,
    bestAsk,
    mid,
    spreadBps: ((bestAsk - bestBid) / mid) * 10_000,
    bids,
    asks,
  }
}

/**
 * Walks real L2 levels (`asks` when buying, `bids` when selling) to compute exact VWAP,
 * worst fill price, price impact in bps, and liquidity coverage %.
 */
export function walkOrderbookVwap(book, side, targetUnits) {
  const levels = side === 'buy' ? book?.asks : book?.bids
  const topPx = side === 'buy' ? book?.bestAsk : book?.bestBid
  if (!Array.isArray(levels) || levels.length === 0 || !topPx || targetUnits <= 0) {
    return {
      vwapPx: topPx || 0,
      worstPx: topPx || 0,
      impactBps: 0,
      coveragePct: 100,
      levelsConsumed: 1,
    }
  }

  let rem = targetUnits
  let filled = 0
  let costUsd = 0
  let worstPx = topPx
  let levelsConsumed = 0

  for (const [px, qty] of levels) {
    if (rem <= 0) break
    const take = Math.min(rem, qty)
    filled += take
    costUsd += take * px
    worstPx = px
    rem -= take
    levelsConsumed += 1
  }

  const coveragePct = Math.min(100, (filled / targetUnits) * 100)
  const vwapPx = filled > 0 ? costUsd / filled : topPx
  const impactBps = topPx > 0 ? (Math.abs(vwapPx - topPx) / topPx) * 10_000 : 0

  return {
    vwapPx,
    worstPx,
    impactBps,
    coveragePct,
    levelsConsumed,
  }
}

// ── 4. Medallion Cointegration Engine: Beta-Residual Z-Score, OU Half-Life & Hurst ─

/**
 * Computes:
 * 1. Return-based OLS Minimum-Variance Beta*: Cov(dlnA, dlnB) / Var(dlnB)
 * 2. Cointegrated Log-Spread Residual: eps_t = ln(P_A,t) - alpha* - beta* ln(P_B,t)
 * 3. Beta-Adjusted Z-Score: Z_t = eps_t / sigma_eps (fixes false signals when beta != 1!)
 * 4. Ornstein-Uhlenbeck Half-Life (tau_1/2 in hours) via AR(1) regression on eps_t
 * 5. Variance-Ratio Hurst Exponent H at lag q=4h (H < 0.5 = mean-reverting; H > 0.56 = trending)
 */
export function computePairStatisticalAnalytics(candlesA, candlesB, livePxA = null, livePxB = null) {
  const mapB = new Map()
  const wasmCandlesB = []
  for (const b of candlesB || []) {
    const t = Math.trunc(Number(b.time))
    const px = Number(b.markClose ?? b.close)
    if (Number.isFinite(t) && t >= 0 && Number.isFinite(px) && px > 0) {
      mapB.set(t, px)
      wasmCandlesB.push({ time: t, close: px })
    }
  }

  const aligned = []
  const wasmCandlesA = []
  for (const a of candlesA || []) {
    const t = Math.trunc(Number(a.time))
    const pxA = Number(a.markClose ?? a.close)
    if (Number.isFinite(t) && t >= 0 && Number.isFinite(pxA) && pxA > 0) {
      wasmCandlesA.push({ time: t, close: pxA })
      const pxB = mapB.get(t)
      if (pxB) {
        aligned.push({ time: t, pxA, pxB, lnA: Math.log(pxA), lnB: Math.log(pxB), ratio: pxA / pxB })
      }
    }
  }
  aligned.sort((x, y) => x.time - y.time)

  const wasm = getWasmSync()
  if (wasm?.wasm_compute_pair_analytics && aligned.length >= 12) {
    try {
      const a = wasm.wasm_compute_pair_analytics(
        wasmCandlesA,
        wasmCandlesB,
        livePxA && livePxA > 0 ? Number(livePxA) : undefined,
        livePxB && livePxB > 0 ? Number(livePxB) : undefined,
      )
      const epsRaw = aligned.map((p) => p.lnA - a.alpha - a.ols_beta * p.lnB)
      const meanEps = epsRaw.reduce((s, v) => s + v, 0) / Math.max(1, epsRaw.length)
      const points = aligned.map((p, idx) => ({
        time: p.time,
        pxA: p.pxA,
        pxB: p.pxB,
        ratio: p.ratio,
        residualPct: (epsRaw[idx] - meanEps) * 100,
      }))
      return {
        rawRust: a,
        points,
        alpha: a.alpha,
        olsBeta: a.ols_beta,
        correlation: a.correlation,
        stdEps: a.std_eps,
        stdSpreadPct: a.std_spread_pct,
        liveResidualPct: a.live_residual_pct,
        zScore: a.z_score,
        hurst: a.hurst,
        halfLifeHours: a.half_life_hours,
        isMeanReverting: a.is_mean_reverting,
        regimeLabel: a.regime_label,
        relChangePct: a.rel_change_pct,
        signalState: a.signal_state,
        recommendedInvert: a.recommended_invert ?? null,
        expectedReversionBps: a.expected_reversion_bps,
        stopDivergenceBps: a.stop_divergence_bps,
        confidence: a.confidence,
      }
    } catch { }
  }

  // Deterministic JS OLS + Z-score fallback when WASM is unavailable
  if (aligned.length >= 4) {
    const xs = aligned.map((p) => p.lnB)
    const ys = aligned.map((p) => p.lnA)
    const n = xs.length
    const mx = xs.reduce((s, v) => s + v, 0) / n
    const my = ys.reduce((s, v) => s + v, 0) / n
    let cov = 0, varX = 0, varY = 0
    for (let i = 0; i < n; i++) {
      const dx = xs[i] - mx, dy = ys[i] - my
      cov += dx * dy; varX += dx * dx; varY += dy * dy
    }
    const olsBeta = varX > 1e-12 ? Math.max(0.2, Math.min(3.0, cov / varX)) : 1.0
    const alpha = my - olsBeta * mx
    const corr = varX > 1e-12 && varY > 1e-12 ? cov / Math.sqrt(varX * varY) : 0
    const epsRaw = aligned.map((p) => p.lnA - (alpha + olsBeta * p.lnB))
    const meanEps = epsRaw.reduce((s, v) => s + v, 0) / n
    const stdEps = Math.max(1e-5, Math.sqrt(epsRaw.reduce((s, v) => s + (v - meanEps) ** 2, 0) / n))
    const liveEps = livePxA > 0 && livePxB > 0
      ? Math.log(livePxA) - (alpha + olsBeta * Math.log(livePxB))
      : epsRaw[n - 1]
    const liveResidual = liveEps - meanEps
    const zScore = liveResidual / stdEps
    const points = aligned.map((p, idx) => ({
      ...p,
      residualPct: (epsRaw[idx] - meanEps) * 100,
    }))
    return {
      rawRust: null,
      points,
      alpha,
      olsBeta,
      correlation: corr,
      stdEps,
      stdSpreadPct: stdEps * 100,
      liveResidualPct: liveResidual * 100,
      zScore,
      hurst: 0.45,
      halfLifeHours: 14.0,
      isMeanReverting: true,
      regimeLabel: 'Mean-Reverting (JS)',
      relChangePct: liveResidual * 100,
      signalState: Math.abs(zScore) >= 1.5 ? (zScore < 0 ? 'LONG_SPREAD' : 'SHORT_SPREAD') : 'WAIT_NEUTRAL',
      recommendedInvert: zScore > 1.5 ? true : zScore < -1.5 ? false : null,
      expectedReversionBps: Math.round(Math.abs(liveResidual) * 10_000),
      stopDivergenceBps: 240,
      confidence: Math.min(0.85, Math.abs(corr)),
    }
  }

  return {
    rawRust: null,
    points: aligned.map((p) => ({ ...p, residualPct: 0 })),
    alpha: 0,
    olsBeta: 1.0,
    correlation: 0,
    stdEps: 0.012,
    stdSpreadPct: 1.2,
    liveResidualPct: 0,
    zScore: 0,
    hurst: 0.50,
    halfLifeHours: 24.0,
    isMeanReverting: false,
    regimeLabel: 'Syncing WASM...',
    relChangePct: 0,
    signalState: 'WAIT_NEUTRAL',
    recommendedInvert: null,
    expectedReversionBps: 0,
    stopDivergenceBps: 240,
    confidence: 0,
  }
}

function withSoftTimeout(promise, ms = 3500) {
  return Promise.race([
    promise,
    new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms)),
  ])
}

export async function fetchLivePairTelemetry(symA, symB) {
  await ensureWasmLoaded()
  const client = getPhoenixClient()
  const [obARes, obBRes, canARes, canBRes, fundARes, fundBRes] = await Promise.allSettled([
    withSoftTimeout(getCachedOrderbook(client, symA), 3500),
    withSoftTimeout(getCachedOrderbook(client, symB), 3500),
    withSoftTimeout(getCachedCandles(client, symA, { timeframe: '1h', limit: 72, enableExternalSource: true }), 4000),
    withSoftTimeout(getCachedCandles(client, symB, { timeframe: '1h', limit: 72, enableExternalSource: true }), 4000),
    withSoftTimeout(getCachedFunding(client, symA), 3000),
    withSoftTimeout(getCachedFunding(client, symB), 3000),
  ])

  const bookA = obARes.status === 'fulfilled' ? extractL2Book(obARes.value) : null
  const bookB = obBRes.status === 'fulfilled' ? extractL2Book(obBRes.value) : null
  const candlesA = canARes.status === 'fulfilled' ? canARes.value : []
  const candlesB = canBRes.status === 'fulfilled' ? canBRes.value : []

  const lastFundA = fundARes.status === 'fulfilled' ? fundARes.value?.points?.slice(-1)?.[0] : null
  const lastFundB = fundBRes.status === 'fulfilled' ? fundBRes.value?.points?.slice(-1)?.[0] : null

  const pxA = bookA?.mid || Number.parseFloat(lastFundA?.markPrice) || Number(candlesA.slice(-1)?.[0]?.close) || 100
  const pxB = bookB?.mid || Number.parseFloat(lastFundB?.markPrice) || Number(candlesB.slice(-1)?.[0]?.close) || 100

  const stats = computePairStatisticalAnalytics(candlesA, candlesB, pxA, pxB)

  const rateHrBpsA = Number.parseFloat(lastFundA?.fundingRate) || 0
  const rateHrBpsB = Number.parseFloat(lastFundB?.fundingRate) || 0
  const fundingAprPctA = (rateHrBpsA * 24 * 365) / 100
  const fundingAprPctB = (rateHrBpsB * 24 * 365) / 100
  const netFundingHourlyBps = Number((rateHrBpsB - rateHrBpsA).toFixed(4))

  const synBid = bookA && bookB ? bookA.bestBid / bookB.bestAsk : pxA / pxB
  const synAsk = bookA && bookB ? bookA.bestAsk / bookB.bestBid : pxA / pxB
  const synMid = pxA / pxB
  const synSpreadBps = synMid > 0 ? ((synAsk - synBid) / synMid) * 10_000 : 2.5

  return {
    symA,
    symB,
    pxA,
    pxB,
    bookA: bookA || { bestBid: pxA * 0.9995, bestAsk: pxA * 1.0005, mid: pxA, spreadBps: 1.0, bids: [[pxA * 0.9995, 1000]], asks: [[pxA * 1.0005, 1000]] },
    bookB: bookB || { bestBid: pxB * 0.9995, bestAsk: pxB * 1.0005, mid: pxB, spreadBps: 1.0, bids: [[pxB * 0.9995, 1000]], asks: [[pxB * 1.0005, 1000]] },
    synBid,
    synAsk,
    synMid,
    synSpreadBps,
    fundingHourlyBpsA: rateHrBpsA,
    fundingHourlyBpsB: rateHrBpsB,
    netFundingHourlyBps,
    fundingAprPctA,
    fundingAprPctB,
    stats,
  }
}

/**
 * Scans all 5 flagship pairs using Beta-Adjusted Z-Score + Hurst + OU Half-Life
 * to rank the highest-edge mean-reverting Stat-Arb opportunity!
 */
function formatScannerSummary(preset, a, edgeScore) {
  const actionable = a.recommended_invert !== null && a.recommended_invert !== undefined && a.expected_reversion_bps > 14
  const recInvert = actionable ? Boolean(a.recommended_invert) : a.z_score > 0
  const signalLabel = !a.is_mean_reverting
    ? `Trending · H=${a.hurst.toFixed(2)}`
    : actionable
      ? recInvert
        ? `SIGNAL: Long ${preset.shortSym} (${a.z_score >= 0 ? '+' : ''}${a.z_score.toFixed(1)}σ)`
        : `SIGNAL: Long ${preset.longSym} (${a.z_score >= 0 ? '+' : ''}${a.z_score.toFixed(1)}σ)`
      : `Wait · Z ${a.z_score >= 0 ? '+' : ''}${a.z_score.toFixed(1)}σ`

  return {
    zScore: a.z_score,
    absZ: Math.abs(a.z_score),
    olsBeta: a.ols_beta,
    hurst: a.hurst,
    halfLifeHours: a.half_life_hours,
    isMeanReverting: a.is_mean_reverting,
    regimeLabel: a.regime_label,
    actionable,
    recommendedInvert: a.recommended_invert ?? null,
    suggestInvert: recInvert,
    confidence: a.confidence ?? 0,
    expectedReversionBps: a.expected_reversion_bps ?? 0,
    edgeScore,
    signalLabel,
  }
}

export async function scanTop5PairsSnapshot() {
  await ensureWasmLoaded()
  // Fast path: optional remote Rust targetsfi-api cached scanner (skipped when unset to avoid 503 console noise)
  if (import.meta.env?.VITE_TARGETSFI_API_URL) {
    try {
      const rustRows = await rustApi.scannerTop5()
      if (Array.isArray(rustRows) && rustRows.length > 0) {
        const byId = new Map(rustRows.map((r) => [r.id, r]))
        if (CURATED_PAIR_PRESETS.every((p) => byId.has(p.id))) {
          const summaries = {}
          let bestPresetId = CURATED_PAIR_PRESETS[0].id
          let bestEdgeScore = -1
          for (const p of CURATED_PAIR_PRESETS) {
            const r = byId.get(p.id)
            summaries[p.id] = formatScannerSummary(p, r.analytics, r.edge_score)
            if (r.edge_score > bestEdgeScore) {
              bestEdgeScore = r.edge_score
              bestPresetId = p.id
            }
          }
          return { summaries, bestPresetId }
        }
      }
    } catch { }
  }

  const client = getPhoenixClient()
  const candleEntries = []
  for (let i = 0; i < CORE_SYMBOLS.length; i += 4) {
    const batch = CORE_SYMBOLS.slice(i, i + 4)
    const batchRes = await Promise.allSettled(
      batch.map(async (sym) => [sym, await getCachedCandles(client, sym, { timeframe: '1h', limit: 72, enableExternalSource: true })]),
    )
    candleEntries.push(...batchRes)
    if (i + 4 < CORE_SYMBOLS.length) {
      await new Promise((r) => setTimeout(r, 40))
    }
  }
  const candleMap = new Map()
  for (const res of candleEntries) {
    if (res.status === 'fulfilled') candleMap.set(res.value[0], res.value[1])
  }

  const summaries = {}
  let bestPresetId = CURATED_PAIR_PRESETS[0].id
  let bestEdgeScore = -1

  for (const p of CURATED_PAIR_PRESETS) {
    const cA = candleMap.get(p.longSym) || []
    const cB = candleMap.get(p.shortSym) || []
    const st = computePairStatisticalAnalytics(cA, cB)
    const raw = st.rawRust || {
      z_score: st.zScore,
      ols_beta: st.olsBeta,
      hurst: st.hurst,
      half_life_hours: st.halfLifeHours,
      is_mean_reverting: st.isMeanReverting,
      regime_label: st.regimeLabel,
      recommended_invert: st.recommendedInvert,
      expected_reversion_bps: st.expectedReversionBps,
      confidence: st.confidence,
    }
    const netRevBps = Math.max(0, (raw.expected_reversion_bps || 0) - 14)
    const regimeMult = raw.is_mean_reverting ? 1.0 : 0.10
    const hurstWeight = Math.min(0.85, Math.max(0.10, 1 - raw.hurst))
    const hlDenom = Math.sqrt(Math.max(2, raw.half_life_hours))
    const edgeScore =
      raw.recommended_invert !== null && raw.recommended_invert !== undefined && netRevBps > 0
        ? 10 + ((netRevBps / 25) * hurstWeight * regimeMult) / hlDenom
        : (Math.abs(raw.z_score) * hurstWeight * regimeMult) / hlDenom

    summaries[p.id] = formatScannerSummary(p, raw, edgeScore)

    if (edgeScore > bestEdgeScore) {
      bestEdgeScore = edgeScore
      bestPresetId = p.id
    }
  }

  return { summaries, bestPresetId }
}

// ── 5. Exact Target Perp Sizing with Full L2 VWAP Walk & Fail-Closed Gates ───

export function snapUsdToTick(priceUsd, market) {
  const tick = Number(market?.usdTickSize) > 0 ? Number(market.usdTickSize) : 0.01
  return Math.round(priceUsd / tick) * tick
}

export function usdToPriceInTicks(priceUsd, market) {
  const tick = Number(market?.usdTickSize) > 0 ? Number(market.usdTickSize) : 0.01
  return BigInt(Math.max(1, Math.round(priceUsd / tick)))
}

function finiteNonNeg(val, fallback = 0) {
  const n = Number(val)
  return Number.isFinite(n) && n >= 0 ? n : fallback
}

function roundBps(n) {
  return Number(n.toFixed(2))
}

/** Fail-closed gate requiring expected reversion + net funding carry > Spread_A + Spread_B + 2*(PhoenixFee + FlightFee) + Slippage. */
export function evaluatePairNetEdge({
  expectedReversionBps,
  spreadABps,
  spreadBBps,
  phoenixFeeBps,
  flightFeeBps = PHOENIX_FLIGHT_FEE_BPS,
  slippageBps = 0,
  netFundingCarryBps = 0,
}) {
  const expRev = finiteNonNeg(expectedReversionBps, 0)
  const sA = finiteNonNeg(spreadABps, 0)
  const sB = finiteNonNeg(spreadBBps, 0)
  const phxFee = finiteNonNeg(phoenixFeeBps, 3.5)
  const fltFee = finiteNonNeg(flightFeeBps, PHOENIX_FLIGHT_FEE_BPS)
  const slip = finiteNonNeg(slippageBps, 0)
  const rawCarry = Number(netFundingCarryBps)
  const carryBps = Number.isFinite(rawCarry) ? Math.max(-500, Math.min(500, rawCarry)) : 0

  const totalCostBps = sA + sB + 2 * (phxFee + fltFee) + slip
  const grossEdgeBps = expRev + carryBps
  const netEdgeBps = grossEdgeBps - totalCostBps
  const passed = Number.isFinite(netEdgeBps) && grossEdgeBps > totalCostBps && netEdgeBps > 0
  const reason = passed
    ? ''
    : `Fail-closed Edge Gate: Reversion+Carry (${roundBps(grossEdgeBps)} bps) ≤ Total Cost (${roundBps(totalCostBps)} bps)`

  return {
    passed,
    expectedReversionBps: roundBps(expRev),
    netFundingCarryBps: roundBps(carryBps),
    spreadABps: roundBps(sA),
    spreadBBps: roundBps(sB),
    phoenixFeeBps: roundBps(phxFee),
    flightFeeBps: roundBps(fltFee),
    slippageBps: roundBps(slip),
    totalCostBps: roundBps(totalCostBps),
    netEdgeBps: roundBps(netEdgeBps),
    reason,
  }
}

export function computeSyntheticPairPlan({
  marketA,
  marketB,
  telemetry,
  marginUsd = 1000,
  leverage = 3,
  weighting = 'beta',
  executionStyle = 'fok',
  maxImpactBps = 45,
  allowOverride = false,
}) {
  if (!marketA || !marketB || marketA.symbol === marketB.symbol) {
    const edgeGate = evaluatePairNetEdge({ expectedReversionBps: 0, spreadABps: 0, spreadBBps: 0, phoenixFeeBps: 3.5 })
    return { valid: false, tradeableSignal: false, edgeGate, error: 'Invalid pair.' }
  }

  const wasm = getWasmSync()
  const isMaker = executionStyle === 'maker'
  const rawBookA = isMaker ? (telemetry?.bookA?.bids || []) : (telemetry?.bookA?.asks || [])
  const rawBookB = isMaker ? (telemetry?.bookB?.asks || []) : (telemetry?.bookB?.bids || [])
  const rawAsksA = rawBookA.map(([price, qty]) => ({ price: Number(price), qty: Number(qty) }))
  const rawBidsB = rawBookB.map(([price, qty]) => ({ price: Number(price), qty: Number(qty) }))
  const asksA = rawAsksA.length > 0 ? rawAsksA : [{ price: Number(marketA.priceUsd || 100), qty: 10_000 }]
  const bidsB = rawBidsB.length > 0 ? rawBidsB : [{ price: Number(marketB.priceUsd || 100), qty: 10_000 }]

  const numOr = (v, fb) => (v !== null && v !== undefined && Number.isFinite(Number(v)) ? Number(v) : fb)

  if (wasm?.wasm_compute_synthetic_pair_plan) {
    try {
      const specA = {
        symbol: marketA.symbol,
        usd_tick_size: numOr(marketA.usdTickSize, 0.01),
        base_lots_decimals: numOr(marketA.baseLotsDecimals, 2),
        taker_fee_bps: numOr(marketA.takerFeeBps, 3.5),
        maker_fee_bps: numOr(marketA.makerFeeBps, 0.5),
        max_leverage: numOr(marketA.maxLeverage, 20),
      }
      const specB = {
        symbol: marketB.symbol,
        usd_tick_size: numOr(marketB.usdTickSize, 0.01),
        base_lots_decimals: numOr(marketB.baseLotsDecimals, 2),
        taker_fee_bps: numOr(marketB.takerFeeBps, 3.5),
        maker_fee_bps: numOr(marketB.makerFeeBps, 0.5),
        max_leverage: numOr(marketB.maxLeverage, 20),
      }
      const rawMargin = Number(marginUsd)
      const cleanMargin = Number.isFinite(rawMargin) && rawMargin > 0 ? rawMargin : 100
      const maxPairLev = Math.max(1, Math.min(20, specA.max_leverage, specB.max_leverage))
      const cleanLev = Math.max(1, Math.min(maxPairLev, Math.trunc(Number(leverage) || 3)))
      const res = wasm.wasm_compute_synthetic_pair_plan(
        specA,
        specB,
        asksA,
        bidsB,
        Number(telemetry?.stats?.olsBeta) || 1.0,
        cleanMargin,
        cleanLev,
        weighting === 'equal' ? 'equal' : 'beta',
        executionStyle === 'maker' ? 'maker' : 'fok',
        telemetry?.stats?.rawRust || null,
        Number(maxImpactBps) || 45,
        Boolean(allowOverride),
      )

      const legA = res.leg_a
      const legB = res.leg_b
      const totalFeeUsd = res.total_fee_usd
      const netTpPnlUsd = res.net_tp_pnl_usd
      const netSlPnlUsd = res.net_sl_pnl_usd

      const fundA = telemetry?.fundingAprPctA || 0
      const fundB = telemetry?.fundingAprPctB || 0
      const exactNotionalA = legA?.notional_usd || 0
      const exactNotionalB = legB?.notional_usd || 0
      const requiredMarginUsd = Number(
        (((exactNotionalA / Math.max(1, specA.max_leverage)) + (exactNotionalB / Math.max(1, specB.max_leverage))) * 1.15).toFixed(2),
      )
      const effectiveLeverage = Number(((exactNotionalA + exactNotionalB) / cleanMargin).toFixed(1))
      const netCarryUsdPerYear = exactNotionalB * (fundB / 100) - exactNotionalA * (fundA / 100)
      const netCarryAprOnMarginPct = (netCarryUsdPerYear / cleanMargin) * 100

      const netFundingHourlyBps = Number(telemetry?.netFundingHourlyBps ?? 0)
      const expectedHoldHours = Math.min(72, Math.max(1, Number(telemetry?.stats?.halfLifeHours) || 12))
      const netFundingCarryBps = Number((netFundingHourlyBps * expectedHoldHours).toFixed(2))

      const edgeGate = evaluatePairNetEdge({
        expectedReversionBps: res.expected_reversion_bps,
        spreadABps: isMaker ? 0 : (telemetry?.bookA?.spreadBps ?? 1.0),
        spreadBBps: isMaker ? 0 : (telemetry?.bookB?.spreadBps ?? 1.0),
        phoenixFeeBps: isMaker
          ? (specA.maker_fee_bps + specB.maker_fee_bps) / 2
          : (specA.taker_fee_bps + specB.taker_fee_bps) / 2,
        flightFeeBps: PHOENIX_FLIGHT_FEE_BPS,
        slippageBps: isMaker ? 0 : (res.vwap_impact_bps || 0),
        netFundingCarryBps,
      })
      const marginBlocked = String(res.signal_gate_reason || '').startsWith('Min 1-lot')
      const tradeableSignal = !marginBlocked && Boolean(res.tradeable_signal) && edgeGate.passed
      const valid = !marginBlocked && (allowOverride ? true : tradeableSignal)
      const signalGateReason = marginBlocked
        ? res.signal_gate_reason
        : (!edgeGate.passed ? edgeGate.reason : (res.signal_gate_reason || ''))

      return {
        valid,
        tradeableSignal,
        signalGateReason,
        error: valid ? '' : (signalGateReason || res.error || ''),
        executionStyle,
        regimeWarning: signalGateReason,
        marginUsd: cleanMargin,
        requiredMarginUsd,
        effectiveLeverage,
        leverage: cleanLev,
        weighting,
        vwapImpactBps: res.vwap_impact_bps,
        expectedReversionBps: res.expected_reversion_bps,
        stopDivergenceBps: res.stop_divergence_bps,
        netFundingHourlyBps,
        netFundingCarryBps,
        totalCostBps: edgeGate.totalCostBps,
        netEdgeBps: edgeGate.netEdgeBps,
        edgeGate,
        netTpPnlUsd,
        netSlPnlUsd,
        rrRatio: res.rr_ratio,
        timeStopHours: res.time_stop_hours,
        totalFeeUsd,
        requiredSpreadReversionPct: res.required_spread_reversion_pct,
        netCarryAprOnMarginPct,
        exactTotalVolumeUsd: exactNotionalA + exactNotionalB,
        legA: legA
          ? {
            symbol: legA.symbol,
            side: 'LONG',
            entryPx: legA.entry_px,
            tpPx: legA.tp_px,
            slPx: legA.sl_px,
            fokLimitTicks: BigInt(legA.fok_limit_ticks),
            entryTicks: BigInt(legA.entry_ticks),
            tpTicks: BigInt(legA.tp_ticks),
            slTicks: BigInt(legA.sl_ticks),
            baseLots: Number(legA.base_lots),
            units: legA.units,
            decimals: marketA.baseLotsDecimals,
            notionalUsd: legA.notional_usd,
          }
          : null,
        legB: legB
          ? {
            symbol: legB.symbol,
            side: 'SHORT',
            entryPx: legB.entry_px,
            tpPx: legB.tp_px,
            slPx: legB.sl_px,
            fokLimitTicks: BigInt(legB.fok_limit_ticks),
            entryTicks: BigInt(legB.entry_ticks),
            tpTicks: BigInt(legB.tp_ticks),
            slTicks: BigInt(legB.sl_ticks),
            baseLots: Number(legB.base_lots),
            units: legB.units,
            decimals: marketB.baseLotsDecimals,
            notionalUsd: legB.notional_usd,
          }
          : null,
      }
    } catch (err) {
      const edgeGate = evaluatePairNetEdge({ expectedReversionBps: 0, spreadABps: 0, spreadBBps: 0, phoenixFeeBps: 3.5 })
      return { valid: false, tradeableSignal: false, edgeGate, error: err?.message || 'Rust WASM calculation error.' }
    }
  }

  const edgeGate = evaluatePairNetEdge({ expectedReversionBps: 0, spreadABps: 0, spreadBBps: 0, phoenixFeeBps: 3.5 })
  return {
    valid: false,
    tradeableSignal: false,
    edgeGate,
    signalGateReason: 'Initializing Rust WASM quantitative engine...',
    error: 'Initializing Rust WASM quantitative engine...',
  }
}

// ── 6. Referral 8199BEQA + Trader PDA On-Chain Check + SVM Compiler ───────────

export async function checkPhoenixWalletReferral(walletAddress, mainnetConnection = null) {
  const client = getPhoenixClient()
  let cachedTraderPda = ''
  try {
    cachedTraderPda = localStorage.getItem(getReferralStorageKey(walletAddress)) || ''
  } catch {
    // Ignore
  }

  let derivedPda = cachedTraderPda
  if (!derivedPda) {
    try {
      derivedPda = await client.pda.getTraderAddress({
        authority: walletAddress,
        traderPdaIndex: 0,
        subaccountIndex: 0,
      })
    } catch {
      // Ignore
    }
  }

  let onchainInitialized = false
  if (derivedPda && mainnetConnection) {
    try {
      const info = await mainnetConnection.getAccountInfo(new PublicKey(derivedPda), 'confirmed')
      onchainInitialized = Boolean(info && info.lamports > 0n)
    } catch {
      // Ignore RPC rate limit
    }
  }

  try {
    const res = await client.api.invite().checkWallet(walletAddress)
    const linked = Boolean(cachedTraderPda || onchainInitialized || res?.whitelisted || res?.invite_code_used)
    return { ok: true, linked, onchainInitialized, traderPda: derivedPda, data: res }
  } catch {
    return {
      ok: Boolean(cachedTraderPda || onchainInitialized),
      linked: Boolean(cachedTraderPda || onchainInitialized),
      onchainInitialized,
      traderPda: derivedPda,
    }
  }
}

export async function ensurePhoenixWalletSession(walletAddress, providerId = 'auto') {
  const cleanAddr = String(walletAddress || '').trim()
  if (!cleanAddr) throw new Error('Connect a Solana wallet first')
  const client = getPhoenixClient()
  const existing = await client.sessionManager?.getSession?.().catch(() => null)
  if (authenticatedWallet === cleanAddr && existing?.accessToken) {
    return client
  }
  const nonceRes = await client.auth.getWalletNonce(cleanAddr)
  const sig58 = await signWalletMessageBase58(nonceRes.message, providerId)
  await client.auth.loginWithWalletSignature(cleanAddr, sig58, nonceRes.nonce_id)
  authenticatedWallet = cleanAddr
  return client
}

export async function activatePhoenixReferral(
  walletAddress,
  referralCode = PHOENIX_REFERRAL_CODE,
  providerId = 'auto',
) {
  const cleanAddr = String(walletAddress || '').trim()
  if (PHOENIX_BUILDER_AUTHORITY && cleanAddr === PHOENIX_BUILDER_AUTHORITY) {
    throw new Error('Self-referral blocked by official Phoenix rules.')
  }
  const client = await ensurePhoenixWalletSession(cleanAddr, providerId)
  const res = await client.api.invite().activateReferral({
    authority: cleanAddr,
    referral_code: referralCode,
  })
  if (res?.trader_pda) {
    try {
      localStorage.setItem(getReferralStorageKey(cleanAddr), res.trader_pda)
    } catch {
      // Ignore
    }
  }
  return res
}

function kitInstructionToWeb3(ix) {
  return new TransactionInstruction({
    programId: new PublicKey(ix.programAddress),
    keys: (ix.accounts || []).map((acc) => ({
      pubkey: new PublicKey(acc.address),
      isSigner: acc.role === 2 || acc.role === 3,
      isWritable: acc.role === 1 || acc.role === 3,
    })),
    data: new Uint8Array(ix.data),
  })
}

async function resolveMainnetRpcBlockhash(externalConn = null) {
  if (externalConn && typeof externalConn.getLatestBlockhash === 'function') {
    try {
      const bh = await externalConn.getLatestBlockhash('confirmed')
      return {
        conn: externalConn,
        blockhash: bh.blockhash,
        lastValidBlockHeight: bh.lastValidBlockHeight,
        activeRpcUrl: externalConn.rpcEndpoint || MAINNET_RPC_URL,
      }
    } catch {
      return getLatestBlockhashWithFallback(PUBLIC_FALLBACK_RPC_URL)
    }
  }
  const url = typeof externalConn === 'string' && externalConn ? externalConn : MAINNET_RPC_URL
  return getLatestBlockhashWithFallback(url)
}

async function collectConditionalCancelWeb3Ixs(conn, client, phoenixProgramId, cleanAuth, traderAccount, mktSnaps) {
  if (!mktSnaps?.length) return []
  try {
    const condOrdersAddr = await client.pda.getConditionalOrdersAddress({ traderAccount })
    const preloadedInfo = await conn.getAccountInfo(new PublicKey(condOrdersAddr), 'confirmed').catch(() => null)
    if (!preloadedInfo?.data) return []
    const seenIndices = new Set()
    const out = []
    for (const mktSnap of mktSnaps) {
      if (!mktSnap) continue
      const activeConds = await findActiveConditionalOrdersForMarket(conn, condOrdersAddr, mktSnap, preloadedInfo)
      for (const entry of activeConds) {
        if (seenIndices.has(entry.index)) continue
        seenIndices.add(entry.index)
        out.push(
          kitInstructionToWeb3(
            buildCancelConditionalOrderIx({
              programAddress: phoenixProgramId,
              traderWallet: cleanAuth,
              traderAccount,
              orderbook: mktSnap.marketPubkey,
              traderConditionalOrders: condOrdersAddr,
              conditionalOrderIndex: entry.index,
              disableFirst: true,
              disableSecond: true,
            }),
          ),
        )
      }
    }
    return out
  } catch {
    return []
  }
}

export async function compileAtomicPairInstructions({
  authorityAddress,
  marketA,
  marketB,
  plan,
  action = 'open',
}) {
  const client = getPhoenixClient()
  const snap = await getExchangeSnap(client)
  cachedExchangeSnapshot = snap

  const snapA = snap.markets.find((m) => m.symbol === marketA.symbol)
  const snapB = snap.markets.find((m) => m.symbol === marketB.symbol)
  if (!snapA || !snapB) {
    throw new Error(`Markets ${marketA.symbol}/${marketB.symbol} unavailable`)
  }

  const traderAccount = await client.pda.getTraderAddress({
    authority: authorityAddress,
    traderPdaIndex: 0,
    subaccountIndex: 0,
  })

  const sharedBaseA = {
    trader: authorityAddress,
    traderAccount,
    perpAssetMap: snap.exchange.perpAssetMap,
    orderbook: snapA.marketPubkey,
    splineCollection: snapA.splinePubkey,
    activeTraderBuffer: snap.exchange.activeTraderBuffer,
    globalTraderIndex: snap.exchange.globalTraderIndex,
  }
  const sharedBaseB = {
    ...sharedBaseA,
    orderbook: snapB.marketPubkey,
    splineCollection: snapB.splinePubkey,
  }

  const baseId = (Math.floor(Date.now() / 1000) % 60) * 2 + 1
  const nowBig = BigInt(Date.now())
  let kitIxs = []

  if (action === 'close') {
    const symA = snapA.symbol || marketA.symbol
    const symB = snapB.symbol || marketB.symbol
    const [freshObA, freshObB] = await Promise.allSettled([
      Promise.race([
        getCachedOrderbook(client, symA),
        new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 1500)),
      ]),
      Promise.race([
        getCachedOrderbook(client, symB),
        new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 1500)),
      ]),
    ])
    const usdTickA = calcUsdTickSize(snapA.tickSize ?? marketA.rawTickSize ?? 100, snapA.baseLotsDecimals ?? marketA.baseLotsDecimals ?? 2)
    const usdTickB = calcUsdTickSize(snapB.tickSize ?? marketB.rawTickSize ?? 100, snapB.baseLotsDecimals ?? marketB.baseLotsDecimals ?? 2)
    const liveBidA = freshObA.status === 'fulfilled'
      ? Number(freshObA.value?.bids?.[0]?.price ?? freshObA.value?.bids?.[0]?.[0] ?? 0)
      : 0
    const liveAskB = freshObB.status === 'fulfilled'
      ? Number(freshObB.value?.asks?.[0]?.price ?? freshObB.value?.asks?.[0]?.[0] ?? 0)
      : 0
    const refPxA = liveBidA > 0 ? liveBidA : (Number(marketA?.markPrice) > 0 ? Number(marketA.markPrice) : 0)
    const refPxB = liveAskB > 0 ? liveAskB : (Number(marketB?.markPrice) > 0 ? Number(marketB.markPrice) : 0)
    const closeTicksA = computeProtectiveCloseTicks(true, refPxA, usdTickA, 150n)
    const closeTicksB = computeProtectiveCloseTicks(false, refPxB, usdTickB, 150n)

    const closeIocA = buildPlaceMarketOrderIx({
      ...sharedBaseA,
      orderPacket: {
        side: Side.Ask,
        priceInTicks: closeTicksA,
        numBaseLots: BigInt(plan.legA.baseLots),
        numQuoteLots: null,
        minBaseLotsToFill: 0n,
        minQuoteLotsToFill: 0n,
        selfTradeBehavior: SelfTradeBehavior.DecrementTake,
        matchLimit: null,
        clientOrderId: nowBig,
        lastValidSlot: null,
        orderFlags: OrderFlags.ReduceOnly,
        cancelExisting: true,
      },
    })
    const closeIocB = buildPlaceMarketOrderIx({
      ...sharedBaseB,
      orderPacket: {
        side: Side.Bid,
        priceInTicks: closeTicksB,
        numBaseLots: BigInt(plan.legB.baseLots),
        numQuoteLots: null,
        minBaseLotsToFill: 0n,
        minQuoteLotsToFill: 0n,
        selfTradeBehavior: SelfTradeBehavior.DecrementTake,
        matchLimit: null,
        clientOrderId: nowBig + 1n,
        lastValidSlot: null,
        orderFlags: OrderFlags.ReduceOnly,
        cancelExisting: true,
      },
    })
    const [wrappedCloseA, wrappedCloseB] = await Promise.all([
      maybeWrapWithFlight(closeIocA, authorityAddress, client, snap),
      maybeWrapWithFlight(closeIocB, authorityAddress, client, snap),
    ])
    kitIxs = [wrappedCloseA, wrappedCloseB]
  } else if (plan.executionStyle === 'fok') {
    const lotsA = BigInt(plan.legA.baseLots)
    const lotsB = BigInt(plan.legB.baseLots)

    // Refresh live L2 top-of-book (1.5s ceiling) so FOK limit ticks never fail with OrderIocMinimumNotMet (24578) on volatile moves
    const symA = snapA.symbol || marketA.symbol
    const symB = snapB.symbol || marketB.symbol
    const [freshObA, freshObB] = await Promise.allSettled([
      Promise.race([
        getCachedOrderbook(client, symA),
        new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 1500)),
      ]),
      Promise.race([
        getCachedOrderbook(client, symB),
        new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 1500)),
      ]),
    ])
    const usdTickA = calcUsdTickSize(snapA.tickSize ?? marketA.rawTickSize ?? 100, snapA.baseLotsDecimals ?? marketA.baseLotsDecimals ?? 2)
    const usdTickB = calcUsdTickSize(snapB.tickSize ?? marketB.rawTickSize ?? 100, snapB.baseLotsDecimals ?? marketB.baseLotsDecimals ?? 2)
    const liveAskA = freshObA.status === 'fulfilled' ? Number(freshObA.value?.asks?.[0]?.price ?? freshObA.value?.asks?.[0]?.[0] ?? 0) : 0
    const liveBidB = freshObB.status === 'fulfilled' ? Number(freshObB.value?.bids?.[0]?.price ?? freshObB.value?.bids?.[0]?.[0] ?? 0) : 0
    const fokTicksA = liveAskA > 0
      ? BigInt(Math.max(1, Math.ceil((liveAskA * 1.005) / usdTickA)))
      : (plan.legA.fokLimitTicks * 10050n) / 10000n
    const rawFokB = liveBidB > 0
      ? BigInt(Math.max(1, Math.floor((liveBidB * 0.995) / usdTickB)))
      : (plan.legB.fokLimitTicks * 9950n) / 10000n
    const fokTicksB = rawFokB > 0n ? rawFokB : 1n

    const fokA = buildPlaceMarketOrderIx({
      ...sharedBaseA,
      orderPacket: {
        side: Side.Bid,
        priceInTicks: fokTicksA,
        numBaseLots: lotsA,
        numQuoteLots: null,
        minBaseLotsToFill: lotsA,
        minQuoteLotsToFill: 0n,
        selfTradeBehavior: SelfTradeBehavior.DecrementTake,
        matchLimit: null,
        clientOrderId: nowBig,
        lastValidSlot: null,
        orderFlags: OrderFlags.None,
        cancelExisting: false,
      },
    })

    const fokB = buildPlaceMarketOrderIx({
      ...sharedBaseB,
      orderPacket: {
        side: Side.Ask,
        priceInTicks: fokTicksB,
        numBaseLots: lotsB,
        numQuoteLots: null,
        minBaseLotsToFill: lotsB,
        minQuoteLotsToFill: 0n,
        selfTradeBehavior: SelfTradeBehavior.DecrementTake,
        matchLimit: null,
        clientOrderId: nowBig + 1n,
        lastValidSlot: null,
        orderFlags: OrderFlags.None,
        cancelExisting: false,
      },
    })

    const slA = plan.legA.slTicks
      ? await client.ixs.buildPlacePositionConditionalOrder({
        authority: authorityAddress,
        symbol: marketA.symbol,
        lessTriggerOrder: {
          triggerDirection: Direction.LessThan,
          tradeSide: Side.Ask,
          orderKind: StopLossOrderKind.IOC,
          triggerPrice: plan.legA.slTicks,
          executionPrice: null,
        },
        sizePercent: 100,
      })
      : null

    const slB = plan.legB.slTicks
      ? await client.ixs.buildPlacePositionConditionalOrder({
        authority: authorityAddress,
        symbol: marketB.symbol,
        greaterTriggerOrder: {
          triggerDirection: Direction.GreaterThan,
          tradeSide: Side.Bid,
          orderKind: StopLossOrderKind.IOC,
          triggerPrice: plan.legB.slTicks,
          executionPrice: null,
        },
        sizePercent: 100,
      })
      : null

    // Wrap only FOK entry instructions with Flight Builder attribution; keep SLs unwrapped for MTU headroom
    const [wrappedFokA, wrappedFokB] = await Promise.all([
      maybeWrapWithFlight(fokA, authorityAddress, client, snap),
      maybeWrapWithFlight(fokB, authorityAddress, client, snap),
    ])
    kitIxs = [wrappedFokA, wrappedFokB, ...(slA ? [slA] : []), ...(slB ? [slB] : [])]
  } else {
    const makerA = buildPlaceMultiLimitOrderV2Ix({
      ...sharedBaseA,
      multipleOrderPacket: {
        bids: [{
          priceInTicks: plan.legA.entryTicks,
          sizeInBaseLots: BigInt(plan.legA.baseLots),
          lastValidSlot: null,
          flags: CondensedOrderFlags.Slide,
        }],
        asks: [],
        clientOrderId: nowBig,
        scaleSetId: encodeScaleSetTag(baseId, false),
      },
    })

    const makerB = buildPlaceMultiLimitOrderV2Ix({
      ...sharedBaseB,
      multipleOrderPacket: {
        bids: [],
        asks: [{
          priceInTicks: plan.legB.entryTicks,
          sizeInBaseLots: BigInt(plan.legB.baseLots),
          lastValidSlot: null,
          flags: CondensedOrderFlags.Slide,
        }],
        clientOrderId: nowBig + 1n,
        scaleSetId: encodeScaleSetTag(baseId + 1, false),
      },
    })

    const [wrappedMakerA, wrappedMakerB] = await Promise.all([
      maybeWrapWithFlight(makerA, authorityAddress, client, snap),
      maybeWrapWithFlight(makerB, authorityAddress, client, snap),
    ])
    kitIxs = [wrappedMakerA, wrappedMakerB]
  }

  const web3Ixs = kitIxs.map(kitInstructionToWeb3)
  const probeMsg = new TransactionMessage({
    payerKey: new PublicKey(authorityAddress),
    recentBlockhash: '11111111111111111111111111111111',
    instructions: [
      ComputeBudgetProgram.setComputeUnitLimit({ units: 450_000 }),
      ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 15_000 }),
      ...web3Ixs,
    ],
  }).compileToV0Message()
  const wireBytesLength = new VersionedTransaction(probeMsg).serialize().byteLength

  return {
    traderAccount,
    snap,
    snapA,
    snapB,
    web3Ixs,
    phoenixIxCount: web3Ixs.length,
    staticAccountsCount: probeMsg.staticAccountKeys.length,
    wireBytesLength,
  }
}

export async function buildAtomicPairMainnetTx({
  account,
  marketA,
  marketB,
  plan,
  action = 'open',
  connection: externalConn = null,
}) {
  const payer = new PublicKey(String(account || '').trim())
  if (!plan?.valid) throw new Error(plan?.error || 'Invalid pair')

  const compiled = await compileAtomicPairInstructions({
    authorityAddress: payer.toBase58(),
    marketA,
    marketB,
    plan,
    action,
  })

  const { conn, blockhash, lastValidBlockHeight, activeRpcUrl } = await resolveMainnetRpcBlockhash(externalConn)
  const client = getPhoenixClient()
  const snap = compiled.snap || cachedExchangeSnapshot
  const phoenixProgramId = resolvePhoenixProgramId(snap, client)

  const extraPreIxs = []
  let condCancelIxs = []
  if (action === 'open' && plan.executionStyle === 'fok') {
    const condOrdersAddr = await client.pda.getConditionalOrdersAddress({ traderAccount: compiled.traderAccount })
    const condInfo = await conn.getAccountInfo(new PublicKey(condOrdersAddr)).catch(() => null)
    if (!condInfo) {
      extraPreIxs.push(
        kitInstructionToWeb3(
          buildCreateConditionalOrdersAccountIx({
            payer: payer.toBase58(),
            traderWallet: payer.toBase58(),
            traderAccount: compiled.traderAccount,
            traderConditionalOrders: condOrdersAddr,
            capacity: 8,
          })
        )
      )
    }
  } else if (action === 'close') {
    condCancelIxs = await collectConditionalCancelWeb3Ixs(
      conn,
      client,
      phoenixProgramId,
      payer.toBase58(),
      compiled.traderAccount,
      [compiled.snapA, compiled.snapB],
    )
  }

  const priorityFeeMicroLamports = await estimatePriorityFeeMicroLamports(conn)

  const compileWithBudget = (units, bh, lookupTables = [], includeCondCancels = true) => {
    const postIxs = includeCondCancels ? condCancelIxs : []
    const msg = new TransactionMessage({
      payerKey: payer,
      recentBlockhash: bh,
      instructions: [
        ComputeBudgetProgram.setComputeUnitLimit({ units }),
        ComputeBudgetProgram.setComputeUnitPrice({ microLamports: priorityFeeMicroLamports }),
        ...extraPreIxs,
        ...compiled.web3Ixs,
        ...postIxs,
      ],
    }).compileToV0Message(lookupTables)
    const vtx = new VersionedTransaction(msg)
    return { tx: vtx, wireBytes: vtx.serialize().byteLength }
  }

  let includeCondCancels = condCancelIxs.length > 0
  let lookupTables = []
  let probe = compileWithBudget(1_400_000, blockhash, lookupTables, includeCondCancels)
  if (probe.wireBytes >= 1050) {
    lookupTables = await resolvePhoenixLookupTables(conn, snap)
    if (lookupTables.length > 0) {
      probe = compileWithBudget(1_400_000, blockhash, lookupTables, includeCondCancels)
    }
  }
  if (probe.wireBytes > 1232 && includeCondCancels) {
    includeCondCancels = false
    probe = compileWithBudget(1_400_000, blockhash, lookupTables, false)
  }
  if (probe.wireBytes > 1232) {
    throw new Error(`Transaction exceeds Solana 1232-byte MTU (${probe.wireBytes} bytes)`)
  }

  const sim = await simulateMainnetTransaction(probe.tx, conn).catch(() => ({ ok: false, unitsConsumed: 0 }))
  const cuConsumed = Number(sim.unitsConsumed || 0)
  const computeUnits = sim.ok && cuConsumed > 0
    ? Math.min(1_400_000, Math.max(250_000, Math.ceil(cuConsumed * 1.25)))
    : 550_000
  const freshBh = await conn.getLatestBlockhash('confirmed').catch(() => null)
  const finalBlockhash = freshBh?.blockhash || blockhash
  const finalLastValidBlockHeight = freshBh?.lastValidBlockHeight ?? lastValidBlockHeight
  const finalBuilt = compileWithBudget(computeUnits, finalBlockhash, lookupTables, includeCondCancels)
  compiled.wireBytesLength = finalBuilt.wireBytes

  return {
    transaction: finalBuilt.tx,
    blockhash: finalBlockhash,
    lastValidBlockHeight: finalLastValidBlockHeight,
    activeRpcUrl,
    computeUnits,
    priorityFeeMicroLamports,
    altUsed: lookupTables.length > 0,
    conditionalCancelledCount: includeCondCancels ? condCancelIxs.length : 0,
    conditionalCancelDeferred: !includeCondCancels && condCancelIxs.length > 0,
    simulation: sim,
    phoenixProgramId,
    flightProgramId: PHOENIX_FLIGHT_PROGRAM_ID,
    compiled,
  }
}

export async function buildAtomicPairDevnetTx({
  account,
  marketA,
  marketB,
  plan,
  action = 'open',
  sessionDay = 1,
  connection: externalConn = null,
}) {
  const payer = new PublicKey(String(account || '').trim())
  if (!plan?.valid) throw new Error(plan?.error || 'Invalid pair')

  const compiled = await compileAtomicPairInstructions({
    authorityAddress: payer.toBase58(),
    marketA,
    marketB,
    plan,
    action,
  })

  const memoPayload = {
    app: 'TargetsFi:TargetPerp:v2',
    ref: PHOENIX_REFERRAL_CODE,
    act: action,
    mode: plan.executionStyle,
    day: sessionDay,
    pair: `${plan.legA.symbol}/${plan.legB.symbol}`,
    volUsd: Number(plan.exactTotalVolumeUsd.toFixed(2)),
    vwapBps: Number(plan.vwapImpactBps.toFixed(2)),
    tpUsd: Number(plan.netTpPnlUsd.toFixed(2)),
    phxIxs: compiled.phoenixIxCount,
    phxBytes: compiled.wireBytesLength,
    ts: Math.floor(Date.now() / 1000),
  }

  const memoBytes = new TextEncoder().encode(JSON.stringify(memoPayload))
  const conn = externalConn || new Connection(DEVNET_RPC_URL, 'confirmed')
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash('confirmed')

  const msg = new TransactionMessage({
    payerKey: payer,
    recentBlockhash: blockhash,
    instructions: [
      ComputeBudgetProgram.setComputeUnitLimit({ units: 180_000 }),
      SystemProgram.transfer({ fromPubkey: payer, toPubkey: payer, lamports: 0 }),
      new TransactionInstruction({
        programId: SPL_MEMO_PROGRAM_ID,
        keys: [{ pubkey: payer, isSigner: true, isWritable: false }],
        data: memoBytes,
      }),
    ],
  }).compileToV0Message()

  return {
    transaction: new VersionedTransaction(msg),
    blockhash,
    lastValidBlockHeight,
    compiled,
    memoPayload,
  }
}

// ── 8. Microstructure: L2 DOM + HVN + Heavy Absorption ────────────────────────

export async function fetchMarketMicrostructure(symbol) {
  const client = getPhoenixClient()
  const [obRes, fillsRes] = await Promise.allSettled([
    getCachedOrderbook(client, symbol),
    getCachedFills(client, symbol),
  ])

  const ob = obRes.status === 'fulfilled' ? obRes.value : null
  const rawBids = (ob?.bids || []).slice(0, 12).map((l) => [Number(l[0]), Number(l[1])]).filter((l) => l[0] > 0 && l[1] > 0)
  const rawAsks = (ob?.asks || []).slice(0, 12).map((l) => [Number(l[0]), Number(l[1])]).filter((l) => l[0] > 0 && l[1] > 0)

  const bestBid = rawBids[0]?.[0] || 0
  const bestAsk = rawAsks[0]?.[0] || 0
  const mid = bestBid > 0 && bestAsk > 0 ? (bestBid + bestAsk) / 2 : Number(ob?.mid) || 0

  const allQtys = [...rawBids, ...rawAsks].map((l) => l[1]).sort((a, b) => a - b)
  const medianQty = allQtys.length > 0 ? allQtys[Math.floor(allQtys.length / 2)] : 0
  const maxBookQty = allQtys.length > 0 ? allQtys[allQtys.length - 1] : 1

  let cumBidUsd = 0
  const bids = rawBids.map(([px, qty]) => {
    const usd = px * qty
    cumBidUsd += usd
    return {
      price: px,
      qty,
      usd,
      cumUsd: cumBidUsd,
      barPct: Math.min(100, (qty / maxBookQty) * 100),
      isWall: medianQty > 0 && qty >= medianQty * 2.2,
    }
  })

  let cumAskUsd = 0
  const asks = rawAsks.map(([px, qty]) => {
    const usd = px * qty
    cumAskUsd += usd
    return {
      price: px,
      qty,
      usd,
      cumUsd: cumAskUsd,
      barPct: Math.min(100, (qty / maxBookQty) * 100),
      isWall: medianQty > 0 && qty >= medianQty * 2.2,
    }
  })

  const obiDenom = cumBidUsd + cumAskUsd
  const obiPct = obiDenom > 0 ? ((cumBidUsd - cumAskUsd) / obiDenom) * 100 : 0

  // HVN + Heavy Absorption from live fills
  const fills = fillsRes.status === 'fulfilled' ? (fillsRes.value?.data || []) : []
  let buyVolUsd = 0
  let sellVolUsd = 0
  const parsedFills = []

  for (const f of fills) {
    const px = Number(f.price)
    const bq = Math.abs(Number(f.baseQty))
    const qq = Number(f.quoteQty)
    if (!(px > 0 && bq > 0)) continue
    const isBuy = Number(f.baseQty) > 0 || qq < 0
    const usd = Math.abs(qq) || px * bq
    if (isBuy) buyVolUsd += usd
    else sellVolUsd += usd
    parsedFills.push({ px, bq, usd, isBuy })
  }

  // Bucket into 8 price bins for HVN histogram
  let hvnBins = []
  let pocPrice = mid
  if (parsedFills.length > 0) {
    const prices = parsedFills.map((f) => f.px)
    const minP = Math.min(...prices)
    const maxP = Math.max(...prices)
    const binCount = 8
    const step = maxP > minP ? (maxP - minP) / binCount : Math.max(mid * 0.001, 0.01)

    const bins = Array.from({ length: binCount }, (_, idx) => ({
      low: minP + idx * step,
      high: minP + (idx + 1) * step,
      mid: minP + (idx + 0.5) * step,
      buyUsd: 0,
      sellUsd: 0,
      totalUsd: 0,
    }))

    for (const f of parsedFills) {
      const idx = Math.min(binCount - 1, Math.max(0, Math.floor((f.px - minP) / step)))
      if (f.isBuy) bins[idx].buyUsd += f.usd
      else bins[idx].sellUsd += f.usd
      bins[idx].totalUsd += f.usd
    }

    const maxBinUsd = Math.max(1, ...bins.map((b) => b.totalUsd))
    const sortedVols = [...bins].map((b) => b.totalUsd).sort((a, b) => b - a)
    const hvnThreshold = sortedVols[1] ?? sortedVols[0] ?? 0
    const pocBin = bins.reduce((best, cur) => (cur.totalUsd > best.totalUsd ? cur : best), bins[0])
    pocPrice = pocBin?.mid || mid

    hvnBins = bins
      .slice()
      .reverse()
      .map((b) => ({
        ...b,
        pctOfMax: Math.min(100, (b.totalUsd / maxBinUsd) * 100),
        isHvn: b.totalUsd > 0 && b.totalUsd >= hvnThreshold,
        isPoc: b === pocBin && b.totalUsd > 0,
      }))
  }

  // Heavy Absorption signal: strong taker aggression absorbed by resting L2 wall
  const topBidWall = bids.slice(0, 4).some((b) => b.isWall)
  const topAskWall = asks.slice(0, 4).some((a) => a.isWall)
  const totalFillUsd = buyVolUsd + sellVolUsd
  const cvdDeltaUsd = buyVolUsd - sellVolUsd
  const buyShare = totalFillUsd > 0 ? buyVolUsd / totalFillUsd : 0.5

  let absorptionState = 'BALANCED'
  let absorptionLabel = 'Balanced Flow'
  let absorptionIntensity = Math.round(Math.abs(buyShare - 0.5) * 200)

  if (sellVolUsd > buyVolUsd * 1.35 && (topBidWall || obiPct > 12)) {
    absorptionState = 'SELL_ABSORPTION'
    absorptionLabel = 'Heavy Bid Absorption (Support)'
    absorptionIntensity = Math.min(100, Math.round((sellVolUsd / Math.max(1, totalFillUsd)) * 100))
  } else if (buyVolUsd > sellVolUsd * 1.35 && (topAskWall || obiPct < -12)) {
    absorptionState = 'BUY_ABSORPTION'
    absorptionLabel = 'Heavy Ask Absorption (Resistance)'
    absorptionIntensity = Math.min(100, Math.round((buyVolUsd / Math.max(1, totalFillUsd)) * 100))
  }

  return {
    symbol,
    mid,
    bestBid,
    bestAsk,
    bids,
    asks,
    cumBidUsd,
    cumAskUsd,
    obiPct: Number(obiPct.toFixed(1)),
    hvnBins,
    pocPrice,
    cvdDeltaUsd: Number(cvdDeltaUsd.toFixed(0)),
    buyVolUsd: Number(buyVolUsd.toFixed(0)),
    sellVolUsd: Number(sellVolUsd.toFixed(0)),
    absorptionState,
    absorptionLabel,
    absorptionIntensity,
  }
}

// ── 9. Live Phoenix Trader Account State, CancelAll & Pre-Flight Sim ──────────

const phoenixCache = new Map()
const phoenixInFlight = new Map()

function cachedPhoenixFetch(key, ttlMs, fn, force = false) {
  const now = Date.now()
  if (!force && phoenixCache.has(key)) {
    const entry = phoenixCache.get(key)
    if (now < entry.expiresAt) return Promise.resolve(entry.value)
    phoenixCache.delete(key)
  }
  if (!force && phoenixInFlight.has(key)) return phoenixInFlight.get(key)
  const p = Promise.resolve()
    .then(fn)
    .then((val) => {
      phoenixCache.set(key, { value: val, expiresAt: Date.now() + ttlMs })
      return val
    })
    .finally(() => {
      phoenixInFlight.delete(key)
    })
  phoenixInFlight.set(key, p)
  return p
}

export async function fetchLivePhoenixAccountState(authorityAddress, { force = false } = {}) {
  const cleanAddr = String(authorityAddress || '').trim()
  if (!cleanAddr) return null

  return cachedPhoenixFetch(`acct:${cleanAddr}`, 4_000, async () => {
  const client = getPhoenixClient()
  const traderAccount = await client.pda.getTraderAddress({
    authority: cleanAddr,
    traderPdaIndex: 0,
    subaccountIndex: 0,
  })

  // V1TradersClient.getTraderStateSnapshot expects the wallet `authority`, NOT the derived PDA!
  const snapRes = await client.api.traders().getTraderStateSnapshot(cleanAddr).catch(() => null)
  const snapshot = snapRes?.snapshot || null
  const isInitialized = Boolean(snapshot && snapshot.capabilities?.state !== 'uninitialized')
  const subaccounts = Array.isArray(snapshot?.subaccounts) ? snapshot.subaccounts : []

  const toUsd = (v) => {
    if (v && typeof v === 'object') {
      if (v.ui !== undefined) {
        const ui = Number(v.ui)
        return Number.isFinite(ui) ? ui : 0
      }
      if (v.value !== undefined) {
        const raw = Number(v.value)
        const dec = Number(v.decimals ?? 6)
        return Number.isFinite(raw) ? raw / 10 ** dec : 0
      }
    }
    const n = Number(v)
    return Number.isFinite(n) ? n : 0
  }

  let equityUsd = 0
  let freeCollateralUsd = 0
  let marginUsedUsd = 0
  let maintenanceMarginUsd = 0
  let collateralBalanceUsd = 0
  let isolatedCollateralUsd = 0
  let unrealizedPnlUsd = 0
  let accumulatedFundingUsd = 0
  let totalExposureUsd = 0
  let riskState = 'healthy'
  let riskTier = 'safe'

  const snapExch = await getExchangeSnap(client).catch(() => null)
  if (snapExch) cachedExchangeSnapshot = snapExch
  const exchMkts = Array.isArray(snapExch?.markets) ? snapExch.markets : []
  const mktMetaMap = new Map(exchMkts.map((m) => [String(m.symbol || '').toUpperCase(), m]))

  const openPositions = []
  const openOrders = []
  const balances = []

  for (const sub of subaccounts) {
    const subIdx = Number(sub?.subaccountIndex ?? 0)
    const margin = sub?.margin || {}
    const subEq = toUsd(margin.portfolioValue ?? sub?.totalEquity ?? 0)
    const subUpnl = toUsd(margin.unrealizedPnl ?? sub?.unrealizedPnl ?? 0)
    const subCollateral = sub?.collateral !== undefined
      ? Number(sub.collateral) / 1e6
      : (toUsd(margin.effectiveCollateral ?? 0) - subUpnl)
    const subIsolated = toUsd(margin.isolatedCollateral ?? 0)

    equityUsd += subEq
    freeCollateralUsd += toUsd(
      margin.withdrawableQuoteCollateral ?? margin.effectiveCollateral ?? sub?.freeCollateral ?? 0,
    )
    marginUsedUsd += toUsd(margin.initialMargin ?? sub?.initialMarginRequirement ?? 0)
    maintenanceMarginUsd += toUsd(margin.maintenanceMargin ?? 0)
    collateralBalanceUsd += Number.isFinite(subCollateral) ? subCollateral : 0
    isolatedCollateralUsd += subIsolated
    unrealizedPnlUsd += subUpnl
    accumulatedFundingUsd +=
      toUsd(margin.accumulatedFunding ?? 0) + toUsd(margin.unsettledFundingOwed ?? 0)

    if (margin.riskState && margin.riskState !== 'healthy') riskState = String(margin.riskState)
    if (margin.riskTier && margin.riskTier !== 'safe') riskTier = String(margin.riskTier)

    if (Number.isFinite(subCollateral) && Math.abs(subCollateral) > 1e-6) {
      balances.push({
        asset: 'USDC',
        subaccountIndex: subIdx,
        balance: Number(subCollateral.toFixed(6)),
        valueUsd: Number(subCollateral.toFixed(2)),
      })
    }
    if (Array.isArray(sub?.spotCollaterals)) {
      for (const sc of sub.spotCollaterals) {
        const rawBal = Number(sc?.balance ?? 0)
        const dec = Number(sc?.decimals ?? 6)
        const amt = rawBal / 10 ** dec
        if (Math.abs(amt) > 1e-9) {
          balances.push({
            asset: String(sc.symbol || 'SPOT'),
            subaccountIndex: subIdx,
            balance: amt,
            valueUsd: toUsd(sc.value ?? sc.usdValue ?? 0),
          })
        }
      }
    }

    const marginPositions = margin.positions || {}
    if (Array.isArray(sub?.positions)) {
      for (const p of sub.positions) {
        const sym = String(p.symbol || p.marketSymbol || p.assetId || '')
        const mktMeta = mktMetaMap.get(sym.toUpperCase())
        const lotDec = Number(mktMeta?.baseLotsDecimals ?? 2)
        const usdTick = (Number(mktMeta?.tickSize) || 100) * Math.pow(10, lotDec - 6)
        const rawUnits = Number(p.basePositionUnits ?? NaN)
        const fallbackUnits = Number(p.basePositionLots ?? p.baseLots ?? p.size ?? 0) / Math.pow(10, lotDec)
        const signedSize = Number.isFinite(rawUnits) ? rawUnits : fallbackUnits
        const absSize = Math.abs(signedSize)
        if (absSize <= 1e-9) continue

        const mPos = marginPositions[sym] || marginPositions[sym.toUpperCase()] || {}
        const entryPx =
          Number(p.entryPriceUsd ?? p.entryPrice ?? 0) ||
          Number(p.entryPriceTicks ?? 0) * usdTick
        const posValUsd = Math.abs(toUsd(mPos.positionValue ?? 0))
        const markPx = posValUsd > 0 ? posValUsd / absSize : entryPx
        const positionValueUsd = posValUsd > 0 ? posValUsd : absSize * markPx
        totalExposureUsd += positionValueUsd

        const uPnl = Number(((signedSize >= 0 ? markPx - entryPx : entryPx - markPx) * absSize).toFixed(2))
        const liqPxRaw = toUsd(mPos.liquidationPrice ?? p.liquidationPrice ?? 0)
        const liqPx = liqPxRaw > 0 ? liqPxRaw : 0
        const posMarginUsd = toUsd(mPos.initialMargin ?? mPos.positionInitialMargin ?? 0)
        const levBase = subEq > 0 ? subEq : equityUsd
        const leverage = levBase > 0
          ? Number((positionValueUsd / levBase).toFixed(1))
          : (posMarginUsd > 0 ? Number((positionValueUsd / posMarginUsd).toFixed(1)) : 0)
        const fundingUsd =
          (Number(p.accumulatedFundingQuoteLots ?? 0) + Number(p.unsettledFundingQuoteLots ?? 0)) / 1e6

        const activeTp = [...(p.conditionalTakeProfitTriggers || []), ...(p.takeProfitTriggers || [])]
          .find((t) => !t.status || t.status === 'active')
        const activeSl = [...(p.conditionalStopLossTriggers || []), ...(p.stopLossTriggers || [])]
          .find((t) => !t.status || t.status === 'active')
        const tpTicks = Number(activeTp?.trigger?.triggerPriceTicks ?? activeTp?.triggerPriceTicks ?? 0)
        const slTicks = Number(activeSl?.trigger?.triggerPriceTicks ?? activeSl?.triggerPriceTicks ?? 0)
        const tpPrice = tpTicks > 0 ? Number((tpTicks * usdTick).toFixed(4)) : null
        const slPrice = slTicks > 0 ? Number((slTicks * usdTick).toFixed(4)) : null

        openPositions.push({
          symbol: sym,
          subaccountIndex: subIdx,
          side: signedSize >= 0 ? 'LONG' : 'SHORT',
          size: absSize,
          positionValueUsd: Number(positionValueUsd.toFixed(2)),
          entryPx,
          entryPrice: entryPx,
          markPx,
          markPrice: markPx,
          unrealizedPnlUsd: uPnl,
          unrealizedPnl: uPnl,
          liqPx,
          marginUsd: Number(posMarginUsd.toFixed(2)),
          leverage,
          fundingUsd: Number(fundingUsd.toFixed(2)),
          netPnlUsd: Number((uPnl + fundingUsd).toFixed(2)),
          tpPrice,
          slPrice,
        })

        // Include active conditional TP/SL triggers in openOrders list
        for (const tp of (p.conditionalTakeProfitTriggers || [])) {
          if (tp.status && tp.status !== 'active') continue
          const tTicks = Number(tp.trigger?.triggerPriceTicks ?? 0)
          if (tTicks > 0) {
            openOrders.push({
              symbol: sym,
              subaccountIndex: subIdx,
              orderType: 'TP',
              isConditional: true,
              side: String(tp.trigger?.side || (signedSize >= 0 ? 'ASK' : 'BID')).toUpperCase(),
              price: Number((tTicks * usdTick).toFixed(4)),
              priceInTicks: tTicks,
              size: tp.trigger?.usePercent ? `${tp.trigger.percent || 100}%` : absSize,
              orderId: String(tp.conditionalTakeProfitId || ''),
              conditionalOrderId: String(tp.conditionalTakeProfitId || ''),
            })
          }
        }
        for (const sl of (p.conditionalStopLossTriggers || [])) {
          if (sl.status && sl.status !== 'active') continue
          const sTicks = Number(sl.trigger?.triggerPriceTicks ?? 0)
          if (sTicks > 0) {
            openOrders.push({
              symbol: sym,
              subaccountIndex: subIdx,
              orderType: 'SL',
              isConditional: true,
              side: String(sl.trigger?.side || (signedSize >= 0 ? 'ASK' : 'BID')).toUpperCase(),
              price: Number((sTicks * usdTick).toFixed(4)),
              priceInTicks: sTicks,
              size: sl.trigger?.usePercent ? `${sl.trigger.percent || 100}%` : absSize,
              orderId: String(sl.conditionalStopLossId || ''),
              conditionalOrderId: String(sl.conditionalStopLossId || ''),
            })
          }
        }
      }
    }

    if (Array.isArray(sub?.orders)) {
      for (const g of sub.orders) {
        const sym = g.symbol || ''
        const mktMeta = mktMetaMap.get(sym.toUpperCase())
        const lotDec = Number(mktMeta?.baseLotsDecimals ?? 2)
        const usdTick = (Number(mktMeta?.tickSize) || 100) * Math.pow(10, lotDec - 6)
        for (const o of g?.orders || []) {
          openOrders.push({
            symbol: sym || o.symbol || '',
            subaccountIndex: subIdx,
            orderType: 'LIMIT',
            isConditional: false,
            side: String(o.side || '').toUpperCase(),
            price: Number(o.priceUsd ?? o.price ?? 0) || Number(o.priceInTicks ?? 0) * usdTick,
            priceInTicks: o.priceInTicks ?? null,
            orderSequenceNumber: o.orderSequenceNumber ?? null,
            nodePointer: o.nodePointer ?? 0,
            size: Number(o.sizeRemainingUnits ?? NaN) || Number(o.sizeRemainingLots ?? o.size ?? 0) / Math.pow(10, lotDec),
            orderId: String(o.orderSequenceNumber ?? o.clientOrderId ?? ''),
          })
        }
      }
    } else if (Array.isArray(sub?.openOrders)) {
      for (const o of sub.openOrders) {
        openOrders.push({
          symbol: o.symbol || o.marketSymbol || '',
          subaccountIndex: subIdx,
          orderType: 'LIMIT',
          isConditional: false,
          side: String(o.side || '').toUpperCase(),
          price: Number(o.price ?? 0),
          priceInTicks: o.priceInTicks ?? null,
          orderSequenceNumber: o.orderSequenceNumber ?? null,
          nodePointer: o.nodePointer ?? 0,
          size: Number(o.size ?? o.remainingSize ?? 0),
          orderId: String(o.orderSequenceNumber ?? o.clientOrderId ?? ''),
        })
      }
    }
  }

  const accountHealthPct = equityUsd > 0
    ? Number(Math.max(0, Math.min(100, (1 - maintenanceMarginUsd / equityUsd) * 100)).toFixed(1))
    : 100

  return {
    traderAccount,
    initialized: isInitialized,
    equityUsd: Number(equityUsd.toFixed(2)),
    freeCollateralUsd: Number(freeCollateralUsd.toFixed(2)),
    marginUsedUsd: Number(marginUsedUsd.toFixed(2)),
    maintenanceMarginUsd: Number(maintenanceMarginUsd.toFixed(2)),
    collateralBalanceUsd: Number(collateralBalanceUsd.toFixed(2)),
    isolatedCollateralUsd: Number(isolatedCollateralUsd.toFixed(2)),
    totalExposureUsd: Number(totalExposureUsd.toFixed(2)),
    unrealizedPnlUsd: Number(unrealizedPnlUsd.toFixed(2)),
    accumulatedFundingUsd: Number(accumulatedFundingUsd.toFixed(2)),
    riskState,
    riskTier,
    accountHealthPct,
    balances,
    openPositions,
    openOrders,
  }
  }, force)
}

/**
 * Public Read-Only Phoenix Perps Wallet Sync for TradingJournal.vue (`auth: false`).
 * Paginates full fill history via `getTraderTradeHistoryV2`, aggregates closing fills
 * (grouped by `parentTwapId` or tx `signature`) into real closed trades, and attaches
 * live subaccount equity / uPnL / funding.
 */
export async function fetchPhoenixWalletJournalSync(
  authorityAddress,
  { skipAccountState = false, skipPnlValues = false, force = false } = {},
) {
  const cleanAddr = String(authorityAddress || '').trim()
  if (!cleanAddr) throw new Error('Solana address required')

  const cacheKey = `journal:${cleanAddr}:${skipAccountState ? 1 : 0}:${skipPnlValues ? 1 : 0}`
  return cachedPhoenixFetch(cacheKey, 15_000, async () => {
  const client = getPhoenixClient()
  const traderAccount = await client.pda.getTraderAddress({
    authority: cleanAddr,
    traderPdaIndex: 0,
    subaccountIndex: 0,
  })

  // Paginate full V2 fill history (bounded at 25 pages = 5,000 fills)
  const fetchAllV2Fills = async () => {
    const rows = []
    let cursor = undefined
    let truncated = false
    for (let page = 0; page < 25; page++) {
      const res = await client.api
        .trades()
        .getTraderTradeHistoryV2(traderAccount, { limit: 200, ...(cursor ? { cursor } : {}) })
      const batch = Array.isArray(res?.data) ? res.data : []
      rows.push(...batch)
      if (!res?.hasMore || !res?.nextCursor || batch.length === 0) break
      if (page === 24 && res?.hasMore) truncated = true
      cursor = res.nextCursor
    }
    return { rows, truncated }
  }

  const [v2Res, stateSnap, pnlValsRes] = await Promise.allSettled([
    fetchAllV2Fills(),
    skipAccountState ? Promise.resolve(null) : fetchLivePhoenixAccountState(cleanAddr),
    skipPnlValues ? Promise.resolve(null) : client.api.traders().getTraderPnlValues(traderAccount, { resolution: '1d' }),
  ])

  let rawFills = v2Res.status === 'fulfilled' && Array.isArray(v2Res.value?.rows) ? v2Res.value.rows : []
  const truncated = v2Res.status === 'fulfilled' ? Boolean(v2Res.value?.truncated) : false
  if (rawFills.length === 0) {
    const v1Res = await client.api.trades().getTraderTradesHistory(cleanAddr, { limit: 200 }).catch(() => null)
    if (Array.isArray(v1Res?.data)) rawFills = v1Res.data
  }

  const seenFillIds = new Set()
  const closedGroups = new Map()
  let totalVolumeUsd = 0
  let totalFeesAllUsd = 0
  let rawFillsCount = 0

  for (let idx = 0; idx < rawFills.length; idx++) {
    const f = rawFills[idx]
    const fillKey = f.fillId ? String(f.fillId) : `${f.signature || idx}_${f.eventIndex ?? idx}`
    if (seenFillIds.has(fillKey)) continue
    seenFillIds.add(fillKey)
    rawFillsCount += 1

    const px = Math.abs(Number(f.price ?? f.fillPrice ?? 0))
    // Phoenix V2 API returns baseLotsDelta in human units and virtualQuoteLotsDelta in USD
    const baseDelta = Number(f.baseLotsDelta ?? f.baseQty ?? f.size ?? f.filledSize ?? 0)
    const baseBefore = Number(f.baseLotsBefore ?? 0)
    const baseAfter = Number(f.baseLotsAfter ?? (baseBefore + baseDelta))
    const absDelta = Math.abs(baseDelta)
    const vqDelta = Math.abs(Number(f.virtualQuoteLotsDelta ?? 0))
    const fillNotional = absDelta > 0 && px > 0 ? absDelta * px : (Math.abs(Number(f.quoteQty ?? 0)) || vqDelta)
    const feeUsd = Math.abs(Number(f.fees ?? f.fee ?? f.feeUsdc ?? f.quoteFee ?? 0))
    const rawRealized = Number(f.realizedPnl ?? f.pnl ?? f.closedPnl ?? 0)

    totalVolumeUsd += fillNotional
    totalFeesAllUsd += feeUsd

    // Detect closing/reducing fills (including breakeven closes and single-fill flips)
    const isFlip = Math.abs(baseBefore) > 1e-9 && baseBefore * baseAfter < -1e-12
    const isReducing = Math.abs(baseBefore) > 1e-9 && (Math.abs(baseAfter) < Math.abs(baseBefore) - 1e-9 || isFlip)
    const hasRealized = Number.isFinite(rawRealized) && Math.abs(rawRealized) > 1e-9
    if (!hasRealized && !isReducing) continue

    const closedQty = isFlip ? Math.abs(baseBefore) : absDelta
    const exitNotional = closedQty > 0 && px > 0 ? closedQty * px : fillNotional
    const sym = String(f.marketSymbol || f.symbol || 'SOL').toUpperCase()
    const subIdx = Number(f.subaccountIndex ?? 0)
    const sig = String(f.signature || f.transactionSignature || f.txSignature || f.fillId || `fill_${idx}`)
    const groupKey = f.parentTwapId
      ? `twap:${String(f.parentTwapId)}`
      : `tx:${sig}:${sym}:${subIdx}`

    const direction = Math.abs(baseBefore) > 1e-9
      ? (baseBefore > 0 ? 'LONG' : 'SHORT')
      : (baseDelta < 0 ? 'LONG' : 'SHORT')

    // Exact cost basis identity for longs, shorts, partial closes, and flips
    const entryCostBasis = direction === 'LONG'
      ? Math.max(0, exitNotional - (Number.isFinite(rawRealized) ? rawRealized : 0))
      : Math.max(0, exitNotional + (Number.isFinite(rawRealized) ? rawRealized : 0))

    const tsRaw = Number(f.timestamp ?? f.blockTime ?? Date.now())
    const tsMs = Number.isFinite(tsRaw) ? (tsRaw > 1e12 ? tsRaw : tsRaw * 1000) : Date.now()

    if (!closedGroups.has(groupKey)) {
      closedGroups.set(groupKey, {
        id: f.parentTwapId ? `phx_twap_${String(f.parentTwapId)}` : `phx_${sig.slice(0, 16)}_${sym}_${subIdx}`,
        sym,
        direction,
        isTwap: Boolean(f.parentTwapId),
        liquidity: f.liquidity ? String(f.liquidity).toUpperCase() : 'CLOB',
        txSignature: sig,
        timestamp: tsMs,
        fillsCount: 0,
        qtySum: 0,
        exitNotionalSum: 0,
        entryCostSum: 0,
        realizedPnlSum: 0,
        feesSum: 0,
      })
    }

    const g = closedGroups.get(groupKey)
    g.fillsCount += 1
    g.timestamp = Math.max(g.timestamp, tsMs)
    g.qtySum += closedQty
    g.exitNotionalSum += exitNotional
    g.entryCostSum += entryCostBasis > 0 ? entryCostBasis : (vqDelta > 0 ? vqDelta : exitNotional)
    g.realizedPnlSum += Number.isFinite(rawRealized) ? rawRealized : 0
    g.feesSum += feeUsd
  }

  const journalTrades = []
  let netPnlUsd = 0
  let wins = 0

  for (const g of closedGroups.values()) {
    const pnl = g.realizedPnlSum - g.feesSum
    const exitPx = g.qtySum > 0 ? g.exitNotionalSum / g.qtySum : 0
    const entryPx = g.qtySum > 0 ? g.entryCostSum / g.qtySum : exitPx
    const sizeUsd = Math.max(0, g.exitNotionalSum)

    netPnlUsd += pnl
    if (pnl > 0) wins += 1

    const setupLabel = g.isTwap
      ? `Phoenix TWAP (${g.fillsCount} fills)`
      : `Phoenix ${g.liquidity}${g.fillsCount > 1 ? ` (${g.fillsCount} fills)` : ''}`

    journalTrades.push({
      id: g.id,
      timestamp: g.timestamp,
      date: g.timestamp,
      asset: `${g.sym}-PERP`,
      direction: g.direction,
      entryPrice: Number(entryPx.toFixed(4)),
      exitPrice: Number(exitPx.toFixed(4)),
      sizeUsd: Number(sizeUsd.toFixed(2)),
      pnl: Number(pnl.toFixed(2)),
      feesUsd: Number(g.feesSum.toFixed(4)),
      roi: g.entryCostSum > 0 ? Number(((pnl / g.entryCostSum) * 100).toFixed(2)) : 0,
      rr: pnl > 0 ? 1.5 : pnl < 0 ? -1.0 : 0,
      setup: setupLabel,
      source: 'phoenix-clob',
      wallet: cleanAddr,
      txSignature: g.txSignature,
    })
  }

  journalTrades.sort((a, b) => b.timestamp - a.timestamp)

  const latestPnlPt =
    pnlValsRes.status === 'fulfilled' && Array.isArray(pnlValsRes.value) && pnlValsRes.value.length > 0
      ? pnlValsRes.value[pnlValsRes.value.length - 1]
      : null

  if (journalTrades.length === 0 && latestPnlPt) {
    const cumPnl = Number(latestPnlPt.cumulativePnl ?? 0)
    if (Number.isFinite(cumPnl)) netPnlUsd = cumPnl
  }

  const acct = stateSnap.status === 'fulfilled' ? stateSnap.value : null
  const decided = journalTrades.length
  const winRatePct = decided > 0 ? Number(((wins / decided) * 100).toFixed(1)) : 0

  return {
    wallet: cleanAddr,
    traderAccount,
    initialized: Boolean(acct?.initialized || rawFillsCount > 0),
    equityUsd: acct?.equityUsd ?? 0,
    freeCollateralUsd: acct?.freeCollateralUsd ?? 0,
    unrealizedPnlUsd: acct?.unrealizedPnlUsd ?? Number(latestPnlPt?.unrealizedPnl ?? 0),
    accumulatedFundingUsd: acct?.accumulatedFundingUsd ?? Number(latestPnlPt?.cumulativeFundingPayment ?? 0),
    openPositionsCount: acct?.openPositions?.length ?? 0,
    phoenixTradesCount: journalTrades.length,
    rawFillsCount,
    truncated,
    totalVolumeUsd: Number(totalVolumeUsd.toFixed(2)),
    totalFeesUsd: Number(totalFeesAllUsd.toFixed(2)),
    netPnlUsd: Number(netPnlUsd.toFixed(2)),
    winRatePct,
    trades: journalTrades,
  }
  }, force)
}

const PORTFOLIO_RANGE_SPEC = {
  '1D':  { resolution: '1h', days: 1 },
  '1W':  { resolution: '1h', days: 7 },
  '1M':  { resolution: '1d', days: 30 },
  '3M':  { resolution: '1d', days: 90 },
  '6M':  { resolution: '1d', days: 180 },
  '1Y':  { resolution: '1d', days: 364 },
  'All': { resolution: '1d', days: 364 },
}

export function resolvePortfolioRangeWindow(range = 'All') {
  const nowMs = Date.now()
  const maxLookbackMs = nowMs - 364 * 86_400_000
  let resolution = '1d'
  let startTime = maxLookbackMs

  if (range === 'YTD') {
    const ytdStartMs = Date.UTC(new Date().getUTCFullYear(), 0, 1)
    startTime = Math.max(maxLookbackMs, ytdStartMs)
  } else {
    const spec = PORTFOLIO_RANGE_SPEC[range] || PORTFOLIO_RANGE_SPEC.All
    resolution = spec.resolution
    startTime = Math.max(maxLookbackMs, nowMs - spec.days * 86_400_000)
  }
  return { resolution, startTime, endTime: nowMs }
}

function formatPortfolioSeries(portRows, pnlRows) {
  const valueSeries = portRows
    .map((p) => ({ ts: Number(p.timestamp) * 1000, value: Number(p.value ?? 0) }))
    .filter((p) => Number.isFinite(p.ts) && Number.isFinite(p.value))
    .sort((a, b) => a.ts - b.ts)

  const cumPnlSeries = pnlRows
    .map((p) => {
      const realized = Number(p.cumulativePnl ?? 0)
      const unreal = Number(p.unrealizedPnl ?? 0)
      const funding = Number(p.cumulativeFundingPayment ?? 0)
      const fees = Number(p.cumulativeTakerFee ?? 0) + Number(p.cumulativeMakerFee ?? 0)
      return {
        ts: Number(p.timestamp) * 1000,
        value: Number((realized + unreal + funding - fees).toFixed(2)),
        realized: Number(realized.toFixed(2)),
      }
    })
    .filter((p) => Number.isFinite(p.ts) && Number.isFinite(p.value))
    .sort((a, b) => a.ts - b.ts)

  const dailyPnlSeries = cumPnlSeries.map((pt, i) => ({
    ts: pt.ts,
    value: i === 0 ? 0 : Number((pt.value - cumPnlSeries[i - 1].value).toFixed(2)),
  }))

  return { valueSeries, cumPnlSeries, dailyPnlSeries }
}

/** Lightweight timeframe switcher: fetches only historical portfolio-values and pnl series. */
export async function fetchPhoenixPortfolioSeries(authorityAddress, range = 'All', { force = false } = {}) {
  const cleanAddr = String(authorityAddress || '').trim()
  if (!cleanAddr) throw new Error('Solana address required')

  return cachedPhoenixFetch(`series:${cleanAddr}:${range}`, 15_000, async () => {
    const client = getPhoenixClient()
    const traderAccount = await client.pda.getTraderAddress({
      authority: cleanAddr,
      traderPdaIndex: 0,
      subaccountIndex: 0,
    })
    const { resolution, startTime, endTime } = resolvePortfolioRangeWindow(range)
    const [portRes, pnlRes] = await Promise.allSettled([
      client.api.traders().getTraderPortfolioValues(traderAccount, { resolution, startTime, endTime }),
      client.api.traders().getTraderPnlValues(traderAccount, { resolution, startTime, endTime }),
    ])
    const portRows = portRes.status === 'fulfilled' && Array.isArray(portRes.value) ? portRes.value : []
    const pnlRows = pnlRes.status === 'fulfilled' && Array.isArray(pnlRes.value) ? pnlRes.value : []
    return formatPortfolioSeries(portRows, pnlRows)
  }, force)
}

/**
 * Full Phoenix Perps Portfolio Dashboard aggregator (`auth: false`).
 * Combines live multi-subaccount state, portfolio equity curve, cumulative/daily PnL,
 * deposit/withdrawal totals, active TWAPs, and closed trade history.
 */
export async function fetchPhoenixPortfolioDashboard(authorityAddress, { range = 'All' } = {}) {
  const cleanAddr = String(authorityAddress || '').trim()
  if (!cleanAddr) throw new Error('Solana address required')

  const client = getPhoenixClient()
  const traderAccount = await client.pda.getTraderAddress({
    authority: cleanAddr,
    traderPdaIndex: 0,
    subaccountIndex: 0,
  })

  const { resolution, startTime, endTime } = resolvePortfolioRangeWindow(range)

  const [acctRes, portRes, pnlRes, colRes, twapRes, journalRes] = await Promise.allSettled([
    fetchLivePhoenixAccountState(cleanAddr),
    client.api.traders().getTraderPortfolioValues(traderAccount, { resolution, startTime, endTime }),
    client.api.traders().getTraderPnlValues(traderAccount, { resolution, startTime, endTime }),
    client.api.collateral().getUserCollateralTotals(cleanAddr),
    client.api.traders().getTwap(cleanAddr),
    fetchPhoenixWalletJournalSync(cleanAddr, { skipAccountState: true, skipPnlValues: true }),
  ])

  const acct = acctRes.status === 'fulfilled' ? acctRes.value : null
  const portRows = portRes.status === 'fulfilled' && Array.isArray(portRes.value) ? portRes.value : []
  const pnlRows = pnlRes.status === 'fulfilled' && Array.isArray(pnlRes.value) ? pnlRes.value : []
  const colTotals = colRes.status === 'fulfilled' ? colRes.value : null
  const rawTwap = twapRes.status === 'fulfilled' ? twapRes.value : null
  const journal = journalRes.status === 'fulfilled' ? journalRes.value : null

  const { valueSeries, cumPnlSeries, dailyPnlSeries } = formatPortfolioSeries(portRows, pnlRows)

  const latestPnl = pnlRows.length > 0 ? pnlRows[pnlRows.length - 1] : null
  const realizedPnlUsd = latestPnl
    ? Number(latestPnl.cumulativePnl ?? 0)
    : Number(journal?.netPnlUsd ?? 0)
  const totalFundingUsd = latestPnl && latestPnl.cumulativeFundingPayment !== undefined
    ? Number(latestPnl.cumulativeFundingPayment ?? 0)
    : Number(acct?.accumulatedFundingUsd ?? 0)
  const rawFees = latestPnl
    ? Number(latestPnl.cumulativeTakerFee ?? 0) + Number(latestPnl.cumulativeMakerFee ?? 0)
    : Number(journal?.totalFeesUsd ?? 0)
  const tradingFeesUsd = -Math.abs(rawFees)

  const twaps = Array.isArray(rawTwap)
    ? rawTwap
    : Array.isArray(rawTwap?.data)
      ? rawTwap.data
      : rawTwap && typeof rawTwap === 'object' && rawTwap.twapId
        ? [rawTwap]
        : []

  return {
    wallet: cleanAddr,
    traderAccount,
    range,
    account: acct || {
      traderAccount,
      initialized: false,
      equityUsd: 0,
      freeCollateralUsd: 0,
      marginUsedUsd: 0,
      maintenanceMarginUsd: 0,
      collateralBalanceUsd: 0,
      isolatedCollateralUsd: 0,
      totalExposureUsd: 0,
      unrealizedPnlUsd: 0,
      accumulatedFundingUsd: 0,
      riskState: 'healthy',
      riskTier: 'safe',
      accountHealthPct: 100,
      balances: [],
      openPositions: [],
      openOrders: [],
    },
    valueSeries,
    cumPnlSeries,
    dailyPnlSeries,
    tradingTotals: {
      realizedPnlUsd: Number(realizedPnlUsd.toFixed(2)),
      totalFundingUsd: Number(totalFundingUsd.toFixed(2)),
      tradingFeesUsd: Number(tradingFeesUsd.toFixed(2)),
      totalDepositedUsd: Number(Number(colTotals?.totalDeposited ?? 0).toFixed(2)),
      totalWithdrawnUsd: Number(Number(colTotals?.totalWithdrawn ?? 0).toFixed(2)),
      totalTradedUsd: Number(Number(journal?.totalVolumeUsd ?? 0).toFixed(2)),
    },
    twaps,
    history: Array.isArray(journal?.trades) ? journal.trades : [],
    rawFillsCount: Number(journal?.rawFillsCount ?? 0),
  }
}

export async function buildCancelAllOrdersTx({ account, symbol, connection: externalConn = null }) {
  const payer = new PublicKey(String(account || '').trim())
  const client = getPhoenixClient()
  const cancelIx = await client.ixs.buildCancelAll({
    authority: payer.toBase58(),
    symbol,
  })
  const { conn, blockhash, lastValidBlockHeight, activeRpcUrl } = externalConn
    ? await externalConn
        .getLatestBlockhash('confirmed')
        .then((bh) => ({ conn: externalConn, ...bh, activeRpcUrl: MAINNET_RPC_URL }))
        .catch(() => getLatestBlockhashWithFallback(PUBLIC_FALLBACK_RPC_URL))
    : await getLatestBlockhashWithFallback(MAINNET_RPC_URL)
  const priorityFeeMicroLamports = await estimatePriorityFeeMicroLamports(conn)
  const msg = new TransactionMessage({
    payerKey: payer,
    recentBlockhash: blockhash,
    instructions: [
      ComputeBudgetProgram.setComputeUnitLimit({ units: 180_000 }),
      ComputeBudgetProgram.setComputeUnitPrice({ microLamports: priorityFeeMicroLamports }),
      kitInstructionToWeb3(cancelIx),
    ],
  }).compileToV0Message()

  return {
    transaction: new VersionedTransaction(msg),
    blockhash,
    lastValidBlockHeight,
    activeRpcUrl,
    priorityFeeMicroLamports,
    phoenixProgramId: resolvePhoenixProgramId(cachedExchangeSnapshot, client),
    flightProgramId: PHOENIX_FLIGHT_PROGRAM_ID,
  }
}

/** Computes a minimal ReduceOnly rebalance leg to bring Net Account Delta back toward $0. */
export function computeDeltaRebalancePlan({ openPositions = [], markets = [] }) {
  if (!Array.isArray(openPositions) || openPositions.length === 0) {
    return { needed: false, netDeltaUsd: 0, reason: 'No open positions to rebalance.' }
  }
  let netDeltaUsd = 0
  for (const pos of openPositions) {
    const px = Number(pos.markPrice || pos.entryPrice) || 0
    const notional = Math.abs(Number(pos.size) || 0) * px
    netDeltaUsd += String(pos.side).toUpperCase() === 'LONG' ? notional : -notional
  }
  if (Math.abs(netDeltaUsd) < 5) {
    return { needed: false, netDeltaUsd: Number(netDeltaUsd.toFixed(2)), reason: 'Account is already delta-neutral (< $5 drift).' }
  }

  const targetSide = netDeltaUsd > 0 ? 'LONG' : 'SHORT'
  const candidates = openPositions
    .filter((p) => String(p.side).toUpperCase() === targetSide && Number(p.size) > 0 && Number(p.markPrice || p.entryPrice) > 0)
    .sort((a, b) => (Number(b.size) * Number(b.markPrice || b.entryPrice)) - (Number(a.size) * Number(a.markPrice || a.entryPrice)))

  const chosen = candidates[0]
  if (!chosen) {
    return { needed: false, netDeltaUsd: Number(netDeltaUsd.toFixed(2)), reason: 'No reducible position found for delta drift.' }
  }

  const markPrice = Number(chosen.markPrice || chosen.entryPrice)
  const mkt = markets.find((m) => String(m.symbol || '').toUpperCase() === String(chosen.symbol || '').toUpperCase())
  const lotDecimals = Number(mkt?.baseLotsDecimals ?? 2)
  const lotScale = Math.pow(10, lotDecimals)
  const desiredUnits = Math.min(Number(chosen.size), Math.abs(netDeltaUsd) / markPrice)
  const baseLots = Math.max(1, Math.floor(desiredUnits * lotScale))
  const exactUnits = baseLots / lotScale
  const trimNotionalUsd = Number((exactUnits * markPrice).toFixed(2))

  return {
    needed: true,
    symbol: chosen.symbol,
    positionSide: targetSide,
    closeSide: targetSide === 'LONG' ? 'SELL' : 'BUY',
    markPrice,
    baseLots,
    exactUnits,
    trimNotionalUsd,
    netDeltaUsd: Number(netDeltaUsd.toFixed(2)),
    projectedDeltaUsd: Number((netDeltaUsd + (targetSide === 'LONG' ? -trimNotionalUsd : trimNotionalUsd)).toFixed(2)),
  }
}

/** Builds a minimal 1-click atomic ReduceOnly tx to bring Net Account Delta back toward $0. */
export async function buildDeltaRebalanceTx({ account, openPositions = [], markets = [], connection: externalConn = null }) {
  const payer = new PublicKey(String(account || '').trim())
  const plan = computeDeltaRebalancePlan({ openPositions, markets })
  if (!plan.needed) throw new Error(plan.reason || 'Delta rebalance not required.')

  const client = getPhoenixClient()
  const snap = await getExchangeSnap(client)
  cachedExchangeSnapshot = snap
  const mktSnap = snap.markets.find((m) => String(m.symbol || '').toUpperCase() === String(plan.symbol).toUpperCase())
  if (!mktSnap) throw new Error(`Market ${plan.symbol} not found on Phoenix`)

  const traderAccount = await client.pda.getTraderAddress({
    authority: payer.toBase58(),
    traderPdaIndex: 0,
    subaccountIndex: 0,
  })
  const isCloseLong = plan.positionSide === 'LONG'
  const usdTick = (Number(mktSnap.tickSize) || 100) * Math.pow(10, Number(mktSnap.baseLotsDecimals ?? 2) - 6)
  const slipPx = isCloseLong ? plan.markPrice * 0.992 : plan.markPrice * 1.008
  const limitTicks = BigInt(Math.max(1, Math.round(slipPx / usdTick)))

  const rawIx = buildPlaceMarketOrderIx({
    trader: payer.toBase58(),
    traderAccount,
    perpAssetMap: snap.exchange.perpAssetMap,
    orderbook: mktSnap.marketPubkey,
    splineCollection: mktSnap.splinePubkey,
    activeTraderBuffer: snap.exchange.activeTraderBuffer,
    globalTraderIndex: snap.exchange.globalTraderIndex,
    orderPacket: {
      side: isCloseLong ? Side.Ask : Side.Bid,
      priceInTicks: limitTicks,
      numBaseLots: BigInt(plan.baseLots),
      numQuoteLots: null,
      minBaseLotsToFill: 1n,
      minQuoteLotsToFill: 0n,
      selfTradeBehavior: SelfTradeBehavior.DecrementTake,
      matchLimit: null,
      clientOrderId: BigInt(Date.now()),
      lastValidSlot: null,
      orderFlags: OrderFlags.ReduceOnly,
      cancelExisting: false,
    },
  })
  const wrappedIx = await maybeWrapWithFlight(rawIx, payer.toBase58(), client, snap)

  const { conn, blockhash, lastValidBlockHeight, activeRpcUrl } = await resolveMainnetRpcBlockhash(externalConn)
  const priorityFeeMicroLamports = await estimatePriorityFeeMicroLamports(conn)
  const buildTx = (units, bh) =>
    new VersionedTransaction(
      new TransactionMessage({
        payerKey: payer,
        recentBlockhash: bh,
        instructions: [
          ComputeBudgetProgram.setComputeUnitLimit({ units }),
          ComputeBudgetProgram.setComputeUnitPrice({ microLamports: priorityFeeMicroLamports }),
          kitInstructionToWeb3(wrappedIx),
        ],
      }).compileToV0Message(),
    )

  const probeTx = buildTx(400_000, blockhash)
  const sim = await simulateMainnetTransaction(probeTx, conn).catch(() => ({ ok: false, unitsConsumed: 0 }))
  const cuConsumed = Number(sim.unitsConsumed || 0)
  const computeUnits = sim.ok && cuConsumed > 0
    ? Math.min(1_000_000, Math.max(180_000, Math.ceil(cuConsumed * 1.25)))
    : 280_000
  const freshBh = await conn.getLatestBlockhash('confirmed').catch(() => null)
  const finalBlockhash = freshBh?.blockhash || blockhash
  const finalLastValidBlockHeight = freshBh?.lastValidBlockHeight ?? lastValidBlockHeight

  return {
    transaction: buildTx(computeUnits, finalBlockhash),
    blockhash: finalBlockhash,
    lastValidBlockHeight: finalLastValidBlockHeight,
    activeRpcUrl,
    computeUnits,
    priorityFeeMicroLamports,
    simulation: sim,
    phoenixProgramId: resolvePhoenixProgramId(snap, client),
    flightProgramId: PHOENIX_FLIGHT_PROGRAM_ID,
    plan,
  }
}

/** Builds 1-click atomic ReduceOnly IOC tx closing all active Phoenix positions (plus active SL/OCO triggers within MTU). */
export async function buildAtomicCloseAllTx({ account, openPositions = [], connection: externalConn = null }) {
  const payer = new PublicKey(String(account || '').trim())
  const active = (openPositions || []).filter((p) => Number(p?.size || 0) > 1e-9)
  if (active.length === 0) throw new Error('No open positions to close.')

  const client = getPhoenixClient()
  const snap = await getExchangeSnap(client)
  cachedExchangeSnapshot = snap
  const phoenixProgramId = resolvePhoenixProgramId(snap, client)

  const traderAccount = await client.pda.getTraderAddress({
    authority: payer.toBase58(),
    traderPdaIndex: 0,
    subaccountIndex: 0,
  })

  const nowBig = BigInt(Date.now())
  const wrappedIxs = []
  const closedMktBySymbol = new Map()
  for (let i = 0; i < active.length; i++) {
    const pos = active[i]
    const sym = String(pos.symbol || '').toUpperCase()
    const mktSnap = snap.markets.find((m) => String(m.symbol || '').toUpperCase() === sym)
    if (!mktSnap) throw new Error(`Market ${pos.symbol} not found on Phoenix`)
    closedMktBySymbol.set(sym, mktSnap)

    const lotDec = Number(mktSnap.baseLotsDecimals ?? 2)
    const usdTick = calcUsdTickSize(mktSnap.tickSize, lotDec)
    const baseLots = BigInt(Math.max(1, Math.round(Number(pos.size) * Math.pow(10, lotDec))))
    const isLong = String(pos.side || '').toUpperCase() === 'LONG'
    const refMarkPx = Number(pos.markPrice ?? pos.markPx ?? 0)
    const limitTicks = computeProtectiveCloseTicks(isLong, refMarkPx, usdTick, 150n)

    const rawIx = buildPlaceMarketOrderIx({
      trader: payer.toBase58(),
      traderAccount,
      perpAssetMap: snap.exchange.perpAssetMap,
      orderbook: mktSnap.marketPubkey,
      splineCollection: mktSnap.splinePubkey,
      activeTraderBuffer: snap.exchange.activeTraderBuffer,
      globalTraderIndex: snap.exchange.globalTraderIndex,
      orderPacket: {
        side: isLong ? Side.Ask : Side.Bid,
        priceInTicks: limitTicks,
        numBaseLots: baseLots,
        numQuoteLots: null,
        minBaseLotsToFill: 0n,
        minQuoteLotsToFill: 0n,
        selfTradeBehavior: SelfTradeBehavior.DecrementTake,
        matchLimit: null,
        clientOrderId: nowBig + BigInt(i),
        lastValidSlot: null,
        orderFlags: OrderFlags.ReduceOnly,
        cancelExisting: true,
      },
    })
    wrappedIxs.push(await maybeWrapWithFlight(rawIx, payer.toBase58(), client, snap))
  }

  const web3Ixs = wrappedIxs.map(kitInstructionToWeb3)
  const { conn, blockhash, lastValidBlockHeight, activeRpcUrl } = await resolveMainnetRpcBlockhash(externalConn)
  const [priorityFeeMicroLamports, condCancelIxs] = await Promise.all([
    estimatePriorityFeeMicroLamports(conn),
    collectConditionalCancelWeb3Ixs(
      conn,
      client,
      phoenixProgramId,
      payer.toBase58(),
      traderAccount,
      Array.from(closedMktBySymbol.values()),
    ),
  ])

  const compileWithBudget = (units, bh, lookupTables = [], includeCondCancels = true) => {
    const postIxs = includeCondCancels ? condCancelIxs : []
    const msg = new TransactionMessage({
      payerKey: payer,
      recentBlockhash: bh,
      instructions: [
        ComputeBudgetProgram.setComputeUnitLimit({ units }),
        ComputeBudgetProgram.setComputeUnitPrice({ microLamports: priorityFeeMicroLamports }),
        ...web3Ixs,
        ...postIxs,
      ],
    }).compileToV0Message(lookupTables)
    const vtx = new VersionedTransaction(msg)
    return { tx: vtx, wireBytes: vtx.serialize().byteLength }
  }

  let includeCondCancels = condCancelIxs.length > 0
  let lookupTables = []
  let probe = compileWithBudget(1_000_000, blockhash, lookupTables, includeCondCancels)
  if (probe.wireBytes >= 1050) {
    lookupTables = await resolvePhoenixLookupTables(conn, snap)
    if (lookupTables.length > 0) {
      probe = compileWithBudget(1_000_000, blockhash, lookupTables, includeCondCancels)
    }
  }
  if (probe.wireBytes > 1232 && includeCondCancels) {
    includeCondCancels = false
    probe = compileWithBudget(1_000_000, blockhash, lookupTables, false)
  }
  if (probe.wireBytes > 1232) {
    throw new Error(`Close-all transaction exceeds Solana 1232-byte MTU (${probe.wireBytes} bytes)`)
  }

  const sim = await simulateMainnetTransaction(probe.tx, conn).catch(() => ({ ok: false, unitsConsumed: 0 }))
  const cuConsumed = Number(sim.unitsConsumed || 0)
  const computeUnits = sim.ok && cuConsumed > 0
    ? Math.min(1_200_000, Math.max(220_000, Math.ceil(cuConsumed * 1.25)))
    : Math.min(1_200_000, 250_000 * active.length + (includeCondCancels ? 60_000 * condCancelIxs.length : 0))
  const freshBh = await conn.getLatestBlockhash('confirmed').catch(() => null)
  const finalBlockhash = freshBh?.blockhash || blockhash
  const finalLastValidBlockHeight = freshBh?.lastValidBlockHeight ?? lastValidBlockHeight
  const finalBuilt = compileWithBudget(computeUnits, finalBlockhash, lookupTables, includeCondCancels)

  return {
    transaction: finalBuilt.tx,
    wireBytesLength: finalBuilt.wireBytes,
    closedCount: active.length,
    conditionalCancelledCount: includeCondCancels ? condCancelIxs.length : 0,
    conditionalCancelDeferred: !includeCondCancels && condCancelIxs.length > 0,
    blockhash: finalBlockhash,
    lastValidBlockHeight: finalLastValidBlockHeight,
    activeRpcUrl,
    computeUnits,
    priorityFeeMicroLamports,
    altUsed: lookupTables.length > 0,
    simulation: sim,
    phoenixProgramId,
    flightProgramId: PHOENIX_FLIGHT_PROGRAM_ID,
  }
}

export async function simulateMainnetTransaction(transaction, externalConn = null) {
  const endpoints = externalConn ? [externalConn, new Connection(PUBLIC_FALLBACK_RPC_URL, 'confirmed')] : [new Connection(MAINNET_RPC_URL, 'confirmed'), new Connection(PUBLIC_FALLBACK_RPC_URL, 'confirmed')]
  let lastErr = null
  for (const conn of endpoints) {
    try {
      const sim = await conn.simulateTransaction(transaction, {
        replaceRecentBlockhash: true,
        sigVerify: false,
      })
      return {
        ok: !sim?.value?.err,
        err: sim?.value?.err || null,
        unitsConsumed: Number(sim?.value?.unitsConsumed || 0),
        logs: sim?.value?.logs || [],
      }
    } catch (err) {
      lastErr = err
    }
  }
  return { ok: false, err: lastErr?.message || 'RPC simulation failed', unitsConsumed: 0, logs: [] }
}
