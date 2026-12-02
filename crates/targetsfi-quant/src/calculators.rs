use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PerpRiskResult {
    pub valid: bool,
    pub error: Option<String>,
    pub risk_usd: f64,
    pub position_size_units: f64,
    pub notional_usd: f64,
    pub margin_required_usd: f64,
    pub est_liq_price_usd: f64,
    pub reward_usd: f64,
    pub rr_ratio: f64,
    pub roe_tp_pct: f64,
    pub fees_est_usd: f64,
}

#[inline]
fn finite_nonneg(x: f64) -> f64 {
    if x.is_finite() && x > 0.0 { x } else { 0.0 }
}

pub fn compute_perp_risk(
    account_usd: f64,
    risk_pct: f64,
    entry_px: f64,
    stop_px: f64,
    take_profit_px: f64,
    leverage: f64,
    fee_bps: f64,
) -> PerpRiskResult {
    let inputs_ok = account_usd.is_finite()
        && risk_pct.is_finite()
        && entry_px.is_finite()
        && stop_px.is_finite()
        && take_profit_px.is_finite()
        && leverage.is_finite()
        && fee_bps.is_finite();
    let stop_dist = (entry_px - stop_px).abs();
    if !inputs_ok || account_usd <= 0.0 || entry_px <= 0.0 || stop_dist <= 1e-12 {
        return PerpRiskResult {
            valid: false,
            error: Some("Account, entry price and stop distance must be finite and > 0".into()),
            risk_usd: 0.0,
            position_size_units: 0.0,
            notional_usd: 0.0,
            margin_required_usd: 0.0,
            est_liq_price_usd: 0.0,
            reward_usd: 0.0,
            rr_ratio: 0.0,
            roe_tp_pct: 0.0,
            fees_est_usd: 0.0,
        };
    }

    let lev = leverage.clamp(1.0, 200.0);
    let risk_usd = account_usd * (risk_pct.clamp(0.0, 100.0) / 100.0);
    let units = risk_usd / stop_dist;
    let notional = units * entry_px;
    let margin = notional / lev;
    let is_long = stop_px < entry_px;

    let maint_factor = 0.9 / lev;
    let liq_px = if is_long {
        (entry_px * (1.0 - maint_factor)).max(0.0)
    } else {
        entry_px * (1.0 + maint_factor)
    };

    let tp_dist = if is_long {
        (take_profit_px - entry_px).max(0.0)
    } else {
        (entry_px - take_profit_px).max(0.0)
    };
    let reward_usd = units * tp_dist;
    let rr_ratio = if risk_usd > 0.0 {
        reward_usd / risk_usd
    } else {
        0.0
    };
    let roe_tp_pct = if margin > 0.0 {
        (reward_usd / margin) * 100.0
    } else {
        0.0
    };
    let fees_est_usd = notional * (fee_bps.max(0.0) / 10_000.0) * 2.0;

    PerpRiskResult {
        valid: true,
        error: None,
        risk_usd,
        position_size_units: units,
        notional_usd: notional,
        margin_required_usd: margin,
        est_liq_price_usd: liq_px,
        reward_usd,
        rr_ratio,
        roe_tp_pct,
        fees_est_usd,
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ForexLotResult {
    pub risk_usd: f64,
    pub standard_lots: f64,
    pub mini_lots: f64,
    pub micro_lots: f64,
    pub units: f64,
}

pub fn compute_forex_lotaje(
    account_usd: f64,
    risk_pct: f64,
    stop_pips: f64,
    pip_value_per_std_lot: f64,
) -> ForexLotResult {
    let risk_usd = finite_nonneg(account_usd) * (finite_nonneg(risk_pct).min(100.0) / 100.0);
    let denom = finite_nonneg(stop_pips) * finite_nonneg(pip_value_per_std_lot);
    let std_lots = if denom > 0.0 { risk_usd / denom } else { 0.0 };
    ForexLotResult {
        risk_usd,
        standard_lots: std_lots,
        mini_lots: std_lots * 10.0,
        micro_lots: std_lots * 100.0,
        units: std_lots * 100_000.0,
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CmeFuturesResult {
    pub risk_usd: f64,
    pub contracts: u32,
    pub actual_risk_usd: f64,
    pub total_margin_usd: f64,
}

pub fn compute_cme_futures(
    account_usd: f64,
    risk_pct: f64,
    stop_ticks: f64,
    tick_value_usd: f64,
    margin_per_contract_usd: f64,
) -> CmeFuturesResult {
    let risk_usd = finite_nonneg(account_usd) * (finite_nonneg(risk_pct).min(100.0) / 100.0);
    let risk_per_contract = finite_nonneg(stop_ticks) * finite_nonneg(tick_value_usd);
    let contracts = if risk_per_contract > 0.0 {
        (risk_usd / risk_per_contract).floor().clamp(0.0, u32::MAX as f64) as u32
    } else {
        0
    };
    CmeFuturesResult {
        risk_usd,
        contracts,
        actual_risk_usd: contracts as f64 * risk_per_contract,
        total_margin_usd: contracts as f64 * finite_nonneg(margin_per_contract_usd),
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EvKellyResult {
    pub ev_per_trade_r: f64,
    pub kelly_pct: f64,
    pub half_kelly_pct: f64,
    pub expected_total_r: f64,
}

pub fn compute_ev_and_kelly(
    win_rate_pct: f64,
    avg_win_r: f64,
    avg_loss_r: f64,
    trades_count: u32,
) -> EvKellyResult {
    let p = if win_rate_pct.is_finite() {
        (win_rate_pct / 100.0).clamp(0.0, 1.0)
    } else {
        0.0
    };
    let q = 1.0 - p;
    let w = finite_nonneg(avg_win_r);
    let l = finite_nonneg(avg_loss_r).max(1e-9);
    let ev = (p * w) - (q * l);
    let b = w / l;
    let kelly = if b > 0.0 {
        (((b * p) - q) / b).max(0.0) * 100.0
    } else {
        0.0
    };

    EvKellyResult {
        ev_per_trade_r: ev,
        kelly_pct: kelly,
        half_kelly_pct: kelly * 0.5,
        expected_total_r: ev * trades_count as f64,
    }
}

pub fn compute_loss_streak_probability(
    win_rate_pct: f64,
    sample_trades: u32,
    streak_len: u32,
) -> f64 {
    let wr = if win_rate_pct.is_finite() {
        (win_rate_pct / 100.0).clamp(0.0, 1.0)
    } else {
        0.0
    };
    let loss_p = 1.0 - wr;
    if streak_len == 0 || sample_trades < streak_len {
        return 0.0;
    }
    let streak_prob = loss_p.powi(streak_len.min(i32::MAX as u32) as i32);
    let windows = (sample_trades - streak_len + 1) as f64;
    (1.0 - (1.0 - streak_prob).powf(windows)).clamp(0.0, 1.0) * 100.0
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompoundPeriodRow {
    pub period: u32,
    pub start_balance: f64,
    pub interest_earned: f64,
    pub contribution: f64,
    pub end_balance: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompoundInterestResult {
    pub final_balance: f64,
    pub total_contributed: f64,
    pub total_interest: f64,
    pub effective_gain_pct: f64,
    pub rows: Vec<CompoundPeriodRow>,
}

pub fn compute_compound_interest(
    principal: f64,
    rate_pct_per_period: f64,
    periods: u32,
    contribution_per_period: f64,
) -> CompoundInterestResult {
    let p0 = finite_nonneg(principal);
    let r = if rate_pct_per_period.is_finite() {
        (rate_pct_per_period / 100.0).clamp(-0.99, 10.0)
    } else {
        0.0
    };
    let n = periods.clamp(1, 600);
    let contrib = finite_nonneg(contribution_per_period);

    let mut bal = p0;
    let mut total_contrib = p0;
    let mut total_interest = 0.0;
    let mut rows = Vec::with_capacity(n as usize);

    for period in 1..=n {
        let start = bal;
        let interest = start * r;
        let end = start + interest + contrib;
        total_interest += interest;
        total_contrib += contrib;
        bal = end;
        rows.push(CompoundPeriodRow {
            period,
            start_balance: start,
            interest_earned: interest,
            contribution: contrib,
            end_balance: end,
        });
    }

    let gain_pct = if total_contrib > 0.0 {
        (total_interest / total_contrib) * 100.0
    } else {
        0.0
    };

    CompoundInterestResult {
        final_balance: bal,
        total_contributed: total_contrib,
        total_interest,
        effective_gain_pct: gain_pct,
        rows,
    }
}
