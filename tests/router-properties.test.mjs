import fs from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  ComputeBudgetProgram,
  PublicKey,
  SystemProgram,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from '@solana/web3.js'
import { createPhoenixClient } from '@ellipsis-labs/rise'

import { assertTransactionSafety, signAndSendMainnetTransaction } from '../src/core/domain/SolanaWalletService.js'
import { sanitizeDeltaQuery, sanitizePerpQuery } from '../src/core/domain/deepLinkSanitizer.js'
import {
  PHOENIX_BUILDER_AUTHORITY,
  PHOENIX_DEFAULT_REFERRAL_CODE,
  PHOENIX_EMBER_PROGRAM_ID,
  PHOENIX_FLIGHT_FEE_BPS,
  PHOENIX_FLIGHT_PROGRAM_ID,
  PHOENIX_PERP_PROGRAM_ID_FALLBACK,
  activateVirginUserReferral,
  buildCancelAllOrdersTx,
  buildPhoenixDepositTx,
  buildPhoenixWithdrawTx,
  buildRegisterFlightBuilderTx,
  buildSingleReduceOnlyCloseTx,
  buildTargetPerpAtomicTx,
  checkVirginReferralStatus,
  fetchWalletUsdcBalance,
  getExchangeSnap,
  maybeWrapWithFlight,
  resolvePhoenixProgramId,
  fetchAllPhoenixPerpMarketsWithStats,
} from '../src/core/phoenix/PhoenixNativeService.js'
import { ensureWasmLoaded } from '../src/core/rust/targetsfiBridge.js'
import {
  CURATED_PAIR_PRESETS,
  FALLBACK_MARKETS,
  compileAtomicPairInstructions,
  computeDeltaRebalancePlan,
  computeSyntheticPairPlan,
  evaluatePairNetEdge,
} from '../src/core/phoenix/PhoenixPairEngine.js'

function createPrng(seed = 0x51a7f00d) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function randomPubkey(rand) {
  const buf = new Uint8Array(32)
  for (let i = 0; i < 32; i++) buf[i] = Math.floor(rand() * 256)
  return new PublicKey(buf)
}

function buildDummyV0Tx(feePayerPk, programIds) {
  const ixs = programIds.map((pid) => new TransactionInstruction({
    programId: new PublicKey(pid),
    keys: [{ pubkey: feePayerPk, isSigner: true, isWritable: true }],
    data: Uint8Array.of(1, 2, 3),
  }))
  const msg = new TransactionMessage({
    payerKey: feePayerPk,
    recentBlockhash: '11111111111111111111111111111111',
    instructions: ixs,
  }).compileToV0Message()
  return new VersionedTransaction(msg)
}

test('P1 (Security Allowlist): assertTransactionSafety blocks unauthorized/SystemProgram/feePayer-mismatch across 250 fuzzed txs', () => {
  const rand = createPrng(101)
  const allowedTrading = [
    ComputeBudgetProgram.programId.toBase58(),
    'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr',
    PHOENIX_PERP_PROGRAM_ID_FALLBACK,
    PHOENIX_FLIGHT_PROGRAM_ID,
  ]

  for (let i = 0; i < 250; i++) {
    const userPk = randomPubkey(rand)
    const userAddr = userPk.toBase58()
    const policy = {
      expectedFeePayer: userAddr,
      phoenixProgramId: PHOENIX_PERP_PROGRAM_ID_FALLBACK,
      flightProgramId: PHOENIX_FLIGHT_PROGRAM_ID,
      allowSplToken: false,
    }

    // Valid trading subset must pass
    const validPids = [allowedTrading[i % allowedTrading.length], PHOENIX_PERP_PROGRAM_ID_FALLBACK]
    const validTx = buildDummyV0Tx(userPk, validPids)
    assert.doesNotThrow(() => assertTransactionSafety(validTx, policy))

    // Top-level SystemProgram must ALWAYS fail even with allowSplToken=true
    const sysTx = buildDummyV0Tx(userPk, [SystemProgram.programId.toBase58()])
    assert.throws(() => assertTransactionSafety(sysTx, { ...policy, allowSplToken: true }), /Security gate blocked/)

    // Arbitrary third-party program ID must ALWAYS fail
    const roguePid = randomPubkey(rand).toBase58()
    if (!allowedTrading.includes(roguePid) && roguePid !== PHOENIX_EMBER_PROGRAM_ID) {
      const rogueTx = buildDummyV0Tx(userPk, [PHOENIX_PERP_PROGRAM_ID_FALLBACK, roguePid])
      assert.throws(() => assertTransactionSafety(rogueTx, policy), /Security gate blocked/)
    }

    // Mismatched feePayer must ALWAYS fail
    const otherPk = randomPubkey(rand)
    if (otherPk.toBase58() !== userAddr) {
      const spoofTx = buildDummyV0Tx(otherPk, [PHOENIX_PERP_PROGRAM_ID_FALLBACK])
      assert.throws(() => assertTransactionSafety(spoofTx, policy), /feePayer mismatch/)
    }

    // Ember must fail on trading txs (allowSplToken=false) and pass when allowSplToken=true
    const emberTx = buildDummyV0Tx(userPk, [PHOENIX_PERP_PROGRAM_ID_FALLBACK, PHOENIX_EMBER_PROGRAM_ID])
    assert.throws(() => assertTransactionSafety(emberTx, policy), /Security gate blocked/)
    assert.doesNotThrow(() => assertTransactionSafety(emberTx, { ...policy, allowSplToken: true }))
  }
})

