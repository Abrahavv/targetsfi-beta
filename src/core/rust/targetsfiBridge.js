// Unified Rust bridge: prefers local WASM (<1ms), falls back to targetsfi-api (/api/v1).
const API_BASE = (import.meta.env?.VITE_TARGETSFI_API_URL || '').replace(/\/+$/, '')
const REQUEST_TIMEOUT_MS = 5000

let wasmModPromise = null
let wasmSyncInstance = null

export async function ensureWasmLoaded(moduleOrBytes = undefined) {
  return loadWasm(moduleOrBytes)
}

export function getWasmSync() {
  return wasmSyncInstance
}

async function loadWasm(moduleOrBytes = undefined) {
  if (wasmSyncInstance) return wasmSyncInstance
  if (wasmModPromise && moduleOrBytes === undefined) return wasmModPromise
  wasmModPromise = (async () => {
    try {
      const mod = await import('../wasm/targetsfi_wasm.js')
      if (typeof mod.default === 'function') {
        await mod.default(moduleOrBytes !== undefined ? { module_or_path: moduleOrBytes } : undefined)
      }
      wasmSyncInstance = mod
      return mod
    } catch {
      wasmModPromise = null
      return null
    }
  })()
  return wasmModPromise
}

let apiOfflineUntil = 0

async function apiGet(path) {
  if (!API_BASE && Date.now() < apiOfflineUntil) {
    throw new Error('Local API offline (fallback active)')
  }
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (res.status === 503 && !API_BASE) {
      apiOfflineUntil = Date.now() + 60_000
    }
    if (!res.ok) throw new Error(`API ${res.status}`)
    return res.json()
  } catch (err) {
    if (!API_BASE) apiOfflineUntil = Date.now() + 60_000
    throw err
  }
}

async function apiPost(path, body) {
  if (!API_BASE && Date.now() < apiOfflineUntil) {
    throw new Error('Local API offline (fallback active)')
  }
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (res.status === 503 && !API_BASE) {
      apiOfflineUntil = Date.now() + 60_000
    }
    if (!res.ok) throw new Error(`API ${res.status}`)
    return res.json()
  } catch (err) {
    if (!API_BASE) apiOfflineUntil = Date.now() + 60_000
    throw err
  }
}

