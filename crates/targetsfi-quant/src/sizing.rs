use serde::{Deserialize, Serialize};
use crate::orderbook::walk_orderbook_vwap;
use crate::stat_arb::PairAnalytics;
use crate::types::{
    snap_usd_to_tick, usd_to_ticks, BaseLots, ExecutionStyle, L2Level, MarketSpec,
    OptionDirection, PriceTicks, Side, WeightingMode,
};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompoundingRow {
    pub day: u32,
    pub start_equity: f64,
    pub target_usd: f64,
    pub end_equity: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompoundingSchedule {
    pub initial_capital_usd: f64,
    pub monthly_goal_pct: f64,
    pub sessions: u32,
    pub daily_rate_pct: f64,
    pub final_equity_usd: f64,
    pub rows: Vec<CompoundingRow>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PairLegPlan {
    pub symbol: String,
    pub entry_px: f64,
    pub tp_px: f64,
    pub sl_px: f64,
    pub fok_limit_ticks: PriceTicks,
    pub entry_ticks: PriceTicks,
    pub tp_ticks: PriceTicks,
    pub sl_ticks: PriceTicks,
    pub base_lots: BaseLots,
    pub units: f64,
    pub notional_usd: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PairPlanResult {
    pub valid: bool,
    pub tradeable_signal: bool,
    pub signal_gate_reason: Option<String>,
    pub error: Option<String>,
    pub leg_a: Option<PairLegPlan>,
    pub leg_b: Option<PairLegPlan>,
    pub vwap_impact_bps: f64,
    pub expected_reversion_bps: f64,
    pub stop_divergence_bps: f64,
    pub net_edge_bps: f64,
    pub net_tp_pnl_usd: f64,
    pub net_sl_pnl_usd: f64,
    pub rr_ratio: f64,
    pub time_stop_hours: f64,
    pub total_fee_usd: f64,
    pub required_spread_reversion_pct: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OptionPlanResult {
    pub valid: bool,
    pub error: Option<String>,
    pub collateral_usdc: f64,
    pub notional_usdc: f64,
    pub base_lots: BaseLots,
    pub entry_price_usd: f64,
    pub sl_price_usd: f64,
    pub est_liq_price_usd: f64,
    pub tp_price_usd: f64,
    pub pnl_at_tp_usdc: f64,
    pub funding_drag_7d_usdc: f64,
    pub max_loss_usdc: f64,
    pub fee_est_usdc: f64,
    pub rr_ratio: f64,
    pub vwap_impact_bps: f64,
    pub vwap_coverage_pct: f64,
    pub liquidity_ok: bool,
    pub entry_ticks: PriceTicks,
    pub sl_ticks: PriceTicks,
    pub tp_ticks: PriceTicks,
    pub fok_limit_ticks: PriceTicks,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TargetTpLevel {
    pub label: String,
    pub weight_pct: u32,
    pub price_usd: f64,
    pub price_ticks: PriceTicks,
    pub base_lots: BaseLots,
    pub units: f64,
    pub gross_pnl_usd: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TargetPerpOrderPlan {
    pub valid: bool,
    pub risk_gate_passed: bool,
    pub gate_reason: Option<String>,
    pub error: Option<String>,
    pub symbol: String,
    pub side: Side,
    pub entry_px: f64,
    pub entry_ticks: PriceTicks,
    pub fok_limit_ticks: PriceTicks,
    pub sl_px: f64,
    pub sl_ticks: PriceTicks,
    pub est_liq_px: f64,
    pub total_base_lots: BaseLots,
    pub total_units: f64,
    pub notional_usd: f64,
    pub margin_required_usd: f64,
    pub effective_leverage: f64,
    pub tp_levels: Vec<TargetTpLevel>,
    pub est_fees_usd: f64,
    pub vwap_impact_bps: f64,
    pub vwap_coverage_pct: f64,
    pub net_target_pnl_usd: f64,
    pub max_risk_usd: f64,
    pub rr_ratio: f64,
    pub daily_progress_after_tp_pct: f64,
}

pub fn compute_compounding_schedule(
    initial_capital_usd: f64,
    monthly_goal_pct: f64,
    sessions: u32,
) -> CompoundingSchedule {
    let cap = initial_capital_usd.max(25.0);
    let m_dec = (monthly_goal_pct / 100.0).clamp(0.01, 1.0);
    let n = sessions.clamp(5, 30);
    let daily_rate = (1.0 + m_dec).powf(1.0 / n as f64) - 1.0;

    let mut rows = Vec::with_capacity(n as usize);
    let mut eq = cap;
    for d in 1..=n {
        let target_usd = eq * daily_rate;
        let end_equity = eq + target_usd;
        rows.push(CompoundingRow {
            day: d,
            start_equity: eq,
            target_usd,
            end_equity,
        });
        eq = end_equity;
    }

    CompoundingSchedule {
        initial_capital_usd: cap,
        monthly_goal_pct: m_dec * 100.0,
        sessions: n,
        daily_rate_pct: daily_rate * 100.0,
        final_equity_usd: cap * (1.0 + m_dec),
        rows,
    }
}

fn empty_pair_plan(error: &str, vwap_impact_bps: f64) -> PairPlanResult {
    PairPlanResult {
        valid: false,
        tradeable_signal: false,
        signal_gate_reason: Some(error.to_string()),
        error: Some(error.to_string()),
        leg_a: None,
        leg_b: None,
        vwap_impact_bps,
        expected_reversion_bps: 0.0,
        stop_divergence_bps: 0.0,
        net_edge_bps: 0.0,
        net_tp_pnl_usd: 0.0,
        net_sl_pnl_usd: 0.0,
        rr_ratio: 0.0,
        time_stop_hours: 24.0,
        total_fee_usd: 0.0,
        required_spread_reversion_pct: 0.0,
    }
}

#[allow(clippy::too_many_arguments)]
pub fn compute_synthetic_pair_plan(
    market_a: &MarketSpec,
    market_b: &MarketSpec,
    asks_a: &[L2Level],
    bids_b: &[L2Level],
    ols_beta: f64,
    margin_usd: f64,
    leverage: u32,
    weighting: WeightingMode,
    style: ExecutionStyle,
    analytics: Option<&PairAnalytics>,
    max_impact_bps: f64,
    allow_override: bool,
) -> PairPlanResult {
    if market_a.symbol == market_b.symbol {
        return empty_pair_plan("Invalid pair.", 0.0);
    }
    if !margin_usd.is_finite() || margin_usd <= 0.0 || !ols_beta.is_finite() || !max_impact_bps.is_finite() {
        return empty_pair_plan("Invalid numeric parameters.", 0.0);
    }

    let clean_margin = margin_usd.min(10_000_000.0);
    let max_lev = market_a.max_leverage.min(market_b.max_leverage).min(20);
    let clean_lev = leverage.clamp(1, max_lev.max(1));
    let total_notional = clean_margin * clean_lev as f64;

    let beta = match weighting {
        WeightingMode::Beta => {
            if ols_beta > 0.0 {
                ols_beta.clamp(0.35, 2.25)
            } else {
                1.0
            }
        }
        WeightingMode::Equal => 1.0,
    };
    let notional_a = total_notional * (1.0 / (1.0 + beta));
    let notional_b = total_notional * (beta / (1.0 + beta));

    let top_px_a = asks_a.first().map(|l| l.price).unwrap_or(0.0);
    let top_px_b = bids_b.first().map(|l| l.price).unwrap_or(0.0);
    if !top_px_a.is_finite() || !top_px_b.is_finite() || top_px_a <= 0.0 || top_px_b <= 0.0 {
        return empty_pair_plan("L2 orderbook is empty.", 0.0);
    }

    let scale_a = 10_f64.powi(market_a.base_lots_decimals.min(9) as i32);
    let scale_b = 10_f64.powi(market_b.base_lots_decimals.min(9) as i32);
    let base_lots_a = ((notional_a / top_px_a) * scale_a).round().max(1.0) as u64;
    let base_lots_b = ((notional_b / top_px_b) * scale_b).round().max(1.0) as u64;
    let units_a = base_lots_a as f64 / scale_a;
    let units_b = base_lots_b as f64 / scale_b;

    let vwap_a = walk_orderbook_vwap(&[], asks_a, Side::Buy, units_a);
    let vwap_b = walk_orderbook_vwap(bids_b, &[], Side::Sell, units_b);
    let combined_impact = vwap_a.impact_bps + vwap_b.impact_bps;
    let min_cov = vwap_a.coverage_pct.min(vwap_b.coverage_pct);

    let is_fok = style == ExecutionStyle::Fok;
    if is_fok && (min_cov < 99.9 || combined_impact > max_impact_bps.max(5.0)) {
        return empty_pair_plan("Liquidity / VWAP exceeds FOK impact limit.", combined_impact);
    }

    let entry_px_a = snap_usd_to_tick(if is_fok { vwap_a.vwap_px } else { top_px_a }, market_a.usd_tick_size);
    let entry_px_b = snap_usd_to_tick(if is_fok { vwap_b.vwap_px } else { top_px_b }, market_b.usd_tick_size);
    let fok_lim_a = snap_usd_to_tick(vwap_a.worst_px.max(entry_px_a) * 1.0008, market_a.usd_tick_size);
    let fok_lim_b = snap_usd_to_tick(
        (vwap_b.worst_px.min(entry_px_b) * 0.9992).max(market_b.usd_tick_size),
        market_b.usd_tick_size,
    );

    let exact_notional_a = units_a * entry_px_a;
    let exact_notional_b = units_b * entry_px_b;
    let exact_vol = exact_notional_a + exact_notional_b;

    let min_im_usd = (exact_notional_a / market_a.max_leverage.max(1) as f64)
        + (exact_notional_b / market_b.max_leverage.max(1) as f64);
    let req_margin_with_buffer = min_im_usd * 1.15;
    let margin_ok = req_margin_with_buffer <= clean_margin;

    let fee_in_bps = if is_fok {
        (market_a.taker_fee_bps + market_b.taker_fee_bps) * 0.5
    } else {
        (market_a.maker_fee_bps + market_b.maker_fee_bps) * 0.5
    };
    let fee_out_bps = (market_a.taker_fee_bps + market_b.taker_fee_bps) * 0.5;
    let round_trip_fee_bps = (fee_in_bps + fee_out_bps).max(0.0);
    let total_fee_usd = exact_vol * (round_trip_fee_bps / 10_000.0);
    let slippage_cost_usd = if is_fok {
        exact_vol * (combined_impact / 10_000.0) * 0.5
    } else {
        0.0
    };

    // Statistical Spread Reversion Sizing (NO arbitrary daily dollar target, NO .max(target) floor!)
    let (exp_rev_bps, stop_div_bps, time_stop_h, signal_ok, gate_reason) = if let Some(st) = analytics {
        // Directional check: Long A / Short B requires z_score <= -1.5 (A cheap vs B)
        let dir_aligned = st.z_score <= -1.5;
        let rev_bps = if dir_aligned && st.is_mean_reverting {
            st.expected_reversion_bps
        } else {
            ((st.z_score.abs() - 0.25).max(0.15) * st.std_eps.max(0.004)) * 10_000.0
        };
        let sl_bps = st.stop_divergence_bps.clamp(60.0, 1_200.0);
        let t_stop = (2.0 * st.half_life_hours).clamp(2.0, 48.0);

        if !st.is_mean_reverting {
            (rev_bps, sl_bps, t_stop, false, Some(format!("Trending regime (H={:.2} >= 0.50). Wait for mean reversion.", st.hurst)))
        } else if st.z_score.abs() < 1.5 {
            (rev_bps, sl_bps, t_stop, false, Some(format!("Spread in equilibrium (Z={:+.2}σ, requires |Z| >= 1.5σ).", st.z_score)))
        } else if !dir_aligned {
            (rev_bps, sl_bps, t_stop, false, Some(format!("Direction inverted against statistical signal (Z={:+.2}σ).", st.z_score)))
        } else {
            (rev_bps, sl_bps, t_stop, true, None)
        }
    } else {
        (0.0, 240.0, 24.0, false, Some("Pair analytics unavailable (syncing cointegration data).".to_string()))
    };

    // Each leg captures ~half of total log-spread convergence
    let leg_tp_move = ((exp_rev_bps / 10_000.0) * 0.5).clamp(0.0015, 0.12);
    // Catastrophic on-chain margin stop per leg anchored to regime break (|Z| >= 3.2σ) + directional shock buffer
    let eff_lev = (exact_vol / clean_margin).max(clean_lev as f64);
    let leg_sl_move = ((stop_div_bps / 10_000.0) * 0.65).clamp(0.012, (0.80 / eff_lev).max(0.02));

    let tp_px_a = snap_usd_to_tick(entry_px_a * (1.0 + leg_tp_move), market_a.usd_tick_size);
    let tp_px_b = snap_usd_to_tick((entry_px_b * (1.0 - leg_tp_move)).max(market_b.usd_tick_size), market_b.usd_tick_size);
    let sl_px_a = snap_usd_to_tick((entry_px_a * (1.0 - leg_sl_move)).max(market_a.usd_tick_size), market_a.usd_tick_size);
    let sl_px_b = snap_usd_to_tick(entry_px_b * (1.0 + leg_sl_move), market_b.usd_tick_size);

    let gross_tp_usd = units_a * (tp_px_a - entry_px_a) + units_b * (entry_px_b - tp_px_b);
    let net_tp_pnl_usd = gross_tp_usd - total_fee_usd - slippage_cost_usd;

    let spread_stop_loss_usd = (exact_vol * 0.5) * (stop_div_bps / 10_000.0) + total_fee_usd + slippage_cost_usd;
    let net_sl_pnl_usd = -spread_stop_loss_usd;

    let total_cost_bps = (round_trip_fee_bps * 2.0) + if is_fok { combined_impact } else { 0.0 };
    let net_edge_bps = exp_rev_bps - total_cost_bps;

    let cost_ok = net_tp_pnl_usd > 0.0 && net_edge_bps > 0.0;
    let tradeable_signal = margin_ok && signal_ok && cost_ok;
    let final_gate_reason = if !margin_ok {
        Some(format!(
            "Min 1-lot pair margin is ${:.2} USDC (allocated ${:.2}) — increase allocation %.",
            req_margin_with_buffer, clean_margin
        ))
    } else if !signal_ok {
        gate_reason
    } else if !cost_ok {
        Some(format!(
            "Insufficient net edge ({:.1} bps) after fees + VWAP impact.",
            net_edge_bps
        ))
    } else {
        None
    };

    let valid = if !margin_ok {
        false
    } else if allow_override {
        true
    } else {
        tradeable_signal
    };
    let rr_ratio = if spread_stop_loss_usd > 1e-6 && net_tp_pnl_usd > 0.0 {
        net_tp_pnl_usd / spread_stop_loss_usd
    } else {
        0.0
    };

    PairPlanResult {
        valid,
        tradeable_signal,
        signal_gate_reason: final_gate_reason.clone(),
        error: if valid { None } else { final_gate_reason },
        leg_a: Some(PairLegPlan {
            symbol: market_a.symbol.clone(),
            entry_px: entry_px_a,
            tp_px: tp_px_a,
            sl_px: sl_px_a,
            fok_limit_ticks: usd_to_ticks(fok_lim_a, market_a.usd_tick_size),
            entry_ticks: usd_to_ticks(entry_px_a, market_a.usd_tick_size),
            tp_ticks: usd_to_ticks(tp_px_a, market_a.usd_tick_size),
            sl_ticks: usd_to_ticks(sl_px_a, market_a.usd_tick_size),
            base_lots: base_lots_a,
            units: units_a,
            notional_usd: exact_notional_a,
        }),
        leg_b: Some(PairLegPlan {
            symbol: market_b.symbol.clone(),
            entry_px: entry_px_b,
            tp_px: tp_px_b,
            sl_px: sl_px_b,
            fok_limit_ticks: usd_to_ticks(fok_lim_b, market_b.usd_tick_size),
            entry_ticks: usd_to_ticks(entry_px_b, market_b.usd_tick_size),
            tp_ticks: usd_to_ticks(tp_px_b, market_b.usd_tick_size),
            sl_ticks: usd_to_ticks(sl_px_b, market_b.usd_tick_size),
            base_lots: base_lots_b,
            units: units_b,
            notional_usd: exact_notional_b,
        }),
        vwap_impact_bps: combined_impact,
        expected_reversion_bps: exp_rev_bps,
        stop_divergence_bps: stop_div_bps,
        net_edge_bps,
        net_tp_pnl_usd,
        net_sl_pnl_usd,
        rr_ratio,
        time_stop_hours: time_stop_h,
        total_fee_usd,
        required_spread_reversion_pct: exp_rev_bps / 100.0,
    }
}

#[allow(clippy::too_many_arguments)]
pub fn compute_option_plan(
    market: &MarketSpec,
    direction: OptionDirection,
    collateral_usdc: f64,
    leverage: u32,
    tp_pct: f64,
    entry_price_usd: f64,
    bids: &[L2Level],
    asks: &[L2Level],
    max_vwap_impact_bps: f64,
    funding_apr_pct: f64,
) -> OptionPlanResult {
    if !entry_price_usd.is_finite()
        || entry_price_usd <= 0.0
        || !collateral_usdc.is_finite()
        || !tp_pct.is_finite()
        || tp_pct <= 0.0
    {
        return OptionPlanResult {
            valid: false,
            error: Some("Precio de entrada, colateral y TP% deben ser finitos y > 0.".to_string()),
            collateral_usdc: 0.0,
            notional_usdc: 0.0,
            base_lots: 0,
            entry_price_usd: 0.0,
            sl_price_usd: 0.0,
            est_liq_price_usd: 0.0,
            tp_price_usd: 0.0,
            pnl_at_tp_usdc: 0.0,
            funding_drag_7d_usdc: 0.0,
            max_loss_usdc: 0.0,
            fee_est_usdc: 0.0,
            rr_ratio: 0.0,
            vwap_impact_bps: 0.0,
            vwap_coverage_pct: 0.0,
            liquidity_ok: false,
            entry_ticks: 0,
            sl_ticks: 0,
            tp_ticks: 0,
            fok_limit_ticks: 0,
        };
    }

    let lev = leverage.clamp(1, 3);
    let col = collateral_usdc.max(10.0);
    let notional = col * lev as f64;
    let size_base = notional / entry_price_usd;
    let safe_max_impact = if max_vwap_impact_bps.is_finite() && max_vwap_impact_bps >= 0.0 {
        max_vwap_impact_bps
    } else {
        45.0
    };

    let scale = 10_f64.powi(market.base_lots_decimals.min(9) as i32);
    let base_lots = (size_base * scale).round().max(1.0) as u64;

    let side = match direction {
        OptionDirection::Call => Side::Buy,
        OptionDirection::Put => Side::Sell,
    };
    let vwap = walk_orderbook_vwap(bids, asks, side, size_base);

    let round_trip_fee = notional * ((market.taker_fee_bps.max(0.0) * 2.0) / 10_000.0);
    let is_call = direction == OptionDirection::Call;

    // Knock-Out Stop triggers strictly BEFORE Phoenix maintenance liquidation (6% safety buffer).
    let ko_dist = ((1.0 / lev as f64) - 0.06).max(0.05);
    let maint_liq_dist = ((1.0 / lev as f64) - 0.015).max(0.02);
    let sl_px = if is_call {
        snap_usd_to_tick((entry_price_usd * (1.0 - ko_dist)).max(market.usd_tick_size), market.usd_tick_size)
    } else {
        snap_usd_to_tick(entry_price_usd * (1.0 + ko_dist), market.usd_tick_size)
    };
    let est_liq_px = if is_call {
        (entry_price_usd * (1.0 - maint_liq_dist)).max(0.0)
    } else {
        entry_price_usd * (1.0 + maint_liq_dist)
    };
    let tp_px = if is_call {
        snap_usd_to_tick(entry_price_usd * (1.0 + tp_pct), market.usd_tick_size)
    } else {
        snap_usd_to_tick((entry_price_usd * (1.0 - tp_pct)).max(market.usd_tick_size), market.usd_tick_size)
    };

    let f_apr = if funding_apr_pct.is_finite() { funding_apr_pct } else { 0.0 };
    let adverse_funding_apr = if is_call { f_apr.max(0.0) } else { (-f_apr).max(0.0) };
    let funding_drag_7d = notional * (adverse_funding_apr / 100.0) * (7.0 / 365.0);

    let net_pnl = (notional * tp_pct - round_trip_fee - funding_drag_7d).max(0.0);
    let max_loss = (notional * ko_dist + round_trip_fee).min(col);
    let liquidity_ok = vwap.coverage_pct >= 99.9 && vwap.impact_bps <= safe_max_impact;

    OptionPlanResult {
        valid: true,
        error: None,
        collateral_usdc: col,
        notional_usdc: notional,
        base_lots,
        entry_price_usd,
        sl_price_usd: sl_px,
        est_liq_price_usd: est_liq_px,
        tp_price_usd: tp_px,
        pnl_at_tp_usdc: net_pnl,
        funding_drag_7d_usdc: funding_drag_7d,
        max_loss_usdc: max_loss,
        fee_est_usdc: round_trip_fee,
        rr_ratio: if max_loss > 0.0 { net_pnl / max_loss } else { 0.0 },
        vwap_impact_bps: vwap.impact_bps,
        vwap_coverage_pct: vwap.coverage_pct,
        liquidity_ok,
        entry_ticks: usd_to_ticks(entry_price_usd, market.usd_tick_size),
        sl_ticks: usd_to_ticks(sl_px, market.usd_tick_size),
        tp_ticks: usd_to_ticks(tp_px, market.usd_tick_size),
        fok_limit_ticks: usd_to_ticks(
            if is_call { entry_price_usd * 1.005 } else { entry_price_usd * 0.995 },
            market.usd_tick_size,
        ),
    }
}

fn empty_target_perp_plan(
    symbol: &str,
    side: Side,
    reason: &str,
    impact_bps: f64,
    coverage_pct: f64,
) -> TargetPerpOrderPlan {
    TargetPerpOrderPlan {
        valid: false,
        risk_gate_passed: false,
        gate_reason: Some(reason.to_string()),
        error: Some(reason.to_string()),
        symbol: symbol.to_string(),
        side,
        entry_px: 0.0,
        entry_ticks: 0,
        fok_limit_ticks: 0,
        sl_px: 0.0,
        sl_ticks: 0,
        est_liq_px: 0.0,
        total_base_lots: 0,
        total_units: 0.0,
        notional_usd: 0.0,
        margin_required_usd: 0.0,
        effective_leverage: 0.0,
        tp_levels: Vec::new(),
        est_fees_usd: 0.0,
        vwap_impact_bps: impact_bps,
        vwap_coverage_pct: coverage_pct,
        net_target_pnl_usd: 0.0,
        max_risk_usd: 0.0,
        rr_ratio: 0.0,
        daily_progress_after_tp_pct: 0.0,
    }
}

#[allow(clippy::too_many_arguments)]
pub fn compute_target_perp_order_plan(
    market: &MarketSpec,
    side: Side,
    bids: &[L2Level],
    asks: &[L2Level],
    style: ExecutionStyle,
    account_equity_usd: f64,
    daily_target_usd: f64,
    daily_realized_pnl_usd: f64,
    max_daily_loss_usd: f64,
    trade_target_usd: f64,
    trade_risk_usd: f64,
    leverage_cap: u32,
    tp_weights: [u32; 3],
    flight_fee_bps: f64,
    max_impact_bps: f64,
    lock_on_daily_goal: bool,
    limit_price_override: Option<f64>,
) -> TargetPerpOrderPlan {
    if !account_equity_usd.is_finite()
        || !daily_target_usd.is_finite()
        || !daily_realized_pnl_usd.is_finite()
        || !max_daily_loss_usd.is_finite()
        || !trade_target_usd.is_finite()
        || !trade_risk_usd.is_finite()
        || !flight_fee_bps.is_finite()
        || !max_impact_bps.is_finite()
        || account_equity_usd <= 0.0
        || trade_target_usd <= 0.0
        || trade_risk_usd <= 0.0
    {
        return empty_target_perp_plan(
            &market.symbol,
            side,
            "Equity, target, and risk parameters must be finite and > 0.",
            0.0,
            0.0,
        );
    }

    if max_daily_loss_usd > 0.0 && daily_realized_pnl_usd <= -max_daily_loss_usd {
        return empty_target_perp_plan(
            &market.symbol,
            side,
            "Daily Drawdown Lock active: daily loss limit reached.",
            0.0,
            0.0,
        );
    }

    if lock_on_daily_goal && daily_target_usd > 0.0 && daily_realized_pnl_usd >= daily_target_usd {
        return empty_target_perp_plan(
            &market.symbol,
            side,
            "Daily goal reached: capital protection active.",
            0.0,
            0.0,
        );
    }

    let eff_risk = if max_daily_loss_usd > 0.0 {
        let remaining_budget = (max_daily_loss_usd + daily_realized_pnl_usd).max(0.0);
        trade_risk_usd.min(remaining_budget)
    } else {
        trade_risk_usd
    };
    if eff_risk <= 0.001 {
        return empty_target_perp_plan(
            &market.symbol,
            side,
            "Daily risk budget exhausted (< $0.001).",
            0.0,
            0.0,
        );
    }

    let is_buy = side == Side::Buy;
    let is_fok = style == ExecutionStyle::Fok;
    let valid_override = limit_price_override.filter(|px| px.is_finite() && *px > 0.0);
    let ref_px = if !is_fok {
        if let Some(ov) = valid_override {
            ov
        } else if is_buy {
            bids.first().or_else(|| asks.first()).map(|l| l.price).unwrap_or(0.0)
        } else {
            asks.first().or_else(|| bids.first()).map(|l| l.price).unwrap_or(0.0)
        }
    } else if is_buy {
        asks.first().map(|l| l.price).unwrap_or(0.0)
    } else {
        bids.first().map(|l| l.price).unwrap_or(0.0)
    };

    if !ref_px.is_finite() || ref_px <= 0.0 {
        return empty_target_perp_plan(&market.symbol, side, "Phoenix L2 orderbook is empty.", 0.0, 0.0);
    }

    let lev_cap = leverage_cap.clamp(1, market.max_leverage.max(1));
    let max_notional = account_equity_usd * lev_cap as f64;
    // Anchor SL strictly inside maintenance margin envelope: sl_dist_pct <= (1/lev - 0.05)
    let max_safe_sl_dist = ((1.0 / lev_cap as f64) - 0.05).max(0.008);
    // Desired SL distance scales with risk/equity so sizing fits cleanly within leverage cap
    let desired_sl_dist = (eff_risk / max_notional).max(0.005).min(max_safe_sl_dist);
    let notional_target = (eff_risk / desired_sl_dist).min(max_notional);

    let scale = 10_f64.powi(market.base_lots_decimals.min(9) as i32);
    let raw_units = notional_target / ref_px;
    let total_base_lots = (raw_units * scale).floor().max(1.0) as u64;
    let total_units = total_base_lots as f64 / scale;

    let vwap = walk_orderbook_vwap(bids, asks, side, total_units);
    let safe_max_impact = max_impact_bps.max(5.0);
    if is_fok && (vwap.coverage_pct < 99.9 || vwap.impact_bps > safe_max_impact) {
        return empty_target_perp_plan(
            &market.symbol,
            side,
            "Insufficient L2 liquidity / VWAP impact exceeds FOK limit.",
            vwap.impact_bps,
            vwap.coverage_pct,
        );
    }

    let entry_px = snap_usd_to_tick(
        if is_fok { vwap.vwap_px } else { ref_px },
        market.usd_tick_size,
    );
    if entry_px <= 0.0 {
        return empty_target_perp_plan(&market.symbol, side, "Invalid entry price.", 0.0, 0.0);
    }

    let notional_usd = total_units * entry_px;
    let eff_lev = (notional_usd / account_equity_usd).max(0.01);
    let margin_required_usd = notional_usd / lev_cap as f64;

    let entry_fee_bps = if is_fok {
        market.taker_fee_bps.max(0.0)
    } else {
        market.maker_fee_bps.max(0.0)
    };
    let exit_fee_bps = market.maker_fee_bps.max(0.0);
    let safe_flight = if is_fok { flight_fee_bps.max(0.0) } else { 0.0 };
    let total_fee_bps = entry_fee_bps + exit_fee_bps + safe_flight;
    let est_fees_usd = notional_usd * (total_fee_bps / 10_000.0);

    // Ensure SL triggers strictly before maintenance liquidation
    let maint_liq_dist = (0.95 / eff_lev.max(1.0)).min(0.95);
    let actual_sl_dist = (eff_risk / notional_usd)
        .max(0.0025)
        .min((maint_liq_dist - 0.03).max(0.004));

    let sl_px = if is_buy {
        snap_usd_to_tick((entry_px * (1.0 - actual_sl_dist)).max(market.usd_tick_size), market.usd_tick_size)
    } else {
        snap_usd_to_tick(entry_px * (1.0 + actual_sl_dist), market.usd_tick_size)
    };
    let est_liq_px = if is_buy {
        (entry_px * (1.0 - maint_liq_dist)).max(0.0)
    } else {
        entry_px * (1.0 + maint_liq_dist)
    };
    let actual_risk_usd = (entry_px - sl_px).abs() * total_units + est_fees_usd;

    // Target price move needed so net profit after fees reaches trade_target_usd
    let gross_needed = trade_target_usd + est_fees_usd;
    let base_tp_dist = (gross_needed / notional_usd).clamp(0.001, 0.50);

    let sum_w: u32 = tp_weights.iter().sum();
    let norm_weights: [u32; 3] = if sum_w == 0 { [100, 0, 0] } else { tp_weights };
    let active_indices: Vec<usize> = (0..3).filter(|&i| norm_weights[i] > 0).collect();

    let mut tp_levels = Vec::with_capacity(active_indices.len());
    let mut lots_assigned: u64 = 0;
    let mults = if active_indices.len() == 1 {
        [1.0, 1.0, 1.0]
    } else if active_indices.len() == 2 {
        [0.65, 1.35, 1.35]
    } else {
        [0.55, 1.00, 1.55]
    };

    // Normalize multipliers by weights so weighted avg distance == base_tp_dist
    let w_sum_f = active_indices.iter().map(|&i| norm_weights[i] as f64).sum::<f64>().max(1.0);
    let weighted_mult = active_indices
        .iter()
        .enumerate()
        .map(|(k, &idx)| (norm_weights[idx] as f64 / w_sum_f) * mults[k])
        .sum::<f64>()
        .max(0.1);

    for (k, &idx) in active_indices.iter().enumerate() {
        let w = norm_weights[idx];
        let is_last = k + 1 == active_indices.len();
        let lots = if is_last {
            total_base_lots.saturating_sub(lots_assigned)
        } else {
            let alloc = ((total_base_lots as f64) * (w as f64 / w_sum_f)).floor() as u64;
            alloc.min(total_base_lots.saturating_sub(lots_assigned))
        };
        lots_assigned += lots;
        let units = lots as f64 / scale;
        let step_dist = base_tp_dist * (mults[k] / weighted_mult);
        let tp_px = if is_buy {
            snap_usd_to_tick(entry_px * (1.0 + step_dist), market.usd_tick_size)
        } else {
            snap_usd_to_tick((entry_px * (1.0 - step_dist)).max(market.usd_tick_size), market.usd_tick_size)
        };
        let gross = if is_buy {
            (tp_px - entry_px) * units
        } else {
            (entry_px - tp_px) * units
        };
        tp_levels.push(TargetTpLevel {
            label: format!("TP{}", k + 1),
            weight_pct: ((w as f64 / w_sum_f) * 100.0).round() as u32,
            price_usd: tp_px,
            price_ticks: usd_to_ticks(tp_px, market.usd_tick_size),
            base_lots: lots,
            units,
            gross_pnl_usd: gross,
        });
    }

    let total_gross_tp: f64 = tp_levels.iter().map(|t| t.gross_pnl_usd).sum();
    let net_target_pnl_usd = total_gross_tp - est_fees_usd;
    let rr_ratio = if actual_risk_usd > 1e-6 && net_target_pnl_usd > 0.0 {
        net_target_pnl_usd / actual_risk_usd
    } else {
        0.0
    };
    let daily_progress_after_tp_pct = if daily_target_usd > 0.0 {
        (((daily_realized_pnl_usd + net_target_pnl_usd) / daily_target_usd) * 100.0).clamp(-200.0, 300.0)
    } else {
        0.0
    };

    let fok_lim_px = if is_buy {
        snap_usd_to_tick(vwap.worst_px.max(entry_px) * 1.001, market.usd_tick_size)
    } else {
        snap_usd_to_tick((vwap.worst_px.min(entry_px) * 0.999).max(market.usd_tick_size), market.usd_tick_size)
    };

    TargetPerpOrderPlan {
        valid: net_target_pnl_usd > 0.0,
        risk_gate_passed: true,
        gate_reason: if net_target_pnl_usd > 0.0 {
            None
        } else {
            Some("Net target does not exceed estimated fees.".to_string())
        },
        error: if net_target_pnl_usd > 0.0 {
            None
        } else {
            Some("Net target does not exceed estimated fees.".to_string())
        },
        symbol: market.symbol.clone(),
        side,
        entry_px,
        entry_ticks: usd_to_ticks(entry_px, market.usd_tick_size),
        fok_limit_ticks: usd_to_ticks(fok_lim_px, market.usd_tick_size),
        sl_px,
        sl_ticks: usd_to_ticks(sl_px, market.usd_tick_size),
        est_liq_px,
        total_base_lots,
        total_units,
        notional_usd,
        margin_required_usd,
        effective_leverage: eff_lev,
        tp_levels,
        est_fees_usd,
        vwap_impact_bps: vwap.impact_bps,
        vwap_coverage_pct: vwap.coverage_pct,
        net_target_pnl_usd,
        max_risk_usd: actual_risk_usd,
        rr_ratio,
        daily_progress_after_tp_pct,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_compounding_20_sessions() {
        let sched = compute_compounding_schedule(1000.0, 10.0, 20);
        assert_eq!(sched.rows.len(), 20);
        assert!((sched.final_equity_usd - 1100.0).abs() < 1e-6);
    }

    #[test]
    fn test_option_plan_call_3x() {
        let btc = MarketSpec {
            symbol: "BTC".to_string(),
            usd_tick_size: 0.1,
            base_lots_decimals: 4,
            taker_fee_bps: 3.5,
            maker_fee_bps: 0.5,
            max_leverage: 50,
        };
        let asks = vec![L2Level { price: 60000.0, qty: 2.0 }];
        let plan = compute_option_plan(&btc, OptionDirection::Call, 100.0, 3, 0.07, 60000.0, &[], &asks, 45.0, 12.0);
        assert!(plan.liquidity_ok);
        // SL triggers strictly BEFORE maintenance liquidation price
        assert!(plan.sl_price_usd > plan.est_liq_price_usd);
        assert_eq!(plan.sl_ticks, 436_000);
        assert_eq!(plan.tp_ticks, 642_000);
        assert!(plan.funding_drag_7d_usdc > 0.0);
    }
}