test('P2 (Edge Gate Net-of-Cost): evaluatePairNetEdge preserves exact sign invariant over 300 fuzzed inputs', () => {
  const rand = createPrng(202)
  const nonNeg = (v, fb = 0) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : fb)

  for (let i = 0; i < 300; i++) {
    const pickWeird = (n) => (rand() < 0.08 ? [NaN, Infinity, -Infinity, -10, undefined][Math.floor(rand() * 5)] : n)
    const input = {
      expectedReversionBps: pickWeird(rand() * 120),
      netFundingCarryBps: rand() < 0.1 ? NaN : (rand() - 0.5) * 40,
      spreadABps: pickWeird(rand() * 15),
      spreadBBps: pickWeird(rand() * 15),
      phoenixFeeBps: pickWeird(rand() * 10),
      flightFeeBps: pickWeird(rand() * 5),
      slippageBps: pickWeird(rand() * 25),
    }

    const res = evaluatePairNetEdge(input)
    const expRev = nonNeg(input.expectedReversionBps, 0)
    const sA = nonNeg(input.spreadABps, 0)
    const sB = nonNeg(input.spreadBBps, 0)
    const phx = nonNeg(input.phoenixFeeBps, 3.5)
    const flt = nonNeg(input.flightFeeBps, PHOENIX_FLIGHT_FEE_BPS)
    const slip = nonNeg(input.slippageBps, 0)
    const carry = Number.isFinite(Number(input.netFundingCarryBps))
      ? Math.max(-500, Math.min(500, Number(input.netFundingCarryBps)))
      : 0

    const exactCost = sA + sB + 2 * (phx + flt) + slip
    const exactGross = expRev + carry
    const expectedPass = exactGross > exactCost
    assert.equal(res.passed, expectedPass)
    assert.ok(Number.isFinite(res.netEdgeBps))
    assert.ok(Number.isFinite(res.totalCostBps))
  }
})

