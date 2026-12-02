// Pure ESM Risk Parity & Internal Netting Engine for iTFX SOV Money (Ray Dalio All-Weather)
// Deterministic integer bps and micro-USDC (1 USDC = 1_000_000 micro-units) — zero browser globals

export const BPS_SCALE = 10_000;
export const MICRO_USDC_PER_USD = 1_000_000;
export const DRIFT_BAND_BPS = 350; // ±3.5% rebalance trigger band
export const USDC_BUFFER_TARGET_BPS = 400; // 4.0% internal netting USDC buffer
export const ITFX_MGMT_FEE_BPS = 6; // 0.06% annual management fee (< TradFi)
export const AVOIDED_IMPACT_BPS = 15; // 15 bps avoided round-trip market impact on netted volume

export const SOV_ASSETS = Object.freeze([
  Object.freeze({ id: 'GOLD',   symbol: 'GOLD',   name: 'Oro Tokenizado (xGOLD)', regime: 'inflation',           baseWeightBps: 2500, annVolBps: 1400, gateOpen: true }),
  Object.freeze({ id: 'SP500',  symbol: 'SP500',  name: 'S&P 500 RWA (xSPX)',     regime: 'broad_growth',        baseWeightBps: 2200, annVolBps: 1600, gateOpen: true }),
  Object.freeze({ id: 'BTC',    symbol: 'BTC',    name: 'Bitcoin (cbBTC / wBTC)', regime: 'monetary_debasement', baseWeightBps: 1600, annVolBps: 5500, gateOpen: true }),
  Object.freeze({ id: 'SOL',    symbol: 'SOL',    name: 'Solana Liquid Staking', regime: 'onchain_growth',      baseWeightBps: 1300, annVolBps: 7500, gateOpen: true }),
  Object.freeze({ id: 'NVIDIA', symbol: 'NVIDIA', name: 'NVIDIA RWA',             regime: 'ai_compute',          baseWeightBps: 900,  annVolBps: 4500, gateOpen: true }),
  Object.freeze({ id: 'GOOGLE', symbol: 'GOOGLE', name: 'Alphabet RWA',           regime: 'ai_cloud',            baseWeightBps: 900,  annVolBps: 2800, gateOpen: true }),
  Object.freeze({ id: 'SPACEX', symbol: 'SPACEX', name: 'SpaceX RWA',             regime: 'frontier_tech',       baseWeightBps: 600,  annVolBps: 6000, gateOpen: false }),
]);

/** Resolve active effective weights in bps after applying fail-closed asset admission gates. */
export function resolveEffectiveWeights(assets = SOV_ASSETS) {
  if (!Array.isArray(assets) || assets.length === 0) {
    throw new Error('SOV assets list must be a non-empty array');
  }

  let blockedBps = 0;
  const resolved = assets.map((asset) => {
    const base = Math.trunc(Number(asset.baseWeightBps));
    if (!Number.isFinite(base) || base < 0) {
      throw new Error(`Invalid baseWeightBps for ${asset.id}`);
    }
    const isGateOpen = asset.gateOpen !== false;
    if (!isGateOpen) blockedBps += base;
    return {
      ...asset,
      gateOpen: isGateOpen,
      effectiveWeightBps: isGateOpen ? base : 0,
    };
  });

  if (blockedBps > 0) {
    const goldIdx = resolved.findIndex((a) => a.id === 'GOLD' && a.gateOpen);
    const sp500Idx = resolved.findIndex((a) => a.id === 'SP500' && a.gateOpen);
    if (goldIdx >= 0 && sp500Idx >= 0) {
      const goldExtra = Math.floor(blockedBps / 2);
      const sp500Extra = blockedBps - goldExtra;
      resolved[goldIdx].effectiveWeightBps += goldExtra;
      resolved[sp500Idx].effectiveWeightBps += sp500Extra;
    } else {
      const openIdx = resolved.findIndex((a) => a.gateOpen);
      if (openIdx < 0) throw new Error('No open-gate assets available');
      resolved[openIdx].effectiveWeightBps += blockedBps;
    }
  }

  const totalBps = resolved.reduce((acc, a) => acc + a.effectiveWeightBps, 0);
  if (totalBps !== BPS_SCALE) {
    throw new Error(`Weight invariant violated: expected ${BPS_SCALE}, got ${totalBps}`);
  }

  return resolved;
}

