import {
  CondensedOrderFlags,
  Direction,
  OrderFlags,
  SelfTradeBehavior,
  Side,
  StopLossOrderKind,
  buildCancelConditionalOrderIx,
  buildCancelOrdersByIdIx,
  buildCreateConditionalOrdersAccountIx,
  buildPlaceMarketOrderIx,
  buildPlaceMultiLimitOrderV2Ix,
  buildTakeProfitStopLossTriggerOrders,
  createPhoenixClient,
  decodeConditionalOrderCollection,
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
import {
  isValidSolanaAddress,
  signWalletTransactionOnly,
} from '../domain/SolanaWalletService.js'
import { apiFetch } from '../api/sessionGuard.js'

export const PHOENIX_BUILDER_AUTHORITY = (
  import.meta.env?.VITE_PHOENIX_BUILDER_AUTHORITY ||
  '332xM3WW4ekckVhgLpRExdxoLw9byXgLtN8LNZVV4Uxt'
).trim()
export const PHOENIX_FLIGHT_FEE_BPS = Number(
  import.meta.env?.VITE_PHOENIX_FLIGHT_FEE_BPS || 2,
)
export const PHOENIX_DEFAULT_REFERRAL_CODE = '8199BEQA'
export const PHOENIX_PERP_PROGRAM_ID_FALLBACK = 'EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih'
export const PHOENIX_EMBER_PROGRAM_ID = 'EMBERpYNE6ehWmXymZZS2skiFmCa9V5dp14e1iduM5qy'
export const PUBLIC_FALLBACK_RPC_URL = 'https://solana-rpc.publicnode.com'
export const MAINNET_RPC_URL = (
  import.meta.env?.VITE_SOLANA_RPC_URL ||
  (typeof window !== 'undefined' && window.location?.origin
    ? `${window.location.origin}/api/rpc`
    : PUBLIC_FALLBACK_RPC_URL)
).trim()
export const PHOENIX_ALT_ADDRESSES = String(import.meta.env?.VITE_PHOENIX_ALT_ADDRESSES || '')
  .split(',')
  .map((s) => s.trim())
  .filter((s) => isValidSolanaAddress(s))
export const PHOENIX_FLIGHT_PROGRAM_ID = String(flight.FLIGHT_PROGRAM_ADDRESS)
export const USDC_MINT_MAINNET = new PublicKey('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v')
export const SPL_TOKEN_PROGRAM_ID = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')
export const ASSOCIATED_TOKEN_PROGRAM_ID = new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL')
export const SPL_MEMO_PROGRAM_ID = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr')
export const PHOENIX_TIMEFRAMES = ['1m', '5m', '15m', '30m', '1h', '4h', '1d', '1w']

const SNAP_TTL_MS = 300_000
const SNAP_STORAGE_KEY = 'tfx_phx_exchange_snap_v1'
const STATS_TTL_MS = 15_000

let sharedReadClient = null
let cachedSnap = null
let cachedSnapAt = 0
let inFlightSnap = null
let cachedStats = null
let cachedStatsAt = 0
let inFlightStats = null

function reviveBigInt(_key, val) {
  if (typeof val === 'string' && /^__bi:-?\d+$/.test(val)) {
    return BigInt(val.slice(5))
  }
  return val
}

function encodeBigInt(_key, val) {
  return typeof val === 'bigint' ? `__bi:${val.toString()}` : val
}

function readLocalSnap(allowStale = false) {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(SNAP_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw, reviveBigInt)
    if (!parsed?.snap?.markets?.length) return null
    const fresh = Number.isFinite(parsed.ts) && Date.now() - parsed.ts < SNAP_TTL_MS
    return fresh || allowStale ? parsed : null
  } catch {
    return null
  }
}

function writeLocalSnap(snap) {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined' || !snap?.markets?.length) return
  try {
    window.localStorage.setItem(SNAP_STORAGE_KEY, JSON.stringify({ ts: Date.now(), snap }, encodeBigInt))
  } catch {
    // Ignore storage quota errors.
  }
}

function getNativeClient() {
  if (!sharedReadClient) {
    sharedReadClient = createPhoenixClient({ auth: false })
  }
  return sharedReadClient
}

export async function getExchangeSnap(client = getNativeClient(), forceRefresh = false) {
  const now = Date.now()
  if (!forceRefresh && cachedSnap && now - cachedSnapAt < SNAP_TTL_MS) {
    return cachedSnap
  }
  if (!forceRefresh) {
    const localFresh = readLocalSnap(false)
    if (localFresh) {
      cachedSnap = localFresh.snap
      cachedSnapAt = localFresh.ts
      return cachedSnap
    }
    if (inFlightSnap) return inFlightSnap
  }

  inFlightSnap = (async () => {
    let lastErr = null
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const snap = await client.api.exchange().getSnapshot()
        if (snap?.markets?.length) {
          cachedSnap = snap
          cachedSnapAt = Date.now()
          writeLocalSnap(snap)
          return snap
        }
      } catch (err) {
        lastErr = err
        if (attempt === 0) await new Promise((r) => setTimeout(r, 500))
      }
    }

    if (typeof window !== 'undefined') {
      try {
        const res = await apiFetch('/api/phoenix-snapshot')
        if (res.ok) {
          const text = await res.text()
          const snap = JSON.parse(text, reviveBigInt)
          if (snap?.markets?.length) {
            cachedSnap = snap
            cachedSnapAt = Date.now()
            writeLocalSnap(snap)
            return snap
          }
        }
      } catch (err) {
        lastErr = err
      }
    }

    if (cachedSnap) return cachedSnap
    const staleLocal = readLocalSnap(true)
    if (staleLocal) {
      cachedSnap = staleLocal.snap
      cachedSnapAt = staleLocal.ts
      return cachedSnap
    }
    throw lastErr || new Error('Phoenix exchange snapshot unavailable')
  })().finally(() => {
    inFlightSnap = null
  })

  return inFlightSnap
}

async function getLatestStatsCached(client = getNativeClient()) {
  if (cachedStats && Date.now() - cachedStatsAt < STATS_TTL_MS) {
    return cachedStats
  }
  if (inFlightStats) return inFlightStats
  inFlightStats = (async () => {
    const res = await client.api.markets().getLatestMarketsStats()
    cachedStats = res
    cachedStatsAt = Date.now()
    return res
  })().finally(() => {
    inFlightStats = null
  })
  return inFlightStats
}

export function isFlightBuilderConfigured() {
  return isValidSolanaAddress(PHOENIX_BUILDER_AUTHORITY)
}

/** Resolves the live Phoenix Perps Program ID from snapshot (programId || phoenixProgramAddress) with Mainnet fallback. */
export function resolvePhoenixProgramId(snap = null, client = null) {
  return String(
    snap?.exchange?.programId ||
      snap?.exchange?.phoenixProgramAddress ||
      client?.ixs?.addresses?.phoenixProgramAddress ||
      PHOENIX_PERP_PROGRAM_ID_FALLBACK,
  )
}

let cachedBuilderState = { checkedAt: 0, value: null }

/** Checks whether PHOENIX_BUILDER_AUTHORITY's Flight BuilderState PDA exists on-chain (60s TTL). */
export async function checkFlightBuilderStateOnChain(rpcUrl = MAINNET_RPC_URL, forceRefresh = false) {
  const configured = isFlightBuilderConfigured()
  if (!configured) {
    return { configured: false, builderAuthority: PHOENIX_BUILDER_AUTHORITY, builderStatePda: '', initialized: false, lamports: 0 }
  }
  const now = Date.now()
  if (!forceRefresh && cachedBuilderState.value && now - cachedBuilderState.checkedAt < 60_000) {
    return cachedBuilderState.value
  }

  const client = getNativeClient()
  const snap = await getExchangeSnap(client).catch(() => null)
  const phoenixProgramId = resolvePhoenixProgramId(snap, client)
  const builderStatePda = await flight.getFlightBuilderStateAddress(PHOENIX_BUILDER_AUTHORITY, phoenixProgramId)

  const endpoints = [...new Set([rpcUrl, PUBLIC_FALLBACK_RPC_URL].filter(Boolean))]
  let initialized = false
  let lamports = 0
  for (const url of endpoints) {
    try {
      const conn = new Connection(url, 'confirmed')
      const info = await conn.getAccountInfo(new PublicKey(builderStatePda), 'confirmed')
      initialized = Boolean(info && info.lamports > 0)
      lamports = info?.lamports ?? 0
      break
    } catch {
      continue
    }
  }

  const value = { configured: true, builderAuthority: PHOENIX_BUILDER_AUTHORITY, builderStatePda, initialized, lamports }
  cachedBuilderState = { checkedAt: now, value }
  return value
}