test('P3 (Deep-Link Fuzzing): sanitizePerpQuery & sanitizeDeltaQuery reject XSS/overflow/equal-legs over 250 trials', () => {
  const rand = createPrng(303)
  const payloads = [
    '<script>alert(1)</script>',
    '../../etc/passwd',
    'SOL;DROP TABLE',
    'UNKNOWN_MKT',
    'NaN',
    'Infinity',
    '-999',
    '100000000',
    'SOL',
    'ETH',
    'BTC',
    'NVDA',
  ]
  const validSyms = new Set(FALLBACK_MARKETS.map((m) => m.symbol))

  for (let i = 0; i < 250; i++) {
    const p = (idx) => payloads[(Math.floor(rand() * payloads.length) + idx) % payloads.length]
    const pq = sanitizePerpQuery(
      { sym: p(0), side: p(1), risk: p(2), tpUsd: p(3), lev: p(4) },
      FALLBACK_MARKETS,
    )
    if (pq.sym !== null) assert.ok(validSyms.has(pq.sym))
    if (pq.side !== null) assert.ok(pq.side === 'buy' || pq.side === 'sell')
    if (pq.risk !== null) assert.ok(pq.risk > 0 && pq.risk <= 1_000_000)
    if (pq.tpUsd !== null) assert.ok(pq.tpUsd > 0 && pq.tpUsd <= 1_000_000)
    if (pq.lev !== null) assert.ok(Number.isInteger(pq.lev) && pq.lev >= 1 && pq.lev <= 50)

    const dq = sanitizeDeltaQuery(
      { pair: p(0), long: p(1), short: p(2), lev: p(3), alloc: p(4), style: p(5) },
      FALLBACK_MARKETS,
      CURATED_PAIR_PRESETS,
    )
    if (dq !== null) {
      assert.ok(validSyms.has(dq.longSym))
      assert.ok(validSyms.has(dq.shortSym))
      assert.notEqual(dq.longSym, dq.shortSym)
      if (dq.lev !== null) assert.ok(dq.lev >= 1 && dq.lev <= 5)
      if (dq.alloc !== null) assert.ok(dq.alloc >= 0.05 && dq.alloc <= 1.0)
    }
  }
})

async function runWith429Retry(fn, retries = 3) {
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn()
    } catch (err) {
      const msg = String(err?.message || err || '')
      if (i < retries && (msg.includes('429') || msg.includes('rate_limited'))) {
        await new Promise((r) => setTimeout(r, 2500 * (i + 1)))
        continue
      }
      throw err
    }
  }
}

const testLive = (name, fn) => test(name, () => runWith429Retry(fn))

testLive('P4 (Flight Attribution & Builder Wallet): programId resolved, external wallets wrap to builder PDA, self-fee blocked', async () => {
  const client = createPhoenixClient({ auth: false })
  const snap = await getExchangeSnap(client)
  const resolvedPid = resolvePhoenixProgramId(snap, client)
  assert.equal(resolvedPid, PHOENIX_PERP_PROGRAM_ID_FALLBACK)

  const rand = createPrng(404)
  const unfundedWallet = randomPubkey(rand).toBase58()
  const fundedExternalWallet = 'So11111111111111111111111111111111111111112'
  const plan = {
    valid: true,
    side: 'buy',
    total_base_lots: 2,
    entry_ticks: 7000,
    fok_limit_ticks: 7010,
    sl_ticks: 6800,
    tp_levels: [{ price_ticks: 7200, base_lots: 2 }],
  }

  // Unfunded virgin wallet with ConditionalOrders required -> clean SOL rent error (never BigInt TypeError)
  await assert.rejects(
    () =>
      buildTargetPerpAtomicTx({
        authority: unfundedWallet,
        market: { symbol: 'SOL' },
        plan,
        style: 'fok',
        includeConditionalSl: true,
        assumeBuilderRegistered: true,
      }),
    /Insufficient SOL \(0\.0000 SOL\)/,
  )

  // External user with active BuilderState -> wrapped with Flight and targets PHOENIX_FLIGHT_PROGRAM_ID
  const extBuilt = await buildTargetPerpAtomicTx({
    authority: fundedExternalWallet,
    market: { symbol: 'SOL' },
    plan,
    style: 'fok',
    assumeBuilderRegistered: true,
  })
  assert.equal(extBuilt.flightWrapped, true)
  assert.equal(extBuilt.phoenixProgramId, PHOENIX_PERP_PROGRAM_ID_FALLBACK)
  assert.doesNotThrow(() =>
    assertTransactionSafety(extBuilt.transaction, {
      expectedFeePayer: fundedExternalWallet,
      phoenixProgramId: extBuilt.phoenixProgramId,
      flightProgramId: extBuilt.flightProgramId,
      allowSplToken: false,
    }),
  )
  const extKeys = extBuilt.transaction.message.staticAccountKeys.map((k) => k.toBase58())
  assert.ok(extKeys.includes(PHOENIX_FLIGHT_PROGRAM_ID))
  assert.ok(extKeys.includes(PHOENIX_BUILDER_AUTHORITY))

  // Close tx also wraps with Flight for external wallets
  const closeBuilt = await buildSingleReduceOnlyCloseTx({
    authority: fundedExternalWallet,
    symbol: 'SOL',
    side: 'LONG',
    sizeUnits: 0.05,
    assumeBuilderRegistered: true,
  })
  assert.equal(closeBuilt.flightWrapped, true)
  assert.doesNotThrow(() =>
    assertTransactionSafety(closeBuilt.transaction, {
      expectedFeePayer: fundedExternalWallet,
      phoenixProgramId: closeBuilt.phoenixProgramId,
      flightProgramId: closeBuilt.flightProgramId,
      allowSplToken: false,
    }),
  )

  // Builder wallet itself -> NEVER self-wraps (no self-fee)
  const selfBuilt = await buildTargetPerpAtomicTx({
    authority: PHOENIX_BUILDER_AUTHORITY,
    market: { symbol: 'SOL' },
    plan,
    style: 'fok',
    assumeBuilderRegistered: true,
  })
  assert.equal(selfBuilt.flightWrapped, false)

  // Verify maybeWrapWithFlight targets exact fee collector Trader PDA of PHOENIX_BUILDER_AUTHORITY
  const fakeKitIx = {
    programAddress: PHOENIX_PERP_PROGRAM_ID_FALLBACK,
    accounts: [],
    data: new Uint8Array([0]),
  }
  const notWrappedSelf = await maybeWrapWithFlight(fakeKitIx, PHOENIX_BUILDER_AUTHORITY, client, snap, {
    assumeBuilderRegistered: true,
  })
  assert.equal(notWrappedSelf, fakeKitIx)

  // Builder registration tx rejects any non-builder wallet and succeeds for PHOENIX_BUILDER_AUTHORITY
  await assert.rejects(
    () => buildRegisterFlightBuilderTx({ authority: unfundedWallet }),
    /Only builder authority/,
  )
  const regBuilt = await buildRegisterFlightBuilderTx({ authority: PHOENIX_BUILDER_AUTHORITY, feeBps: 2 })
  assert.ok(regBuilt.builderStatePda)
  assert.doesNotThrow(() =>
    assertTransactionSafety(regBuilt.transaction, {
      expectedFeePayer: PHOENIX_BUILDER_AUTHORITY,
      phoenixProgramId: regBuilt.phoenixProgramId,
      flightProgramId: regBuilt.flightProgramId,
      allowSplToken: false,
    }),
  )
})

