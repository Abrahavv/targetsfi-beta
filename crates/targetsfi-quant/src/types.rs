use serde::{Deserialize, Serialize};

/// Price in Phoenix integer ticks (1 tick = usd_tick_size).
pub type PriceTicks = u64;
/// Basis points (1 bps = 0.01%).
pub type Bps = i64;
/// Micro-USDC (1 USDC = 1_000_000).
pub type MicroUsdc = i64;
/// Base asset lots scaled by 10^base_lots_decimals.
pub type BaseLots = u64;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Side {
    Buy,
    Sell,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum OptionDirection {
    Call,
    Put,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ExecutionStyle {
    Fok,
    Maker,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum WeightingMode {
    Beta,
    Equal,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MarketSpec {
    pub symbol: String,
    pub usd_tick_size: f64,
    pub base_lots_decimals: u32,
    pub taker_fee_bps: f64,
    pub maker_fee_bps: f64,
    pub max_leverage: u32,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct L2Level {
    pub price: f64,
    pub qty: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VwapResult {
    pub vwap_px: f64,
    pub worst_px: f64,
    pub impact_bps: f64,
    pub coverage_pct: f64,
    pub levels_consumed: usize,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct CandlePoint {
    pub time: u64,
    pub close: f64,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct FillEvent {
    pub price: f64,
    pub size: f64,
    pub is_buy: bool,
}

/// Converts USD price to integer ticks with rounding >= 1.
#[inline]
pub fn usd_to_ticks(price_usd: f64, usd_tick_size: f64) -> PriceTicks {
    if !price_usd.is_finite() || price_usd <= 0.0 {
        return 1;
    }
    let tick = if usd_tick_size.is_finite() && usd_tick_size > 0.0 {
        usd_tick_size
    } else {
        0.01
    };
    let ratio = price_usd / tick;
    if !ratio.is_finite() {
        return 1;
    }
    (ratio.round().clamp(1.0, u64::MAX as f64)) as u64
}

/// Snaps USD price to nearest valid Phoenix tick.
#[inline]
pub fn snap_usd_to_tick(price_usd: f64, usd_tick_size: f64) -> f64 {
    if !price_usd.is_finite() || price_usd <= 0.0 {
        return 0.0;
    }
    let tick = if usd_tick_size.is_finite() && usd_tick_size > 0.0 {
        usd_tick_size
    } else {
        0.01
    };
    let snapped = (price_usd / tick).round() * tick;
    if snapped.is_finite() { snapped } else { 0.0 }
}