const altAccountCache = new Map()

/** Resolves official Phoenix Address Lookup Tables when a V0 tx approaches Solana's 1232B MTU. */
export async function resolvePhoenixLookupTables(conn, snap = null) {
  const candidates = new Set(PHOENIX_ALT_ADDRESSES)
  const exAlts = snap?.exchange?.addressLookupTables || snap?.exchange?.lookupTables || []
  if (Array.isArray(exAlts)) {
    for (const a of exAlts) {
      if (isValidSolanaAddress(String(a || ''))) candidates.add(String(a))
    }
  }
  if (snap?.exchange?.lookupTableAddress && isValidSolanaAddress(String(snap.exchange.lookupTableAddress))) {
    candidates.add(String(snap.exchange.lookupTableAddress))
  }
  if (candidates.size === 0) return []

  const accounts = []
  for (const addr of candidates) {
    if (altAccountCache.has(addr)) {
      const cached = altAccountCache.get(addr)
      if (cached) accounts.push(cached)
      continue
    }
    try {
      const res = await conn.getAddressLookupTable(new PublicKey(addr))
      const val = res?.value || null
      altAccountCache.set(addr, val)
      if (val) accounts.push(val)
    } catch {
      altAccountCache.set(addr, null)
    }
  }
  return accounts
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

/** Wraps a Phoenix order instruction with official Phoenix Flight Builder attribution when configured & registered. */
export async function maybeWrapWithFlight(
  kitIx,
  signerAuthority,
  client = getNativeClient(),
  snap = null,
  opts = {},
) {
  if (!isFlightBuilderConfigured() || !signerAuthority || signerAuthority === PHOENIX_BUILDER_AUTHORITY) {
    return kitIx
  }
  const exSnap = snap || (await getExchangeSnap(client))
  const phoenixProgramAddress = resolvePhoenixProgramId(exSnap, client)
  if (!phoenixProgramAddress) return kitIx

  if (!opts?.assumeBuilderRegistered) {
    const bState = await checkFlightBuilderStateOnChain(opts?.rpcUrl || MAINNET_RPC_URL).catch(() => ({ initialized: false }))
    if (!bState.initialized) return kitIx
  }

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

/** Builds a 1-time V0 tx to initialize PHOENIX_BUILDER_AUTHORITY's Flight BuilderState PDA on Mainnet. */
export async function buildRegisterFlightBuilderTx({
  authority = PHOENIX_BUILDER_AUTHORITY,
  feeBps = PHOENIX_FLIGHT_FEE_BPS,
  rpcUrl = MAINNET_RPC_URL,
} = {}) {
  const cleanAuth = String(authority || '').trim()
  if (!isValidSolanaAddress(cleanAuth)) throw new Error('Invalid builder wallet address')
  if (cleanAuth !== PHOENIX_BUILDER_AUTHORITY) {
    throw new Error(`Only builder authority ${PHOENIX_BUILDER_AUTHORITY} can register this Flight BuilderState.`)
  }
  const client = getNativeClient()
  const snap = await getExchangeSnap(client)
  const phoenixProgramId = resolvePhoenixProgramId(snap, client)
  const builderStatePda = await flight.getFlightBuilderStateAddress(cleanAuth, phoenixProgramId)
  const regIx = await flight.buildRegisterBuilderIx({
    traderAuthority: cleanAuth,
    phoenixProgramAddress: phoenixProgramId,
    traderPdaIndex: 0,
    traderSubaccountIndex: 0,
    feeBps: BigInt(Math.max(1, Math.min(50, Math.round(Number(feeBps) || 2)))),
  })

  const { conn, blockhash, lastValidBlockHeight, activeRpcUrl } = await getLatestBlockhashWithFallback(rpcUrl)
  const priorityFeeMicroLamports = await estimatePriorityFeeMicroLamports(conn)
  const msg = new TransactionMessage({
    payerKey: new PublicKey(cleanAuth),
    recentBlockhash: blockhash,
    instructions: [
      ComputeBudgetProgram.setComputeUnitLimit({ units: 200_000 }),
      ComputeBudgetProgram.setComputeUnitPrice({ microLamports: priorityFeeMicroLamports }),
      kitToWeb3Instruction(regIx),
    ],
  }).compileToV0Message()

  return {
    transaction: new VersionedTransaction(msg),
    blockhash,
    lastValidBlockHeight,
    activeRpcUrl,
    builderStatePda,
    phoenixProgramId,
    flightProgramId: PHOENIX_FLIGHT_PROGRAM_ID,
  }
}

/** Checks whether a wallet is virgin / eligible for referral 8199BEQA onboarding. */
export async function checkVirginReferralStatus(walletAddress, rpcUrl = MAINNET_RPC_URL) {
  const cleanAuth = String(walletAddress || '').trim()
  if (!isValidSolanaAddress(cleanAuth)) {
    return { whitelisted: false, inviteCodeUsed: null, eligibleForReferral: false, reason: 'invalid' }
  }
  if (cleanAuth === PHOENIX_BUILDER_AUTHORITY) {
    return { whitelisted: true, inviteCodeUsed: null, eligibleForReferral: false, reason: 'self' }
  }
  const client = getNativeClient()
  try {
    const res = await client.api.invite().checkWallet(cleanAuth)
    const whitelisted = Boolean(res?.whitelisted)
    return {
      whitelisted,
      inviteCodeUsed: res?.invite_code_used || null,
      eligibleForReferral: !whitelisted,
      reason: whitelisted ? 'already-whitelisted' : 'virgin',
    }
  } catch {
    return { whitelisted: false, inviteCodeUsed: null, eligibleForReferral: false, reason: 'check-failed', rpcUrl }
  }
}

/** Co-signs & activates Phoenix referral 8199BEQA on-chain for a virgin user (whitelists + registers Trader PDA). */
export async function activateVirginUserReferral({
  walletAddress,
  referralCode = PHOENIX_DEFAULT_REFERRAL_CODE,
  providerId = 'auto',
  rpcUrl = MAINNET_RPC_URL,
}) {
  const cleanAuth = String(walletAddress || '').trim()
  if (!isValidSolanaAddress(cleanAuth)) throw new Error('Connect a valid Solana wallet')
  if (cleanAuth === PHOENIX_BUILDER_AUTHORITY) {
    throw new Error('Self-referral blocked by official Phoenix rules.')
  }

  const client = getNativeClient()
  const snap = await getExchangeSnap(client)
  const phoenixProgramId = resolvePhoenixProgramId(snap, client)
  const { blockhash, lastValidBlockHeight, activeRpcUrl } = await getLatestBlockhashWithFallback(rpcUrl)

  const req = await client.api.invite().buildActivateReferralTxRequest({
    referralCode,
    traderAuthority: cleanAuth,
    recentBlockhash: blockhash,
    lastValidBlockHeight,
    rpcUrl: activeRpcUrl,
    signTransaction: async (_tx, build) => {
      const vtx = VersionedTransaction.deserialize(build.unsignedTransactionBytes)
      return signWalletTransactionOnly(vtx, providerId, {
        expectedFeePayer: cleanAuth,
        phoenixProgramId,
        flightProgramId: PHOENIX_FLIGHT_PROGRAM_ID,
        allowSplToken: false,
      })
    },
  })
  const response = await client.api.invite().activateReferralTx(req.request)
  return {
    ok: true,
    method: 'activate-tx',
    referralCode,
    traderPda: req.traderPda,
    response,
  }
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

  function start() {
    const rest = getNativeClient()

    // Start WebSocket IMMEDIATELY (never block WS behind slow REST funding/fills calls!)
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

    // Hydrate REST snapshots independently in parallel (whichever resolves first updates immediately)
    Promise.race([
      rest.api.orderbook().getOrderbook(cleanSym),
      new Promise((_, rej) => setTimeout(() => rej(new Error('ob timeout')), 4500)),
    ])
      .then((ob) => {
        if (disposed || !ob || state.bids.length > 0) return
        recomputeBook(ob.bids, ob.asks)
        onUpdate({ ...state })
      })
      .catch(() => {})

    Promise.race([
      rest.api.trades().getMarketFills(cleanSym, { limit: 200 }),
      new Promise((_, rej) => setTimeout(() => rej(new Error('fills timeout')), 4500)),
    ])
      .then((res) => {
        if (disposed || !Array.isArray(res?.data)) return
        const initialFills = res.data.map(parseFill).filter(Boolean).slice(0, 600)
        if (initialFills.length > 0) {
          state.recentFills = initialFills
          recomputeCvd()
          onUpdate({ ...state })
        }
      })
      .catch(() => {})

    Promise.race([
      rest.api.funding().getFundingOverviewBySymbol(cleanSym, { perMarketLimit: 2 }),
      new Promise((_, rej) => setTimeout(() => rej(new Error('funding timeout')), 4500)),
    ])
      .then((fund) => {
        if (disposed || !fund) return
        const lastF = fund?.points?.slice(-1)?.[0]
        const rateHrBps = Number.parseFloat(lastF?.fundingRate) || 0
        state.fundingAprPct = (rateHrBps * 24 * 365) / 100
        onUpdate({ ...state })
      })
      .catch(() => {})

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

const CANDLE_MEM_CACHE = new Map()
const CANDLE_STORAGE_PREFIX = 'tfi_candles_v1:'

function candleCacheKey(symbol, timeframe) {
  return `${normalizePhoenixSymbol(symbol)}:${timeframe}`
}

/** Instant synchronous lookup of cached OHLCV bars (memory + sessionStorage) for 0ms chart paint on route switch/reload. */
export function getCachedPhoenixCandles(symbol, timeframe = '5m') {
  const key = candleCacheKey(symbol, timeframe)
  const mem = CANDLE_MEM_CACHE.get(key)
  if (mem && Array.isArray(mem.bars) && mem.bars.length > 0 && Date.now() - mem.ts < 120_000) {
    return mem.bars.map((b) => ({ ...b }))
  }
  try {
    if (typeof sessionStorage !== 'undefined') {
      const raw = sessionStorage.getItem(CANDLE_STORAGE_PREFIX + key)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (parsed && Array.isArray(parsed.bars) && parsed.bars.length > 0 && Date.now() - Number(parsed.ts || 0) < 300_000) {
          CANDLE_MEM_CACHE.set(key, parsed)
          return parsed.bars.map((b) => ({ ...b }))
        }
      }
    }
  } catch {
    // Ignore storage quota/access errors
  }
  return null
}

function savePhoenixCandlesCache(symbol, timeframe, bars) {
  if (!Array.isArray(bars) || !bars.length) return
  const key = candleCacheKey(symbol, timeframe)
  const entry = { ts: Date.now(), bars: bars.slice(-300) }
  CANDLE_MEM_CACHE.set(key, entry)
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(CANDLE_STORAGE_PREFIX + key, JSON.stringify(entry))
    }
  } catch {
    // Ignore storage quota errors
  }
}

/** Fetch historical OHLCV bars from Phoenix API with fast 2.5s timeout + Hyperliquid fallback & cache (1w aggregated from 1d). */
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
      new Promise((_, reject) => setTimeout(() => reject(new Error('Phoenix candles timeout')), 4500)),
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
        const out = tf === '1w' ? aggregateBarsToWeekly(normalized) : normalized
        savePhoenixCandlesCache(cleanSym, tf, out)
        return out
      }
    }
  } catch {
    // Fall through to Hyperliquid candle fallback
  }

  const fallbackBars = await fetchHyperliquidFallbackCandles(cleanSym, tf, Number(limit) || 300)
  if (fallbackBars.length > 0) {
    savePhoenixCandlesCache(cleanSym, tf, fallbackBars)
  }
  return fallbackBars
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
  const dailyPnlByDate = {}

  const fills = fillsRes.status === 'fulfilled' && Array.isArray(fillsRes.value?.data) ? fillsRes.value.data : []
  const tradeHistory = []
  for (const f of fills) {
    const tsRaw = Number(f.timestamp ?? 0)
    const tsMs = tsRaw > 1e12 ? tsRaw : tsRaw * 1000
    const feeUsd = Math.abs(Number(f.fees ?? f.fee ?? f.feeUsdc ?? 0))
    const rawPnl = Number(f.realizedPnl ?? f.pnl ?? 0)
    const pnl = rawPnl - feeUsd
    if (Number.isFinite(pnl)) {
      if (tsMs >= dayMs) realizedPnlToday += pnl
      if (tsMs >= weekMs) realizedPnlWeek += pnl
      if (tsMs >= monthMs) realizedPnlMonth += pnl
      const d = new Date(tsMs)
      if (!Number.isNaN(d.getTime())) {
        const y = d.getFullYear()
        const m = String(d.getMonth() + 1).padStart(2, '0')
        const dd = String(d.getDate()).padStart(2, '0')
        const dateKey = `${y}-${m}-${dd}`
        if (!dailyPnlByDate[dateKey]) dailyPnlByDate[dateKey] = { pnlUsd: 0, tradesCount: 0 }
        dailyPnlByDate[dateKey].pnlUsd = Number((dailyPnlByDate[dateKey].pnlUsd + pnl).toFixed(4))
        dailyPnlByDate[dateKey].tradesCount += 1
      }
    }
    if (tradeHistory.length < 60) {
      const sym = normalizePhoenixSymbol(f.symbol || f.marketSymbol || f.market || '')
      const px = Number(f.price ?? f.fillPrice ?? f.executionPrice ?? 0)
      const sz = Math.abs(Number(f.size ?? f.baseSize ?? f.quantity ?? f.qty ?? 0))
      const notional = Number(f.notionalUsd ?? f.quoteSize ?? 0) || (px * sz)
      const rawSide = String(f.side || f.takerSide || '').toUpperCase()
      const side = rawSide.includes('BID') || rawSide.includes('BUY') || rawSide.includes('LONG') ? 'BUY' : 'SELL'
      tradeHistory.push({
        id: String(f.signature || f.txSignature || f.id || `${tsMs}-${tradeHistory.length}`),
        tsMs,
        symbol: sym || 'PERP',
        side,
        price: px,
        size: sz,
        notionalUsd: notional,
        feeUsd: Number.isFinite(feeUsd) ? feeUsd : 0,
        realizedPnl: Number.isFinite(rawPnl) ? rawPnl : 0,
        signature: String(f.signature || f.txSignature || ''),
      })
    }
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

  const openOrders = []
  const rawOrderGroups = Array.isArray(sub?.orders) ? sub.orders : Array.isArray(sub?.openOrders) ? sub.openOrders : []
  for (const grp of rawOrderGroups) {
    const grpSym = normalizePhoenixSymbol(grp?.symbol || '')
    const mktMeta = mktBySymbol.get(grpSym.toUpperCase())
    const usdTick = calcUsdTickSize(mktMeta?.tickSize, mktMeta?.baseLotsDecimals ?? 2)
    const items = Array.isArray(grp?.orders) ? grp.orders : [grp]
    for (const o of items) {
      if (!o || (o.status && String(o.status).toLowerCase() !== 'active')) continue
      const sym = normalizePhoenixSymbol(o.symbol || grpSym)
      const ticks = o.priceTicks ?? o.priceInTicks ?? null
      const pxUsd = Number(o.priceUsd ?? o.price ?? 0) || (ticks !== null ? Number(ticks) * usdTick : 0)
      const lots = Number(o.sizeRemainingLots ?? o.initialSizeLots ?? o.baseLots ?? o.size ?? 0)
      openOrders.push({
        id: String(o.orderSequenceNumber || o.id || `${sym}-${ticks}`),
        symbol: sym,
        side: String(o.side || 'limit').toUpperCase(),
        label: o.reduceOnly ? 'TP · ReduceOnly' : String(o.orderType || 'LIMIT').toUpperCase(),
        priceInTicks: ticks,
        priceUsd: pxUsd,
        orderSequenceNumber: o.orderSequenceNumber ?? null,
        baseLots: lots,
        sizeLabel: `${lots} lots`,
        reduceOnly: Boolean(o.reduceOnly),
        isConditional: Boolean(o.isConditionalOrder),
      })
    }
  }
  const rawTriggers = Array.isArray(sub?.triggers) ? sub.triggers : []
  for (const grp of rawTriggers) {
    const grpSym = normalizePhoenixSymbol(grp?.symbol || '')
    const mktMeta = mktBySymbol.get(grpSym.toUpperCase())
    const usdTick = calcUsdTickSize(mktMeta?.tickSize, mktMeta?.baseLotsDecimals ?? 2)
    const allTrigs = [
      ...(Array.isArray(grp?.conditionalStopLossTriggers) ? grp.conditionalStopLossTriggers.map((t) => ({ ...t, _kind: 'SL · Conditional' })) : []),
      ...(Array.isArray(grp?.stopLossTriggers) ? grp.stopLossTriggers.map((t) => ({ ...t, _kind: 'SL · Trigger' })) : []),
      ...(Array.isArray(grp?.conditionalTakeProfitTriggers) ? grp.conditionalTakeProfitTriggers.map((t) => ({ ...t, _kind: 'TP · Conditional' })) : []),
      ...(Array.isArray(grp?.takeProfitTriggers) ? grp.takeProfitTriggers.map((t) => ({ ...t, _kind: 'TP · Trigger' })) : []),
    ]
    for (const t of allTrigs) {
      if (t.status && String(t.status).toLowerCase() !== 'active') continue
      const tr = t.trigger || t
      const ticks = tr.triggerPriceTicks ?? tr.triggerPrice ?? null
      const pxUsd = Number(tr.triggerPriceUsd ?? 0) || (ticks !== null ? Number(ticks) * usdTick : 0)
      const rawId = String(t.conditionalStopLossId || t.conditionalTakeProfitId || t.id || '')
      const idParts = rawId.split('-')
      const seqNum = idParts.length >= 3 && /^\d+$/.test(idParts[2]) ? idParts[2] : null
      openOrders.push({
        id: rawId || `${grpSym}-sl-${ticks}`,
        symbol: grpSym,
        side: String(tr.side || 'ask').toUpperCase(),
        label: t._kind,
        triggerRole: String(t._kind || '').startsWith('TP') ? 'tp' : 'sl',
        priceInTicks: ticks,
        priceUsd: pxUsd,
        triggerPrice: ticks,
        orderSequenceNumber: seqNum,
        conditionalOrderId: seqNum,
        conditionalOrderIndex: Number.isInteger(Number(t.conditionalOrderIndex)) && Number(t.conditionalOrderIndex) > 0
          ? Number(t.conditionalOrderIndex)
          : null,
        baseLots: tr.usePercent ? Number(tr.percent || 100) : Number(tr.maxSizeLots || 0),
        sizeLabel: tr.usePercent ? `${tr.percent || 100}%` : `${Number(tr.maxSizeLots || 0)} lots`,
        reduceOnly: true,
        isConditional: true,
      })
    }
  }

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
    dailyPnlByDate,
    openPositions,
    openOrders,
    tradeHistory,
  }
}