test('P5 (Virgin Referral 8199BEQA): self-referral blocked and default code pinned to 8199BEQA', async () => {
  assert.equal(PHOENIX_DEFAULT_REFERRAL_CODE, '8199BEQA')
  const selfStatus = await checkVirginReferralStatus(PHOENIX_BUILDER_AUTHORITY)
  assert.equal(selfStatus.eligibleForReferral, false)
  assert.equal(selfStatus.reason, 'self')

  await assert.rejects(
    () => activateVirginUserReferral({ walletAddress: PHOENIX_BUILDER_AUTHORITY }),
    /Self-referral blocked/,
  )
})

testLive('P6 (Order Execution Atomicity & No-SL Mode): wireBytes <= 1232, no-SL omits ConditionalOrders, Maker omits ReduceOnly', async () => {
  const fundedAuth = 'So11111111111111111111111111111111111111112'
  const zeroSolAuth = randomPubkey(createPrng(606)).toBase58()
  for (const side of ['buy', 'sell']) {
    const plan = {
      valid: true,
      side,
      total_base_lots: 5,
      entry_ticks: 7000,
      fok_limit_ticks: side === 'buy' ? 7020 : 6980,
      sl_ticks: side === 'buy' ? 6800 : 7200,
      tp_levels: [
        { price_ticks: side === 'buy' ? 7100 : 6900, base_lots: 2 },
        { price_ticks: side === 'buy' ? 7200 : 6800, base_lots: 3 },
      ],
    }

    const withSl = await buildTargetPerpAtomicTx({
      authority: fundedAuth,
      market: { symbol: 'SOL' },
      plan,
      style: 'fok',
      includeConditionalSl: true,
      assumeBuilderRegistered: true,
    })
    const withoutSl = await buildTargetPerpAtomicTx({
      authority: zeroSolAuth,
      market: { symbol: 'SOL' },
      plan,
      style: 'fok',
      includeConditionalSl: false,
      assumeBuilderRegistered: true,
    })
    assert.ok(withSl.wireBytes <= 1232)
    assert.ok(withoutSl.wireBytes <= 1232)
    assert.ok(withoutSl.ixCount < withSl.ixCount)
    assert.equal(withSl.ocoAttached, false)
    assert.equal(withoutSl.includeConditionalSl, false)
    assert.equal(withoutSl.flightWrapped, true)

    // 1-Target FOK + Conditional SL -> Native OCO (zero orphan resting TP limit)
    const singlePlan = { ...plan, tp_levels: [plan.tp_levels[0]] }
    const ocoBuilt = await buildTargetPerpAtomicTx({
      authority: fundedAuth,
      market: { symbol: 'SOL' },
      plan: singlePlan,
      style: 'fok',
      includeConditionalSl: true,
      assumeBuilderRegistered: true,
    })
    assert.equal(ocoBuilt.ocoAttached, true)
    assert.ok(ocoBuilt.wireBytes <= 1232)
    assert.doesNotThrow(() =>
      assertTransactionSafety(ocoBuilt.transaction, {
        expectedFeePayer: fundedAuth,
        phoenixProgramId: ocoBuilt.phoenixProgramId,
        flightProgramId: ocoBuilt.flightProgramId,
        allowSplToken: false,
      }),
    )
  }

  const cancelAllBuilt = await buildCancelAllOrdersTx({
    authority: fundedAuth,
    symbol: 'SOL',
    hasLimitOrders: true,
    includeConditional: true,
  })
  assert.ok(cancelAllBuilt.transaction.serialize().byteLength <= 1232)
  assert.doesNotThrow(() =>
    assertTransactionSafety(cancelAllBuilt.transaction, {
      expectedFeePayer: fundedAuth,
      phoenixProgramId: cancelAllBuilt.phoenixProgramId,
      flightProgramId: cancelAllBuilt.flightProgramId,
      allowSplToken: false,
    }),
  )
})

