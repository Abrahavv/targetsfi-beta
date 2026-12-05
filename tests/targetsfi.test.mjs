import test from 'node:test'
import assert from 'node:assert/strict'

import {
  PHOENIX_BUILDER_AUTHORITY,
  PHOENIX_FLIGHT_FEE_BPS,
  buildPhoenixDepositTx,
  buildPhoenixWithdrawTx,
  buildTargetPerpAtomicTx,
  calcUsdTickSize,
  fetchWalletUsdcBalance,
  isFlightBuilderConfigured,
} from '../src/core/phoenix/PhoenixNativeService.js'
import {
  CURATED_PAIR_PRESETS,
  FALLBACK_MARKETS,
  computeDeltaRebalancePlan,
  evaluatePairNetEdge,
  fetchLivePhoenixAccountState,
} from '../src/core/phoenix/PhoenixPairEngine.js'
import {
  sanitizeDeltaQuery,
  sanitizePerpQuery,
} from '../src/core/domain/deepLinkSanitizer.js'
import {
  isValidSolanaAddress,
  shortenAddress,
  bytesToBase58,
} from '../src/core/domain/SolanaWalletService.js'
import { getRoutePath } from '../src/router/index.js'
import tokensHandler from '../api/tokens.js'
import solanaRpcHandler from '../api/solana-rpc.js'

const SAMPLE_WALLET = 'So11111111111111111111111111111111111111112'

function createMockRes() {
  const headers = {}
  const res = {
    statusCode: 200,
    body: null,
    setHeader(k, v) {
      headers[k.toLowerCase()] = v
    },
    getHeader(k) {
      return headers[k.toLowerCase()]
    },
    status(code) {
      this.statusCode = code
      return this
    },
    json(payload) {
      this.body = payload
      return this
    },
    send(payload) {
      this.body = payload
      return this
    },
  }
  return res
}

test('SolanaWalletService: validates addresses, shortens, and encodes Base58', () => {
  assert.equal(isValidSolanaAddress(SAMPLE_WALLET), true)
  assert.equal(isValidSolanaAddress('invalid-address'), false)
  assert.equal(isValidSolanaAddress(''), false)
  assert.equal(shortenAddress(SAMPLE_WALLET), 'So11…1112')
  assert.equal(bytesToBase58(new Uint8Array([0, 1, 2])), '15T')
})

test('PhoenixNativeService: buildPhoenixDepositTx validates inputs and prepends registerTrader when needsOnboarding=true', async () => {
  await assert.rejects(
    () => buildPhoenixDepositTx({ authority: 'bad', usdcAmount: 10 }),
    /Connect a valid Solana wallet/,
  )
  await assert.rejects(
    () => buildPhoenixDepositTx({ authority: SAMPLE_WALLET, usdcAmount: 0.5 }),
    /Minimum USDC deposit is \$1\.00/,
  )

  const existingUserTx = await buildPhoenixDepositTx({
    authority: SAMPLE_WALLET,
    usdcAmount: 25,
    needsOnboarding: false,
  })
  assert.equal(existingUserTx.registeredTrader, false)
  assert.equal(existingUserTx.transaction.message.compiledInstructions.length, 5)

  const newUserTx = await buildPhoenixDepositTx({
    authority: SAMPLE_WALLET,
    usdcAmount: 25,
    needsOnboarding: true,
  })
  assert.equal(newUserTx.registeredTrader, true)
  assert.equal(newUserTx.transaction.message.compiledInstructions.length, 6)
})

test('PhoenixNativeService: buildPhoenixWithdrawTx validates minimum amount and builds tx', async () => {
  await assert.rejects(
    () => buildPhoenixWithdrawTx({ authority: SAMPLE_WALLET, usdcAmount: 0 }),
    /Minimum USDC withdrawal is \$0\.01/,
  )
  const wd = await buildPhoenixWithdrawTx({
    authority: SAMPLE_WALLET,
    usdcAmount: 10,
  })
  assert.ok(wd.transaction)
  assert.ok(wd.blockhash)
})

