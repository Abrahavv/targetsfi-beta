import {
  CondensedOrderFlags,
  Direction,
  OrderFlags,
  SelfTradeBehavior,
  Side,
  StopLossOrderKind,
  buildCreateConditionalOrdersAccountIx,
  buildPlaceMarketOrderIx,
  buildPlaceMultiLimitOrderV2Ix,
  createPhoenixClient,
  decodeOrderbook,
  encodeScaleSetTag,
  flight,
} from '@ellipsis-labs/rise'
import {
  ComputeBudgetProgram,
  Connection,
  PublicKey,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from '@solana/web3.js'
import { isValidSolanaAddress } from '../domain/SolanaWalletService.js'

export const PHOENIX_BUILDER_AUTHORITY = (
  import.meta.env?.VITE_PHOENIX_BUILDER_AUTHORITY ||
  '332xM3WW4ekckVhgLpRExdxoLw9byXgLtN8LNZVV4Uxt'
).trim()
export const PHOENIX_FLIGHT_FEE_BPS = Number(
  import.meta.env?.VITE_PHOENIX_FLIGHT_FEE_BPS || 2,
)
export const MAINNET_RPC_URL = 'https://solana-rpc.publicnode.com'
export const USDC_MINT_MAINNET = new PublicKey('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v')
export const SPL_TOKEN_PROGRAM_ID = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')
export const ASSOCIATED_TOKEN_PROGRAM_ID = new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL')
export const SPL_MEMO_PROGRAM_ID = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr')
export const PHOENIX_TIMEFRAMES = ['1m', '5m', '15m', '30m', '1h', '4h', '1d', '1w']

let sharedReadClient = null
let cachedSnap = null

function getNativeClient() {
  if (!sharedReadClient) {
    sharedReadClient = createPhoenixClient({ auth: false })
  }
  return sharedReadClient
}

async function getExchangeSnap(client = getNativeClient()) {
  if (cachedSnap) return cachedSnap
  cachedSnap = await client.api.exchange().getSnapshot()
  return cachedSnap
}

export function isFlightBuilderConfigured() {
  return isValidSolanaAddress(PHOENIX_BUILDER_AUTHORITY)
}

export function kitToWeb3Instruction(ix) {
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

/** Wraps a Phoenix order instruction with official Phoenix Flight Builder attribution when configured. */
export async function maybeWrapWithFlight(kitIx, signerAuthority, client = getNativeClient(), snap = null) {
  if (!isFlightBuilderConfigured() || !signerAuthority || signerAuthority === PHOENIX_BUILDER_AUTHORITY) {
    return kitIx
  }
  const exSnap = snap || (await getExchangeSnap(client))
  const phoenixProgramAddress =
    exSnap?.exchange?.phoenixProgramAddress || client.ixs?.addresses?.phoenixProgramAddress
  if (!phoenixProgramAddress) return kitIx

  return flight.wrapInstructionWithFlight({
    phoenixInstruction: kitIx,
    signer: signerAuthority,
    phoenixProgramAddress,
    flight: {
      builderAuthority: PHOENIX_BUILDER_AUTHORITY,
      builderPdaIndex: 0,
      builderSubaccountIndex: 0,
      feeBpsOverride: Number.isFinite(PHOENIX_FLIGHT_FEE_BPS) && PHOENIX_FLIGHT_FEE_BPS > 0
        ? BigInt(PHOENIX_FLIGHT_FEE_BPS)
        : null,
    },
    resolveFeeCollectorTraderAddress: (pdaIndex, subIndex) =>
      client.pda.getTraderAddress({
        authority: PHOENIX_BUILDER_AUTHORITY,
        traderPdaIndex: pdaIndex,
        subaccountIndex: subIndex,
      }),
  })
}

export function calcUsdTickSize(rawTick, baseLotsDecimals = 2) {
  const dec = Number.isFinite(Number(baseLotsDecimals)) ? Number(baseLotsDecimals) : 2
  return (Number(rawTick) || 100) * Math.pow(10, dec - 6)
}

function normalizePhoenixSymbol(symbol) {
  const s = String(symbol || 'SOL').trim()
  if (/^k[A-Za-z]+$/.test(s)) return `k${s.slice(1).toUpperCase()}`
  return s.toUpperCase()
}

function inferAssetClass(symbol, rawClass) {
  const c = String(rawClass || '').trim().toLowerCase()
  if (c && c !== 'none') return c
  if (/^(EUR|GBP|USD|JPY|CHF|AUD|CAD|NZD){2}$/i.test(symbol)) return 'fx'
  return 'crypto'
}

/**
 * Live WebSocket stream (wss://perp-api.phoenix.trade/v1/ws) + instant REST bootstrap
 * for zero-heuristic Actual Market Delta (CVD 1m / 5m / Session) and real CLOB L2 depth.
 */
export function createLiveMarketDeltaStream(symbol, onUpdate) {
  const cleanSym = normalizePhoenixSymbol(symbol)
  const ac = new AbortController()
  let wsClient = null
  let disposed = false

  const state = {
    symbol: cleanSym,
    bids: [],
    asks: [],
    l2History: [],
    bestBid: 0,
    bestAsk: 0,
    mid: 0,
    obiPct: 0,
    cvd1mUsd: 0,
    cvd5mUsd: 0,
    cvdSessionUsd: 0,
    fundingAprPct: 0,
    recentFills: [],
    wsConnected: false,
    updatedMs: Date.now(),
  }

  let lastL2HistMs = 0

  function recomputeBook(rawBids, rawAsks) {
    const bids = (rawBids || [])
      .slice(0, 250)
      .map((l) => [Number(l[0]), Number(l[1])])
      .filter((l) => l[0] > 0 && l[1] > 0)
    const asks = (rawAsks || [])
      .slice(0, 250)
      .map((l) => [Number(l[0]), Number(l[1])])
      .filter((l) => l[0] > 0 && l[1] > 0)

    state.bids = bids
    state.asks = asks
    state.bestBid = bids[0]?.[0] || state.bestBid
    state.bestAsk = asks[0]?.[0] || state.bestAsk
    if (state.bestBid > 0 && state.bestAsk > 0) {
      state.mid = (state.bestBid + state.bestAsk) / 2
    }

    const nowMs = Date.now()
    if ((bids.length > 0 || asks.length > 0) && nowMs - lastL2HistMs >= 2000) {
      lastL2HistMs = nowMs
      state.l2History = [
        ...state.l2History.slice(-59),
        {
          tsMs: nowMs,
          bids: bids.slice(0, 40).map(([price, qty]) => ({ price, qty })),
          asks: asks.slice(0, 40).map(([price, qty]) => ({ price, qty })),
        },
      ]
    }

    const bidUsd = bids.slice(0, 12).reduce((s, [p, q]) => s + p * q, 0)
    const askUsd = asks.slice(0, 12).reduce((s, [p, q]) => s + p * q, 0)
    const total = bidUsd + askUsd
    state.obiPct = total > 0 ? ((bidUsd - askUsd) / total) * 100 : 0
    state.updatedMs = nowMs
  }

  function recomputeCvd() {
    const now = Date.now()
    let c1m = 0
    let c5m = 0
    let cSes = 0
    for (const f of state.recentFills) {
      const signedUsd = f.isBuy ? f.usd : -f.usd
      cSes += signedUsd
      if (now - f.tsMs <= 300_000) c5m += signedUsd
      if (now - f.tsMs <= 60_000) c1m += signedUsd
    }
    state.cvd1mUsd = c1m
    state.cvd5mUsd = c5m
    state.cvdSessionUsd = cSes
    state.updatedMs = now
  }

  function parseFill(raw) {
    const px = Number(raw?.price ?? 0)
    const baseSigned = Number(raw?.baseQty ?? 0)
    const quoteSigned = Number(raw?.quoteQty ?? 0)
    const size = Math.abs(baseSigned)
    const usd = Math.abs(quoteSigned) || px * size
    if (!(px > 0 && size > 0)) return null
    const isBuy = baseSigned > 0 || quoteSigned < 0
    const tsRaw = Number(raw?.timestampMs ?? raw?.timestamp ?? Date.now())
    const tsMs = tsRaw > 1e12 ? tsRaw : tsRaw * 1000
    return {
      px,
      size,
      usd,
      isBuy,
      tsMs: Number.isFinite(tsMs) ? tsMs : Date.now(),
      sig: String(raw?.transactionSignature || ''),
    }
  }

  async function start() {
    const rest = getNativeClient()
    const [obRes, fillsRes, fundRes] = await Promise.allSettled([
      rest.api.orderbook().getOrderbook(cleanSym),
      rest.api.trades().getMarketFills(cleanSym, { limit: 200 }),
      rest.api.funding().getFundingOverviewBySymbol(cleanSym, { perMarketLimit: 2 }),
    ])
    if (disposed) return

    if (obRes.status === 'fulfilled' && obRes.value) {
      recomputeBook(obRes.value.bids, obRes.value.asks)
    }
    if (fillsRes.status === 'fulfilled' && Array.isArray(fillsRes.value?.data)) {
      const initialFills = fillsRes.value.data.map(parseFill).filter(Boolean).slice(0, 600)
      state.recentFills = initialFills
      recomputeCvd()
    }
    if (fundRes.status === 'fulfilled') {
      const lastF = fundRes.value?.points?.slice(-1)?.[0]
      const rateHrBps = Number.parseFloat(lastF?.fundingRate) || 0
      state.fundingAprPct = (rateHrBps * 24 * 365) / 100
    }
    onUpdate({ ...state })

    let reconnectTimer = null
    let backoffMs = 1500

    function connectWs() {
      if (disposed) return
      try {
        wsClient?.dispose?.()
      } catch {}
      const attemptAc = new AbortController()
      const onGlobalAbort = () => attemptAc.abort()
      ac.signal.addEventListener('abort', onGlobalAbort, { once: true })
      try {
        wsClient = createPhoenixClient({ auth: false, ws: {} })
        const streams = wsClient.streams
        if (!streams) return

        state.wsConnected = true
        onUpdate({ ...state })

        let reconnecting = false
        const scheduleReconnect = () => {
          if (disposed || reconnecting || reconnectTimer) return
          reconnecting = true
          attemptAc.abort()
          ac.signal.removeEventListener('abort', onGlobalAbort)
          state.wsConnected = false
          onUpdate({ ...state })
          const delay = backoffMs
          backoffMs = Math.min(10_000, backoffMs * 2)
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null
            connectWs()
          }, delay)
        }

        ;(async () => {
          try {
            for await (const bookUpd of streams.l2Book(cleanSym, attemptAc.signal)) {
              if (disposed || attemptAc.signal.aborted) break
              backoffMs = 1500
              recomputeBook(bookUpd.bids, bookUpd.asks)
              onUpdate({ ...state })
            }
          } catch {
            // Stream dropped
          }
          scheduleReconnect()
        })()

        ;(async () => {
          try {
            for await (const fillUpd of streams.fills(cleanSym, attemptAc.signal)) {
              if (disposed || attemptAc.signal.aborted) break
              const parsed = parseFill(fillUpd?.fill || fillUpd)
              if (!parsed) continue
              const dup = parsed.sig && state.recentFills.some((x) => x.sig === parsed.sig && x.tsMs === parsed.tsMs)
              if (!dup) {
                state.recentFills = [parsed, ...state.recentFills].slice(0, 600)
                recomputeCvd()
                onUpdate({ ...state })
              }
            }
          } catch {
            // Stream dropped
          }
          if (!disposed && !attemptAc.signal.aborted) scheduleReconnect()
        })()
      } catch {
        state.wsConnected = false
        onUpdate({ ...state })
        scheduleReconnect()
      }
    }

    connectWs()
    const cvdDecayTimer = setInterval(() => {
      if (disposed || ac.signal.aborted) return
      recomputeCvd()
      onUpdate({ ...state })
    }, 10_000)
    ac.signal.addEventListener('abort', () => {
      if (reconnectTimer) clearTimeout(reconnectTimer)
      clearInterval(cvdDecayTimer)
    })
  }

  start()

  return () => {
    disposed = true
    ac.abort()
    try {
      wsClient?.dispose?.()
    } catch {
      // Ignore
    }
  }
}