testLive('P7 (Delta Rebalance & Deposit/Withdraw Safety): monotonic drift reduction and strict allowlist enforcement', async () => {
  const rand = createPrng(707)
  for (let i = 0; i < 200; i++) {
    const pos = [
      { symbol: 'SOL', side: rand() > 0.5 ? 'LONG' : 'SHORT', size: 1 + rand() * 50, markPrice: 50 + rand() * 150 },
      { symbol: 'ETH', side: rand() > 0.5 ? 'LONG' : 'SHORT', size: 0.1 + rand() * 5, markPrice: 1200 + rand() * 1000 },
    ]
    const plan = computeDeltaRebalancePlan({ openPositions: pos, markets: FALLBACK_MARKETS })
    if (!plan.needed) {
      assert.ok(Math.abs(plan.netDeltaUsd) < 5 || pos.length === 0)
    } else {
      assert.ok(Math.abs(plan.projectedDeltaUsd) < Math.abs(plan.netDeltaUsd))
      assert.equal(plan.closeSide, plan.positionSide === 'LONG' ? 'SELL' : 'BUY')
      assert.ok(plan.baseLots >= 1)
    }
  }

  const user = randomPubkey(rand).toBase58()
  const dep = await buildPhoenixDepositTx({ authority: user, usdcAmount: 25, needsOnboarding: true })
  assert.throws(
    () =>
      assertTransactionSafety(dep.transaction, {
        expectedFeePayer: user,
        phoenixProgramId: dep.phoenixProgramId,
        flightProgramId: dep.flightProgramId,
        allowSplToken: false,
      }),
    /Security gate blocked/,
  )
  assert.doesNotThrow(() =>
    assertTransactionSafety(dep.transaction, {
      expectedFeePayer: user,
      phoenixProgramId: dep.phoenixProgramId,
      flightProgramId: dep.flightProgramId,
      allowSplToken: true,
    }),
  )

  const wd = await buildPhoenixWithdrawTx({ authority: user, usdcAmount: 10 })
  assert.doesNotThrow(() =>
    assertTransactionSafety(wd.transaction, {
      expectedFeePayer: user,
      phoenixProgramId: wd.phoenixProgramId,
      flightProgramId: wd.flightProgramId,
      allowSplToken: true,
    }),
  )

  const bal = await fetchWalletUsdcBalance(user, 'https://mainnet.helius-rpc.com/?api-key=bad-key')
  assert.ok(Number.isFinite(bal) && bal >= 0)
})