/** Compute inverse-volatility Risk Parity weights (bps summing to 10_000) across open-gate assets. */
export function computeInverseVolWeights(assets = SOV_ASSETS) {
  const openAssets = assets.filter((a) => a.gateOpen !== false);
  if (openAssets.length === 0) throw new Error('No open-gate assets for inverse-vol weighting');

  const INV_SCALE = 1_000_000_000;
  const invScores = new Map();
  let sumScores = 0;

  for (const a of openAssets) {
    const vol = Math.trunc(Number(a.annVolBps));
    if (!Number.isFinite(vol) || vol <= 0) {
      throw new Error(`Invalid annVolBps for ${a.id}`);
    }
    const score = Math.floor(INV_SCALE / vol);
    invScores.set(a.id, score);
    sumScores += score;
  }

  let allocatedBps = 0;
  const weighted = assets.map((a) => {
    if (a.gateOpen === false) return { ...a, inverseVolWeightBps: 0 };
    const bps = Math.floor((invScores.get(a.id) * BPS_SCALE) / sumScores);
    allocatedBps += bps;
    return { ...a, inverseVolWeightBps: bps };
  });

  const remainderBps = BPS_SCALE - allocatedBps;
  if (remainderBps !== 0) {
    const anchorIdx = weighted.findIndex((a) => a.id === 'GOLD' && a.gateOpen !== false);
    const fallbackIdx = anchorIdx >= 0 ? anchorIdx : weighted.findIndex((a) => a.gateOpen !== false);
    weighted[fallbackIdx].inverseVolWeightBps += remainderBps;
  }

  return weighted;
}

/** Internal Netting Engine: offsets inflows against outflows at exact NAV before touching external DEXs. */
export function computeInternalNetting({ inflowsMicroUsdc, outflowsMicroUsdc, bufferMicroUsdc = 0 }) {
  const inflows = Math.trunc(Number(inflowsMicroUsdc));
  const outflows = Math.trunc(Number(outflowsMicroUsdc));
  const buffer = Math.trunc(Number(bufferMicroUsdc));

  if (![inflows, outflows, buffer].every((n) => Number.isFinite(n) && n >= 0)) {
    throw new Error('Netting inputs must be non-negative finite integers');
  }

  const nettedMicroUsdc = Math.min(inflows, outflows);
  const netDeltaMicroUsdc = inflows - outflows;
  const direction = netDeltaMicroUsdc > 0 ? 'buy' : netDeltaMicroUsdc < 0 ? 'sell' : 'balanced';
  const postBufferMicroUsdc = Math.max(0, buffer + netDeltaMicroUsdc);
  const estimatedSpreadSavedMicroUsdc = Math.floor((nettedMicroUsdc * AVOIDED_IMPACT_BPS) / BPS_SCALE);

  return {
    inflowsMicroUsdc: inflows,
    outflowsMicroUsdc: outflows,
    nettedMicroUsdc,
    netDeltaMicroUsdc,
    direction,
    postBufferMicroUsdc,
    estimatedSpreadSavedMicroUsdc,
  };
}