test('PhoenixNativeService: Flight builder authority is configured and fetchWalletUsdcBalance avoids 403', async () => {
  assert.equal(PHOENIX_BUILDER_AUTHORITY, '332xM3WW4ekckVhgLpRExdxoLw9byXgLtN8LNZVV4Uxt')
  assert.equal(isFlightBuilderConfigured(), true)
  assert.equal(PHOENIX_FLIGHT_FEE_BPS, 2)
  assert.equal(await fetchWalletUsdcBalance('invalid-wallet'), 0)
  const bal = await fetchWalletUsdcBalance('332xM3WW4ekckVhgLpRExdxoLw9byXgLtN8LNZVV4Uxt')
  assert.equal(typeof bal, 'number')
  assert.ok(Number.isFinite(bal) && bal >= 0)
  const balFallback = await fetchWalletUsdcBalance(
    '332xM3WW4ekckVhgLpRExdxoLw9byXgLtN8LNZVV4Uxt',
    'https://mainnet.helius-rpc.com/?api-key=invalid-test-key',
  )
  assert.equal(balFallback, bal)
})

test('PhoenixNativeService: calcUsdTickSize scales by baseLotsDecimals and buildTargetPerpAtomicTx filters 0-lot TPs', async () => {
  assert.equal(calcUsdTickSize(1000, 4), 10)
  assert.equal(calcUsdTickSize(100, 3), 0.1)
  assert.equal(calcUsdTickSize(100, 2), 0.01)
  assert.equal(calcUsdTickSize(10, 2), 0.001)

  const planWithZeroTp = {
    valid: true,
    side: 'buy',
    total_base_lots: 2,
    entry_ticks: 7000,
    fok_limit_ticks: 7010,
    sl_ticks: 6800,
    net_target_pnl_usd: 5,
    max_risk_usd: 3,
    tp_levels: [
      { price_ticks: 7100, base_lots: 0 },
      { price_ticks: 7200, base_lots: 2 },
    ],
  }
  const fokTx = await buildTargetPerpAtomicTx({
    authority: SAMPLE_WALLET,
    market: { symbol: 'SOL' },
    plan: planWithZeroTp,
    style: 'fok',
  })
  assert.ok(fokTx.transaction)
  assert.ok(fokTx.wireBytes <= 1232)

  const noSlTx = await buildTargetPerpAtomicTx({
    authority: SAMPLE_WALLET,
    market: { symbol: 'SOL' },
    plan: planWithZeroTp,
    style: 'fok',
    includeConditionalSl: false,
  })
  assert.ok(noSlTx.transaction)
  assert.equal(noSlTx.includeConditionalSl, false)
  assert.ok(noSlTx.ixCount < fokTx.ixCount)

  const makerTx = await buildTargetPerpAtomicTx({
    authority: SAMPLE_WALLET,
    market: { symbol: 'SOL' },
    plan: planWithZeroTp,
    style: 'maker',
  })
  assert.ok(makerTx.transaction)
  assert.equal(makerTx.ixCount, 4) // 2 ComputeBudget + 1 Maker Entry + 1 Memo (no premature ReduceOnly/SL)
})

test('PhoenixPairEngine: fetchLivePhoenixAccountState parses TraderState snapshot without errors', async () => {
  const acc = await fetchLivePhoenixAccountState('332xM3WW4ekckVhgLpRExdxoLw9byXgLtN8LNZVV4Uxt')
  assert.ok(acc)
  assert.equal(acc.initialized, true)
  assert.ok(Number.isFinite(acc.equityUsd))
  assert.ok(Number.isFinite(acc.freeCollateralUsd))
  assert.ok(Array.isArray(acc.openPositions))
  assert.ok(Array.isArray(acc.openOrders))
})