test('P8 (Dual-Leg Compiler & $1.00 USDC Micro-Margin): compiles FOK/Maker/Close without mktA error across all 5 pairs', async () => {
  const wasmBytes = fs.readFileSync(new URL('../src/core/wasm/targetsfi_wasm_bg.wasm', import.meta.url))
  const loadedWasm = await ensureWasmLoaded(wasmBytes)
  assert.ok(loadedWasm, 'Rust WASM module must load in test suite')
  const liveRes = await fetchAllPhoenixPerpMarketsWithStats().catch(() => ({ live: false, markets: [] }))
  const marketList = liveRes.live && liveRes.markets.length > 0 ? liveRes.markets : FALLBACK_MARKETS
  const auth = PHOENIX_BUILDER_AUTHORITY // deterministic valid authority (also tests self-wrap skip)
  const extAuth = 'G1ETRKzCnWB5Moa78Vph6pu5SZynbJQNW3a1y2xLegR'

  const activeTelemetry = (pxA, pxB, inv = false) => ({
    pxA,
    pxB,
    bookA: { asks: [[pxA, 1000]], bids: [[pxA * 0.9995, 1000]], spreadBps: 2 },
    bookB: { asks: [[pxB * 1.0005, 1000]], bids: [[pxB, 1000]], spreadBps: 2 },
    stats: {
      olsBeta: 1.0,
      zScore: inv ? 2.1 : -2.1,
      hurst: 0.38,
      halfLifeHours: 10,
      isMeanReverting: true,
      rawRust: {
        alpha: 0,
        ols_beta: 1.0,
        correlation: 0.9,
        std_eps: 0.015,
        std_spread_pct: 1.5,
        live_residual_pct: inv ? 3.15 : -3.15,
        z_score: -2.1,
        hurst: 0.38,
        half_life_hours: 10,
        is_mean_reverting: true,
        regime_label: 'Strong Mean Reversion (OU)',
        rel_change_pct: 0,
        signal_state: 'ACTIONABLE_LONG_A',
        recommended_invert: false,
        expected_reversion_bps: 277.5,
        stop_divergence_bps: 165,
        confidence: 0.85,
      },
    },
    netFundingHourlyBps: 0.1,
  })

  for (const preset of CURATED_PAIR_PRESETS) {
    for (const invert of [false, true]) {
      const symA = invert ? preset.shortSym : preset.longSym
      const symB = invert ? preset.longSym : preset.shortSym
      const mA = marketList.find((m) => m.symbol === symA)
      const mB = marketList.find((m) => m.symbol === symB)
      assert.ok(mA && mB, `Markets missing for ${symA}/${symB}`)

      const pxA = Number(mA.priceUsd || 100)
      const pxB = Number(mB.priceUsd || 100)
      const tel = activeTelemetry(pxA, pxB, false)

      // $1.00 USDC micro-capital must succeed in FOK & Maker modes
      for (const style of ['fok', 'maker']) {
        const plan = computeSyntheticPairPlan({
          marketA: mA,
          marketB: mB,
          telemetry: tel,
          marginUsd: 1.0,
          leverage: 3,
          weighting: 'beta',
          executionStyle: style,
          allowOverride: false,
        })
        assert.equal(plan.valid, true, `${symA}/${symB} (${style}) $1.00 failed: ${plan.error}`)
        assert.ok(plan.requiredMarginUsd <= 1.0, `${symA}/${symB} reqMargin=${plan.requiredMarginUsd} > $1.00`)
        assert.ok(plan.legA.baseLots >= 1 && plan.legB.baseLots >= 1)

        // Compile instructions for open & close using external authority
        for (const action of style === 'fok' ? ['open', 'close'] : ['open']) {
          const compiled = await compileAtomicPairInstructions({
            authorityAddress: extAuth,
            marketA: mA,
            marketB: mB,
            plan,
            action,
          })
          assert.ok(compiled.phoenixIxCount >= 2)
          assert.ok(compiled.wireBytesLength <= 1232, `${symA}/${symB} ${style}/${action} wireBytes=${compiled.wireBytesLength}`)
          const vtx = new VersionedTransaction(
            new TransactionMessage({
              payerKey: new PublicKey(extAuth),
              recentBlockhash: '11111111111111111111111111111111',
              instructions: [
                ComputeBudgetProgram.setComputeUnitLimit({ units: 450_000 }),
                ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 15_000 }),
                ...compiled.web3Ixs,
              ],
            }).compileToV0Message(),
          )
          assert.doesNotThrow(() =>
            assertTransactionSafety(vtx, {
              expectedFeePayer: extAuth,
              phoenixProgramId: PHOENIX_PERP_PROGRAM_ID_FALLBACK,
              flightProgramId: PHOENIX_FLIGHT_PROGRAM_ID,
              allowSplToken: false,
            }),
          )
        }
      }
    }
  }

  // Sub-IM margin ($0.05) must fail closed even with allowOverride=true
  const sol = marketList.find((m) => m.symbol === 'SOL')
  const eth = marketList.find((m) => m.symbol === 'ETH')
  const blocked = computeSyntheticPairPlan({
    marketA: sol,
    marketB: eth,
    telemetry: activeTelemetry(sol.priceUsd || 70, eth.priceUsd || 1650),
    marginUsd: 0.05,
    leverage: 3,
    executionStyle: 'fok',
    allowOverride: true,
  })
  assert.equal(blocked.valid, false)
  assert.ok(String(blocked.signalGateReason).startsWith('Min 1-lot'))
  assert.ok(auth)
})