/** Allocate incoming micro-USDC strictly toward underweight assets to rebalance via cash-flow. */
export function computeCashFlowRebalance({ depositMicroUsdc, currentHoldingsMicroUsdc = {}, assets = SOV_ASSETS }) {
  const deposit = Math.trunc(Number(depositMicroUsdc));
  if (!Number.isFinite(deposit) || deposit < 0) {
    throw new Error('depositMicroUsdc must be a non-negative integer');
  }

  const resolved = resolveEffectiveWeights(assets);
  let totalCurrentMicro = 0;

  const holdingsMap = new Map();
  for (const a of resolved) {
    const raw = currentHoldingsMicroUsdc?.[a.id] ?? 0;
    const val = Math.trunc(Number(raw));
    if (!Number.isFinite(val) || val < 0) {
      throw new Error(`Invalid holding amount for ${a.id}`);
    }
    holdingsMap.set(a.id, val);
    totalCurrentMicro += val;
  }

  const postTotalMicro = totalCurrentMicro + deposit;
  const deficits = new Map();
  let totalDeficit = 0;

  for (const a of resolved) {
    if (a.effectiveWeightBps <= 0) {
      deficits.set(a.id, 0);
      continue;
    }
    const targetPost = Math.floor((postTotalMicro * a.effectiveWeightBps) / BPS_SCALE);
    const deficit = Math.max(0, targetPost - holdingsMap.get(a.id));
    deficits.set(a.id, deficit);
    totalDeficit += deficit;
  }

  const useTargetFallback = totalDeficit === 0;
  const denom = useTargetFallback ? BPS_SCALE : totalDeficit;

  const allocMap = new Map();
  let allocatedSum = 0;
  const eligibleIds = [];

  for (const a of resolved) {
    const weight = useTargetFallback ? a.effectiveWeightBps : deficits.get(a.id);
    if (weight > 0) eligibleIds.push(a.id);
    const alloc = deposit > 0 && weight > 0 ? Math.floor((deposit * weight) / denom) : 0;
    allocMap.set(a.id, alloc);
    allocatedSum += alloc;
  }

  // Distribute integer rounding remainder across eligible assets without losing 1 micro-USDC
  const remainder = deposit - allocatedSum;
  for (let i = 0; i < remainder; i++) {
    const targetId = eligibleIds[i % eligibleIds.length];
    allocMap.set(targetId, allocMap.get(targetId) + 1);
  }

  const allocations = resolved.map((a) => {
    const holding = holdingsMap.get(a.id);
    const currentWeightBps = totalCurrentMicro > 0 ? Math.round((holding * BPS_SCALE) / totalCurrentMicro) : 0;
    const driftBps = totalCurrentMicro > 0 ? currentWeightBps - a.effectiveWeightBps : 0;
    const driftExceeded = totalCurrentMicro > 0 && Math.abs(driftBps) > DRIFT_BAND_BPS;
    const allocatedMicroUsdc = allocMap.get(a.id);
    const postHolding = holding + allocatedMicroUsdc;
    const postWeightBps = postTotalMicro > 0 ? Math.round((postHolding * BPS_SCALE) / postTotalMicro) : a.effectiveWeightBps;

    return {
      id: a.id,
      symbol: a.symbol,
      regime: a.regime,
      gateOpen: a.gateOpen,
      targetWeightBps: a.effectiveWeightBps,
      currentWeightBps,
      driftBps,
      driftExceeded,
      allocatedMicroUsdc,
      postWeightBps,
    };
  });

  return {
    depositMicroUsdc: deposit,
    totalCurrentMicroUsdc: totalCurrentMicro,
    postTotalMicroUsdc: postTotalMicro,
    rebalanceTriggered: allocations.some((x) => x.driftExceeded),
    allocations,
  };
}

/** Deterministic monthly DCA compounding comparison: iTFX fee vs TradFi ETF fee drag. */
export function simulateDcaProjection({
  monthlyUsdc,
  months,
  annualReturnBps = 1100,
  itfxFeeBps = ITFX_MGMT_FEE_BPS,
  tradfiFeeBps = 45,
}) {
  const mUsdc = Number(monthlyUsdc);
  const mCount = Math.trunc(Number(months));
  if (!Number.isFinite(mUsdc) || mUsdc <= 0 || !Number.isFinite(mCount) || mCount <= 0 || mCount > 600) {
    throw new Error('Invalid DCA projection parameters');
  }

  const grossMonthlyRate = annualReturnBps / BPS_SCALE / 12;
  const itfxMonthlyFee = itfxFeeBps / BPS_SCALE / 12;
  const tradfiMonthlyFee = tradfiFeeBps / BPS_SCALE / 12;

  let itfxBalanceMicro = 0;
  let tradfiBalanceMicro = 0;
  const depositMicro = Math.round(mUsdc * MICRO_USDC_PER_USD);

  for (let m = 0; m < mCount; m++) {
    itfxBalanceMicro = Math.round((itfxBalanceMicro + depositMicro) * (1 + grossMonthlyRate - itfxMonthlyFee));
    tradfiBalanceMicro = Math.round((tradfiBalanceMicro + depositMicro) * (1 + grossMonthlyRate - tradfiMonthlyFee));
  }

  const totalContributedMicro = depositMicro * mCount;
  const feeSavedMicro = Math.max(0, itfxBalanceMicro - tradfiBalanceMicro);

  return {
    months: mCount,
    totalContributedUsdc: Number((totalContributedMicro / MICRO_USDC_PER_USD).toFixed(2)),
    itfxProjectedUsdc: Number((itfxBalanceMicro / MICRO_USDC_PER_USD).toFixed(2)),
    tradfiProjectedUsdc: Number((tradfiBalanceMicro / MICRO_USDC_PER_USD).toFixed(2)),
    feeSavedUsdc: Number((feeSavedMicro / MICRO_USDC_PER_USD).toFixed(2)),
    itfxFeeBps,
    tradfiFeeBps,
  };
}
