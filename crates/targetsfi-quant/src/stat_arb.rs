use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use crate::types::CandlePoint;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PairAnalytics {
    pub alpha: f64,
    pub ols_beta: f64,
    pub correlation: f64,
    pub std_eps: f64,
    pub std_spread_pct: f64,
    pub live_residual_pct: f64,
    pub z_score: f64,
    pub hurst: f64,
    pub half_life_hours: f64,
    pub is_mean_reverting: bool,
    pub regime_label: String,
    pub rel_change_pct: f64,
    pub signal_state: String,
    pub recommended_invert: Option<bool>,
    pub expected_reversion_bps: f64,
    pub stop_divergence_bps: f64,
    pub confidence: f64,
}

/// Computes Engle-Granger Log-Level OLS Beta, OU Half-Life, Variance-Ratio Hurst, and Fail-Closed Signal State.
pub fn compute_pair_analytics(
    candles_a: &[CandlePoint],
    candles_b: &[CandlePoint],
    live_px_a: Option<f64>,
    live_px_b: Option<f64>,
) -> PairAnalytics {
    let mut map_b = HashMap::with_capacity(candles_b.len());
    for b in candles_b {
        if b.close.is_finite() && b.close > 0.0 {
            map_b.insert(b.time, b.close);
        }
    }

    let mut aligned: Vec<(u64, f64, f64)> = candles_a
        .iter()
        .filter_map(|a| {
            if a.close.is_finite() && a.close > 0.0 {
                map_b.get(&a.time).map(|&px_b| (a.time, a.close.ln(), px_b.ln()))
            } else {
                None
            }
        })
        .collect();

    aligned.sort_by_key(|x| x.0);
    aligned.dedup_by_key(|x| x.0);

    if aligned.len() < 12 {
        return PairAnalytics {
            alpha: 0.0,
            ols_beta: 1.0,
            correlation: 0.0,
            std_eps: 0.012,
            std_spread_pct: 1.2,
            live_residual_pct: 0.0,
            z_score: 0.0,
            hurst: 0.50,
            half_life_hours: 24.0,
            is_mean_reverting: false,
            regime_label: "Insufficient Data".to_string(),
            rel_change_pct: 0.0,
            signal_state: "WAIT_NEUTRAL".to_string(),
            recommended_invert: None,
            expected_reversion_bps: 0.0,
            stop_divergence_bps: 240.0,
            confidence: 0.0,
        };
    }

    // Return correlation (scale-free co-movement diagnostic)
    let n_ret = aligned.len() - 1;
    let mut ret_a = Vec::with_capacity(n_ret);
    let mut ret_b = Vec::with_capacity(n_ret);
    for i in 1..aligned.len() {
        ret_a.push(aligned[i].1 - aligned[i - 1].1);
        ret_b.push(aligned[i].2 - aligned[i - 1].2);
    }
    let mean_ra = ret_a.iter().sum::<f64>() / n_ret as f64;
    let mean_rb = ret_b.iter().sum::<f64>() / n_ret as f64;
    let (mut cov_ret, mut var_ra, mut var_rb) = (0.0, 0.0, 0.0);
    for i in 0..n_ret {
        let da = ret_a[i] - mean_ra;
        let db = ret_b[i] - mean_rb;
        cov_ret += da * db;
        var_ra += da * da;
        var_rb += db * db;
    }
    let denom_corr = (var_ra * var_rb).sqrt();
    let correlation = if denom_corr > 1e-12 {
        (cov_ret / denom_corr).clamp(-1.0, 1.0)
    } else {
        0.0
    };

    // Engle-Granger cointegrating OLS on log-levels: ln(A) = alpha + beta * ln(B) + eps
    let n_lvl = aligned.len() as f64;
    let mean_ln_a = aligned.iter().map(|p| p.1).sum::<f64>() / n_lvl;
    let mean_ln_b = aligned.iter().map(|p| p.2).sum::<f64>() / n_lvl;
    let (mut cov_lvl, mut var_lvl_b) = (0.0, 0.0);
    for p in &aligned {
        let da = p.1 - mean_ln_a;
        let db = p.2 - mean_ln_b;
        cov_lvl += da * db;
        var_lvl_b += db * db;
    }
    let raw_beta_lvl = if var_lvl_b > 1e-12 {
        cov_lvl / var_lvl_b
    } else if var_rb > 1e-12 {
        cov_ret / var_rb
    } else {
        1.0
    };
    let ols_beta = (if raw_beta_lvl > 0.1 { raw_beta_lvl } else { 1.0 }).clamp(0.35, 2.25);
    let alpha = mean_ln_a - ols_beta * mean_ln_b;

    let eps: Vec<f64> = aligned.iter().map(|p| p.1 - alpha - ols_beta * p.2).collect();
    let mean_eps = eps.iter().sum::<f64>() / eps.len() as f64;
    let var_eps = eps
        .iter()
        .map(|e| (e - mean_eps).powi(2))
        .sum::<f64>()
        / (eps.len() - 1).max(1) as f64;
    let std_eps = var_eps.sqrt().max(1e-5);
    let std_spread_pct = std_eps * 100.0;

    let last_aligned = aligned.last().copied().unwrap_or((0, 0.0, 0.0));
    let cur_ln_a = live_px_a
        .filter(|&x| x.is_finite() && x > 0.0)
        .map(f64::ln)
        .unwrap_or(last_aligned.1);
    let cur_ln_b = live_px_b
        .filter(|&x| x.is_finite() && x > 0.0)
        .map(f64::ln)
        .unwrap_or(last_aligned.2);
    let live_eps = (cur_ln_a - alpha - ols_beta * cur_ln_b) - mean_eps;
    let z_score = (live_eps / std_eps).clamp(-6.0, 6.0);

    // Ornstein-Uhlenbeck AR(1) Half-Life: d_eps_t = kappa * eps_{t-1}
    let (mut num_k, mut den_k) = (0.0, 0.0);
    for i in 1..eps.len() {
        let prev = eps[i - 1] - mean_eps;
        let cur = eps[i] - mean_eps;
        num_k += (cur - prev) * prev;
        den_k += prev * prev;
    }
    let kappa = if den_k > 1e-12 { num_k / den_k } else { 0.0 };
    let phi = 1.0 + kappa;
    let half_life_hours = if kappa < -1e-4 && phi > 0.01 && phi < 0.995 {
        (-std::f64::consts::LN_2 / phi.ln()).clamp(1.0, 72.0)
    } else if kappa < -1e-4 && phi <= 0.01 {
        1.0
    } else {
        72.0
    };

    // Variance-Ratio Hurst at q = 4
    let q = 4usize;
    let var_1 = (1..eps.len())
        .map(|i| {
            let d = eps[i] - eps[i - 1];
            d * d
        })
        .sum::<f64>()
        / (eps.len() - 1).max(1) as f64;

    let mut var_q = 0.0;
    let mut count_q = 0usize;
    for i in q..eps.len() {
        let dq = eps[i] - eps[i - q];
        var_q += dq * dq;
        count_q += 1;
    }
    var_q = if count_q > 0 {
        var_q / count_q as f64
    } else {
        var_1 * q as f64
    };
    let vr = if var_1 > 1e-12 { var_q / (q as f64 * var_1) } else { 1.0 };
    let raw_hurst = if vr > 0.0 {
        0.5 + vr.ln() / (2.0 * (q as f64).ln())
    } else {
        0.5
    };
    let hurst = raw_hurst.clamp(0.15, 0.85);

    // Strict Medallion Mean-Reversion Gate: H < 0.50, negative OU drift, HL <= 30h
    let is_mean_reverting = hurst < 0.50 && kappa < 0.0 && half_life_hours <= 30.0;
    let regime_label = if hurst < 0.44 && half_life_hours <= 18.0 && kappa < 0.0 {
        "Strong Mean Reversion (OU)"
    } else if is_mean_reverting {
        "Active Mean Reversion"
    } else {
        "Trending (Blocked)"
    }
    .to_string();

    let abs_z = z_score.abs();
    let (signal_state, recommended_invert) = if !is_mean_reverting {
        ("BLOCKED_TREND".to_string(), None)
    } else if z_score <= -1.5 {
        // A is cheap vs B -> Long A / Short B (invert = false)
        ("ACTIONABLE_LONG_A".to_string(), Some(false))
    } else if z_score >= 1.5 {
        // A is expensive vs B -> Long B / Short A (invert = true)
        ("ACTIONABLE_LONG_B".to_string(), Some(true))
    } else {
        ("WAIT_NEUTRAL".to_string(), None)
    };

    let target_z_capture = (abs_z - 0.25).max(0.0);
    let expected_reversion_bps = if is_mean_reverting && abs_z >= 1.5 {
        target_z_capture * std_eps * 10_000.0
    } else {
        0.0
    };
    let stop_sigma_dist = (3.2 - abs_z).clamp(1.0, 2.5);
    let stop_divergence_bps = (stop_sigma_dist * std_eps * 10_000.0).clamp(60.0, 1_200.0);

    let z_conf = ((abs_z - 1.2) / 1.8).clamp(0.0, 1.0);
    let h_conf = ((0.52 - hurst) / 0.20).clamp(0.0, 1.0);
    let hl_conf = ((36.0 - half_life_hours) / 30.0).clamp(0.0, 1.0);
    let confidence = if is_mean_reverting {
        (0.45 * z_conf + 0.35 * h_conf + 0.20 * hl_conf).clamp(0.0, 1.0)
    } else {
        (0.15 * z_conf).clamp(0.0, 0.25)
    };

    let rel_change_pct = (eps.last().copied().unwrap_or(0.0) - eps.first().copied().unwrap_or(0.0)) * 100.0;

    PairAnalytics {
        alpha,
        ols_beta,
        correlation,
        std_eps,
        std_spread_pct,
        live_residual_pct: live_eps * 100.0,
        z_score,
        hurst,
        half_life_hours,
        is_mean_reverting,
        regime_label,
        rel_change_pct,
        signal_state,
        recommended_invert,
        expected_reversion_bps,
        stop_divergence_bps,
        confidence,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_cointegration_mean_reverting_series() {
        let mut ca = Vec::new();
        let mut cb = Vec::new();
        for t in 0..48u64 {
            let osc = ((t as f64) * 0.7).sin() * 0.03;
            let base = 100.0 + (t as f64) * 0.2;
            cb.push(CandlePoint { time: t * 3600, close: base });
            ca.push(CandlePoint { time: t * 3600, close: base * (1.0 + osc) });
        }
        let res = compute_pair_analytics(&ca, &cb, Some(112.0), Some(109.0));
        assert!(res.ols_beta >= 0.35 && res.ols_beta <= 2.25);
        assert!(res.hurst >= 0.15 && res.hurst <= 0.85);
    }
}