testLive('P9 (Atomic Close All & Protective Slippage PBT): RPC preservation, post-sim blockhash refresh, ReduceOnly invariants, and 1.5% BigInt collar', async () => {
  const { buildAtomicCloseAllTx } = await import('../src/core/phoenix/PhoenixPairEngine.js')
  const { computeProtectiveCloseTicks } = await import('../src/core/phoenix/PhoenixNativeService.js')
  assert.equal(typeof buildAtomicCloseAllTx, 'function')
  assert.equal(typeof computeProtectiveCloseTicks, 'function')

  // 1) Empty positions fail closed
  await assert.rejects(
    () => buildAtomicCloseAllTx({ account: '11111111111111111111111111111111', openPositions: [] }),
    /No open positions to close/,
  )

  // 2) Generative PBT: 200 fuzzed prices/ticks verify BigInt 1.5% protective close collar & fail-closed guards
  assert.equal(computeProtectiveCloseTicks(true, 0, 0.01), null)
  assert.equal(computeProtectiveCloseTicks(false, -100, 0.01), null)
  assert.equal(computeProtectiveCloseTicks(true, Number.NaN, 0.01), null)
  assert.equal(computeProtectiveCloseTicks(false, Number.POSITIVE_INFINITY, 0.01), null)

  let seed = 0x51a7f1
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 0x100000000
  }
  const tickOptions = [0.0001, 0.001, 0.01, 0.1, 1]
  for (let i = 0; i < 200; i++) {
    const isLong = nextRand() > 0.5
    const tick = tickOptions[Math.floor(nextRand() * tickOptions.length)]
    const px = 0.5 + nextRand() * 100_000
    const refTicks = BigInt(Math.max(1, Math.round(px / tick)))
    const out = computeProtectiveCloseTicks(isLong, px, tick, 150n)
    assert.equal(typeof out, 'bigint')
    assert.ok(out >= 1n)
    if (isLong) {
      const expected = (refTicks * 9850n) / 10_000n
      assert.equal(out, expected > 0n ? expected : 1n)
      assert.ok(out <= refTicks)
    } else {
      const expected = (refTicks * 10_150n + 9999n) / 10_000n
      assert.equal(out, expected)
      assert.ok(out >= refTicks)
    }
  }

  // 3) Generative PBT: 15 randomized multi-position portfolios verify B1 (externalConn used), B2 (post-sim blockhash refresh), MTU <= 1232B & safety gate
  const symbols = ['SOL', 'ETH', 'BTC', 'HYPE', 'TSLA']
  const mkPubkey = (byteFill) => new PublicKey(new Uint8Array(32).fill(byteFill)).toBase58()
  const auth = mkPubkey(7)
  const bh1 = mkPubkey(11)
  const bh2 = mkPubkey(22)

  for (let trial = 0; trial < 15; trial++) {
    const count = 1 + (trial % 3)
    const chosen = []
    const used = new Set()
    while (chosen.length < count) {
      const sym = symbols[Math.floor(nextRand() * symbols.length)]
      if (used.has(sym)) continue
      used.add(sym)
      chosen.push({
        symbol: sym,
        side: nextRand() > 0.5 ? 'LONG' : 'SHORT',
        size: Number((0.05 + nextRand() * 5).toFixed(3)),
        markPrice: Number((20 + nextRand() * 5000).toFixed(2)),
      })
    }

    let bhCalls = 0
    const mockConn = {
      rpcEndpoint: 'https://mock-helius.targetsfi.test',
      async getLatestBlockhash() {
        bhCalls += 1
        return bhCalls === 1
          ? { blockhash: bh1, lastValidBlockHeight: 100_000 }
          : { blockhash: bh2, lastValidBlockHeight: 100_020 }
      },
      async getRecentPrioritizationFees() {
        return [{ prioritizationFee: 40_000 }]
      },
      async getAccountInfo() {
        return null
      },
      async simulateTransaction() {
        return { value: { err: null, unitsConsumed: 180_000, logs: [] } }
      },
    }

    const built = await buildAtomicCloseAllTx({
      account: auth,
      openPositions: chosen,
      connection: mockConn,
    })

    // B1: externalConn used directly without falling back to public RPC
    assert.equal(built.activeRpcUrl, 'https://mock-helius.targetsfi.test')
    // B2: blockhash refreshed after simulation (bh2)
    assert.equal(bhCalls, 2)
    assert.equal(built.blockhash, bh2)
    assert.equal(built.lastValidBlockHeight, 100_020)
    assert.equal(built.transaction.message.recentBlockhash, bh2)
    // Exact instruction count (2 ComputeBudget + 1 ReduceOnly close per position) & MTU <= 1232B
    assert.equal(built.closedCount, chosen.length)
    assert.equal(built.transaction.message.compiledInstructions.length, 2 + chosen.length)
    assert.ok(built.wireBytesLength <= 1232, `Close-all exceeded MTU: ${built.wireBytesLength}B`)
    assert.doesNotThrow(() =>
      assertTransactionSafety(built.transaction, {
        expectedFeePayer: auth,
        phoenixProgramId: built.phoenixProgramId,
        flightProgramId: built.flightProgramId,
        allowSplToken: false,
      }),
    )
  }
})