/**
 * Decodes the raw binary Phoenix Orderbook account directly from Solana Mainnet RPC
 * into real L3 Market-By-Order (MBO) FIFO queue entries (`FIFOOrderId` + `OrderbookRestingOrder`).
 */
export function createLiveMboOrderbookStream(symbol, onMboUpdate, rpcUrl = MAINNET_RPC_URL) {
  const cleanSym = normalizePhoenixSymbol(symbol)
  const conn = new Connection(rpcUrl, 'confirmed')
  let disposed = false
  let subId = null
  let pollTimer = null

  function parseAccountBytes(rawBytes, mktSnap) {
    const ob = decodeOrderbook(new Uint8Array(rawBytes))
    const lotDec = Number(mktSnap?.baseLotsDecimals ?? ob?.header?.baseLotsDecimals ?? 2)
    const usdTick = calcUsdTickSize(mktSnap?.tickSize, lotDec)
    const lotScale = Math.pow(10, Math.max(0, lotDec))
    const mboOrders = []

    ;(ob.bids || []).forEach((entry, idx) => {
      const price = Number(entry?.orderId?.priceInTicks ?? 0n) * usdTick
      const sizeUnits = Number(entry?.order?.numBaseLotsRemaining ?? 0n) / lotScale
      const initUnits = Number(entry?.order?.initialTradeSize ?? 0n) / lotScale
      if (price > 0 && sizeUnits > 0) {
        const exp = entry?.order?.expirationOffset
        mboOrders.push({
          price,
          size_units: sizeUnits,
          initial_units: Math.max(sizeUnits, initUnits),
          is_bid: true,
          fifo_rank: idx,
          trader_id: Number(entry?.order?.traderPositionId?.traderId ?? 0),
          is_jit: exp !== null && exp !== undefined && Number(exp) <= 60,
          reduce_only: Boolean(entry?.order?.reduceOnly),
        })
      }
    })

    ;(ob.asks || []).forEach((entry, idx) => {
      const price = Number(entry?.orderId?.priceInTicks ?? 0n) * usdTick
      const sizeUnits = Number(entry?.order?.numBaseLotsRemaining ?? 0n) / lotScale
      const initUnits = Number(entry?.order?.initialTradeSize ?? 0n) / lotScale
      if (price > 0 && sizeUnits > 0) {
        const exp = entry?.order?.expirationOffset
        mboOrders.push({
          price,
          size_units: sizeUnits,
          initial_units: Math.max(sizeUnits, initUnits),
          is_bid: false,
          fifo_rank: idx,
          trader_id: Number(entry?.order?.traderPositionId?.traderId ?? 0),
          is_jit: exp !== null && exp !== undefined && Number(exp) <= 60,
          reduce_only: Boolean(entry?.order?.reduceOnly),
        })
      }
    })

    return {
      symbol: cleanSym,
      totalBids: (ob.bids || []).length,
      totalAsks: (ob.asks || []).length,
      mboOrders,
      liveOnChain: true,
    }
  }

  ;(async () => {
    try {
      const snap = await getExchangeSnap()
      if (disposed) return
      const mktSnap = snap?.markets?.find((m) => m.symbol === cleanSym)
      if (!mktSnap?.marketPubkey) return
      const pk = new PublicKey(mktSnap.marketPubkey)

      const fetchOnce = async () => {
        if (disposed) return
        try {
          const info = await conn.getAccountInfo(pk, 'confirmed')
          if (disposed || !info?.data) return
          onMboUpdate(parseAccountBytes(info.data, mktSnap))
        } catch {
          // non-fatal RPC hiccup
        }
      }

      await fetchOnce()
      if (disposed) return

      try {
        subId = conn.onAccountChange(
          pk,
          (accInfo) => {
            if (disposed || !accInfo?.data) return
            try {
              onMboUpdate(parseAccountBytes(accInfo.data, mktSnap))
            } catch {
              // ignore decode glitch
            }
          },
          'confirmed',
        )
      } catch {
        subId = null
      }

      pollTimer = setInterval(fetchOnce, 6_000)
    } catch {
      // ignore offline
    }
  })()

  return () => {
    disposed = true
    if (pollTimer) {
      clearInterval(pollTimer)
      pollTimer = null
    }
    if (subId !== null) {
      conn.removeAccountChangeListener(subId).catch(() => {})
      subId = null
    }
  }
}