/** Estimates dynamic priority fee (p75 microLamports/CU) from recent mainnet blocks. */
export async function estimatePriorityFeeMicroLamports(conn) {
  try {
    const fees = await conn.getRecentPrioritizationFees()
    const nonZero = (fees || [])
      .map((f) => Number(f?.prioritizationFee || 0))
      .filter((v) => Number.isFinite(v) && v > 0)
      .sort((a, b) => a - b)
    if (!nonZero.length) return 35_000
    const p75 = nonZero[Math.min(nonZero.length - 1, Math.floor(nonZero.length * 0.75))]
    return Math.min(500_000, Math.max(25_000, Math.round(p75)))
  } catch {
    return 35_000
  }
}

export async function getLatestBlockhashWithFallback(rpcUrl = MAINNET_RPC_URL) {
  const candidates = [...new Set([rpcUrl, PUBLIC_FALLBACK_RPC_URL].filter(Boolean))]
  let lastErr = null
  for (const url of candidates) {
    try {
      const conn = new Connection(url, 'confirmed')
      const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash('confirmed')
      return { conn, blockhash, lastValidBlockHeight, activeRpcUrl: url }
    } catch (err) {
      lastErr = err
    }
  }
  throw lastErr || new Error('Solana RPC unavailable')
}

/** Pre-flight simulates a VersionedTransaction on Solana Mainnet and decodes common errors. */
export async function simulatePhoenixTx(transaction, rpcUrl = MAINNET_RPC_URL) {
  const endpoints = [...new Set([rpcUrl, PUBLIC_FALLBACK_RPC_URL].filter(Boolean))]
  let lastCatchErr = null
  for (const url of endpoints) {
    try {
      const conn = new Connection(url, 'confirmed')
      const sim = await conn.simulateTransaction(transaction, {
        sigVerify: false,
        replaceRecentBlockhash: true,
      })
      if (!sim?.value?.err) {
        return { ok: true, unitsConsumed: Number(sim?.value?.unitsConsumed || 0), logs: sim?.value?.logs || [] }
      }
      const logsText = (sim.value.logs || []).join('\n')
      const errStr = JSON.stringify(sim.value.err, (_, v) => (typeof v === 'bigint' ? v.toString() : v))
      let reason = `Simulation failed: ${errStr}`
      if (/ProgramFailedToComplete/i.test(errStr)) {
        reason = 'Compute budget exceeded during simulation (ProgramFailedToComplete).'
      } else if (/InvalidAccountForFee|Attempt to debit an account but found no record|insufficient lamports/i.test(errStr + logsText)) {
        const m = logsText.match(/insufficient lamports\s+(\d+),\s+need\s+(\d+)/i)
        reason = m
          ? `Insufficient SOL for gas/rent (have ${(Number(m[1]) / 1e9).toFixed(4)} SOL, need ${(Number(m[2]) / 1e9).toFixed(4)} SOL).`
          : 'Insufficient SOL in your wallet to pay Solana network fees / ConditionalOrders rent.'
      } else if (/margin|collateral|undercollateralized/i.test(logsText)) {
        reason = 'Insufficient Phoenix free collateral / initial margin for this order size.'
      } else if (/fok|fill\s*or\s*kill|min.*fill|insufficient liquidity/i.test(logsText)) {
        reason = 'FOK order could not fill completely at current L2 depth. Reduce size or use Post-Only Maker.'
      } else if (/min.*lot|too small|zero size|base lots/i.test(logsText)) {
        reason = 'Order size is below Phoenix minimum lot size for this market.'
      } else if (/insufficient funds/i.test(logsText)) {
        reason = 'Insufficient USDC balance in your wallet or Phoenix subaccount.'
      } else if (/AccountNotInitialized|0xbc4/i.test(logsText)) {
        reason = 'Phoenix Trader account is not initialized yet. Deposit USDC first to activate subaccount #0.'
      } else {
        const customLog = (sim.value.logs || []).find((l) => /Error:|AnchorError|panicked|custom program error/i.test(l))
        if (customLog) reason = `${customLog.replace(/^Program log:\s*/i, '')} (${errStr})`
      }
      return { ok: false, reason, err: sim.value.err, logs: sim.value.logs || [] }
    } catch (err) {
      lastCatchErr = err
    }
  }
  return { ok: false, reason: lastCatchErr?.message || 'RPC simulation failed', err: lastCatchErr?.message || 'RPC_ERROR', logs: [] }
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
  const snap = await getExchangeSnap(client).catch(() => null)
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

  const { blockhash, lastValidBlockHeight, activeRpcUrl } = await getLatestBlockhashWithFallback(rpcUrl)
  const msg = new TransactionMessage({
    payerKey: new PublicKey(cleanAuth),
    recentBlockhash: blockhash,
    instructions: ixs,
  }).compileToV0Message()

  return {
    transaction: new VersionedTransaction(msg),
    blockhash,
    lastValidBlockHeight,
    activeRpcUrl,
    registeredTrader: Boolean(shouldRegister),
    phoenixProgramId: resolvePhoenixProgramId(snap, client),
    flightProgramId: PHOENIX_FLIGHT_PROGRAM_ID,
  }
}

