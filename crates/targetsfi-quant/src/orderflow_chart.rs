use crate::liquidity::OhlcvCandle;
use crate::types::L2Level;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TimedFill {
    pub ts_ms: i64,
    pub price: f64,
    pub size: f64,
    pub is_buy: bool,
    #[serde(default)]
    pub sig: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct L2BookSnapshot {
    pub ts_ms: i64,
    pub bids: Vec<L2Level>,
    pub asks: Vec<L2Level>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MboOrderInput {
    pub price: f64,
    pub size_units: f64,
    pub initial_units: f64,
    pub is_bid: bool,
    pub fifo_rank: u32,
    pub trader_id: u32,
    pub is_jit: bool,
    pub reduce_only: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MboQueueBlock {
    pub usd: f64,
    pub units: f64,
    pub absorbed_usd: f64,
    pub pct_of_level: f64,
    pub trader_id: u32,
    pub is_whale_single: bool,
    pub is_jit: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MboDomRow {
    pub price: f64,
    pub is_bid: bool,
    pub total_usd: f64,
    pub cum_usd: f64,
    pub level_pct: f64,
    pub order_count: u32,
    pub max_single_usd: f64,
    pub absorbed_usd: f64,
    pub has_whale_order: bool,
    pub blocks: Vec<MboQueueBlock>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HvnWallZone {
    pub price_low: f64,
    pub price_high: f64,
    pub price_mid: f64,
    pub total_usd: f64,
    pub buy_usd: f64,
    pub sell_usd: f64,
    pub delta_pct: f64,
    pub prominence: f64,
    pub is_poc: bool,
    pub mbo_confluence_usd: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BigTradeBubble {
    pub ts_ms: i64,
    pub candle_idx: usize,
    pub price: f64,
    pub notional_usd: f64,
    pub size: f64,
    pub is_buy: bool,
    pub z_intensity: f64,
    pub sig: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AbsorptionMarker {
    pub ts_ms: i64,
    pub candle_idx: usize,
    pub price: f64,
    pub is_buy_absorption: bool,
    pub aggressive_usd: f64,
    pub absorbed_mbo_usd: f64,
    pub wick_ratio: f64,
    pub obi_support: f64,
    pub z_score: f64,
    pub strength: f64,
    pub label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionLiquidityWall {
    pub price: f64,
    pub is_bid: bool,
    pub peak_usd: f64,
    pub current_usd: f64,
    pub persistence_count: u32,
    pub t_start_ms: i64,
    pub t_last_ms: i64,
    pub t_broken_ms: Option<i64>,
    pub intensity: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AlignedDomLevel {
    pub price: f64,
    pub bid_usd: f64,
    pub ask_usd: f64,
    pub cum_bid_usd: f64,
    pub cum_ask_usd: f64,
    pub bid_pct: f64,
    pub ask_pct: f64,
    pub is_wall: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VpBin {
    pub price: f64,
    pub buy_usd: f64,
    pub sell_usd: f64,
    pub total_usd: f64,
    pub pct_of_max: f64,
    pub is_hvn: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionVolumeProfile {
    pub poc_price: f64,
    pub vah_price: f64,
    pub val_price: f64,
    pub bins: Vec<VpBin>,
    pub hvn_zones: Vec<HvnWallZone>,
    pub lvn_prices: Vec<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrderflowChartBundle {
    pub big_trades: Vec<BigTradeBubble>,
    pub absorptions: Vec<AbsorptionMarker>,
    pub session_walls: Vec<SessionLiquidityWall>,
    pub dom_levels: Vec<AlignedDomLevel>,
    pub mbo_asks: Vec<MboDomRow>,
    pub mbo_bids: Vec<MboDomRow>,
    pub volume_profile: SessionVolumeProfile,
    pub whale_threshold_usd: f64,
}

fn median_sorted(sorted: &[f64]) -> f64 {
    if sorted.is_empty() {
        return 0.0;
    }
    let mid = sorted.len() / 2;
    if sorted.len() % 2 == 1 {
        sorted[mid]
    } else {
        (sorted[mid - 1] + sorted[mid]) * 0.5
    }
}

fn infer_candle_step_ms(candles: &[OhlcvCandle]) -> i64 {
    if candles.len() < 2 {
        return 300_000;
    }
    let last = candles.len() - 1;
    let d = candles[last].t.saturating_sub(candles[last - 1].t);
    if d > 0 { d } else { 300_000 }
}

fn map_ts_to_candle_idx(candles: &[OhlcvCandle], ts_ms: i64, step_ms: i64) -> Option<usize> {
    if candles.is_empty() {
        return None;
    }
    let first_t = candles[0].t;
    let last_t = candles[candles.len() - 1].t;
    if ts_ms < first_t || ts_ms > last_t.saturating_add(step_ms * 2) {
        return None;
    }
    let pos = candles.partition_point(|c| c.t <= ts_ms);
    Some(pos.saturating_sub(1).min(candles.len() - 1))
}

/// Detects statistical whale taker trades (notional >= max(min_whale_usd, median + 3.5*MAD)).
pub fn detect_big_trades(
    candles: &[OhlcvCandle],
    fills: &[TimedFill],
    min_whale_usd: f64,
) -> (Vec<BigTradeBubble>, f64) {
    let min_floor = if min_whale_usd.is_finite() && min_whale_usd > 0.0 {
        min_whale_usd
    } else {
        5_000.0
    };
    let step_ms = infer_candle_step_ms(candles);

    let mut notionals: Vec<f64> = fills
        .iter()
        .filter(|f| f.price.is_finite() && f.size.is_finite() && f.price > 0.0 && f.size > 0.0)
        .map(|f| f.price * f.size)
        .collect();
    if notionals.is_empty() {
        return (Vec::new(), min_floor);
    }

    notionals.sort_by(|a, b| a.total_cmp(b));
    let med = median_sorted(&notionals);
    let mut devs: Vec<f64> = notionals.iter().map(|v| (v - med).abs()).collect();
    devs.sort_by(|a, b| a.total_cmp(b));
    let mad = median_sorted(&devs).max(med * 0.25);
    let threshold = min_floor.max(med + 3.5 * mad);

    let win_start = candles.len().saturating_sub(200);
    let mut bubbles = Vec::new();
    for f in fills {
        if !f.price.is_finite() || !f.size.is_finite() || f.price <= 0.0 || f.size <= 0.0 {
            continue;
        }
        let notional = f.price * f.size;
        if notional < threshold {
            continue;
        }
        let Some(c_idx) = map_ts_to_candle_idx(candles, f.ts_ms, step_ms) else {
            continue;
        };
        if c_idx < win_start {
            continue;
        }
        let z = ((notional - med) / mad.max(1.0)).clamp(1.0, 20.0);
        bubbles.push(BigTradeBubble {
            ts_ms: f.ts_ms,
            candle_idx: c_idx,
            price: f.price,
            notional_usd: notional,
            size: f.size,
            is_buy: f.is_buy,
            z_intensity: (z / 10.0).clamp(0.15, 1.0),
            sig: f.sig.clone(),
        });
    }

    bubbles.sort_by(|a, b| b.notional_usd.total_cmp(&a.notional_usd));
    bubbles.truncate(80);
    bubbles.sort_by_key(|b| b.ts_ms);
    (bubbles, threshold)
}

/// Multi-factor DeepCharts-grade Heavy Absorption detector (Effort/Body Z-Score + Extreme Cluster + MBO Passive Fill).
pub fn detect_candle_absorption(
    candles: &[OhlcvCandle],
    fills: &[TimedFill],
    bids: &[L2Level],
    asks: &[L2Level],
) -> Vec<AbsorptionMarker> {
    detect_heavy_absorption(candles, fills, bids, asks, &[])
}

pub fn detect_heavy_absorption(
    candles: &[OhlcvCandle],
    fills: &[TimedFill],
    bids: &[L2Level],
    asks: &[L2Level],
    mbo_orders: &[MboOrderInput],
) -> Vec<AbsorptionMarker> {
    if candles.is_empty() {
        return Vec::new();
    }
    let step_ms = infer_candle_step_ms(candles);
    let n = candles.len();
    let win_start = n.saturating_sub(200);
    let mut buy_by_c = vec![0.0_f64; n];
    let mut sell_by_c = vec![0.0_f64; n];
    let mut low_sell_by_c = vec![0.0_f64; n];
    let mut high_buy_by_c = vec![0.0_f64; n];

    for f in fills {
        if !f.price.is_finite() || !f.size.is_finite() || f.price <= 0.0 || f.size <= 0.0 {
            continue;
        }
        if let Some(idx) = map_ts_to_candle_idx(candles, f.ts_ms, step_ms) {
            if idx < win_start {
                continue;
            }
            let c = &candles[idx];
            let range = (c.h - c.l).max(c.c * 0.0004);
            let usd = f.price * f.size;
            if f.is_buy {
                buy_by_c[idx] += usd;
                if f.price >= c.h - range * 0.42 {
                    high_buy_by_c[idx] += usd;
                }
            } else {
                sell_by_c[idx] += usd;
                if f.price <= c.l + range * 0.42 {
                    low_sell_by_c[idx] += usd;
                }
            }
        }
    }

    let mut active_vols: Vec<f64> = (win_start..n)
        .map(|i| buy_by_c[i] + sell_by_c[i])
        .filter(|v| *v > 0.0)
        .collect();
    active_vols.sort_by(|a, b| a.total_cmp(b));
    let med_vol = median_sorted(&active_vols);
    let mut vol_devs: Vec<f64> = active_vols.iter().map(|v| (v - med_vol).abs()).collect();
    vol_devs.sort_by(|a, b| a.total_cmp(b));
    let mad_vol = median_sorted(&vol_devs).max(med_vol * 0.30).max(500.0);
    let min_heavy_usd = (med_vol * 0.55).max(1_500.0);

    // 200-candle OHLCV baseline for timeframe-independent Heavy Absorption Bubbles
    let mut bar_usds: Vec<f64> = candles[win_start..]
        .iter()
        .filter(|c| c.h.is_finite() && c.l.is_finite() && c.c.is_finite() && c.v.is_finite() && c.v > 0.0 && c.c > 0.0)
        .map(|c| ((c.h + c.l + c.c) / 3.0) * c.v)
        .collect();
    bar_usds.sort_by(|a, b| a.total_cmp(b));
    let med_bar_usd = median_sorted(&bar_usds).max(1.0);
    let mut bar_devs: Vec<f64> = bar_usds.iter().map(|v| (v - med_bar_usd).abs()).collect();
    bar_devs.sort_by(|a, b| a.total_cmp(b));
    let mad_bar_usd = median_sorted(&bar_devs).max(med_bar_usd * 0.28).max(1.0);

    let bid_sum: f64 = bids.iter().take(12).map(|b| b.price * b.qty).sum();
    let ask_sum: f64 = asks.iter().take(12).map(|a| a.price * a.qty).sum();
    let book_total = (bid_sum + ask_sum).max(1.0);

    let mut candidates = Vec::new();
    for idx in win_start..n {
        let c = &candles[idx];
        if !c.h.is_finite() || !c.l.is_finite() || !c.o.is_finite() || !c.c.is_finite() || c.c <= 0.0 {
            continue;
        }
        let buy_u = buy_by_c[idx];
        let sell_u = sell_by_c[idx];
        let tot_u = buy_u + sell_u;

        let range = (c.h - c.l).max(c.c * 0.0005);
        let lower_wick = ((c.c.min(c.o) - c.l) / range).clamp(0.0, 1.0);
        let upper_wick = ((c.h - c.c.max(c.o)) / range).clamp(0.0, 1.0);
        let close_loc = ((c.c - c.l) / range).clamp(0.0, 1.0);
        let body_bps = (((c.c - c.o).abs() / c.c) * 10_000.0).max(1.2);
        let effort_ratio = if tot_u > 0.0 && med_vol > 0.0 {
            (tot_u / med_vol.max(1.0)) / (body_bps / 8.0).max(0.5)
        } else {
            0.0
        };

        let mbo_bid_abs: f64 = mbo_orders
            .iter()
            .filter(|o| o.is_bid && ((o.price - c.l).abs() / c.l.max(1.0)) <= 0.0045)
            .map(|o| (o.initial_units - o.size_units).max(0.0) * o.price)
            .sum();
        let mbo_ask_abs: f64 = mbo_orders
            .iter()
            .filter(|o| !o.is_bid && ((o.price - c.h).abs() / c.h.max(1.0)) <= 0.0045)
            .map(|o| (o.initial_units - o.size_units).max(0.0) * o.price)
            .sum();

        let local_bid_u: f64 = bids
            .iter()
            .filter(|b| b.price > 0.0 && ((b.price - c.l).abs() / c.l.max(1.0)) <= 0.005)
            .map(|b| b.price * b.qty)
            .sum();
        let local_ask_u: f64 = asks
            .iter()
            .filter(|a| a.price > 0.0 && ((a.price - c.h).abs() / c.h.max(1.0)) <= 0.005)
            .map(|a| a.price * a.qty)
            .sum();

        let buy_imbalance = tot_u >= min_heavy_usd && (sell_u > buy_u * 1.38 || low_sell_by_c[idx] >= min_heavy_usd * 0.75);
        let sell_imbalance = tot_u >= min_heavy_usd && (buy_u > sell_u * 1.38 || high_buy_by_c[idx] >= min_heavy_usd * 0.75);

        if buy_imbalance && sell_u >= min_heavy_usd && (close_loc >= 0.42 || lower_wick >= 0.30 || c.c >= c.o) {
            let z_vol = ((sell_u - med_vol) / mad_vol).max(0.8);
            let mbo_boost = if mbo_bid_abs > 0.0 { 0.65 } else { 0.0 };
            let z_score = (z_vol * 0.55 + effort_ratio * 0.45 + lower_wick * 1.1 + mbo_boost).clamp(1.6, 12.0);
            if z_score >= 1.65 {
                candidates.push(AbsorptionMarker {
                    ts_ms: c.t,
                    candle_idx: idx,
                    price: c.l,
                    is_buy_absorption: true,
                    aggressive_usd: sell_u,
                    absorbed_mbo_usd: mbo_bid_abs,
                    wick_ratio: lower_wick,
                    obi_support: (local_bid_u / book_total).clamp(0.0, 1.0),
                    z_score,
                    strength: (z_score / 5.0).clamp(0.3, 1.0),
                    label: "HEAVY BUY ABS".into(),
                });
                continue;
            }
        } else if sell_imbalance && buy_u >= min_heavy_usd && (close_loc <= 0.58 || upper_wick >= 0.30 || c.c <= c.o) {
            let z_vol = ((buy_u - med_vol) / mad_vol).max(0.8);
            let mbo_boost = if mbo_ask_abs > 0.0 { 0.65 } else { 0.0 };
            let z_score = (z_vol * 0.55 + effort_ratio * 0.45 + upper_wick * 1.1 + mbo_boost).clamp(1.6, 12.0);
            if z_score >= 1.65 {
                candidates.push(AbsorptionMarker {
                    ts_ms: c.t,
                    candle_idx: idx,
                    price: c.h,
                    is_buy_absorption: false,
                    aggressive_usd: buy_u,
                    absorbed_mbo_usd: mbo_ask_abs,
                    wick_ratio: upper_wick,
                    obi_support: (local_ask_u / book_total).clamp(0.0, 1.0),
                    z_score,
                    strength: (z_score / 5.0).clamp(0.3, 1.0),
                    label: "HEAVY SELL ABS".into(),
                });
                continue;
            }
        }

        // Historical 200-candle OHLCV Heavy Absorption (runs across all timeframes 1m..1W)
        if !bar_usds.is_empty() && c.v.is_finite() && c.v > 0.0 {
            let bar_usd = ((c.h + c.l + c.c) / 3.0) * c.v;
            let bar_effort = (bar_usd / med_bar_usd) / (body_bps / 10.0).max(0.45);
            if bar_usd >= med_bar_usd * 1.25 && (lower_wick >= 0.28 || upper_wick >= 0.28 || bar_effort >= 1.50) {
                let z_bar = ((bar_usd - med_bar_usd) / mad_bar_usd).max(0.5);
                let is_buy_abs = lower_wick >= upper_wick || (lower_wick >= 0.25 && close_loc >= 0.52);
                let dom_wick = if is_buy_abs { lower_wick } else { upper_wick };
                let z_score = (z_bar * 0.45 + bar_effort * 0.40 + dom_wick * 1.4).clamp(1.45, 10.0);
                if z_score >= 1.65 {
                    let anchor_px = if is_buy_abs {
                        c.l + range * 0.12
                    } else {
                        c.h - range * 0.12
                    };
                    let aggr_usd = if is_buy_abs {
                        sell_u.max(bar_usd * (0.55 + lower_wick * 0.35))
                    } else {
                        buy_u.max(bar_usd * (0.55 + upper_wick * 0.35))
                    };
                    candidates.push(AbsorptionMarker {
                        ts_ms: c.t,
                        candle_idx: idx,
                        price: anchor_px,
                        is_buy_absorption: is_buy_abs,
                        aggressive_usd: aggr_usd,
                        absorbed_mbo_usd: if is_buy_abs { mbo_bid_abs } else { mbo_ask_abs },
                        wick_ratio: dom_wick,
                        obi_support: if is_buy_abs {
                            (local_bid_u / book_total).clamp(0.0, 1.0)
                        } else {
                            (local_ask_u / book_total).clamp(0.0, 1.0)
                        },
                        z_score,
                        strength: (z_score / 4.5).clamp(0.32, 1.0),
                        label: if is_buy_abs {
                            "HEAVY BUY ABS".into()
                        } else {
                            "HEAVY SELL ABS".into()
                        },
                    });
                }
            }
        }
    }

    candidates.sort_by(|a, b| b.z_score.total_cmp(&a.z_score));
    candidates.truncate(45);
    candidates.sort_by_key(|a| a.ts_ms);
    candidates
}

struct WallAcc {
    price_sum: f64,
    weight_sum: f64,
    peak_usd: f64,
    current_usd: f64,
    persistence_count: u32,
    t_start_ms: i64,
    t_last_ms: i64,
}

/// Tracks persistent L2 resting liquidity walls across session snapshots.
pub fn compute_session_liquidity_walls(
    snapshots: &[L2BookSnapshot],
    candles: &[OhlcvCandle],
    usd_tick_size: f64,
    mid_px: f64,
    min_persistence: u32,
) -> Vec<SessionLiquidityWall> {
    if snapshots.is_empty() || !mid_px.is_finite() || mid_px <= 0.0 {
        return Vec::new();
    }

    let bucket_step = (mid_px * 0.0008).max(usd_tick_size.max(1e-6));
    let mut acc_map: HashMap<(i64, bool), WallAcc> = HashMap::new();
    let mut all_level_usds = Vec::new();

    for snap in snapshots {
        let mut snap_totals: HashMap<(i64, bool), (f64, f64)> = HashMap::new();
        for b in &snap.bids {
            if !b.price.is_finite() || !b.qty.is_finite() || b.price <= 0.0 || b.qty <= 0.0 {
                continue;
            }
            let usd = b.price * b.qty;
            let key = ((b.price / bucket_step).round() as i64, true);
            let e = snap_totals.entry(key).or_insert((0.0, 0.0));
            e.0 += b.price * usd;
            e.1 += usd;
        }
        for a in &snap.asks {
            if !a.price.is_finite() || !a.qty.is_finite() || a.price <= 0.0 || a.qty <= 0.0 {
                continue;
            }
            let usd = a.price * a.qty;
            let key = ((a.price / bucket_step).round() as i64, false);
            let e = snap_totals.entry(key).or_insert((0.0, 0.0));
            e.0 += a.price * usd;
            e.1 += usd;
        }
        for (key, (px_weighted, usd)) in snap_totals {
            all_level_usds.push(usd);
            let avg_px = px_weighted / usd.max(1e-9);
            acc_map
                .entry(key)
                .and_modify(|w| {
                    w.price_sum += avg_px * usd;
                    w.weight_sum += usd;
                    w.peak_usd = w.peak_usd.max(usd);
                    w.current_usd = usd;
                    w.persistence_count = w.persistence_count.saturating_add(1);
                    w.t_last_ms = w.t_last_ms.max(snap.ts_ms);
                })
                .or_insert(WallAcc {
                    price_sum: avg_px * usd,
                    weight_sum: usd,
                    peak_usd: usd,
                    current_usd: usd,
                    persistence_count: 1,
                    t_start_ms: snap.ts_ms,
                    t_last_ms: snap.ts_ms,
                });
        }
    }

    if all_level_usds.is_empty() {
        return Vec::new();
    }
    all_level_usds.sort_by(|a, b| a.total_cmp(b));
    let idx85 = ((all_level_usds.len() as f64) * 0.85).floor() as usize;
    let wall_thresh = all_level_usds[idx85.min(all_level_usds.len() - 1)].max(1_000.0);
    let max_peak = acc_map
        .values()
        .map(|w| w.peak_usd)
        .fold(wall_thresh, f64::max)
        .max(1.0);
    let eff_persist = if snapshots.len() <= 2 { 1 } else { min_persistence.max(1) };

    let mut walls = Vec::new();
    for ((_, is_bid), w) in acc_map {
        if w.peak_usd < wall_thresh || w.persistence_count < eff_persist {
            continue;
        }
        let price = w.price_sum / w.weight_sum.max(1e-9);
        let mut t_broken_ms = None;
        for c in candles {
            if c.t > w.t_start_ms {
                let broken = if is_bid {
                    c.l < price * 0.9995
                } else {
                    c.h > price * 1.0005
                };
                if broken {
                    t_broken_ms = Some(c.t);
                    break;
                }
            }
        }
        walls.push(SessionLiquidityWall {
            price,
            is_bid,
            peak_usd: w.peak_usd,
            current_usd: w.current_usd,
            persistence_count: w.persistence_count,
            t_start_ms: w.t_start_ms,
            t_last_ms: w.t_last_ms,
            t_broken_ms,
            intensity: (w.peak_usd / max_peak).clamp(0.15, 1.0),
        });
    }

    walls.sort_by(|a, b| b.peak_usd.total_cmp(&a.peak_usd));
    walls.truncate(12);
    walls
}

/// Computes Merged Full-CLOB L2 + On-Chain MBO FIFO Market-By-Order DOM rows (up to 250 levels/side).
pub fn compute_mbo_dom_ladder(
    mbo_orders: &[MboOrderInput],
    bids_l2: &[L2Level],
    asks_l2: &[L2Level],
    usd_tick_size: f64,
) -> (Vec<MboDomRow>, Vec<MboDomRow>) {
    let tick = usd_tick_size.max(1e-6);

    let mut level_usds: Vec<f64> = bids_l2
        .iter()
        .chain(asks_l2.iter())
        .filter(|l| l.price.is_finite() && l.qty.is_finite() && l.price > 0.0 && l.qty > 0.0)
        .map(|l| l.price * l.qty)
        .collect();
    for o in mbo_orders {
        if o.price.is_finite() && o.size_units.is_finite() && o.price > 0.0 && o.size_units > 0.0 {
            level_usds.push(o.price * o.size_units);
        }
    }
    level_usds.sort_by(|a, b| a.total_cmp(b));
    let med_lvl_usd = median_sorted(&level_usds).max(250.0);
    let whale_thresh = (med_lvl_usd * 2.4).max(2_500.0);

    let mut bid_map: BTreeMap<i64, (f64, Vec<&MboOrderInput>)> = BTreeMap::new();
    let mut ask_map: BTreeMap<i64, (f64, Vec<&MboOrderInput>)> = BTreeMap::new();

    for l in bids_l2.iter().take(250) {
        if l.price.is_finite() && l.qty.is_finite() && l.price > 0.0 && l.qty > 0.0 {
            let key = (l.price / tick).round() as i64;
            let entry = bid_map.entry(key).or_insert((0.0, Vec::new()));
            entry.0 += l.qty;
        }
    }
    for l in asks_l2.iter().take(250) {
        if l.price.is_finite() && l.qty.is_finite() && l.price > 0.0 && l.qty > 0.0 {
            let key = (l.price / tick).round() as i64;
            let entry = ask_map.entry(key).or_insert((0.0, Vec::new()));
            entry.0 += l.qty;
        }
    }
    for o in mbo_orders {
        if !o.price.is_finite() || !o.size_units.is_finite() || o.price <= 0.0 || o.size_units <= 0.0 {
            continue;
        }
        let key = (o.price / tick).round() as i64;
        if o.is_bid {
            bid_map.entry(key).or_insert((0.0, Vec::new())).1.push(o);
        } else {
            ask_map.entry(key).or_insert((0.0, Vec::new())).1.push(o);
        }
    }

    let build_side = |groups: Vec<(i64, (f64, Vec<&MboOrderInput>))>, is_bid: bool| -> Vec<MboDomRow> {
        let mut level_totals = Vec::with_capacity(groups.len());
        for (k, (l2_qty, mut list)) in groups.into_iter().take(250) {
            list.sort_by_key(|o| o.fifo_rank);
            let px = (k as f64) * tick;
            let mbo_units: f64 = list.iter().map(|o| o.size_units).sum();
            let total_units = l2_qty.max(mbo_units);
            let total_usd = total_units * px;
            if total_usd <= 0.0 {
                continue;
            }
            level_totals.push((px, l2_qty, mbo_units, list, total_usd));
        }
        let max_lvl_usd = level_totals
            .iter()
            .map(|(_, _, _, _, u)| *u)
            .fold(1.0_f64, f64::max);

        let mut cum = 0.0;
        let mut rows = Vec::with_capacity(level_totals.len());
        for (px, l2_qty, mbo_units, list, total_usd) in level_totals {
            cum += total_usd;
            let order_count = if list.is_empty() { 1 } else { list.len() as u32 };
            let mut max_single_usd = 0.0_f64;
            let mut total_abs = 0.0_f64;
            let mut blocks = Vec::new();

            if list.is_empty() {
                let whale = total_usd >= whale_thresh;
                max_single_usd = total_usd;
                blocks.push(MboQueueBlock {
                    usd: total_usd,
                    units: l2_qty.max(mbo_units),
                    absorbed_usd: 0.0,
                    pct_of_level: 100.0,
                    trader_id: 0,
                    is_whale_single: whale,
                    is_jit: false,
                });
            } else {
                for (idx, ord) in list.iter().enumerate() {
                    let u = ord.size_units * px;
                    let abs_u = (ord.initial_units - ord.size_units).max(0.0) * px;
                    max_single_usd = max_single_usd.max(u);
                    total_abs += abs_u;
                    let whale = u >= whale_thresh;

                    if idx < 12 {
                        blocks.push(MboQueueBlock {
                            usd: u,
                            units: ord.size_units,
                            absorbed_usd: abs_u,
                            pct_of_level: ((u / total_usd.max(1e-9)) * 100.0).min(100.0),
                            trader_id: ord.trader_id,
                            is_whale_single: whale,
                            is_jit: ord.is_jit,
                        });
                    } else if let Some(last_blk) = blocks.last_mut() {
                        last_blk.usd += u;
                        last_blk.units += ord.size_units;
                        last_blk.absorbed_usd += abs_u;
                        last_blk.pct_of_level = ((last_blk.usd / total_usd.max(1e-9)) * 100.0).min(100.0);
                        last_blk.is_whale_single = last_blk.is_whale_single || whale;
                    }
                }
            }

            rows.push(MboDomRow {
                price: px,
                is_bid,
                total_usd,
                cum_usd: cum,
                level_pct: ((total_usd / max_lvl_usd) * 100.0).min(100.0),
                order_count,
                max_single_usd,
                absorbed_usd: total_abs,
                has_whale_order: max_single_usd >= whale_thresh || total_usd >= whale_thresh,
                blocks,
            });
        }
        rows
    };

    // Asks: lowest price first (closest to mid); Bids: highest price first (closest to mid)
    let ask_vec: Vec<(i64, (f64, Vec<&MboOrderInput>))> = ask_map.into_iter().collect();
    let bid_vec: Vec<(i64, (f64, Vec<&MboOrderInput>))> = bid_map.into_iter().rev().collect();

    (build_side(ask_vec, false), build_side(bid_vec, true))
}

/// Computes 48-bin Composite Volume Profile + HVN Structural Wall Zones + LVN Vacuum Zones.
pub fn compute_aligned_dom_and_vp(
    bids: &[L2Level],
    asks: &[L2Level],
    fills: &[TimedFill],
    candles: &[OhlcvCandle],
    min_px: f64,
    max_px: f64,
) -> (Vec<AlignedDomLevel>, SessionVolumeProfile) {
    compute_hvn_structural_profile(bids, asks, fills, candles, &[], min_px, max_px)
}

pub fn compute_hvn_structural_profile(
    bids: &[L2Level],
    asks: &[L2Level],
    fills: &[TimedFill],
    candles: &[OhlcvCandle],
    mbo_orders: &[MboOrderInput],
    min_px: f64,
    max_px: f64,
) -> (Vec<AlignedDomLevel>, SessionVolumeProfile) {
    let mut dom = Vec::new();
    let mut vp_bins = Vec::new();
    let fallback_px = bids
        .first()
        .map(|b| b.price)
        .or_else(|| asks.first().map(|a| a.price))
        .unwrap_or(0.0);

    if !min_px.is_finite() || !max_px.is_finite() || max_px <= min_px {
        return (
            dom,
            SessionVolumeProfile {
                poc_price: fallback_px,
                vah_price: fallback_px,
                val_price: fallback_px,
                bins: vp_bins,
                hvn_zones: Vec::new(),
                lvn_prices: Vec::new(),
            },
        );
    }

    let dom_rows = 44usize;
    let dom_step = (max_px - min_px) / dom_rows as f64;
    let mut bid_buckets = vec![0.0_f64; dom_rows];
    let mut ask_buckets = vec![0.0_f64; dom_rows];

    for b in bids {
        if b.price.is_finite() && b.qty.is_finite() && b.price >= min_px && b.price <= max_px && b.qty > 0.0 {
            let idx = (((b.price - min_px) / dom_step).floor() as isize).clamp(0, (dom_rows - 1) as isize) as usize;
            bid_buckets[idx] += b.price * b.qty;
        }
    }
    for a in asks {
        if a.price.is_finite() && a.qty.is_finite() && a.price >= min_px && a.price <= max_px && a.qty > 0.0 {
            let idx = (((a.price - min_px) / dom_step).floor() as isize).clamp(0, (dom_rows - 1) as isize) as usize;
            ask_buckets[idx] += a.price * a.qty;
        }
    }

    let mut non_zero: Vec<f64> = bid_buckets
        .iter()
        .chain(ask_buckets.iter())
        .copied()
        .filter(|v| *v > 0.0)
        .collect();
    let avg_lvl = if non_zero.is_empty() {
        1.0
    } else {
        non_zero.iter().sum::<f64>() / non_zero.len() as f64
    };
    non_zero.sort_by(|a, b| a.total_cmp(b));
    let max_dom_usd = non_zero.last().copied().unwrap_or(1.0).max(1.0);

    let mut cum_bid = vec![0.0_f64; dom_rows];
    let mut acc_b = 0.0;
    for i in (0..dom_rows).rev() {
        acc_b += bid_buckets[i];
        cum_bid[i] = acc_b;
    }
    let mut cum_ask = vec![0.0_f64; dom_rows];
    let mut acc_a = 0.0;
    for i in 0..dom_rows {
        acc_a += ask_buckets[i];
        cum_ask[i] = acc_a;
    }

    for i in 0..dom_rows {
        let bu = bid_buckets[i];
        let au = ask_buckets[i];
        if bu <= 0.0 && au <= 0.0 {
            continue;
        }
        dom.push(AlignedDomLevel {
            price: min_px + (i as f64 + 0.5) * dom_step,
            bid_usd: bu,
            ask_usd: au,
            cum_bid_usd: cum_bid[i],
            cum_ask_usd: cum_ask[i],
            bid_pct: ((bu / max_dom_usd) * 100.0).min(100.0),
            ask_pct: ((au / max_dom_usd) * 100.0).min(100.0),
            is_wall: bu >= avg_lvl * 2.2 || au >= avg_lvl * 2.2,
        });
    }

    // 64-bin Composite Volume + Delta Profile across Last 200 Candles -> 8-10 HVN Liquidity Walls
    let vp_count = 64usize;
    let vp_step = (max_px - min_px) / vp_count as f64;
    let mut vp_buy = vec![0.0_f64; vp_count];
    let mut vp_sell = vec![0.0_f64; vp_count];

    let win_start = candles.len().saturating_sub(200);
    for c in &candles[win_start..] {
        if !c.h.is_finite() || !c.l.is_finite() || !c.c.is_finite() || !c.v.is_finite() || c.v <= 0.0 {
            continue;
        }
        let range = (c.h - c.l).max(vp_step * 0.5);
        let bull_share = ((c.c - c.l) / range).clamp(0.15, 0.85);
        let usd = ((c.h + c.l + c.c) / 3.0) * c.v;
        // Distribute candle volume across the 3 key structural levels (low, typical, high)
        let samples = [(c.l + range * 0.2, 0.25), ((c.h + c.l + c.c) / 3.0, 0.50), (c.h - range * 0.2, 0.25)];
        for (px, w) in samples {
            if px >= min_px && px <= max_px {
                let idx = (((px - min_px) / vp_step).floor() as isize).clamp(0, (vp_count - 1) as isize) as usize;
                let slice_usd = usd * w;
                vp_buy[idx] += slice_usd * bull_share;
                vp_sell[idx] += slice_usd * (1.0 - bull_share);
            }
        }
    }

    for f in fills {
        if f.price.is_finite() && f.size.is_finite() && f.price >= min_px && f.price <= max_px && f.size > 0.0 {
            let idx = (((f.price - min_px) / vp_step).floor() as isize).clamp(0, (vp_count - 1) as isize) as usize;
            let usd = f.price * f.size * 1.5;
            if f.is_buy {
                vp_buy[idx] += usd;
            } else {
                vp_sell[idx] += usd;
            }
        }
    }

    let totals: Vec<f64> = vp_buy.iter().zip(vp_sell.iter()).map(|(b, s)| b + s).collect();
    let max_vp = totals.iter().copied().fold(1e-9_f64, f64::max);
    let total_sum: f64 = totals.iter().sum();

    // 3-point Gaussian smoothing for noise-free HVN peak & LVN valley detection
    let mut smoothed = vec![0.0_f64; vp_count];
    for i in 0..vp_count {
        let prev = if i > 0 { totals[i - 1] } else { totals[i] };
        let next = if i + 1 < vp_count { totals[i + 1] } else { totals[i] };
        smoothed[i] = 0.25 * prev + 0.50 * totals[i] + 0.25 * next;
    }

    let mut active_smoothed: Vec<f64> = smoothed.iter().copied().filter(|v| *v > 0.0).collect();
    active_smoothed.sort_by(|a, b| a.total_cmp(b));
    let med_v = median_sorted(&active_smoothed);
    let hvn_thresh = med_v * 1.12;

    let poc_idx = totals
        .iter()
        .enumerate()
        .max_by(|a, b| a.1.total_cmp(b.1))
        .map(|(i, _)| i)
        .unwrap_or(vp_count / 2);

    // 70% Value Area outward from POC
    let mut lo = poc_idx;
    let mut hi = poc_idx;
    let mut va_acc = totals[poc_idx];
    let va_target = total_sum * 0.70;
    for _ in 0..vp_count {
        if va_acc >= va_target || (lo == 0 && hi + 1 >= vp_count) {
            break;
        }
        let down_vol = if lo > 0 { totals[lo - 1] } else { -1.0 };
        let up_vol = if hi + 1 < vp_count { totals[hi + 1] } else { -1.0 };
        if up_vol >= down_vol && hi + 1 < vp_count {
            hi += 1;
            va_acc += totals[hi];
        } else if lo > 0 {
            lo -= 1;
            va_acc += totals[lo];
        }
    }

    // Extract 8-10 well-spaced HVN Liquidity Wall Zones (>= 2 bins apart)
    let mut raw_peaks: Vec<(usize, f64)> = Vec::new();
    for i in 1..(vp_count - 1) {
        if i == poc_idx {
            continue;
        }
        if smoothed[i] >= smoothed[i - 1]
            && smoothed[i] >= smoothed[i + 1]
            && smoothed[i] >= hvn_thresh
            && smoothed[i] > 0.0
        {
            raw_peaks.push((i, smoothed[i]));
        }
    }
    raw_peaks.sort_by(|a, b| b.1.total_cmp(&a.1));

    let mut peak_indices = vec![poc_idx];
    for (pk, _) in raw_peaks {
        if peak_indices.iter().all(|&prev| (pk as isize - prev as isize).abs() >= 2) {
            peak_indices.push(pk);
            if peak_indices.len() >= 10 {
                break;
            }
        }
    }

    let mut is_hvn_bin = vec![false; vp_count];
    let mut hvn_zones = Vec::new();
    for &pk in &peak_indices {
        if totals[pk] <= 0.0 {
            continue;
        }
        is_hvn_bin[pk] = true;
        let shelf_floor = smoothed[pk] * 0.72;
        let z_lo = if pk > 0 && smoothed[pk - 1] >= shelf_floor { pk - 1 } else { pk };
        let z_hi = if pk + 1 < vp_count && smoothed[pk + 1] >= shelf_floor { pk + 1 } else { pk };
        is_hvn_bin[z_lo] = true;
        is_hvn_bin[z_hi] = true;

        let p_low = min_px + (z_lo as f64) * vp_step;
        let p_high = min_px + ((z_hi + 1) as f64) * vp_step;
        let p_mid = min_px + (pk as f64 + 0.5) * vp_step;
        let mut z_buy = 0.0;
        let mut z_sell = 0.0;
        for b_idx in z_lo..=z_hi {
            z_buy += vp_buy[b_idx];
            z_sell += vp_sell[b_idx];
        }
        let z_tot = (z_buy + z_sell).max(1e-9);
        let mbo_conf: f64 = mbo_orders
            .iter()
            .filter(|o| o.price >= p_low && o.price <= p_high && o.size_units > 0.0)
            .map(|o| o.price * o.size_units)
            .sum();

        hvn_zones.push(HvnWallZone {
            price_low: p_low,
            price_high: p_high,
            price_mid: p_mid,
            total_usd: z_tot,
            buy_usd: z_buy,
            sell_usd: z_sell,
            delta_pct: ((z_buy - z_sell) / z_tot) * 100.0,
            prominence: (smoothed[pk] / max_vp).clamp(0.2, 1.0),
            is_poc: pk == poc_idx,
            mbo_confluence_usd: mbo_conf,
        });
    }

    hvn_zones.sort_by(|a, b| {
        b.is_poc
            .cmp(&a.is_poc)
            .then_with(|| b.total_usd.total_cmp(&a.total_usd))
    });
    hvn_zones.truncate(10);

    // LVN Vacuum levels (local minima inside Value Area)
    let mut lvns: Vec<(usize, f64)> = Vec::new();
    for i in (lo.max(1))..(hi.min(vp_count - 1)) {
        if smoothed[i] > 0.0 && smoothed[i] < smoothed[i - 1] && smoothed[i] < smoothed[i + 1] {
            lvns.push((i, smoothed[i]));
        }
    }
    lvns.sort_by(|a, b| a.1.total_cmp(&b.1));
    let lvn_prices: Vec<f64> = lvns
        .into_iter()
        .take(3)
        .map(|(idx, _)| min_px + (idx as f64 + 0.5) * vp_step)
        .collect();

    for i in 0..vp_count {
        vp_bins.push(VpBin {
            price: min_px + (i as f64 + 0.5) * vp_step,
            buy_usd: vp_buy[i],
            sell_usd: vp_sell[i],
            total_usd: totals[i],
            pct_of_max: ((totals[i] / max_vp) * 100.0).min(100.0),
            is_hvn: is_hvn_bin[i],
        });
    }

    let poc_price = min_px + (poc_idx as f64 + 0.5) * vp_step;
    let vah_price = min_px + (hi as f64 + 1.0) * vp_step;
    let val_price = min_px + (lo as f64) * vp_step;

    (
        dom,
        SessionVolumeProfile {
            poc_price,
            vah_price,
            val_price,
            bins: vp_bins,
            hvn_zones,
            lvn_prices,
        },
    )
}

/// Computes full DeepCharts-grade orderflow bundle (HVN Walls + Heavy Absorption + Big Trades + MBO FIFO DOM).
#[allow(clippy::too_many_arguments)]
pub fn compute_orderflow_chart_bundle(
    candles: &[OhlcvCandle],
    fills: &[TimedFill],
    snapshots: &[L2BookSnapshot],
    mbo_orders: &[MboOrderInput],
    usd_tick_size: f64,
    min_px: f64,
    max_px: f64,
    min_whale_usd: f64,
    min_wall_persistence: u32,
) -> OrderflowChartBundle {
    let latest = snapshots.last();
    let bids = latest.map(|s| s.bids.as_slice()).unwrap_or(&[]);
    let asks = latest.map(|s| s.asks.as_slice()).unwrap_or(&[]);

    let best_bid = bids.first().map(|b| b.price).unwrap_or(0.0);
    let best_ask = asks.first().map(|a| a.price).unwrap_or(0.0);
    let mid_px = if best_bid > 0.0 && best_ask > 0.0 {
        (best_bid + best_ask) * 0.5
    } else {
        candles.last().map(|c| c.c).unwrap_or((min_px + max_px) * 0.5)
    };

    let win_start = candles.len().saturating_sub(200);
    let win_candles = &candles[win_start..];
    let mut win_lo = f64::INFINITY;
    let mut win_hi = f64::NEG_INFINITY;
    for c in win_candles {
        if c.l.is_finite() && c.l > 0.0 && c.l < win_lo {
            win_lo = c.l;
        }
        if c.h.is_finite() && c.h > win_hi {
            win_hi = c.h;
        }
    }
    let (hvn_min_px, hvn_max_px) = if win_lo.is_finite() && win_hi.is_finite() && win_hi > win_lo {
        ((win_lo * 0.997).max(1e-6), win_hi * 1.003)
    } else {
        (min_px, max_px)
    };

    let (big_trades, whale_threshold_usd) = detect_big_trades(candles, fills, min_whale_usd);
    let absorptions = detect_heavy_absorption(candles, fills, bids, asks, mbo_orders);
    let session_walls = compute_session_liquidity_walls(
        snapshots,
        candles,
        usd_tick_size,
        mid_px,
        min_wall_persistence,
    );
    let (mbo_asks, mbo_bids) = compute_mbo_dom_ladder(mbo_orders, bids, asks, usd_tick_size);
    let (dom_levels, volume_profile) = compute_hvn_structural_profile(
        bids, asks, fills, win_candles, mbo_orders, hvn_min_px, hvn_max_px,
    );

    OrderflowChartBundle {
        big_trades,
        absorptions,
        session_walls,
        dom_levels,
        mbo_asks,
        mbo_bids,
        volume_profile,
        whale_threshold_usd,
    }
}