function utcWeekStartMs(tsMs) {
  const d = new Date(tsMs)
  const day = d.getUTCDay()
  const diffToMon = (day + 6) % 7
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - diffToMon)
}

function aggregateBarsToWeekly(dailyBars) {
  const buckets = new Map()
  for (const b of dailyBars) {
    const wk = utcWeekStartMs(b.t)
    const cur = buckets.get(wk)
    if (!cur) {
      buckets.set(wk, { t: wk, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, vq: b.vq })
    } else {
      cur.h = Math.max(cur.h, b.h)
      cur.l = Math.min(cur.l, b.l)
      cur.c = b.c
      cur.v += b.v
      cur.vq += b.vq
    }
  }
  return Array.from(buckets.values()).sort((a, b) => a.t - b.t)
}

async function fetchHyperliquidFallbackCandles(symbol, timeframe = '15m', limit = 300) {
  const tfMap = { '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1h', '4h': '4h', '1d': '1d', '1w': '1d' }
  const msMap = { '1m': 60e3, '5m': 300e3, '15m': 900e3, '30m': 1800e3, '1h': 3600e3, '4h': 14400e3, '1d': 86400e3, '1w': 86400e3 }
  const hlTf = tfMap[timeframe] || '15m'
  const barMs = msMap[timeframe] || 900e3
  const reqBars = timeframe === '1w' ? Math.min(1000, Math.max(365, limit * 7)) : Math.min(500, Math.max(60, limit))
  const endTime = Date.now()
  const startTime = endTime - reqBars * barMs
  const ac = new AbortController()
  const timer = setTimeout(() => ac.abort(), 5000)
  try {
    const res = await fetch('https://api.hyperliquid.xyz/info', {
      method: 'POST',
      signal: ac.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'candleSnapshot', req: { coin: symbol, interval: hlTf, startTime, endTime } }),
    })
    if (!res.ok) return []
    const rows = await res.json()
    if (!Array.isArray(rows)) return []
    const bars = rows
      .map((k) => {
        const c = Number(k.c)
        const v = Number(k.v ?? 0)
        return { t: Number(k.t), o: Number(k.o), h: Number(k.h), l: Number(k.l), c, v, vq: v * c }
      })
      .filter((b) => Number.isFinite(b.t) && b.o > 0 && b.h > 0 && b.l > 0 && b.c > 0)
      .sort((a, b) => a.t - b.t)
    return timeframe === '1w' ? aggregateBarsToWeekly(bars) : bars
  } catch {
    return []
  } finally {
    clearTimeout(timer)
  }
}