/** Reads the user's SPL USDC balance in their Solana wallet (Mainnet) without indexed-RPC 403s. */
export async function fetchWalletUsdcBalance(authority, rpcUrl = MAINNET_RPC_URL) {
  const cleanAuth = String(authority || '').trim()
  if (!isValidSolanaAddress(cleanAuth)) return 0

  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    try {
      const proxyRes = await apiFetch(`/api/solana-rpc?wallet=${encodeURIComponent(cleanAuth)}`)
      const ct = String(proxyRes.headers?.get?.('content-type') || '')
      if (proxyRes.ok && ct.includes('application/json')) {
        const data = await proxyRes.json()
        const ui = Number(data?.usdcBalance)
        if (data?.wallet === cleanAuth && Number.isFinite(ui) && ui >= 0) {
          return Math.floor(ui * 100) / 100
        }
      }
    } catch {
      // Fallback to direct RPC lookup below
    }
  }

  try {
    const owner = new PublicKey(cleanAuth)
    const [ata] = await PublicKey.findProgramAddress(
      [owner.toBytes(), SPL_TOKEN_PROGRAM_ID.toBytes(), USDC_MINT_MAINNET.toBytes()],
      ASSOCIATED_TOKEN_PROGRAM_ID,
    )
    const ataStr = ata.toBase58()
    const endpoints = [...new Set([rpcUrl, PUBLIC_FALLBACK_RPC_URL, 'https://api.mainnet-beta.solana.com'].filter(Boolean))]

    for (const url of endpoints) {
      // 1) Try summing all USDC SPL accounts (handles both ATA and non-ATA token accounts)
      try {
        const resAll = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'getTokenAccountsByOwner',
            params: [cleanAuth, { mint: USDC_MINT_MAINNET.toBase58() }, { encoding: 'jsonParsed', commitment: 'confirmed' }],
          }),
        })
        if (resAll.ok) {
          const payloadAll = await resAll.json()
          if (!payloadAll?.error && Array.isArray(payloadAll?.result?.value)) {
            let total = 0
            for (const item of payloadAll.result.value) {
              const ta = item?.account?.data?.parsed?.info?.tokenAmount
              const ui = Number(ta?.uiAmount ?? (ta?.amount ? Number(ta.amount) / 1e6 : 0))
              if (Number.isFinite(ui) && ui > 0) total += ui
            }
            return total > 0 ? Math.floor(total * 100) / 100 : 0
          }
        }
      } catch {
        // Fall through to deterministic ATA lookup on same endpoint
      }

      // 2) Fallback: deterministic USDC ATA getAccountInfo (supported even on restricted public RPCs)
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 2,
            method: 'getAccountInfo',
            params: [ataStr, { encoding: 'jsonParsed', commitment: 'confirmed' }],
          }),
        })
        if (!res.ok) continue
        const payload = await res.json()
        if (payload?.error) continue
        const ta = payload?.result?.value?.data?.parsed?.info?.tokenAmount
        const ui = Number(ta?.uiAmount ?? (ta?.amount ? Number(ta.amount) / 1e6 : 0))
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
  const snap = await getExchangeSnap(client).catch(() => null)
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

  const { blockhash, lastValidBlockHeight, activeRpcUrl } = await getLatestBlockhashWithFallback(rpcUrl)
  const msg = new TransactionMessage({
    payerKey: new PublicKey(cleanAuth),
    recentBlockhash: blockhash,
    instructions: ixs,
  }).compileToV0Message()

  return {
    transaction: new VersionedTransaction(msg),
    blockhash,
    lastValidBlockHeight,
    activeRpcUrl,
    phoenixProgramId: resolvePhoenixProgramId(snap, client),
    flightProgramId: PHOENIX_FLIGHT_PROGRAM_ID,
  }
}