export const rustApi = {
  health() {
    return apiGet('/health')
  },

  scannerTop5() {
    return apiGet('/api/v1/scanner/top5')
  },

  agentOpportunities() {
    return apiGet('/api/v1/agent/opportunities')
  },

  agentMarketDelta(symbol) {
    const clean = encodeURIComponent(String(symbol || 'SOL').trim().toUpperCase())
    return apiGet(`/api/v1/agent/market-delta/${clean}`)
  },

  agentTraderScore(wallet) {
    return apiGet(`/api/v1/agent/trader-score/${encodeURIComponent(String(wallet || '').trim())}`)
  },

  async calcTargetPerpPlan(params) {
    const wasm = await loadWasm()
    if (wasm?.wasm_compute_target_perp_order_plan) {
      return wasm.wasm_compute_target_perp_order_plan(
        params.market,
        params.side,
        params.bids,
        params.asks,
        params.style,
        params.account_equity_usd,
        params.daily_target_usd,
        params.daily_realized_pnl_usd,
        params.max_daily_loss_usd,
        params.trade_target_usd,
        params.trade_risk_usd,
        params.leverage_cap,
        params.tp_weights ?? [40, 40, 20],
        params.flight_fee_bps ?? 2.0,
        params.max_impact_bps ?? 45.0,
        Boolean(params.lock_on_daily_goal),
        params.limit_price_override ?? undefined,
      )
    }
    const resp = await apiPost('/api/v1/agent/build-target-order', params)
    return resp?.plan || resp
  },

  async calcOptionPlan(params) {
    const wasm = await loadWasm()
    if (wasm?.wasm_compute_option_plan) {
      return wasm.wasm_compute_option_plan(
        params.market,
        params.direction,
        params.collateral_usdc,
        params.leverage,
        params.tp_pct,
        params.entry_price_usd,
        params.bids,
        params.asks,
        params.max_vwap_impact_bps ?? 45.0,
        params.funding_apr_pct ?? 0.0,
      )
    }
    return apiPost('/api/v1/plan/option', params)
  },

  async calcPairAnalytics(candlesA, candlesB, livePxA = null, livePxB = null) {
    const wasm = await loadWasm()
    if (wasm?.wasm_compute_pair_analytics) {
      return wasm.wasm_compute_pair_analytics(candlesA, candlesB, livePxA ?? undefined, livePxB ?? undefined)
    }
    return apiPost('/api/v1/analytics/pair', {
      candles_a: candlesA,
      candles_b: candlesB,
      live_px_a: livePxA,
      live_px_b: livePxB,
    })
  },

  async calcPairPlan(params) {
    const wasm = await loadWasm()
    if (wasm?.wasm_compute_synthetic_pair_plan) {
      return wasm.wasm_compute_synthetic_pair_plan(
        params.market_a,
        params.market_b,
        params.asks_a,
        params.bids_b,
        params.ols_beta,
        params.margin_usd,
        params.leverage,
        params.weighting,
        params.style,
        params.analytics ?? null,
        params.max_impact_bps ?? 45.0,
        Boolean(params.allow_override),
      )
    }
    return apiPost('/api/v1/plan/pair', params)
  },

  liquiditySnapshot(symbol) {
    const clean = encodeURIComponent(String(symbol || 'BTC').trim().toUpperCase())
    return apiGet(`/api/v1/liquidity/${clean}`)
  },

  marketIcons() {
    return apiGet('/api/v1/markets/icons')
  },

  simulateTx(txBase64, network = 'mainnet') {
    return apiPost('/api/v1/tx/simulate', { tx_base64: txBase64, network })
  },

  latestBlockhash(network = 'mainnet') {
    return apiGet(`/api/v1/tx/blockhash/${encodeURIComponent(network)}`)
  },

  accountSummary(network, pubkey) {
    return apiGet(`/api/v1/account/${encodeURIComponent(network)}/${encodeURIComponent(pubkey)}`)
  },

  async evaluateTargets(assets) {
    const wasm = await loadWasm()
    if (wasm?.wasm_evaluate_targets_portfolio) {
      return wasm.wasm_evaluate_targets_portfolio(assets)
    }
    return apiPost('/api/v1/targets/evaluate', { assets })
  },

  async computeJournalMetrics(trades, initialEquityUsd) {
    const wasm = await loadWasm()
    if (wasm?.wasm_compute_journal_metrics) {
      return wasm.wasm_compute_journal_metrics(trades, initialEquityUsd)
    }
    return apiPost('/api/v1/journal/metrics', { trades, initial_equity_usd: initialEquityUsd })
  },

  async computeLiqMapBins(pools, curPrice, rangePct, nBins) {
    const wasm = await loadWasm()
    if (wasm?.wasm_compute_liq_map_bins) {
      return wasm.wasm_compute_liq_map_bins(pools, curPrice, rangePct, nBins)
    }
    return apiPost('/api/v1/liquidity/map', {
      pools,
      cur_price: curPrice,
      range_pct: rangePct,
      n_bins: nBins,
    })
  },

  async calcPerpRisk(params) {
    const wasm = await loadWasm()
    if (wasm?.wasm_compute_perp_risk) {
      return wasm.wasm_compute_perp_risk(
        params.account_usd,
        params.risk_pct,
        params.entry_px,
        params.stop_px,
        params.take_profit_px,
        params.leverage,
        params.fee_bps ?? 3.5,
      )
    }
    return apiPost('/api/v1/calc/perp', params)
  },

  async calcForexLotaje(params) {
    const wasm = await loadWasm()
    if (wasm?.wasm_compute_forex_lotaje) {
      return wasm.wasm_compute_forex_lotaje(
        params.account_usd,
        params.risk_pct,
        params.stop_pips,
        params.pip_value_per_std_lot,
      )
    }
    return apiPost('/api/v1/calc/forex', params)
  },

  async calcCmeFutures(params) {
    const wasm = await loadWasm()
    if (wasm?.wasm_compute_cme_futures) {
      return wasm.wasm_compute_cme_futures(
        params.account_usd,
        params.risk_pct,
        params.stop_ticks,
        params.tick_value_usd,
        params.margin_per_contract_usd,
      )
    }
    return apiPost('/api/v1/calc/cme', params)
  },

  async calcEvKelly(params) {
    const wasm = await loadWasm()
    if (wasm?.wasm_compute_ev_and_kelly) {
      return wasm.wasm_compute_ev_and_kelly(
        params.win_rate_pct,
        params.avg_win_r,
        params.avg_loss_r,
        params.trades_count,
      )
    }
    return apiPost('/api/v1/calc/ev', params)
  },

  async calcCompound(params) {
    const wasm = await loadWasm()
    if (wasm?.wasm_compute_compound_interest) {
      return wasm.wasm_compute_compound_interest(
        params.principal,
        params.rate_pct_per_period,
        params.periods,
        params.contribution_per_period ?? 0,
      )
    }
    return apiPost('/api/v1/calc/compound', params)
  },
}