/** Fetch historical OHLCV bars from Phoenix API with timeout + Hyperliquid fallback (1w aggregated from 1d). */
export async function fetchPhoenixCandles(symbol, timeframe = '5m', limit = 300) {
  const cleanSym = normalizePhoenixSymbol(symbol)
  const tf = PHOENIX_TIMEFRAMES.includes(timeframe) ? timeframe : '5m'
  const apiTf = tf === '1w' ? '1d' : tf
  const reqLimit = tf === '1w'
    ? Math.min(2000, Math.max(365, (Number(limit) || 120) * 7))
    : Math.min(2500, Math.max(30, Number(limit) || 300))

  try {
    const client = getNativeClient()
    const rows = await Promise.race([
      client.api.candles().getCandles(cleanSym, {
        timeframe: apiTf,
        limit: reqLimit,
        enableExternalSource: true,
      }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Phoenix candles timeout')), 6000)),
    ])
    if (Array.isArray(rows) && rows.length > 0) {
      const normalized = rows
        .map((b) => {
          const tRaw = Number(b.time ?? 0)
          const t = tRaw > 1e12 ? tRaw : tRaw * 1000
          return {
            t,
            o: Number(b.open),
            h: Number(b.high),
            l: Number(b.low),
            c: Number(b.close),
            v: Number(b.volume ?? 0),
            vq: Number(b.volumeQuote ?? 0),
          }
        })
        .filter((b) => Number.isFinite(b.t) && b.o > 0 && b.h > 0 && b.l > 0 && b.c > 0)
        .sort((a, b) => a.t - b.t)

      if (normalized.length > 0) {
        return tf === '1w' ? aggregateBarsToWeekly(normalized) : normalized
      }
    }
  } catch {
    // Fall through to Hyperliquid candle fallback
  }

  return fetchHyperliquidFallbackCandles(cleanSym, tf, Number(limit) || 300)
}

/** Live WebSocket stream for Phoenix OHLCV candlesticks. */
export function createPhoenixCandleStream(symbol, timeframe, onBar) {
  const cleanSym = normalizePhoenixSymbol(symbol)
  const tf = PHOENIX_TIMEFRAMES.includes(timeframe) ? timeframe : '5m'
  const apiTf = tf === '1w' ? '1d' : tf
  const ac = new AbortController()
  let wsClient = null
  let disposed = false

  let reconnectTimer = null
  let backoffMs = 1500

  function connectCandles() {
    if (disposed) return
    try {
      wsClient?.dispose?.()
    } catch {}
    ;(async () => {
      try {
        wsClient = createPhoenixClient({ auth: false, ws: {} })
        const streams = wsClient.streams
        if (!streams?.candles) return
        for await (const upd of streams.candles(cleanSym, apiTf, ac.signal)) {
          if (disposed) break
          backoffMs = 1500
          const c = upd?.candle
          if (!c) continue
          const tRaw = Number(c.time ?? 0)
          const rawMs = tRaw > 1e12 ? tRaw : tRaw * 1000
          const bar = {
            t: tf === '1w' ? utcWeekStartMs(rawMs) : rawMs,
            o: Number(c.open),
            h: Number(c.high),
            l: Number(c.low),
            c: Number(c.close),
            v: Number(c.volume ?? 0),
            vq: Number(c.volumeQuote ?? 0),
          }
          if (Number.isFinite(bar.t) && bar.o > 0 && bar.h > 0 && bar.l > 0 && bar.c > 0) {
            onBar(bar, tf === '1w')
          }
        }
      } catch {
        // Stream dropped
      }
      if (!disposed && !reconnectTimer) {
        const delay = backoffMs
        backoffMs = Math.min(10_000, backoffMs * 2)
        reconnectTimer = setTimeout(() => {
          reconnectTimer = null
          connectCandles()
        }, delay)
      }
    })()
  }

  connectCandles()

  return () => {
    disposed = true
    if (reconnectTimer) clearTimeout(reconnectTimer)
    ac.abort()
    try {
      wsClient?.dispose?.()
    } catch {
      // Ignore
    }
  }
}

function parseTokenAmount(v) {
  if (v === null || v === undefined) return 0
  if (typeof v === 'object') {
    const ui = Number(v.ui)
    if (Number.isFinite(ui)) return ui
    const raw = Number(v.value)
    const dec = Number(v.decimals ?? 0)
    if (Number.isFinite(raw)) return raw / Math.pow(10, Math.max(0, dec))
    return 0
  }
  const n = Number(v)
  if (!Number.isFinite(n)) return 0
  return Math.abs(n) > 10_000_000 ? n / 1_000_000 : n
}

/** Reads live Phoenix subaccount equity, free collateral, open positions, Net Delta USD, and Today/Week/Month realized PnL. */
export async function fetchTraderRiskState(authorityAddress, subaccountIndex = 0) {
  const cleanAddr = String(authorityAddress || '').trim()
  if (!isValidSolanaAddress(cleanAddr)) return null

  const client = getNativeClient()
  const traderAccount = await client.pda.getTraderAddress({
    authority: cleanAddr,
    traderPdaIndex: 0,
    subaccountIndex,
  })

  const [snapRes, fillsRes, exchRes] = await Promise.allSettled([
    client.api.traders().getTraderStateSnapshot(cleanAddr),
    client.api.trades().getTraderTradesHistory(cleanAddr, { limit: 150 }),
    getExchangeSnap(client).catch(() => null),
  ])

  const snapshot = snapRes.status === 'fulfilled' ? snapRes.value?.snapshot : null
  const isInitialized = Boolean(snapshot && snapshot.capabilities?.state !== 'uninitialized')
  const subaccounts = Array.isArray(snapshot?.subaccounts) ? snapshot.subaccounts : []
  const sub =
    subaccounts.find((s) => Number(s.subaccountIndex ?? 0) === subaccountIndex) ||
    (subaccountIndex === 0 ? subaccounts[0] : null)

  const exchMarkets = exchRes.status === 'fulfilled' && Array.isArray(exchRes.value?.markets)
    ? exchRes.value.markets
    : []
  const mktBySymbol = new Map(exchMarkets.map((m) => [String(m.symbol || '').toUpperCase(), m]))
  const posMarginMap = sub?.margin?.positions || {}

  let accountNetDeltaUsd = 0
  const openPositions = Array.isArray(sub?.positions)
    ? sub.positions
        .map((p) => {
          const rawSym = String(p.symbol || p.marketSymbol || p.assetId || '')
          const sym = normalizePhoenixSymbol(rawSym)
          const mktMeta = mktBySymbol.get(sym.toUpperCase())
          const lotDecimals = Number(mktMeta?.baseLotsDecimals ?? 2)
          const usdTick = calcUsdTickSize(mktMeta?.tickSize, lotDecimals)
          const rawUnits = Number(p.basePositionUnits ?? NaN)
          const fallbackUnits = Number(p.basePositionLots ?? p.baseLots ?? p.size ?? 0) / Math.pow(10, lotDecimals)
          const signedUnits = Number.isFinite(rawUnits) ? rawUnits : fallbackUnits
          const absSize = Math.abs(signedUnits)
          if (absSize <= 1e-9) return null

          const entryPrice =
            Number(p.entryPriceUsd ?? p.entryPrice ?? p.avgEntryPrice ?? 0) ||
            Number(p.entryPriceTicks ?? 0) * usdTick
          const pm = posMarginMap[sym]
          const posValUsd = Math.abs(parseTokenAmount(pm?.positionValue ?? 0))
          const markPrice = Number(p.markPrice ?? 0) || (posValUsd > 0 ? posValUsd / absSize : entryPrice)
          const notionalUsd = posValUsd > 0 ? posValUsd : absSize * (markPrice > 0 ? markPrice : entryPrice)
          const liqPx = parseTokenAmount(pm?.liquidationPrice ?? p.liquidationPrice ?? 0)
          const unrealizedPnl = Number(
            ((signedUnits >= 0 ? markPrice - entryPrice : entryPrice - markPrice) * absSize).toFixed(2),
          )
          accountNetDeltaUsd += signedUnits >= 0 ? notionalUsd : -notionalUsd

          return {
            symbol: sym,
            side: signedUnits >= 0 ? 'LONG' : 'SHORT',
            size: absSize,
            entryPrice,
            markPrice,
            notionalUsd,
            unrealizedPnl,
            liqPx,
          }
        })
        .filter(Boolean)
    : []

  const now = Date.now()
  const dayStart = new Date()
  dayStart.setUTCHours(0, 0, 0, 0)
  const dayMs = dayStart.getTime()
  const weekMs = now - 7 * 86_400_000
  const monthMs = now - 30 * 86_400_000

  let realizedPnlToday = 0
  let realizedPnlWeek = 0
  let realizedPnlMonth = 0

  const fills = fillsRes.status === 'fulfilled' && Array.isArray(fillsRes.value?.data) ? fillsRes.value.data : []
  for (const f of fills) {
    const tsRaw = Number(f.timestamp ?? 0)
    const tsMs = tsRaw > 1e12 ? tsRaw : tsRaw * 1000
    const feeUsd = Math.abs(Number(f.fees ?? f.fee ?? f.feeUsdc ?? 0))
    const pnl = Number(f.realizedPnl ?? f.pnl ?? 0) - feeUsd
    if (!Number.isFinite(pnl)) continue
    if (tsMs >= dayMs) realizedPnlToday += pnl
    if (tsMs >= weekMs) realizedPnlWeek += pnl
    if (tsMs >= monthMs) realizedPnlMonth += pnl
  }

  const marginObj = sub?.margin
  const equityUsd = marginObj
    ? parseTokenAmount(marginObj.portfolioValue ?? marginObj.effectiveCollateral ?? sub?.collateral ?? 0)
    : parseTokenAmount(sub?.totalEquity ?? sub?.equity ?? sub?.accountValue ?? sub?.collateral ?? 0)
  const freeCollateralUsd = marginObj
    ? parseTokenAmount(marginObj.withdrawableQuoteCollateral ?? marginObj.effectiveCollateral ?? sub?.collateral ?? 0)
    : parseTokenAmount(sub?.freeCollateral ?? sub?.availableCollateral ?? sub?.collateral ?? 0)
  const marginUsedUsd = marginObj
    ? parseTokenAmount(marginObj.initialMargin ?? 0)
    : parseTokenAmount(sub?.initialMarginRequirement ?? sub?.marginUsed ?? 0)
  const unrealizedPnlUsd = marginObj
    ? parseTokenAmount(marginObj.unrealizedPnl ?? 0)
    : openPositions.reduce((s, p) => s + p.unrealizedPnl, 0)

  return {
    traderAccount,
    subaccountIndex,
    initialized: isInitialized,
    equityUsd: Number(equityUsd.toFixed(2)),
    freeCollateralUsd: Number(freeCollateralUsd.toFixed(2)),
    marginUsedUsd: Number(marginUsedUsd.toFixed(2)),
    unrealizedPnlUsd: Number(unrealizedPnlUsd.toFixed(2)),
    accountNetDeltaUsd: Number(accountNetDeltaUsd.toFixed(2)),
    realizedPnlToday: Number(realizedPnlToday.toFixed(2)),
    realizedPnlWeek: Number(realizedPnlWeek.toFixed(2)),
    realizedPnlMonth: Number(realizedPnlMonth.toFixed(2)),
    openPositions,
    openOrders: Array.isArray(sub?.orders) ? sub.orders : Array.isArray(sub?.openOrders) ? sub.openOrders : [],
  }
}

/** Pre-flight simulates a VersionedTransaction on Solana Mainnet and decodes common errors. */
export async function simulatePhoenixTx(transaction, rpcUrl = MAINNET_RPC_URL) {
  try {
    const conn = new Connection(rpcUrl, 'confirmed')
    const sim = await conn.simulateTransaction(transaction, {
      sigVerify: false,
      replaceRecentBlockhash: true,
    })
    if (!sim?.value?.err) {
      return { ok: true, unitsConsumed: sim?.value?.unitsConsumed || 0, logs: sim?.value?.logs || [] }
    }
    const logsText = (sim.value.logs || []).join('\n')
    const errStr = JSON.stringify(sim.value.err, (_, v) => (typeof v === 'bigint' ? v.toString() : v))
    let reason = `Simulation failed: ${errStr}`
    if (/InvalidAccountForFee|Attempt to debit an account but found no record|insufficient lamports/i.test(errStr + logsText)) {
      const m = logsText.match(/insufficient lamports\s+(\d+),\s+need\s+(\d+)/i)
      reason = m
        ? `Insufficient SOL for account rent/gas (have ${(Number(m[1]) / 1e9).toFixed(4)} SOL, need ${(Number(m[2]) / 1e9).toFixed(4)} SOL).`
        : 'Insufficient SOL in your wallet to pay Solana network fees / account rent.'
    } else if (/insufficient funds/i.test(logsText)) {
      reason = 'Insufficient USDC balance in your wallet or Phoenix subaccount.'
    } else if (/AccountNotInitialized|0xbc4/i.test(logsText)) {
      reason = 'Phoenix Trader PDA is not initialized yet. Retry Deposit to auto-register your PDA.'
    }
    return { ok: false, reason, err: sim.value.err, logs: sim.value.logs || [] }
  } catch (err) {
    return { ok: false, reason: err?.message || 'RPC simulation failed', err: err?.message || 'RPC_ERROR', logs: [] }
  }
}

/** Builds a direct non-custodial USDC deposit tx into the user's official Phoenix Trader PDA. */
export async function buildPhoenixDepositTx({
  authority,
  usdcAmount,
  subaccountIndex = 0,
  needsOnboarding,
  rpcUrl = MAINNET_RPC_URL,
}) {
  const cleanAuth = String(authority || '').trim()
  if (!isValidSolanaAddress(cleanAuth)) throw new Error('Connect a valid Solana wallet')
  const amt = Number(usdcAmount)
  if (!Number.isFinite(amt) || amt < 1) throw new Error('Minimum USDC deposit is $1.00')

  let shouldRegister = needsOnboarding
  if (shouldRegister === undefined) {
    const st = await fetchTraderRiskState(cleanAuth, subaccountIndex).catch(() => null)
    shouldRegister = !st?.initialized
  }

  const client = getNativeClient()
  const microUsdc = BigInt(Math.round(amt * 1_000_000))
  const depRes = await client.ixs.buildDepositIxs({
    authority: cleanAuth,
    amount: microUsdc,
    traderPdaIndex: 0,
    traderSubaccountIndex: subaccountIndex,
  })

  const preIxs = []
  if (shouldRegister && typeof client.ixs.buildRegisterTrader === 'function') {
    const regIx = await client.ixs.buildRegisterTrader({ authority: cleanAuth })
    if (regIx) preIxs.push(kitToWeb3Instruction(regIx))
  }

  const ixs = [
    ComputeBudgetProgram.setComputeUnitLimit({ units: shouldRegister ? 350_000 : 220_000 }),
    ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 15_000 }),
    ...preIxs,
    ...depRes.instructions.map(kitToWeb3Instruction),
  ]

  const conn = new Connection(rpcUrl, 'confirmed')
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash('confirmed')
  const msg = new TransactionMessage({
    payerKey: new PublicKey(cleanAuth),
    recentBlockhash: blockhash,
    instructions: ixs,
  }).compileToV0Message()

  return {
    transaction: new VersionedTransaction(msg),
    blockhash,
    lastValidBlockHeight,
    registeredTrader: Boolean(shouldRegister),
  }
}