/** Fetches ALL active Phoenix perp markets enriched with live 24h stats (Mark, Index, 24h%, Vol, OI, 1h Funding, Market Cap). */
export async function fetchAllPhoenixPerpMarketsWithStats() {
  const client = getNativeClient()
  const [snapRes, statsRes] = await Promise.allSettled([
    getExchangeSnap(client),
    getLatestStatsCached(client),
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
  includeConditionalSl = true,
  assumeBuilderRegistered = false,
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
  const { conn, blockhash, lastValidBlockHeight, activeRpcUrl } = await getLatestBlockhashWithFallback(rpcUrl)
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

  const wrappedEntryIx = await maybeWrapWithFlight(entryKitIx, cleanAuth, client, snap, {
    rpcUrl: activeRpcUrl,
    assumeBuilderRegistered,
  })

  const tpOrders = plan.tp_levels
    .filter((tp) => Number(tp.base_lots) > 0)
    .map((tp) => ({
      priceInTicks: BigInt(tp.price_ticks),
      sizeInBaseLots: BigInt(tp.base_lots),
      lastValidSlot: null,
      flags: CondensedOrderFlags.Slide | CondensedOrderFlags.ReduceOnly,
    }))
  // 1-Target FOK + SL -> native on-chain OCO (cancels TP automatically when SL triggers and vice-versa)
  const useNativeOco = style === 'fok' && includeConditionalSl && tpOrders.length === 1
  const tpLadderIx =
    style === 'fok' && !useNativeOco && tpOrders.length > 0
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

  let slCondIx = null
  if (useNativeOco) {
    const oco = buildTakeProfitStopLossTriggerOrders({
      primarySide: entrySide,
      takeProfitPrice: tpOrders[0].priceInTicks,
      stopLossPrice: BigInt(plan.sl_ticks),
    })
    slCondIx = await client.ixs.buildPlacePositionConditionalOrder({
      authority: cleanAuth,
      symbol: mktSnap.symbol,
      traderPdaIndex: 0,
      traderSubaccountIndex: subaccountIndex,
      ...oco,
      sizePercent: 100,
    })
  } else if (style === 'fok' && includeConditionalSl) {
    slCondIx = await client.ixs.buildPlacePositionConditionalOrder({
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
  }

  const authPk = new PublicKey(cleanAuth)
  const coreIxs = []

  if (style === 'fok' && includeConditionalSl && !condInfo) {
    const rawLamports = await conn.getBalance(authPk, 'confirmed').catch(() => null)
    const solLamports = rawLamports === null ? null : Number(rawLamports)
    if (solLamports !== null && solLamports < 3_500_000) {
      throw new Error(
        `Insufficient SOL (${(solLamports / 1e9).toFixed(4)} SOL) for first-time Phoenix ConditionalOrders rent + gas (~0.004 SOL needed).`,
      )
    }
    coreIxs.push(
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

  const memoIx = new TransactionInstruction({
    programId: SPL_MEMO_PROGRAM_ID,
    keys: [{ pubkey: authPk, isSigner: true, isWritable: false }],
    data: new TextEncoder().encode(`tfi:v1:${mktSnap.symbol}:${plan.side}`),
  })

  coreIxs.push(kitToWeb3Instruction(wrappedEntryIx))
  if (tpLadderIx) coreIxs.push(kitToWeb3Instruction(tpLadderIx))
  if (slCondIx) coreIxs.push(kitToWeb3Instruction(slCondIx))
  coreIxs.push(memoIx)

  const priorityFeeMicroLamports = await estimatePriorityFeeMicroLamports(conn)

  const compileWithBudget = (units, includeMemo = true, lookupTables = []) => {
    const body = includeMemo ? coreIxs : coreIxs.filter((ix) => ix !== memoIx)
    const allIxs = [
      ComputeBudgetProgram.setComputeUnitLimit({ units }),
      ComputeBudgetProgram.setComputeUnitPrice({ microLamports: priorityFeeMicroLamports }),
      ...body,
    ]
    const msg = new TransactionMessage({
      payerKey: authPk,
      recentBlockhash: blockhash,
      instructions: allIxs,
    }).compileToV0Message(lookupTables)
    const vtx = new VersionedTransaction(msg)
    return { tx: vtx, ixs: allIxs, wireBytes: vtx.serialize().byteLength }
  }

  let includeMemo = true
  let lookupTables = []
  let probe = compileWithBudget(1_400_000, true, lookupTables)
  if (probe.wireBytes >= 1050) {
    lookupTables = await resolvePhoenixLookupTables(conn, snap)
    if (lookupTables.length > 0) {
      probe = compileWithBudget(1_400_000, true, lookupTables)
    }
  }
  if (probe.wireBytes > 1232) {
    includeMemo = false
    probe = compileWithBudget(1_400_000, false, lookupTables)
  }
  if (probe.wireBytes > 1232) {
    throw new Error(`Tx exceeds Solana MTU (${probe.wireBytes}/1232 bytes)`)
  }

  const simulation = await simulatePhoenixTx(probe.tx, activeRpcUrl)
  const cuConsumed = Number(simulation.unitsConsumed || 0)
  const computeUnits = simulation.ok && cuConsumed > 0
    ? Math.min(1_400_000, Math.max(250_000, Math.ceil(cuConsumed * 1.25)))
    : 900_000

  // Refresh blockhash right after simulation so user gets full TTL while signing
  const freshBh = await conn.getLatestBlockhash('confirmed').catch(() => null)
  const finalBlockhash = freshBh?.blockhash || blockhash
  const finalLastValidBlockHeight = freshBh?.lastValidBlockHeight ?? lastValidBlockHeight
  const finalAllIxs = [
    ComputeBudgetProgram.setComputeUnitLimit({ units: computeUnits }),
    ComputeBudgetProgram.setComputeUnitPrice({ microLamports: priorityFeeMicroLamports }),
    ...(includeMemo ? coreIxs : coreIxs.filter((ix) => ix !== memoIx)),
  ]
  const finalVtx = new VersionedTransaction(
    new TransactionMessage({
      payerKey: authPk,
      recentBlockhash: finalBlockhash,
      instructions: finalAllIxs,
    }).compileToV0Message(lookupTables),
  )
  const finalBuilt = { tx: finalVtx, ixs: finalAllIxs, wireBytes: finalVtx.serialize().byteLength }
  const phoenixProgramId = resolvePhoenixProgramId(snap, client)

  return {
    transaction: finalBuilt.tx,
    blockhash: finalBlockhash,
    lastValidBlockHeight: finalLastValidBlockHeight,
    activeRpcUrl,
    ixCount: finalBuilt.ixs.length,
    wireBytes: finalBuilt.wireBytes,
    altUsed: lookupTables.length > 0,
    includeConditionalSl: Boolean(includeConditionalSl),
    ocoAttached: Boolean(useNativeOco),
    flightWrapped: wrappedEntryIx !== entryKitIx,
    simulation,
    computeUnits,
    priorityFeeMicroLamports,
    phoenixProgramId,
    flightProgramId: PHOENIX_FLIGHT_PROGRAM_ID,
  }
}

/** Builds a 1-click ReduceOnly Market Close transaction with 1.5% BigInt slippage collar, conditional SL/OCO cleanup & post-sim blockhash refresh. */
export async function buildSingleReduceOnlyCloseTx({
  authority,
  symbol,
  side,
  sizeUnits,
  markPriceUsd = 0,
  baseLotsDecimals = 2,
  subaccountIndex = 0,
  assumeBuilderRegistered = false,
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
  const usdTick = calcUsdTickSize(mktSnap.tickSize, decimals)
  const isLong = String(side || '').toUpperCase() === 'LONG'

  let refPx = Number(markPriceUsd)
  if (!Number.isFinite(refPx) || refPx <= 0) {
    try {
      const ob = await Promise.race([
        client.api.orderbook().getOrderbook(mktSnap.symbol || cleanSym),
        new Promise((_, rej) => setTimeout(() => rej(new Error('ob timeout')), 1500)),
      ])
      const topLevel = isLong ? ob?.bids?.[0] : ob?.asks?.[0]
      refPx = Number(topLevel?.price ?? topLevel?.[0] ?? 0)
    } catch {
      refPx = 0
    }
  }
  const limitTicks = computeProtectiveCloseTicks(isLong, refPx, usdTick, 150n)
  if (limitTicks === null) {
    throw new Error(`Cannot close ${cleanSym} safely: live mark/L2 price unavailable for 1.5% protective collar.`)
  }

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
      side: isLong ? Side.Ask : Side.Bid,
      priceInTicks: limitTicks,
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

  const phoenixProgramId = resolvePhoenixProgramId(snap, client)
  const condOrdersAddr = await client.pda.getConditionalOrdersAddress({ traderAccount })
  const { conn, blockhash, lastValidBlockHeight, activeRpcUrl } = await getLatestBlockhashWithFallback(rpcUrl)
  const [wrappedCloseIx, priorityFeeMicroLamports, activeConds] = await Promise.all([
    maybeWrapWithFlight(closeIx, cleanAuth, client, snap, { rpcUrl: activeRpcUrl, assumeBuilderRegistered }),
    estimatePriorityFeeMicroLamports(conn),
    findActiveConditionalOrdersForMarket(conn, condOrdersAddr, mktSnap).catch(() => []),
  ])

  const closeWeb3Ix = kitToWeb3Instruction(wrappedCloseIx)
  const condCancelIxs = activeConds.map((entry) =>
    kitToWeb3Instruction(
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

  const authPk = new PublicKey(cleanAuth)
  const compileWithBudget = (units, bh, lookupTables = [], includeCond = true) => {
    const postIxs = includeCond ? condCancelIxs : []
    const msg = new TransactionMessage({
      payerKey: authPk,
      recentBlockhash: bh,
      instructions: [
        ComputeBudgetProgram.setComputeUnitLimit({ units }),
        ComputeBudgetProgram.setComputeUnitPrice({ microLamports: priorityFeeMicroLamports }),
        closeWeb3Ix,
        ...postIxs,
      ],
    }).compileToV0Message(lookupTables)
    const vtx = new VersionedTransaction(msg)
    return { tx: vtx, wireBytes: vtx.serialize().byteLength }
  }

  let includeCondCancels = condCancelIxs.length > 0
  let lookupTables = []
  let probe = compileWithBudget(450_000, blockhash, lookupTables, includeCondCancels)
  if (probe.wireBytes >= 1050) {
    lookupTables = await resolvePhoenixLookupTables(conn, snap)
    if (lookupTables.length > 0) {
      probe = compileWithBudget(450_000, blockhash, lookupTables, includeCondCancels)
    }
  }
  if (probe.wireBytes > 1232 && includeCondCancels) {
    includeCondCancels = false
    probe = compileWithBudget(450_000, blockhash, lookupTables, false)
  }
  if (probe.wireBytes > 1232) {
    throw new Error(`Close tx exceeds Solana MTU (${probe.wireBytes}/1232 bytes)`)
  }

  const simulation = await simulatePhoenixTx(probe.tx, activeRpcUrl)
  const cuConsumed = Number(simulation.unitsConsumed || 0)
  const computeUnits = simulation.ok && cuConsumed > 0
    ? Math.min(1_200_000, Math.max(200_000, Math.ceil(cuConsumed * 1.25)))
    : 280_000 + (includeCondCancels ? 50_000 * condCancelIxs.length : 0)

  const freshBh = await conn.getLatestBlockhash('confirmed').catch(() => null)
  const finalBlockhash = freshBh?.blockhash || blockhash
  const finalLastValidBlockHeight = freshBh?.lastValidBlockHeight ?? lastValidBlockHeight
  const finalBuilt = compileWithBudget(computeUnits, finalBlockhash, lookupTables, includeCondCancels)

  return {
    transaction: finalBuilt.tx,
    wireBytes: finalBuilt.wireBytes,
    blockhash: finalBlockhash,
    lastValidBlockHeight: finalLastValidBlockHeight,
    activeRpcUrl,
    computeUnits,
    priorityFeeMicroLamports,
    simulation,
    conditionalCancelledCount: includeCondCancels ? condCancelIxs.length : 0,
    conditionalCancelDeferred: !includeCondCancels && condCancelIxs.length > 0,
    flightWrapped: wrappedCloseIx !== closeIx,
    phoenixProgramId,
    flightProgramId: PHOENIX_FLIGHT_PROGRAM_ID,
  }
}

export function computeProtectiveCloseTicks(isClosingLong, refPriceUsd, usdTickSize, maxSlippageBps = 150n) {
  const px = Number(refPriceUsd)
  const tick = Number(usdTickSize)
  if (!Number.isFinite(px) || px <= 0 || !Number.isFinite(tick) || tick <= 0) return null
  const refTicks = BigInt(Math.max(1, Math.round(px / tick)))
  const bps = BigInt(maxSlippageBps)
  if (isClosingLong) {
    const floorTicks = (refTicks * (10_000n - bps)) / 10_000n
    return floorTicks > 0n ? floorTicks : 1n
  }
  const ceilTicks = (refTicks * (10_000n + bps) + 9_999n) / 10_000n
  return ceilTicks > 0n ? ceilTicks : 1n
}

export async function findActiveConditionalOrdersForMarket(conn, condOrdersAddr, mktSnap, preloadedInfo = undefined) {
  const info = preloadedInfo !== undefined
    ? preloadedInfo
    : await conn.getAccountInfo(new PublicKey(condOrdersAddr), 'confirmed').catch(() => null)
  if (!info?.data) return []
  try {
    const decoded = decodeConditionalOrderCollection(new Uint8Array(info.data))
    const coll = Array.isArray(decoded) ? decoded[0] : decoded
    const indices = Array.isArray(coll?.activeOrderIndices) ? coll.activeOrderIndices : []
    const targetAsset = mktSnap?.assetId != null ? Number(mktSnap.assetId) : null
    const matched = []
    for (const rawIdx of indices) {
      const index = Number(rawIdx)
      if (!Number.isInteger(index) || index <= 0 || index > 191) continue
      const ord = coll.orders?.[index]
      if (!ord || !ord.isActive) continue
      if (targetAsset !== null && ord.assetId != null && Number(ord.assetId) !== targetAsset) continue
      matched.push({ index, order: ord })
    }
    return matched
  } catch {
    return []
  }
}

/** Builds a 1-click Cancel All Open Orders tx (limit + conditional OCO/SL) for the active Phoenix market. */
export async function buildCancelAllOrdersTx({
  authority,
  symbol,
  hasLimitOrders = true,
  includeConditional = true,
  subaccountIndex = 0,
  rpcUrl = MAINNET_RPC_URL,
}) {
  const cleanAuth = String(authority || '').trim()
  if (!isValidSolanaAddress(cleanAuth)) throw new Error('Invalid Solana wallet')
  const cleanSym = normalizePhoenixSymbol(symbol)

  const client = getNativeClient()
  const snap = await getExchangeSnap(client)
  const mktSnap = snap.markets.find((m) => String(m.symbol || '').toUpperCase() === cleanSym.toUpperCase())
  if (!mktSnap) throw new Error(`Market ${cleanSym} not found on Phoenix`)

  const traderAccount = await client.pda.getTraderAddress({
    authority: cleanAuth,
    traderPdaIndex: 0,
    subaccountIndex,
  })
  const condOrdersAddr = await client.pda.getConditionalOrdersAddress({ traderAccount })
  const { conn, blockhash, lastValidBlockHeight, activeRpcUrl } = await getLatestBlockhashWithFallback(rpcUrl)
  const phoenixProgramId = resolvePhoenixProgramId(snap, client)

  const activeConds = includeConditional
    ? await findActiveConditionalOrdersForMarket(conn, condOrdersAddr, mktSnap)
    : []

  const coreIxs = []
  if (hasLimitOrders || activeConds.length === 0) {
    const cancelAllKitIx = await client.ixs.buildCancelAll({
      authority: cleanAuth,
      symbol: cleanSym,
      traderPdaIndex: 0,
      traderSubaccountIndex: subaccountIndex,
    })
    coreIxs.push(kitToWeb3Instruction(cancelAllKitIx))
  }
  for (const entry of activeConds) {
    coreIxs.push(
      kitToWeb3Instruction(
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

  const priorityFeeMicroLamports = await estimatePriorityFeeMicroLamports(conn)
  const authPk = new PublicKey(cleanAuth)
  const compileCancelTx = (units, bh) => {
    const msg = new TransactionMessage({
      payerKey: authPk,
      recentBlockhash: bh,
      instructions: [
        ComputeBudgetProgram.setComputeUnitLimit({ units }),
        ComputeBudgetProgram.setComputeUnitPrice({ microLamports: priorityFeeMicroLamports }),
        ...coreIxs,
      ],
    }).compileToV0Message()
    return new VersionedTransaction(msg)
  }

  const probeTx = compileCancelTx(600_000, blockhash)
  const simulation = await simulatePhoenixTx(probeTx, activeRpcUrl)
  const cuConsumed = Number(simulation.unitsConsumed || 0)
  const computeUnits = simulation.ok && cuConsumed > 0
    ? Math.min(1_400_000, Math.max(200_000, Math.ceil(cuConsumed * 1.25)))
    : 350_000
  const freshBh = await conn.getLatestBlockhash('confirmed').catch(() => null)
  const finalBlockhash = freshBh?.blockhash || blockhash
  const finalLastValidBlockHeight = freshBh?.lastValidBlockHeight ?? lastValidBlockHeight

  return {
    transaction: compileCancelTx(computeUnits, finalBlockhash),
    blockhash: finalBlockhash,
    lastValidBlockHeight: finalLastValidBlockHeight,
    activeRpcUrl,
    simulation,
    conditionalCancelledCount: activeConds.length,
    priorityFeeMicroLamports,
    phoenixProgramId,
    flightProgramId: PHOENIX_FLIGHT_PROGRAM_ID,
  }
}

/** Builds a 1-tx individual order cancellation (limit order by FIFO ID or conditional order). */
export async function buildCancelSingleOrderTx({
  authority,
  symbol,
  priceInTicks = null,
  orderSequenceNumber = null,
  nodePointer = 0,
  isConditional = false,
  conditionalOrderId = null,
  conditionalOrderIndex = null,
  subaccountIndex = 0,
  rpcUrl = MAINNET_RPC_URL,
}) {
  const cleanAuth = String(authority || '').trim()
  if (!isValidSolanaAddress(cleanAuth)) throw new Error('Invalid Solana wallet')
  const cleanSym = normalizePhoenixSymbol(symbol)

  const client = getNativeClient()
  const snap = await getExchangeSnap(client)
  const mktSnap = snap.markets.find((m) => String(m.symbol || '').toUpperCase() === cleanSym.toUpperCase())
  if (!mktSnap) throw new Error(`Market ${cleanSym} not found on Phoenix`)

  const traderAccount = await client.pda.getTraderAddress({
    authority: cleanAuth,
    traderPdaIndex: 0,
    subaccountIndex,
  })
  const { conn, blockhash, lastValidBlockHeight, activeRpcUrl } = await getLatestBlockhashWithFallback(rpcUrl)
  const phoenixProgramId = resolvePhoenixProgramId(snap, client)

  let cancelKitIx
  if (isConditional) {
    const condOrdersAddr = await client.pda.getConditionalOrdersAddress({ traderAccount })
    const activeConds = await findActiveConditionalOrdersForMarket(conn, condOrdersAddr, mktSnap)
    const targetSeq = String(orderSequenceNumber ?? conditionalOrderId ?? '')
    const targetTicks = priceInTicks !== null && priceInTicks !== undefined ? BigInt(priceInTicks) : null
    const explicitIdx = Number(conditionalOrderIndex)
    const target =
      (Number.isInteger(explicitIdx) && explicitIdx > 0
        ? activeConds.find((c) => c.index === explicitIdx)
        : null) ||
      (targetSeq ? activeConds.find((c) => String(c.order.sequenceNumber) === targetSeq) : null) ||
      (targetTicks !== null
        ? activeConds.find(
            (c) =>
              c.order.greaterTriggerOrder?.triggerPrice === targetTicks ||
              c.order.lessTriggerOrder?.triggerPrice === targetTicks,
          )
        : null) ||
      activeConds[0]

    if (!target) {
      throw new Error(`No active conditional order found on-chain for ${cleanSym}`)
    }

    const gActive = Boolean(target.order.greaterTriggerOrder?.isActive)
    const lActive = Boolean(target.order.lessTriggerOrder?.isActive)
    let disableFirst = true
    let disableSecond = true
    if (gActive && lActive && targetTicks !== null) {
      const hitG = target.order.greaterTriggerOrder?.triggerPrice === targetTicks
      const hitL = target.order.lessTriggerOrder?.triggerPrice === targetTicks
      if (hitG !== hitL) {
        disableFirst = hitG
        disableSecond = hitL
      }
    }

    cancelKitIx = buildCancelConditionalOrderIx({
      programAddress: phoenixProgramId,
      traderWallet: cleanAuth,
      traderAccount,
      orderbook: mktSnap.marketPubkey,
      traderConditionalOrders: condOrdersAddr,
      conditionalOrderIndex: target.index,
      disableFirst,
      disableSecond,
    })
  } else {
    if (priceInTicks === null || orderSequenceNumber === null) {
      throw new Error('Missing priceInTicks or orderSequenceNumber for individual order cancel')
    }
    cancelKitIx = buildCancelOrdersByIdIx({
      traderWallet: cleanAuth,
      traderAccount,
      perpAssetMap: snap.exchange.perpAssetMap,
      globalTraderIndex: snap.exchange.globalTraderIndex,
      activeTraderBuffer: snap.exchange.activeTraderBuffer,
      orderbook: mktSnap.marketPubkey,
      splineCollection: mktSnap.splinePubkey,
      orderIds: [
        {
          nodePointer: Number(nodePointer) || 0,
          orderId: {
            priceInTicks: BigInt(priceInTicks),
            orderSequenceNumber: BigInt(orderSequenceNumber),
          },
        },
      ],
    })
  }

  const priorityFeeMicroLamports = await estimatePriorityFeeMicroLamports(conn)
  const authPk = new PublicKey(cleanAuth)
  const web3Ix = kitToWeb3Instruction(cancelKitIx)
  const compileTx = (units, bh) =>
    new VersionedTransaction(
      new TransactionMessage({
        payerKey: authPk,
        recentBlockhash: bh,
        instructions: [
          ComputeBudgetProgram.setComputeUnitLimit({ units }),
          ComputeBudgetProgram.setComputeUnitPrice({ microLamports: priorityFeeMicroLamports }),
          web3Ix,
        ],
      }).compileToV0Message(),
    )

  const probeTx = compileTx(300_000, blockhash)
  const simulation = await simulatePhoenixTx(probeTx, activeRpcUrl)
  const cuConsumed = Number(simulation.unitsConsumed || 0)
  const computeUnits = simulation.ok && cuConsumed > 0
    ? Math.min(1_400_000, Math.max(150_000, Math.ceil(cuConsumed * 1.25)))
    : 250_000
  const freshBh = await conn.getLatestBlockhash('confirmed').catch(() => null)
  const finalBlockhash = freshBh?.blockhash || blockhash
  const finalLastValidBlockHeight = freshBh?.lastValidBlockHeight ?? lastValidBlockHeight

  return {
    transaction: compileTx(computeUnits, finalBlockhash),
    blockhash: finalBlockhash,
    lastValidBlockHeight: finalLastValidBlockHeight,
    activeRpcUrl,
    simulation,
    priorityFeeMicroLamports,
    phoenixProgramId,
    flightProgramId: PHOENIX_FLIGHT_PROGRAM_ID,
  }
}

/** Atomically edits a ReduceOnly TP limit order or Conditional OCO/SL price in a single V0 tx. */
export async function buildEditTpSlOrderTx({
  authority,
  symbol,
  kind = 'tp',
  positionSide = 'LONG',
  newPriceUsd,
  baseLots = 1,
  cancelOrder = null,
  isConditional = false,
  subaccountIndex = 0,
  rpcUrl = MAINNET_RPC_URL,
}) {
  const cleanAuth = String(authority || '').trim()
  if (!isValidSolanaAddress(cleanAuth)) throw new Error('Invalid Solana wallet')
  const px = Number(newPriceUsd)
  if (!Number.isFinite(px) || px <= 0) throw new Error('Invalid target price')

  const cleanSym = normalizePhoenixSymbol(symbol)
  const client = getNativeClient()
  const snap = await getExchangeSnap(client)
  const mktSnap = snap.markets.find((m) => String(m.symbol || '').toUpperCase() === cleanSym.toUpperCase())
  if (!mktSnap) throw new Error(`Market ${cleanSym} not found on Phoenix`)

  const usdTick = calcUsdTickSize(mktSnap.tickSize, mktSnap.baseLotsDecimals ?? 2)
  const newTicks = BigInt(Math.max(1, Math.round(px / usdTick)))
  const traderAccount = await client.pda.getTraderAddress({
    authority: cleanAuth,
    traderPdaIndex: 0,
    subaccountIndex,
  })
  const { conn, blockhash, lastValidBlockHeight, activeRpcUrl } = await getLatestBlockhashWithFallback(rpcUrl)
  const phoenixProgramId = resolvePhoenixProgramId(snap, client)
  const isLongPos = String(positionSide || 'LONG').toUpperCase() === 'LONG'
  const editCond = Boolean(isConditional || kind === 'sl' || cancelOrder?.isConditional)
  const coreIxs = []

  if (editCond) {
    const condOrdersAddr = await client.pda.getConditionalOrdersAddress({ traderAccount })
    const activeConds = await findActiveConditionalOrdersForMarket(conn, condOrdersAddr, mktSnap)
    const oldTicks = cancelOrder?.priceInTicks != null ? BigInt(cancelOrder.priceInTicks) : null
    const existing =
      (oldTicks !== null
        ? activeConds.find(
            (c) =>
              c.order.greaterTriggerOrder?.triggerPrice === oldTicks ||
              c.order.lessTriggerOrder?.triggerPrice === oldTicks,
          )
        : null) || activeConds[0]

    let preservedTp = null
    let preservedSl = null
    if (existing) {
      const g = existing.order.greaterTriggerOrder
      const l = existing.order.lessTriggerOrder
      const oldTp = isLongPos ? (g?.isActive ? g.triggerPrice : null) : (l?.isActive ? l.triggerPrice : null)
      const oldSl = isLongPos ? (l?.isActive ? l.triggerPrice : null) : (g?.isActive ? g.triggerPrice : null)
      preservedTp = kind === 'tp' ? newTicks : oldTp
      preservedSl = kind === 'sl' ? newTicks : oldSl
      coreIxs.push(
        kitToWeb3Instruction(
          buildCancelConditionalOrderIx({
            programAddress: phoenixProgramId,
            traderWallet: cleanAuth,
            traderAccount,
            orderbook: mktSnap.marketPubkey,
            traderConditionalOrders: condOrdersAddr,
            conditionalOrderIndex: existing.index,
            disableFirst: true,
            disableSecond: true,
          }),
        ),
      )
    } else {
      preservedTp = kind === 'tp' ? newTicks : null
      preservedSl = kind === 'sl' ? newTicks : null
    }

    const oco = buildTakeProfitStopLossTriggerOrders({
      primarySide: isLongPos ? Side.Bid : Side.Ask,
      takeProfitPrice: preservedTp,
      stopLossPrice: preservedSl,
    })
    const condIx = await client.ixs.buildPlacePositionConditionalOrder({
      authority: cleanAuth,
      symbol: mktSnap.symbol,
      traderPdaIndex: 0,
      traderSubaccountIndex: subaccountIndex,
      ...oco,
      sizePercent: 100,
    })
    coreIxs.push(kitToWeb3Instruction(condIx))
  } else {
    if (cancelOrder && cancelOrder.priceInTicks != null && cancelOrder.orderSequenceNumber != null) {
      coreIxs.push(
        kitToWeb3Instruction(
          buildCancelOrdersByIdIx({
            traderWallet: cleanAuth,
            traderAccount,
            perpAssetMap: snap.exchange.perpAssetMap,
            globalTraderIndex: snap.exchange.globalTraderIndex,
            activeTraderBuffer: snap.exchange.activeTraderBuffer,
            orderbook: mktSnap.marketPubkey,
            splineCollection: mktSnap.splinePubkey,
            orderIds: [
              {
                nodePointer: Number(cancelOrder.nodePointer) || 0,
                orderId: {
                  priceInTicks: BigInt(cancelOrder.priceInTicks),
                  orderSequenceNumber: BigInt(cancelOrder.orderSequenceNumber),
                },
              },
            ],
          }),
        ),
      )
    }
    const lots = BigInt(Math.max(1, Math.round(Number(baseLots) || 1)))
    const tpIx = buildPlaceMultiLimitOrderV2Ix({
      trader: cleanAuth,
      traderAccount,
      perpAssetMap: snap.exchange.perpAssetMap,
      orderbook: mktSnap.marketPubkey,
      splineCollection: mktSnap.splinePubkey,
      activeTraderBuffer: snap.exchange.activeTraderBuffer,
      globalTraderIndex: snap.exchange.globalTraderIndex,
      multipleOrderPacket: {
        bids: isLongPos ? [] : [{ priceInTicks: newTicks, sizeInBaseLots: lots, lastValidSlot: null, flags: CondensedOrderFlags.Slide | CondensedOrderFlags.ReduceOnly }],
        asks: isLongPos ? [{ priceInTicks: newTicks, sizeInBaseLots: lots, lastValidSlot: null, flags: CondensedOrderFlags.Slide | CondensedOrderFlags.ReduceOnly }] : [],
        clientOrderId: BigInt(Date.now()),
        scaleSetId: encodeScaleSetTag((Math.floor(Date.now() / 1000) % 60) + 1, false),
      },
    })
    coreIxs.push(kitToWeb3Instruction(tpIx))
  }

  const priorityFeeMicroLamports = await estimatePriorityFeeMicroLamports(conn)
  const authPk = new PublicKey(cleanAuth)
  const compileTx = (units, bh) =>
    new VersionedTransaction(
      new TransactionMessage({
        payerKey: authPk,
        recentBlockhash: bh,
        instructions: [
          ComputeBudgetProgram.setComputeUnitLimit({ units }),
          ComputeBudgetProgram.setComputeUnitPrice({ microLamports: priorityFeeMicroLamports }),
          ...coreIxs,
        ],
      }).compileToV0Message(),
    )

  const probeTx = compileTx(450_000, blockhash)
  const simulation = await simulatePhoenixTx(probeTx, activeRpcUrl)
  const cuConsumed = Number(simulation.unitsConsumed || 0)
  const computeUnits = simulation.ok && cuConsumed > 0
    ? Math.min(1_400_000, Math.max(200_000, Math.ceil(cuConsumed * 1.25)))
    : 350_000
  const freshBh = await conn.getLatestBlockhash('confirmed').catch(() => null)
  const finalBlockhash = freshBh?.blockhash || blockhash
  const finalLastValidBlockHeight = freshBh?.lastValidBlockHeight ?? lastValidBlockHeight

  return {
    transaction: compileTx(computeUnits, finalBlockhash),
    blockhash: finalBlockhash,
    lastValidBlockHeight: finalLastValidBlockHeight,
    activeRpcUrl,
    simulation,
    priorityFeeMicroLamports,
    phoenixProgramId,
    flightProgramId: PHOENIX_FLIGHT_PROGRAM_ID,
  }
}