test('Router: resolves clean English paths without /en/ prefix', () => {
  assert.equal(getRoutePath('home'), '/home')
  assert.equal(getRoutePath('targetsperp'), '/perp')
  assert.equal(getRoutePath('perp_portfolio'), '/portfolio')
  assert.equal(getRoutePath('marketdelta'), '/delta')
  assert.equal(getRoutePath('targetbox'), '/delta')
  assert.equal(getRoutePath('stonks'), '/stonks')
  assert.equal(getRoutePath('journaling'), '/trading-journal')
  assert.equal(getRoutePath('agent_audit'), '/agents')
  assert.equal(getRoutePath('targets'), '/targets-spot')
  assert.equal(getRoutePath('unknown'), '/home')
})

test('Zero-Trust API Proxy (api/tokens.js): blocks path traversal, disallowed prefixes, and oversized POSTs', async () => {
  const resTraversal = createMockRes()
  await tokensHandler({ method: 'GET', query: { path: '../secret' } }, resTraversal)
  assert.equal(resTraversal.statusCode, 400)

  const resDisallowed = createMockRes()
  await tokensHandler({ method: 'GET', query: { path: 'admin/users' } }, resDisallowed)
  assert.equal(resDisallowed.statusCode, 400)

  const prevKey = process.env.TOKENS_XYZ_API_KEY
  process.env.TOKENS_XYZ_API_KEY = 'test-key'
  try {
    const resLarge = createMockRes()
    await tokensHandler(
      { method: 'POST', query: { path: 'assets/market-snapshots' }, body: { data: 'x'.repeat(40_000) } },
      resLarge,
    )
    assert.equal(resLarge.statusCode, 413)
  } finally {
    if (prevKey === undefined) delete process.env.TOKENS_XYZ_API_KEY
    else process.env.TOKENS_XYZ_API_KEY = prevKey
  }
})

test('Zero-Trust API Proxy (api/solana-rpc.js): rejects non-GET and invalid Base58 wallets', async () => {
  const resMethod = createMockRes()
  await solanaRpcHandler({ method: 'POST', query: {} }, resMethod)
  assert.equal(resMethod.statusCode, 405)

  const resWallet = createMockRes()
  await solanaRpcHandler({ method: 'GET', query: { wallet: 'not_a_pubkey' } }, resWallet)
  assert.equal(resWallet.statusCode, 400)
})

test('PhoenixPairEngine: evaluatePairNetEdge enforces fail-closed net-of-cost threshold', () => {
  const pass = evaluatePairNetEdge({
    expectedReversionBps: 45,
    spreadABps: 2,
    spreadBBps: 3,
    phoenixFeeBps: 3.5,
    flightFeeBps: 2,
    slippageBps: 4,
  })
  // totalCostBps = 2 + 3 + 2*(3.5 + 2) + 4 = 20 -> netEdgeBps = 25
  assert.equal(pass.passed, true)
  assert.equal(pass.totalCostBps, 20)
  assert.equal(pass.netEdgeBps, 25)
  assert.equal(pass.reason, '')

  const boundary = evaluatePairNetEdge({
    expectedReversionBps: 20,
    spreadABps: 2,
    spreadBBps: 3,
    phoenixFeeBps: 3.5,
    flightFeeBps: 2,
    slippageBps: 4,
  })
  assert.equal(boundary.passed, false)
  assert.equal(boundary.netEdgeBps, 0)
  assert.match(boundary.reason, /Fail-closed Edge Gate/)

  const invalid = evaluatePairNetEdge({
    expectedReversionBps: Number.NaN,
    spreadABps: -5,
    spreadBBps: Infinity,
    phoenixFeeBps: 3.5,
    flightFeeBps: 2,
    slippageBps: Number.NaN,
  })
  assert.equal(invalid.passed, false)
  assert.ok(invalid.netEdgeBps < 0)
})