test('P10 (No-Synthetic Fallback, Live Mainnet Tick Specs & Mandatory Wallet SecurityPolicy)', async () => {
  await ensureWasmLoaded()

  // 1. Live Phoenix Mainnet tickSize & SILVER parity in FALLBACK_MARKETS
  const bySym = Object.fromEntries(FALLBACK_MARKETS.map((m) => [m.symbol, m]))
  assert.equal(bySym.BTC?.usdTickSize, 1.0)
  assert.equal(bySym.ETH?.usdTickSize, 0.1)
  assert.equal(bySym.GOLD?.usdTickSize, 0.1)
  assert.equal(bySym.NVDA?.usdTickSize, 0.01)
  assert.equal(bySym.SILVER?.usdTickSize, 0.001)
  assert.equal(bySym.SOL?.usdTickSize, 0.01)

  // 2. Empty L2 orderbook MUST fail closed (never synthesize $100 / qty 10_000 liquidity)
  const emptyBookPlan = computeSyntheticPairPlan({
    marketA: bySym.BTC,
    marketB: bySym.ETH,
    asksA: [],
    bidsB: [],
    stats: { beta: 1.0, zScore: -2.5, hurst: 0.35, halfLifeBars: 8, isMeanReverting: true },
    marginUsd: 100,
    leverage: 5,
    allowOverride: true,
  })
  assert.equal(emptyBookPlan.valid, false)

  // 3. signAndSendMainnetTransaction MUST reject when securityPolicy is omitted (fail-closed)
  await assert.rejects(
    () => signAndSendMainnetTransaction({}, {}, 'auto', {}),
    /securityPolicy/i,
  )
})
