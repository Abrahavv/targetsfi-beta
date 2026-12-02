use crate::types::{FillEvent, L2Level};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OhlcvCandle {
    pub t: i64,
    pub o: f64,
    pub h: f64,
    pub l: f64,
    pub c: f64,
    pub v: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LiqPool {
    pub p: f64,
    pub usd: f64,
    pub t_start: i64,
    pub t_end: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LiqMapBinResult {
    pub min_p: f64,
    pub max_p: f64,
    pub step: f64,
    pub cur_idx: usize,
    pub p98_norm: f64,
    pub bins_longs: Vec<f64>,
    pub bins_shorts: Vec<f64>,
    pub cum_longs: Vec<f64>,
    pub cum_shorts: Vec<f64>,
}

/// Savitzky-Golay 1D filter (window=5, poly=2).
pub fn savgol_1d(src: &[f64]) -> Vec<f64> {
    let n = src.len();
    let mut out = Vec::with_capacity(n);
    const C: [f64; 5] = [-3.0, 12.0, 17.0, 12.0, -3.0];
    for i in 0..n {
        if i < 2 || i + 2 >= n {
            out.push(src[i]);
            continue;
        }
        let mut s = 0.0;
        for k in 0..5 {
            s += C[k] * src[i + k - 2];
        }
        out.push(s / 35.0);
    }
    out
}

pub fn build_leverage_pools(candles: &[OhlcvCandle], tf_key: &str) -> Vec<LiqPool> {
    const LEVERAGES: [(f64, f64); 7] = [
        (100.0, 0.12),
        (50.0, 0.18),
        (25.0, 0.22),
        (15.0, 0.15),
        (10.0, 0.12),
        (7.0, 0.10),
        (5.0, 0.08),
    ];
    const BASE_POOL_USD: f64 = 4_500_000.0;

    let vol_denom = match tf_key {
        "1D" => 12_000_000.0,
        "4H" => 2_500_000.0,
        _ => 800_000.0,
    };

    let slice = if candles.len() > 2_000 {
        &candles[candles.len() - 2_000..]
    } else {
        candles
    };
    let last_t = slice.last().map(|c| c.t).unwrap_or(0);
    let mut pools = Vec::new();

    for (i, c) in slice.iter().enumerate() {
        if !c.h.is_finite() || !c.l.is_finite() || !c.v.is_finite() || c.h <= 0.0 || c.l <= 0.0 {
            continue;
        }
        let vol_q = (c.v.max(0.0) / 100_000.0).round() * 100_000.0;
        let vol_factor = (vol_q / vol_denom).clamp(0.25, 4.0);

        for &(lev, w) in &LEVERAGES {
            let liq_long = c.h * (1.0 - 0.96 / lev);
            let mut t_end_l: Option<i64> = None;
            for later in &slice[(i + 1)..] {
                if later.l <= liq_long {
                    t_end_l = Some(later.t);
                    break;
                }
            }
            if t_end_l.map(|t| t > last_t).unwrap_or(true) {
                pools.push(LiqPool {
                    p: liq_long,
                    usd: BASE_POOL_USD * w * vol_factor,
                    t_start: c.t,
                    t_end: t_end_l,
                });
            }

            let liq_short = c.l * (1.0 + 0.96 / lev);
            let mut t_end_s: Option<i64> = None;
            for later in &slice[(i + 1)..] {
                if later.h >= liq_short {
                    t_end_s = Some(later.t);
                    break;
                }
            }
            if t_end_s.map(|t| t > last_t).unwrap_or(true) {
                pools.push(LiqPool {
                    p: liq_short,
                    usd: BASE_POOL_USD * w * vol_factor,
                    t_start: c.t,
                    t_end: t_end_s,
                });
            }
        }
    }

    pools
}

/// Aggregates real L2 resting bid/ask USD walls and executed taker flow with zero synthetic noise.
pub fn compute_real_orderflow_profile(
    bids: &[L2Level],
    asks: &[L2Level],
    fills: &[FillEvent],
    cur_price: f64,
    range_pct: f64,
    n_bins: usize,
) -> LiqMapBinResult {
    let bins = n_bins.clamp(10, 2_000);
    if !cur_price.is_finite()
        || !range_pct.is_finite()
        || cur_price <= 0.0
        || range_pct <= 0.0
        || range_pct >= 0.99
    {
        return LiqMapBinResult {
            min_p: 0.0,
            max_p: 0.0,
            step: 0.0,
            cur_idx: 0,
            p98_norm: 1.0,
            bins_longs: vec![0.0; bins],
            bins_shorts: vec![0.0; bins],
            cum_longs: vec![0.0; bins],
            cum_shorts: vec![0.0; bins],
        };
    }

    let min_p = cur_price * (1.0 - range_pct);
    let max_p = cur_price * (1.0 + range_pct);
    let step = (max_p - min_p) / bins as f64;
    if !step.is_finite() || step <= 0.0 {
        return LiqMapBinResult {
            min_p: 0.0,
            max_p: 0.0,
            step: 0.0,
            cur_idx: 0,
            p98_norm: 1.0,
            bins_longs: vec![0.0; bins],
            bins_shorts: vec![0.0; bins],
            cum_longs: vec![0.0; bins],
            cum_shorts: vec![0.0; bins],
        };
    }

    let mut bins_longs = vec![0.0; bins];
    let mut bins_shorts = vec![0.0; bins];

    for b in bids {
        if b.price.is_finite() && b.qty.is_finite() && b.price >= min_p && b.price <= max_p && b.qty > 0.0 {
            let idx = (((b.price - min_p) / step).floor() as isize).clamp(0, (bins - 1) as isize) as usize;
            bins_longs[idx] += b.price * b.qty;
        }
    }
    for a in asks {
        if a.price.is_finite() && a.qty.is_finite() && a.price >= min_p && a.price <= max_p && a.qty > 0.0 {
            let idx = (((a.price - min_p) / step).floor() as isize).clamp(0, (bins - 1) as isize) as usize;
            bins_shorts[idx] += a.price * a.qty;
        }
    }
    for f in fills {
        if f.price.is_finite() && f.size.is_finite() && f.price >= min_p && f.price <= max_p && f.size > 0.0 {
            let idx = (((f.price - min_p) / step).floor() as isize).clamp(0, (bins - 1) as isize) as usize;
            let usd = f.price * f.size;
            if f.is_buy {
                bins_longs[idx] += usd * 0.25;
            } else {
                bins_shorts[idx] += usd * 0.25;
            }
        }
    }

    let cur_idx = (((cur_price - min_p) / step).floor() as isize).clamp(0, (bins - 1) as isize) as usize;

    let mut all_vals: Vec<f64> = (0..bins)
        .map(|i| bins_longs[i] + bins_shorts[i])
        .filter(|&v| v > 0.0)
        .collect();
    all_vals.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let p98_norm = if all_vals.is_empty() {
        1.0
    } else {
        let idx98 = ((all_vals.len() as f64) * 0.98).floor() as usize;
        all_vals[idx98.min(all_vals.len() - 1)].max(1.0)
    };

    let mut cum_longs = vec![0.0; bins];
    let mut acc_l = 0.0;
    for i in (0..=cur_idx).rev() {
        acc_l += bins_longs[i];
        cum_longs[i] = acc_l;
    }

    let mut cum_shorts = vec![0.0; bins];
    let mut acc_s = 0.0;
    for i in cur_idx..bins {
        acc_s += bins_shorts[i];
        cum_shorts[i] = acc_s;
    }

    LiqMapBinResult {
        min_p,
        max_p,
        step,
        cur_idx,
        p98_norm,
        bins_longs,
        bins_shorts,
        cum_longs,
        cum_shorts,
    }
}

pub fn compute_liq_map_bins(
    pools: &[LiqPool],
    cur_price: f64,
    range_pct: f64,
    n_bins: usize,
) -> LiqMapBinResult {
    let bins = n_bins.clamp(10, 2_000);
    if !cur_price.is_finite() || !range_pct.is_finite() || cur_price <= 0.0 || range_pct <= 0.0 || range_pct >= 0.99 {
        return LiqMapBinResult {
            min_p: 0.0,
            max_p: 0.0,
            step: 0.0,
            cur_idx: 0,
            p98_norm: 1.0,
            bins_longs: vec![0.0; bins],
            bins_shorts: vec![0.0; bins],
            cum_longs: vec![0.0; bins],
            cum_shorts: vec![0.0; bins],
        };
    }

    let min_p = cur_price * (1.0 - range_pct);
    let max_p = cur_price * (1.0 + range_pct);
    let step = (max_p - min_p) / bins as f64;
    if !step.is_finite() || step <= 0.0 {
        return LiqMapBinResult {
            min_p: 0.0,
            max_p: 0.0,
            step: 0.0,
            cur_idx: 0,
            p98_norm: 1.0,
            bins_longs: vec![0.0; bins],
            bins_shorts: vec![0.0; bins],
            cum_longs: vec![0.0; bins],
            cum_shorts: vec![0.0; bins],
        };
    }

    let mut bins_longs = vec![0.0; bins];
    let mut bins_shorts = vec![0.0; bins];

    for p in pools {
        if p.t_end.is_some() || !p.p.is_finite() || !p.usd.is_finite() || p.usd <= 0.0 {
            continue;
        }
        if p.p < min_p || p.p > max_p {
            continue;
        }
        let idx = ((p.p - min_p) / step).floor() as isize;
        if idx < 0 || idx >= bins as isize {
            continue;
        }
        let u = idx as usize;
        if p.p < cur_price {
            bins_longs[u] += p.usd;
        } else {
            bins_shorts[u] += p.usd;
        }
    }

    let cur_idx = (((cur_price - min_p) / step).floor() as isize).clamp(0, (bins - 1) as isize) as usize;

    let mut all_vals: Vec<f64> = (0..bins)
        .map(|i| bins_longs[i] + bins_shorts[i])
        .filter(|&v| v > 0.0)
        .collect();
    all_vals.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let p98_norm = if all_vals.is_empty() {
        1.0
    } else {
        let idx98 = ((all_vals.len() as f64) * 0.98).floor() as usize;
        all_vals[idx98.min(all_vals.len() - 1)].max(1.0)
    };

    let mut cum_longs = vec![0.0; bins];
    let mut acc_l = 0.0;
    for i in (0..=cur_idx).rev() {
        acc_l += bins_longs[i];
        cum_longs[i] = acc_l;
    }

    let mut cum_shorts = vec![0.0; bins];
    let mut acc_s = 0.0;
    for i in cur_idx..bins {
        acc_s += bins_shorts[i];
        cum_shorts[i] = acc_s;
    }

    LiqMapBinResult {
        min_p,
        max_p,
        step,
        cur_idx,
        p98_norm,
        bins_longs,
        bins_shorts,
        cum_longs,
        cum_shorts,
    }
}