test('deepLinkSanitizer: validates /perp and /delta query params and rejects malicious inputs', () => {
  const validPerp = sanitizePerpQuery(
    { sym: 'sol', side: 'short', risk: '25.5', tpUsd: '100', lev: '999' },
    FALLBACK_MARKETS,
  )
  assert.deepEqual(validPerp, { sym: 'SOL', side: 'sell', risk: 25.5, tpUsd: 100, lev: 25 })

  const badPerp = sanitizePerpQuery(
    { sym: '<script>alert(1)</script>', side: 'hack', risk: '-5', tpUsd: 'Infinity', lev: 'NaN' },
    FALLBACK_MARKETS,
  )
  assert.deepEqual(badPerp, { sym: null, side: null, risk: null, tpUsd: null, lev: null })

  const validDeltaPreset = sanitizeDeltaQuery(
    { pair: 'btc-eth', inv: '1', lev: '4', alloc: '0.5', style: 'maker' },
    FALLBACK_MARKETS,
    CURATED_PAIR_PRESETS,
  )
  assert.deepEqual(validDeltaPreset, {
    pairId: 'btc-eth',
    inv: true,
    longSym: 'ETH',
    shortSym: 'BTC',
    lev: 4,
    alloc: 0.5,
    style: 'maker',
  })

  const customDelta = sanitizeDeltaQuery(
    { long: 'nvda', short: 'tsla', lev: '20', alloc: '5' },
    FALLBACK_MARKETS,
    CURATED_PAIR_PRESETS,
  )
  assert.deepEqual(customDelta, {
    pairId: null,
    inv: false,
    longSym: 'NVDA',
    shortSym: 'TSLA',
    lev: 5,
    alloc: 1.0,
    style: null,
  })

  assert.equal(
    sanitizeDeltaQuery({ long: 'SOL', short: 'SOL' }, FALLBACK_MARKETS, CURATED_PAIR_PRESETS),
    null,
  )
  assert.equal(
    sanitizeDeltaQuery({ pair: '../../etc/passwd' }, FALLBACK_MARKETS, CURATED_PAIR_PRESETS),
    null,
  )
})

test('PhoenixPairEngine: evaluatePairNetEdge integrates netFundingCarryBps and computeDeltaRebalancePlan trims excess delta', () => {
  const carryBoost = evaluatePairNetEdge({
    expectedReversionBps: 18,
    netFundingCarryBps: 6,
    spreadABps: 2,
    spreadBBps: 3,
    phoenixFeeBps: 3.5,
    flightFeeBps: 2,
    slippageBps: 4,
  })
  assert.equal(carryBoost.passed, true)
  assert.equal(carryBoost.netEdgeBps, 4)

  const carryDrag = evaluatePairNetEdge({
    expectedReversionBps: 22,
    netFundingCarryBps: -5,
    spreadABps: 2,
    spreadBBps: 3,
    phoenixFeeBps: 3.5,
    flightFeeBps: 2,
    slippageBps: 4,
  })
  assert.equal(carryDrag.passed, false)
  assert.equal(carryDrag.netEdgeBps, -3)

  const neutral = computeDeltaRebalancePlan({
    openPositions: [
      { symbol: 'SOL', side: 'LONG', size: 10, markPrice: 100 },
      { symbol: 'ETH', side: 'SHORT', size: 0.5, markPrice: 2000 },
    ],
    markets: FALLBACK_MARKETS,
  })
  assert.equal(neutral.needed, false)

  const drifted = computeDeltaRebalancePlan({
    openPositions: [
      { symbol: 'SOL', side: 'LONG', size: 12, markPrice: 100 },
      { symbol: 'ETH', side: 'SHORT', size: 0.5, markPrice: 2000 },
    ],
    markets: FALLBACK_MARKETS,
  })
  assert.equal(drifted.needed, true)
  assert.equal(drifted.symbol, 'SOL')
  assert.equal(drifted.closeSide, 'SELL')
  assert.equal(drifted.netDeltaUsd, 200)
  assert.equal(drifted.trimNotionalUsd, 200)
  assert.equal(drifted.projectedDeltaUsd, 0)
})
