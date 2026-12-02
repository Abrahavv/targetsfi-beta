use serde::{Deserialize, Serialize};
use crate::types::{FillEvent, L2Level, Side, VwapResult};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DomLadderRow {
    pub price: f64,
    pub qty: f64,
    pub bar_pct: f64,
    pub is_wall: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HvnBin {
    pub mid: f64,
    pub total_usd: f64,
    pub pct_of_max: f64,
    pub is_poc: bool,
    pub is_hvn: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MicrostructureSnapshot {
    pub mid: f64,
    pub obi_pct: i64,
    pub cvd_delta_usd: i64,
    pub poc_price: f64,
    pub absorption_state: String,
    pub absorption_intensity: i64,
    pub bids: Vec<DomLadderRow>,
    pub asks: Vec<DomLadderRow>,
    pub hvn_bins: Vec<HvnBin>,
}

/// Walks L2 orderbook depth to compute exact VWAP, worst fill, impact bps, and coverage %.
pub fn walk_orderbook_vwap(
    bids: &[L2Level],
    asks: &[L2Level],
    side: Side,
    target_units: f64,
) -> VwapResult {
    let levels = match side {
        Side::Buy => asks,
        Side::Sell => bids,
    };
    let top_px = levels
        .first()
        .map(|l| l.price)
        .filter(|p| p.is_finite() && *p > 0.0)
        .unwrap_or(0.0);
    if levels.is_empty() || top_px <= 0.0 || !target_units.is_finite() || target_units <= 0.0 {
        return VwapResult {
            vwap_px: top_px,
            worst_px: top_px,
            impact_bps: 0.0,
            coverage_pct: 0.0,
            levels_consumed: 0,
        };
    }

    let mut rem = target_units;
    let mut filled = 0.0;
    let mut cost_usd = 0.0;
    let mut worst_px = top_px;
    let mut levels_consumed = 0;

    for lvl in levels {
        if rem <= 1e-12 {
            break;
        }
        if !lvl.price.is_finite() || !lvl.qty.is_finite() || lvl.price <= 0.0 || lvl.qty <= 0.0 {
            continue;
        }
        let take = rem.min(lvl.qty);
        filled += take;
        cost_usd += take * lvl.price;
        worst_px = lvl.price;
        rem -= take;
        levels_consumed += 1;
    }

    let coverage_pct = ((filled / target_units) * 100.0).min(100.0);
    let vwap_px = if filled > 0.0 { cost_usd / filled } else { top_px };
    let impact_bps = if top_px > 0.0 {
        ((vwap_px - top_px).abs() / top_px) * 10_000.0
    } else {
        0.0
    };

    VwapResult {
        vwap_px,
        worst_px,
        impact_bps,
        coverage_pct,
        levels_consumed,
    }
}

/// Computes L2 DOM walls, OBI%, CVD, Heavy Absorption, and 8-bin HVN Volume Profile.
pub fn compute_microstructure(
    bids: &[L2Level],
    asks: &[L2Level],
    fills: &[FillEvent],
) -> MicrostructureSnapshot {
    let best_bid = bids.first().map(|b| b.price).unwrap_or(0.0);
    let best_ask = asks.first().map(|a| a.price).unwrap_or(0.0);
    let mid = if best_bid > 0.0 && best_ask > 0.0 {
        (best_bid + best_ask) / 2.0
    } else {
        best_bid.max(best_ask)
    };

    let top_bids = &bids[..bids.len().min(12)];
    let top_asks = &asks[..asks.len().min(12)];

    let bid_sum: f64 = top_bids.iter().map(|b| b.qty).sum();
    let ask_sum: f64 = top_asks.iter().map(|a| a.qty).sum();
    let max_qty = top_bids
        .iter()
        .chain(top_asks.iter())
        .map(|l| l.qty)
        .fold(1e-9_f64, f64::max);
    let avg_qty = ((bid_sum + ask_sum) / (top_bids.len() + top_asks.len()).max(1) as f64).max(1e-9);

    let to_rows = |lvls: &[L2Level]| -> Vec<DomLadderRow> {
        lvls.iter()
            .map(|l| DomLadderRow {
                price: l.price,
                qty: l.qty,
                bar_pct: ((l.qty / max_qty) * 100.0).min(100.0),
                is_wall: l.qty >= avg_qty * 2.2,
            })
            .collect()
    };

    let total_book = bid_sum + ask_sum;
    let obi_ratio = if total_book > 0.0 {
        (bid_sum - ask_sum) / total_book
    } else {
        0.0
    };
    let obi_pct = (obi_ratio * 100.0).round() as i64;

    let mut cvd_usd = 0.0;
    let mut min_px = f64::MAX;
    let mut max_px = 0.0_f64;
    for f in fills {
        let notional = f.price * f.size;
        cvd_usd += if f.is_buy { notional } else { -notional };
        if f.price > 0.0 {
            min_px = min_px.min(f.price);
            max_px = max_px.max(f.price);
        }
    }

    let (absorption_state, absorption_intensity) = if obi_ratio > 0.18 && cvd_usd < 0.0 {
        ("SELL_ABSORPTION".to_string(), ((obi_ratio.abs() * 100.0).min(99.0)) as i64)
    } else if obi_ratio < -0.18 && cvd_usd > 0.0 {
        ("BUY_ABSORPTION".to_string(), ((obi_ratio.abs() * 100.0).min(99.0)) as i64)
    } else {
        ("BALANCED".to_string(), ((obi_ratio.abs() * 100.0).min(99.0)) as i64)
    };

    // 8-bin HVN Profile
    let mut hvn_bins = Vec::with_capacity(8);
    let mut poc_price = mid;
    if !fills.is_empty() && max_px > min_px {
        let step = (max_px - min_px) / 8.0;
        let mut buckets = [0.0_f64; 8];
        for f in fills {
            let idx = (((f.price - min_px) / step).floor() as isize).clamp(0, 7) as usize;
            buckets[idx] += f.price * f.size;
        }
        let max_vol = buckets.iter().copied().fold(1e-9_f64, f64::max);
        let avg_vol = buckets.iter().sum::<f64>() / 8.0;
        let poc_idx = buckets
            .iter()
            .enumerate()
            .max_by(|a, b| a.1.total_cmp(b.1))
            .map(|(i, _)| i)
            .unwrap_or(0);
        poc_price = min_px + (poc_idx as f64 + 0.5) * step;
        for (i, vol) in buckets.iter().enumerate() {
            hvn_bins.push(HvnBin {
                mid: min_px + (i as f64 + 0.5) * step,
                total_usd: *vol,
                pct_of_max: (vol / max_vol) * 100.0,
                is_poc: i == poc_idx,
                is_hvn: *vol >= avg_vol * 1.25,
            });
        }
    }

    MicrostructureSnapshot {
        mid,
        obi_pct,
        cvd_delta_usd: cvd_usd.round() as i64,
        poc_price,
        absorption_state,
        absorption_intensity,
        bids: to_rows(top_bids),
        asks: to_rows(top_asks),
        hvn_bins,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_vwap_walk_multi_level() {
        let asks = vec![
            L2Level { price: 100.0, qty: 2.0 },
            L2Level { price: 101.0, qty: 2.0 },
        ];
        let res = walk_orderbook_vwap(&[], &asks, Side::Buy, 3.0);
        assert!((res.vwap_px - (301.0 / 3.0)).abs() < 1e-6);
        assert_eq!(res.levels_consumed, 2);
        assert!((res.coverage_pct - 100.0).abs() < 1e-6);
    }

    #[test]
    fn test_microstructure_sell_absorption() {
        let bids = vec![L2Level { price: 70.0, qty: 500.0 }];
        let asks = vec![L2Level { price: 70.1, qty: 100.0 }];
        let fills = vec![
            FillEvent { price: 70.02, size: 50.0, is_buy: false },
            FillEvent { price: 70.08, size: 20.0, is_buy: true },
        ];
        let micro = compute_microstructure(&bids, &asks, &fills);
        assert_eq!(micro.absorption_state, "SELL_ABSORPTION");
        assert_eq!(micro.hvn_bins.len(), 8);
    }
}