/** Reads the user's SPL USDC balance in their Solana wallet (Mainnet) without indexed-RPC 403s. */
export async function fetchWalletUsdcBalance(authority, rpcUrl = MAINNET_RPC_URL) {
  const cleanAuth = String(authority || '').trim()
  if (!isValidSolanaAddress(cleanAuth)) return 0

  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    try {
      const proxyRes = await fetch(`/api/solana-rpc?wallet=${encodeURIComponent(cleanAuth)}`)
      if (proxyRes.ok) {
        const data = await proxyRes.json()
        const ui = Number(data?.usdcBalance)
        if (Number.isFinite(ui) && ui >= 0) return Math.floor(ui * 100) / 100
      }
    } catch {
      // Fallback to direct deterministic USDC ATA lookup below
    }
  }

  try {
    const owner = new PublicKey(cleanAuth)
    const [ata] = await PublicKey.findProgramAddress(
      [owner.toBytes(), SPL_TOKEN_PROGRAM_ID.toBytes(), USDC_MINT_MAINNET.toBytes()],
      ASSOCIATED_TOKEN_PROGRAM_ID,
    )
    const ataStr = ata.toBase58()
    const endpoints = [rpcUrl, 'https://api.mainnet-beta.solana.com']
    for (const url of endpoints) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'getAccountInfo',
            params: [ataStr, { encoding: 'jsonParsed', commitment: 'confirmed' }],
          }),
        })
        if (!res.ok) continue
        const payload = await res.json()
        if (payload?.error) continue
        const ui = Number(payload?.result?.value?.data?.parsed?.info?.tokenAmount?.uiAmount ?? 0)
        return Number.isFinite(ui) && ui > 0 ? Math.floor(ui * 100) / 100 : 0
      } catch {
        continue
      }
    }
    return 0
  } catch {
    return 0
  }
}

