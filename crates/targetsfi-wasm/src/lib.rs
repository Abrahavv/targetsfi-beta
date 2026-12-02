use serde_wasm_bindgen::{from_value, to_value};
use targetsfi_quant::{
    build_leverage_pools, compute_cme_futures, compute_compound_interest,
    compute_compounding_schedule, compute_ev_and_kelly, compute_forex_lotaje,
    compute_indicator_bundle, compute_journal_metrics, compute_liq_map_bins,
    compute_loss_streak_probability, compute_microstructure, compute_option_plan,
    compute_orderflow_chart_bundle, compute_pair_analytics, compute_perp_risk,
    compute_real_orderflow_profile, compute_synthetic_pair_plan, compute_target_perp_order_plan,
    evaluate_targets_portfolio, savgol_1d, walk_orderbook_vwap, CandlePoint, ExecutionStyle,
    FillEvent, IndicatorSpec, JournalTradeInput, L2BookSnapshot, L2Level, LiqPool, MarketSpec,
    MboOrderInput, OhlcvCandle, OptionDirection, PairAnalytics, Side, TargetAssetInput, TimedFill,
    WeightingMode,
};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub fn wasm_walk_orderbook_vwap(
    bids_js: JsValue,
    asks_js: JsValue,
    side_js: JsValue,
    target_units: f64,
) -> Result<JsValue, JsValue> {
    let bids: Vec<L2Level> = from_value(bids_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let asks: Vec<L2Level> = from_value(asks_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let side: Side = from_value(side_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let res = walk_orderbook_vwap(&bids, &asks, side, target_units);
    to_value(&res).map_err(|e| JsValue::from_str(&e.to_string()))
}

#[wasm_bindgen]
pub fn wasm_compute_microstructure(
    bids_js: JsValue,
    asks_js: JsValue,
    fills_js: JsValue,
) -> Result<JsValue, JsValue> {
    let bids: Vec<L2Level> = from_value(bids_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let asks: Vec<L2Level> = from_value(asks_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let fills: Vec<FillEvent> = from_value(fills_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let res = compute_microstructure(&bids, &asks, &fills);
    to_value(&res).map_err(|e| JsValue::from_str(&e.to_string()))
}

#[wasm_bindgen]
pub fn wasm_compute_pair_analytics(
    candles_a_js: JsValue,
    candles_b_js: JsValue,
    live_px_a: Option<f64>,
    live_px_b: Option<f64>,
) -> Result<JsValue, JsValue> {
    let ca: Vec<CandlePoint> = from_value(candles_a_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let cb: Vec<CandlePoint> = from_value(candles_b_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let res = compute_pair_analytics(&ca, &cb, live_px_a, live_px_b);
    to_value(&res).map_err(|e| JsValue::from_str(&e.to_string()))
}

#[wasm_bindgen]
pub fn wasm_compute_compounding_schedule(
    initial_capital_usd: f64,
    monthly_goal_pct: f64,
    sessions: u32,
) -> Result<JsValue, JsValue> {
    let res = compute_compounding_schedule(initial_capital_usd, monthly_goal_pct, sessions);
    to_value(&res).map_err(|e| JsValue::from_str(&e.to_string()))
}

#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn wasm_compute_synthetic_pair_plan(
    market_a_js: JsValue,
    market_b_js: JsValue,
    asks_a_js: JsValue,
    bids_b_js: JsValue,
    ols_beta: f64,
    margin_usd: f64,
    leverage: u32,
    weighting_js: JsValue,
    style_js: JsValue,
    analytics_js: JsValue,
    max_impact_bps: f64,
    allow_override: bool,
) -> Result<JsValue, JsValue> {
    let market_a: MarketSpec = from_value(market_a_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let market_b: MarketSpec = from_value(market_b_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let asks_a: Vec<L2Level> = from_value(asks_a_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let bids_b: Vec<L2Level> = from_value(bids_b_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let weighting: WeightingMode = from_value(weighting_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let style: ExecutionStyle = from_value(style_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let analytics: Option<PairAnalytics> = if analytics_js.is_null() || analytics_js.is_undefined() {
        None
    } else {
        Some(from_value(analytics_js).map_err(|e| JsValue::from_str(&e.to_string()))?)
    };
    let res = compute_synthetic_pair_plan(
        &market_a,
        &market_b,
        &asks_a,
        &bids_b,
        ols_beta,
        margin_usd,
        leverage,
        weighting,
        style,
        analytics.as_ref(),
        max_impact_bps,
        allow_override,
    );
    to_value(&res).map_err(|e| JsValue::from_str(&e.to_string()))
}

#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn wasm_compute_option_plan(
    market_js: JsValue,
    direction_js: JsValue,
    collateral_usdc: f64,
    leverage: u32,
    tp_pct: f64,
    entry_price_usd: f64,
    bids_js: JsValue,
    asks_js: JsValue,
    max_vwap_impact_bps: f64,
    funding_apr_pct: Option<f64>,
) -> Result<JsValue, JsValue> {
    let market: MarketSpec = from_value(market_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let direction: OptionDirection = from_value(direction_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let bids: Vec<L2Level> = from_value(bids_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let asks: Vec<L2Level> = from_value(asks_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let res = compute_option_plan(
        &market,
        direction,
        collateral_usdc,
        leverage,
        tp_pct,
        entry_price_usd,
        &bids,
        &asks,
        max_vwap_impact_bps,
        funding_apr_pct.unwrap_or(0.0),
    );
    to_value(&res).map_err(|e| JsValue::from_str(&e.to_string()))
}

#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn wasm_compute_target_perp_order_plan(
    market_js: JsValue,
    side_js: JsValue,
    bids_js: JsValue,
    asks_js: JsValue,
    style_js: JsValue,
    account_equity_usd: f64,
    daily_target_usd: f64,
    daily_realized_pnl_usd: f64,
    max_daily_loss_usd: f64,
    trade_target_usd: f64,
    trade_risk_usd: f64,
    leverage_cap: u32,
    tp_weights_js: JsValue,
    flight_fee_bps: f64,
    max_impact_bps: f64,
    lock_on_daily_goal: bool,
    limit_price_override: Option<f64>,
) -> Result<JsValue, JsValue> {
    let market: MarketSpec = from_value(market_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let side: Side = from_value(side_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let bids: Vec<L2Level> = from_value(bids_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let asks: Vec<L2Level> = from_value(asks_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let style: ExecutionStyle = from_value(style_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let tp_vec: Vec<u32> = from_value(tp_weights_js).unwrap_or_else(|_| vec![100, 0, 0]);
    let tp_weights = [
        *tp_vec.first().unwrap_or(&100),
        *tp_vec.get(1).unwrap_or(&0),
        *tp_vec.get(2).unwrap_or(&0),
    ];
    let res = compute_target_perp_order_plan(
        &market,
        side,
        &bids,
        &asks,
        style,
        account_equity_usd,
        daily_target_usd,
        daily_realized_pnl_usd,
        max_daily_loss_usd,
        trade_target_usd,
        trade_risk_usd,
        leverage_cap,
        tp_weights,
        flight_fee_bps,
        max_impact_bps,
        lock_on_daily_goal,
        limit_price_override,
    );
    to_value(&res).map_err(|e| JsValue::from_str(&e.to_string()))
}

#[wasm_bindgen]
pub fn wasm_compute_real_orderflow_profile(
    bids_js: JsValue,
    asks_js: JsValue,
    fills_js: JsValue,
    cur_price: f64,
    range_pct: f64,
    n_bins: usize,
) -> Result<JsValue, JsValue> {
    let bids: Vec<L2Level> = from_value(bids_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let asks: Vec<L2Level> = from_value(asks_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let fills: Vec<FillEvent> = from_value(fills_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    to_value(&compute_real_orderflow_profile(&bids, &asks, &fills, cur_price, range_pct, n_bins))
        .map_err(|e| JsValue::from_str(&e.to_string()))
}

#[wasm_bindgen]
pub fn wasm_evaluate_targets_portfolio(assets_js: JsValue) -> Result<JsValue, JsValue> {
    let assets: Vec<TargetAssetInput> =
        from_value(assets_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    to_value(&evaluate_targets_portfolio(&assets)).map_err(|e| JsValue::from_str(&e.to_string()))
}

#[wasm_bindgen]
pub fn wasm_compute_journal_metrics(
    trades_js: JsValue,
    initial_equity_usd: f64,
) -> Result<JsValue, JsValue> {
    let trades: Vec<JournalTradeInput> =
        from_value(trades_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    to_value(&compute_journal_metrics(&trades, initial_equity_usd))
        .map_err(|e| JsValue::from_str(&e.to_string()))
}

#[wasm_bindgen]
pub fn wasm_build_leverage_pools(candles_js: JsValue, tf_key: &str) -> Result<JsValue, JsValue> {
    let candles: Vec<OhlcvCandle> =
        from_value(candles_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    to_value(&build_leverage_pools(&candles, tf_key))
        .map_err(|e| JsValue::from_str(&e.to_string()))
}

#[wasm_bindgen]
pub fn wasm_compute_liq_map_bins(
    pools_js: JsValue,
    cur_price: f64,
    range_pct: f64,
    n_bins: usize,
) -> Result<JsValue, JsValue> {
    let pools: Vec<LiqPool> =
        from_value(pools_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    to_value(&compute_liq_map_bins(&pools, cur_price, range_pct, n_bins))
        .map_err(|e| JsValue::from_str(&e.to_string()))
}

#[wasm_bindgen]
pub fn wasm_savgol_1d(src: Vec<f64>) -> Vec<f64> {
    savgol_1d(&src)
}

#[wasm_bindgen]
pub fn wasm_compute_perp_risk(
    account_usd: f64,
    risk_pct: f64,
    entry_px: f64,
    stop_px: f64,
    take_profit_px: f64,
    leverage: f64,
    fee_bps: f64,
) -> Result<JsValue, JsValue> {
    to_value(&compute_perp_risk(
        account_usd, risk_pct, entry_px, stop_px, take_profit_px, leverage, fee_bps,
    ))
    .map_err(|e| JsValue::from_str(&e.to_string()))
}

#[wasm_bindgen]
pub fn wasm_compute_forex_lotaje(
    account_usd: f64,
    risk_pct: f64,
    stop_pips: f64,
    pip_value_per_std_lot: f64,
) -> Result<JsValue, JsValue> {
    to_value(&compute_forex_lotaje(
        account_usd, risk_pct, stop_pips, pip_value_per_std_lot,
    ))
    .map_err(|e| JsValue::from_str(&e.to_string()))
}

#[wasm_bindgen]
pub fn wasm_compute_cme_futures(
    account_usd: f64,
    risk_pct: f64,
    stop_ticks: f64,
    tick_value_usd: f64,
    margin_per_contract_usd: f64,
) -> Result<JsValue, JsValue> {
    to_value(&compute_cme_futures(
        account_usd, risk_pct, stop_ticks, tick_value_usd, margin_per_contract_usd,
    ))
    .map_err(|e| JsValue::from_str(&e.to_string()))
}

#[wasm_bindgen]
pub fn wasm_compute_ev_and_kelly(
    win_rate_pct: f64,
    avg_win_r: f64,
    avg_loss_r: f64,
    trades_count: u32,
) -> Result<JsValue, JsValue> {
    to_value(&compute_ev_and_kelly(
        win_rate_pct, avg_win_r, avg_loss_r, trades_count,
    ))
    .map_err(|e| JsValue::from_str(&e.to_string()))
}

#[wasm_bindgen]
pub fn wasm_compute_loss_streak_probability(
    win_rate_pct: f64,
    sample_trades: u32,
    streak_len: u32,
) -> f64 {
    compute_loss_streak_probability(win_rate_pct, sample_trades, streak_len)
}

#[wasm_bindgen]
pub fn wasm_compute_compound_interest(
    principal: f64,
    rate_pct_per_period: f64,
    periods: u32,
    contribution_per_period: f64,
) -> Result<JsValue, JsValue> {
    to_value(&compute_compound_interest(
        principal, rate_pct_per_period, periods, contribution_per_period,
    ))
    .map_err(|e| JsValue::from_str(&e.to_string()))
}

#[wasm_bindgen]
pub fn wasm_compute_indicator_bundle(
    candles_js: JsValue,
    fills_js: JsValue,
    specs_js: JsValue,
) -> Result<JsValue, JsValue> {
    let candles: Vec<OhlcvCandle> =
        from_value(candles_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let fills: Vec<TimedFill> =
        from_value(fills_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let specs: Vec<IndicatorSpec> =
        from_value(specs_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    to_value(&compute_indicator_bundle(&candles, &fills, &specs))
        .map_err(|e| JsValue::from_str(&e.to_string()))
}

#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn wasm_compute_orderflow_chart(
    candles_js: JsValue,
    fills_js: JsValue,
    snapshots_js: JsValue,
    mbo_orders_js: JsValue,
    usd_tick_size: f64,
    min_px: f64,
    max_px: f64,
    min_whale_usd: f64,
    min_wall_persistence: u32,
) -> Result<JsValue, JsValue> {
    let candles: Vec<OhlcvCandle> =
        from_value(candles_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let fills: Vec<TimedFill> =
        from_value(fills_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let snapshots: Vec<L2BookSnapshot> =
        from_value(snapshots_js).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let mbo_orders: Vec<MboOrderInput> = if mbo_orders_js.is_null() || mbo_orders_js.is_undefined() {
        Vec::new()
    } else {
        from_value(mbo_orders_js).unwrap_or_default()
    };
    to_value(&compute_orderflow_chart_bundle(
        &candles,
        &fills,
        &snapshots,
        &mbo_orders,
        usd_tick_size,
        min_px,
        max_px,
        min_whale_usd,
        min_wall_persistence,
    ))
    .map_err(|e| JsValue::from_str(&e.to_string()))
}