/** Builds a direct non-custodial USDC withdraw tx from the user's official Phoenix Trader PDA to their wallet. */
export async function buildPhoenixWithdrawTx({
  authority,
  usdcAmount,
  subaccountIndex = 0,
  rpcUrl = MAINNET_RPC_URL,
}) {
  const cleanAuth = String(authority || '').trim()
  if (!isValidSolanaAddress(cleanAuth)) throw new Error('Connect a valid Solana wallet')
  const amt = Number(usdcAmount)
  if (!Number.isFinite(amt) || amt < 0.01) throw new Error('Minimum USDC withdrawal is $0.01')

  const client = getNativeClient()
  const microUsdc = BigInt(Math.round(amt * 1_000_000))
  const wdRes = await client.ixs.buildWithdrawIxs({
    authority: cleanAuth,
    amount: microUsdc,
    traderPdaIndex: 0,
    traderSubaccountIndex: subaccountIndex,
  })

  const ixs = [
    ComputeBudgetProgram.setComputeUnitLimit({ units: 220_000 }),
    ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 15_000 }),
    ...wdRes.instructions.map(kitToWeb3Instruction),
  ]

  const conn = new Connection(rpcUrl, 'confirmed')
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash('confirmed')
  const msg = new TransactionMessage({
    payerKey: new PublicKey(cleanAuth),
    recentBlockhash: blockhash,
    instructions: ixs,
  }).compileToV0Message()

  return {
    transaction: new VersionedTransaction(msg),
    blockhash,
    lastValidBlockHeight,
  }
}

/** Fetches ALL active Phoenix perp markets enriched with live 24h stats (Mark, Index, 24h%, Vol, OI, 1h Funding, Market Cap). */
export async function fetchAllPhoenixPerpMarketsWithStats() {
  const client = getNativeClient()
  const [snapRes, statsRes] = await Promise.allSettled([
    client.api.exchange().getSnapshot(),
    client.api.markets().getLatestMarketsStats(),
  ])

  const statsMap = new Map()
  if (statsRes.status === 'fulfilled' && Array.isArray(statsRes.value?.markets)) {
    for (const s of statsRes.value.markets) {
      if (s?.symbol) statsMap.set(String(s.symbol).toUpperCase(), s)
    }
  }

  if (snapRes.status === 'fulfilled' && Array.isArray(snapRes.value?.markets) && snapRes.value.markets.length > 0) {
    cachedSnap = snapRes.value
    const markets = snapRes.value.markets
      .filter((m) => {
        const st = String(m.marketStatus || '').toLowerCase()
        return Boolean(m.symbol) && st !== 'delisted' && st !== 'inactive' && st !== 'uninitialized'
      })
      .map((m) => {
        const sym = normalizePhoenixSymbol(m.symbol)
        const st = statsMap.get(sym.toUpperCase())
        const rawTick = Number(m.tickSize) || 100
        const markPrice = Number(st?.mark_price ?? 0)
        const indexPrice = Number(st?.oracle_price ?? 0)
        const prevDay = Number(st?.prev_day_mark_price ?? 0)
        const change24hUsd = markPrice > 0 && prevDay > 0 ? markPrice - prevDay : 0
        const change24hPct = markPrice > 0 && prevDay > 0 ? ((markPrice - prevDay) / prevDay) * 100 : 0
        const openInterestBase = Number(st?.open_interest ?? 0)
        const openInterestUsd = openInterestBase > 0 && markPrice > 0 ? openInterestBase * markPrice : openInterestBase
        const fundingRate1h = Number(st?.current_funding_rate ?? 0)
        return {
          symbol: sym,
          name: m.metadata?.name || m.displayName || sym,
          assetClass: inferAssetClass(sym, m.metadata?.assetClass),
          marketStatus: String(m.marketStatus || 'active'),
          priceUsd: markPrice,
          markPrice,
          indexPrice,
          prevDayMarkPrice: prevDay,
          change24hUsd,
          change24hPct,
          volume24hUsd: Number(st?.day_volume_usd ?? 0),
          openInterestUsd,
          fundingRate1h,
          fundingAprPct: Number(st?.annualized_funding_rate ?? fundingRate1h * 24 * 365) * 100,
          marketCapUsd: st?.market_cap != null ? Number(st.market_cap) : null,
          rawTickSize: rawTick,
          usdTickSize: calcUsdTickSize(rawTick, m.baseLotsDecimals ?? 2),
          baseLotsDecimals: Number(m.baseLotsDecimals ?? 2),
          takerFeeBps: Number(((m.takerFee ?? 0.00035) * 10_000).toFixed(2)),
          makerFeeBps: Number(((m.makerFee ?? 0.00005) * 10_000).toFixed(2)),
          maxLeverage: Number(m.leverageTiers?.[0]?.maxLeverage || 20),
          marketPubkey: m.marketPubkey,
          splinePubkey: m.splinePubkey,
        }
      })
    return { live: true, markets }
  }
  return { live: false, markets: [] }
}

/**
 * Compiles 1 atomic VersionedTransaction for Targets Perp:
 *   ComputeBudget + [CreateConditionalOrdersAccount?] + Entry (Flight-wrapped) + TP Ladder ReduceOnly + Pre-Liq StopLoss + Memo
 */
export async function buildTargetPerpAtomicTx({
  authority,
  market,
  plan,
  subaccountIndex = 0,
  style = 'fok',
  rpcUrl = MAINNET_RPC_URL,
}) {
  const cleanAuth = String(authority || '').trim()
  if (!isValidSolanaAddress(cleanAuth)) throw new Error('Invalid Solana wallet')
  if (!plan?.valid || !plan.tp_levels?.length) throw new Error(plan?.error || 'Invalid order plan')

  const client = getNativeClient()
  const snap = await getExchangeSnap(client)
  const targetSymUpper = String(market.symbol || '').toUpperCase()
  const mktSnap = snap.markets.find((m) => String(m.symbol || '').toUpperCase() === targetSymUpper)
  if (!mktSnap) throw new Error(`Market ${market.symbol} not found on Phoenix`)

  const traderAccount = await client.pda.getTraderAddress({
    authority: cleanAuth,
    traderPdaIndex: 0,
    subaccountIndex,
  })
  const condOrdersAddr = await client.pda.getConditionalOrdersAddress({ traderAccount })
  const conn = new Connection(rpcUrl, 'confirmed')
  const condInfo = await conn.getAccountInfo(new PublicKey(condOrdersAddr)).catch(() => null)

  const shared = {
    trader: cleanAuth,
    traderAccount,
    perpAssetMap: snap.exchange.perpAssetMap,
    orderbook: mktSnap.marketPubkey,
    splineCollection: mktSnap.splinePubkey,
    activeTraderBuffer: snap.exchange.activeTraderBuffer,
    globalTraderIndex: snap.exchange.globalTraderIndex,
  }

  const isBuy = plan.side === 'buy'
  const entrySide = isBuy ? Side.Bid : Side.Ask
  const closeSide = isBuy ? Side.Ask : Side.Bid
  const nowBig = BigInt(Date.now())
  const totalLots = BigInt(plan.total_base_lots)
  const scaleTag = encodeScaleSetTag((Math.floor(Date.now() / 1000) % 60) + 1, false)

  let entryKitIx
  if (style === 'fok') {
    entryKitIx = buildPlaceMarketOrderIx({
      ...shared,
      orderPacket: {
        side: entrySide,
        priceInTicks: BigInt(plan.fok_limit_ticks),
        numBaseLots: totalLots,
        numQuoteLots: null,
        minBaseLotsToFill: totalLots,
        minQuoteLotsToFill: 0n,
        selfTradeBehavior: SelfTradeBehavior.DecrementTake,
        matchLimit: null,
        clientOrderId: nowBig,
        lastValidSlot: null,
        orderFlags: OrderFlags.None,
        cancelExisting: false,
      },
    })
  } else {
    entryKitIx = buildPlaceMultiLimitOrderV2Ix({
      ...shared,
      multipleOrderPacket: {
        bids: isBuy
          ? [{
              priceInTicks: BigInt(plan.entry_ticks),
              sizeInBaseLots: totalLots,
              lastValidSlot: null,
              flags: CondensedOrderFlags.Slide,
            }]
          : [],
        asks: !isBuy
          ? [{
              priceInTicks: BigInt(plan.entry_ticks),
              sizeInBaseLots: totalLots,
              lastValidSlot: null,
              flags: CondensedOrderFlags.Slide,
            }]
          : [],
        clientOrderId: nowBig,
        scaleSetId: scaleTag,
      },
    })
  }

  const wrappedEntryIx = await maybeWrapWithFlight(entryKitIx, cleanAuth, client, snap)

  const tpOrders = plan.tp_levels
    .filter((tp) => Number(tp.base_lots) > 0)
    .map((tp) => ({
      priceInTicks: BigInt(tp.price_ticks),
      sizeInBaseLots: BigInt(tp.base_lots),
      lastValidSlot: null,
      flags: CondensedOrderFlags.Slide | CondensedOrderFlags.ReduceOnly,
    }))
  const tpLadderIx =
    style === 'fok' && tpOrders.length > 0
      ? buildPlaceMultiLimitOrderV2Ix({
          ...shared,
          multipleOrderPacket: {
            bids: isBuy ? [] : tpOrders,
            asks: isBuy ? tpOrders : [],
            clientOrderId: nowBig + 1n,
            scaleSetId: encodeScaleSetTag(((Math.floor(Date.now() / 1000) + 17) % 60) + 1, false),
          },
        })
      : null

  const slCondIx =
    style === 'fok'
      ? await client.ixs.buildPlacePositionConditionalOrder({
          authority: cleanAuth,
          symbol: mktSnap.symbol,
          traderPdaIndex: 0,
          traderSubaccountIndex: subaccountIndex,
          ...(isBuy
            ? {
                lessTriggerOrder: {
                  triggerDirection: Direction.LessThan,
                  tradeSide: closeSide,
                  orderKind: StopLossOrderKind.IOC,
                  triggerPrice: BigInt(plan.sl_ticks),
                  executionPrice: null,
                },
              }
            : {
                greaterTriggerOrder: {
                  triggerDirection: Direction.GreaterThan,
                  tradeSide: closeSide,
                  orderKind: StopLossOrderKind.IOC,
                  triggerPrice: BigInt(plan.sl_ticks),
                  executionPrice: null,
                },
              }),
          sizePercent: 100,
        })
      : null

  const ixs = [
    ComputeBudgetProgram.setComputeUnitLimit({ units: 360_000 }),
    ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 15_000 }),
  ]

  if (style === 'fok' && !condInfo) {
    ixs.push(
      kitToWeb3Instruction(
        buildCreateConditionalOrdersAccountIx({
          payer: cleanAuth,
          traderWallet: cleanAuth,
          traderAccount,
          traderConditionalOrders: condOrdersAddr,
          capacity: 8,
        }),
      ),
    )
  }

  const authPk = new PublicKey(cleanAuth)
  const memoIx = new TransactionInstruction({
    programId: SPL_MEMO_PROGRAM_ID,
    keys: [{ pubkey: authPk, isSigner: true, isWritable: false }],
    data: new TextEncoder().encode(
      JSON.stringify({
        app: 'TargetsFi:TargetsPerp:v1',
        sym: mktSnap.symbol,
        side: plan.side,
        targetUsd: Number(plan.net_target_pnl_usd.toFixed(2)),
        riskUsd: Number(plan.max_risk_usd.toFixed(2)),
      }),
    ),
  })

  ixs.push(kitToWeb3Instruction(wrappedEntryIx))
  if (tpLadderIx) ixs.push(kitToWeb3Instruction(tpLadderIx))
  if (slCondIx) ixs.push(kitToWeb3Instruction(slCondIx))
  ixs.push(memoIx)

  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash('confirmed')
  let msg = new TransactionMessage({
    payerKey: authPk,
    recentBlockhash: blockhash,
    instructions: ixs,
  }).compileToV0Message()

  let tx = new VersionedTransaction(msg)
  let wireBytes = tx.serialize().byteLength
  if (wireBytes > 1232 && ixs[ixs.length - 1] === memoIx) {
    ixs.pop()
    msg = new TransactionMessage({
      payerKey: authPk,
      recentBlockhash: blockhash,
      instructions: ixs,
    }).compileToV0Message()
    tx = new VersionedTransaction(msg)
    wireBytes = tx.serialize().byteLength
  }
  if (wireBytes > 1232) {
    throw new Error(`Tx exceeds Solana MTU (${wireBytes}/1232 bytes)`)
  }

  return {
    transaction: tx,
    blockhash,
    lastValidBlockHeight,
    ixCount: ixs.length,
    wireBytes,
    flightWrapped: wrappedEntryIx !== entryKitIx,
  }
}

/** Builds a 1-click ReduceOnly Market Close transaction for a single Phoenix Perp position. */
export async function buildSingleReduceOnlyCloseTx({
  authority,
  symbol,
  side,
  sizeUnits,
  baseLotsDecimals = 2,
  subaccountIndex = 0,
  rpcUrl = MAINNET_RPC_URL,
}) {
  const cleanAuth = String(authority || '').trim()
  if (!isValidSolanaAddress(cleanAuth)) throw new Error('Invalid wallet address')

  const client = getNativeClient()
  const snap = await getExchangeSnap(client)
  const cleanSym = normalizePhoenixSymbol(symbol)
  const mktSnap = snap.markets.find((m) => String(m.symbol || '').toUpperCase() === cleanSym.toUpperCase())
  if (!mktSnap) throw new Error(`Market ${symbol} not found`)

  const traderAccount = await client.pda.getTraderAddress({
    authority: cleanAuth,
    traderPdaIndex: 0,
    subaccountIndex,
  })
  const decimals = Number(mktSnap.baseLotsDecimals ?? baseLotsDecimals)
  const lots = BigInt(Math.max(1, Math.round(Math.abs(sizeUnits) * Math.pow(10, decimals))))
  const closeIx = buildPlaceMarketOrderIx({
    trader: cleanAuth,
    traderAccount,
    perpAssetMap: snap.exchange.perpAssetMap,
    orderbook: mktSnap.marketPubkey,
    splineCollection: mktSnap.splinePubkey,
    activeTraderBuffer: snap.exchange.activeTraderBuffer,
    globalTraderIndex: snap.exchange.globalTraderIndex,
    orderPacket: {
      side: side === 'LONG' ? Side.Ask : Side.Bid,
      priceInTicks: null,
      numBaseLots: lots,
      numQuoteLots: null,
      minBaseLotsToFill: 0n,
      minQuoteLotsToFill: 0n,
      selfTradeBehavior: SelfTradeBehavior.DecrementTake,
      matchLimit: null,
      clientOrderId: BigInt(Date.now()),
      lastValidSlot: null,
      orderFlags: OrderFlags.ReduceOnly,
      cancelExisting: true,
    },
  })

  const conn = new Connection(rpcUrl, 'confirmed')
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash('confirmed')
  const msg = new TransactionMessage({
    payerKey: new PublicKey(cleanAuth),
    recentBlockhash: blockhash,
    instructions: [
      ComputeBudgetProgram.setComputeUnitLimit({ units: 200_000 }),
      ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 15_000 }),
      kitToWeb3Instruction(closeIx),
    ],
  }).compileToV0Message()

  return {
    transaction: new VersionedTransaction(msg),
    blockhash,
    lastValidBlockHeight,
  }
}

/** Builds a 1-click Cancel All Open Orders tx for the active Phoenix market. */
export async function buildCancelAllOrdersTx({
  authority,
  symbol,
  subaccountIndex = 0,
  rpcUrl = MAINNET_RPC_URL,
}) {
  const cleanAuth = String(authority || '').trim()
  if (!isValidSolanaAddress(cleanAuth)) throw new Error('Invalid Solana wallet')
  const cleanSym = normalizePhoenixSymbol(symbol)

  const client = getNativeClient()
  const cancelIx = await client.ixs.buildCancelAll({
    authority: cleanAuth,
    symbol: cleanSym,
    traderPdaIndex: 0,
    traderSubaccountIndex: subaccountIndex,
  })

  const conn = new Connection(rpcUrl, 'confirmed')
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash('confirmed')
  const msg = new TransactionMessage({
    payerKey: new PublicKey(cleanAuth),
    recentBlockhash: blockhash,
    instructions: [
      ComputeBudgetProgram.setComputeUnitLimit({ units: 180_000 }),
      ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 15_000 }),
      kitToWeb3Instruction(cancelIx),
    ],
  }).compileToV0Message()

  return {
    transaction: new VersionedTransaction(msg),
    blockhash,
    lastValidBlockHeight,
  }
}
