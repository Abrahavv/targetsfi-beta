use serde::{Deserialize, Serialize};
use std::{collections::HashMap, sync::Arc, time::Duration};
use targetsfi_quant::{
    build_leverage_pools, compute_liq_map_bins, compute_microstructure, compute_pair_analytics,
    compute_real_orderflow_profile, CandlePoint, FillEvent, L2Level, LiqMapBinResult, LiqPool,
    OhlcvCandle, PairAnalytics,
};
use tokio::sync::RwLock;

const CORE_HEATMAP_SYMBOLS: [&str; 4] = ["BTC", "ETH", "SOL", "HYPE"];
const PHOENIX_SCAN_SYMBOLS: [&str; 9] = ["SOL", "ETH", "BTC", "GOLD", "NVDA", "QQQ", "SPCX", "TSLA", "HYPE"];
pub const PHOENIX_API_BASE: &str = "https://perp-api.phoenix.trade";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BookLevelUsd {
    pub p: f64,
    pub usd: f64,
    pub side: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MarketDeltaSnapshot {
    pub symbol: String,
    pub price: f64,
    pub cvd_usd: f64,
    pub obi_pct: i64,
    pub poc_price: f64,
    pub absorption_state: String,
    pub nearest_bid_wall: f64,
    pub nearest_ask_wall: f64,
    pub fills_count: usize,
    pub updated_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LiquiditySnapshot {
    pub symbol: String,
    pub tf: String,
    pub price: f64,
    pub change_24h_pct: f64,
    pub depth_usd: f64,
    pub top_wall: f64,
    pub nearest_bid_wall: f64,
    pub nearest_ask_wall: f64,
    pub candles: Vec<OhlcvCandle>,
    pub pools: Vec<LiqPool>,
    pub map_bins: LiqMapBinResult,
    pub real_l2_bins: LiqMapBinResult,
    pub updated_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScannerPairEntry {
    pub id: String,
    pub long_sym: String,
    pub short_sym: String,
    pub suggest_invert: bool,
    pub edge_score: f64,
    pub analytics: PairAnalytics,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct MarketCache {
    pub icons: HashMap<String, String>,
    pub prices: HashMap<String, f64>,
    pub liquidity: HashMap<String, LiquiditySnapshot>,
    pub market_delta: HashMap<String, MarketDeltaSnapshot>,
    pub scanner_top5: Vec<ScannerPairEntry>,
    pub updated_ms: u64,
}

pub type SharedMarketCache = Arc<RwLock<MarketCache>>;

fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

async fn fetch_binance_klines(
    http: &reqwest::Client,
    sym: &str,
    interval: &str,
    limit: usize,
) -> Vec<OhlcvCandle> {
    if sym == "HYPE" {
        return Vec::new();
    }
    let url = format!(
        "https://fapi.binance.com/fapi/v1/klines?symbol={}USDT&interval={}&limit={}",
        sym, interval, limit
    );
    let Ok(resp) = http.get(&url).send().await else {
        return Vec::new();
    };
    let Ok(rows) = resp.json::<Vec<Vec<serde_json::Value>>>().await else {
        return Vec::new();
    };
    rows.into_iter()
        .filter_map(|k| {
            let t = k.first()?.as_i64()?;
            let o = k.get(1)?.as_str()?.parse::<f64>().ok()?;
            let h = k.get(2)?.as_str()?.parse::<f64>().ok()?;
            let l = k.get(3)?.as_str()?.parse::<f64>().ok()?;
            let c = k.get(4)?.as_str()?.parse::<f64>().ok()?;
            let v = k.get(7)?.as_str()?.parse::<f64>().ok()?;
            Some(OhlcvCandle { t, o, h, l, c, v })
        })
        .collect()
}

async fn fetch_hyperliquid_candles(
    http: &reqwest::Client,
    sym: &str,
    interval: &str,
    limit: usize,
) -> Vec<OhlcvCandle> {
    let candle_ms: i64 = match interval {
        "1h" => 3_600_000,
        "15m" => 900_000,
        _ => 300_000,
    };
    let end_time = now_ms() as i64;
    let start_time = end_time - (limit as i64 * candle_ms);
    let body = serde_json::json!({
        "type": "candleSnapshot",
        "req": { "coin": sym, "interval": interval, "startTime": start_time, "endTime": end_time }
    });
    let Ok(resp) = http
        .post("https://api.hyperliquid.xyz/info")
        .json(&body)
        .send()
        .await
    else {
        return Vec::new();
    };
    let Ok(rows) = resp.json::<Vec<serde_json::Value>>().await else {
        return Vec::new();
    };
    rows.into_iter()
        .filter_map(|k| {
            let t = k.get("t")?.as_i64()?;
            let o = k.get("o")?.as_str()?.parse::<f64>().ok()?;
            let h = k.get("h")?.as_str()?.parse::<f64>().ok()?;
            let l = k.get("l")?.as_str()?.parse::<f64>().ok()?;
            let c = k.get("c")?.as_str()?.parse::<f64>().ok()?;
            let base_v = k.get("v")?.as_str()?.parse::<f64>().ok()?;
            Some(OhlcvCandle {
                t,
                o,
                h,
                l,
                c,
                v: base_v * c,
            })
        })
        .collect()
}

async fn fetch_combined_book(http: &reqwest::Client, sym: &str) -> Vec<BookLevelUsd> {
    let mut out = Vec::new();

    if sym != "HYPE" {
        let b_url = format!("https://fapi.binance.com/fapi/v1/depth?symbol={}USDT&limit=500", sym);
        if let Ok(resp) = http.get(&b_url).send().await {
            if let Ok(d) = resp.json::<serde_json::Value>().await {
                for (key, side) in [("bids", "bid"), ("asks", "ask")] {
                    if let Some(arr) = d.get(key).and_then(|v| v.as_array()) {
                        for lv in arr {
                            let p = lv.get(0).and_then(|v| v.as_str()).and_then(|s| s.parse::<f64>().ok()).unwrap_or(0.0);
                            let q = lv.get(1).and_then(|v| v.as_str()).and_then(|s| s.parse::<f64>().ok()).unwrap_or(0.0);
                            if p > 0.0 && q > 0.0 {
                                out.push(BookLevelUsd { p, usd: p * q, side: side.into() });
                            }
                        }
                    }
                }
            }
        }
    }

    let hl_body = serde_json::json!({ "type": "l2Book", "coin": sym });
    if let Ok(resp) = http
        .post("https://api.hyperliquid.xyz/info")
        .json(&hl_body)
        .send()
        .await
    {
        if let Ok(d) = resp.json::<serde_json::Value>().await {
            if let Some(levels) = d.get("levels").and_then(|v| v.as_array()) {
                for (idx, side) in [(0, "bid"), (1, "ask")] {
                    if let Some(arr) = levels.get(idx).and_then(|v| v.as_array()) {
                        for lv in arr {
                            let p = lv.get("px").and_then(|v| v.as_str()).and_then(|s| s.parse::<f64>().ok()).unwrap_or(0.0);
                            let q = lv.get("sz").and_then(|v| v.as_str()).and_then(|s| s.parse::<f64>().ok()).unwrap_or(0.0);
                            if p > 0.0 && q > 0.0 {
                                out.push(BookLevelUsd { p, usd: p * q, side: side.into() });
                            }
                        }
                    }
                }
            }
        }
    }

    out
}

async fn fetch_phoenix_candles(
    http: &reqwest::Client,
    sym: &str,
    timeframe: &str,
    limit: usize,
) -> Vec<CandlePoint> {
    let url = format!(
        "{PHOENIX_API_BASE}/v1/candles/{sym}?timeframe={timeframe}&limit={limit}"
    );
    let Ok(resp) = http.get(&url).send().await else {
        return Vec::new();
    };
    let Ok(rows) = resp.json::<Vec<serde_json::Value>>().await else {
        return Vec::new();
    };
    rows.into_iter()
        .filter_map(|row| {
            let time = row.get("time")?.as_u64()?;
            let close = row
                .get("close")
                .and_then(|v| v.as_f64().or_else(|| v.as_str()?.parse::<f64>().ok()))?;
            if close.is_finite() && close > 0.0 {
                Some(CandlePoint { time, close })
            } else {
                None
            }
        })
        .collect()
}

async fn fetch_phoenix_book_and_fills(
    http: &reqwest::Client,
    sym: &str,
) -> (Vec<L2Level>, Vec<L2Level>, Vec<FillEvent>) {
    let ob_url = format!("{PHOENIX_API_BASE}/v1/view/orderbook/{sym}");
    let fills_url = format!("{PHOENIX_API_BASE}/v1/trades/{sym}/fills?limit=100");
    let (ob_res, fills_res) = tokio::join!(http.get(&ob_url).send(), http.get(&fills_url).send());

    let mut bids = Vec::new();
    let mut asks = Vec::new();
    if let Ok(resp) = ob_res {
        if let Ok(json) = resp.json::<serde_json::Value>().await {
            let parse_side = |key: &str, out: &mut Vec<L2Level>| {
                if let Some(arr) = json.get(key).and_then(|v| v.as_array()) {
                    for lv in arr.iter().take(40) {
                        let p = lv.get(0).and_then(|v| v.as_f64().or_else(|| v.as_str()?.parse::<f64>().ok())).unwrap_or(0.0);
                        let q = lv.get(1).and_then(|v| v.as_f64().or_else(|| v.as_str()?.parse::<f64>().ok())).unwrap_or(0.0);
                        if p.is_finite() && q.is_finite() && p > 0.0 && q > 0.0 {
                            out.push(L2Level { price: p, qty: q });
                        }
                    }
                }
            };
            parse_side("bids", &mut bids);
            parse_side("asks", &mut asks);
        }
    }

    let mut fills = Vec::new();
    if let Ok(resp) = fills_res {
        if let Ok(json) = resp.json::<serde_json::Value>().await {
            if let Some(arr) = json.get("data").and_then(|v| v.as_array()) {
                for f in arr {
                    let px = f.get("price").and_then(|v| v.as_f64().or_else(|| v.as_str()?.parse::<f64>().ok())).unwrap_or(0.0);
                    let base_signed = f.get("baseQty").and_then(|v| v.as_f64().or_else(|| v.as_str()?.parse::<f64>().ok())).unwrap_or(0.0);
                    if px.is_finite() && base_signed.is_finite() && px > 0.0 && base_signed.abs() > 0.0 {
                        fills.push(FillEvent {
                            price: px,
                            size: base_signed.abs(),
                            is_buy: base_signed > 0.0,
                        });
                    }
                }
            }
        }
    }

    (bids, asks, fills)
}

async fn refresh_phoenix_metadata(http: &reqwest::Client, cache: &SharedMarketCache) {
    let url = format!("{PHOENIX_API_BASE}/v1/exchange/snapshot");
    let Ok(resp) = http.get(&url).send().await else {
        return;
    };
    let Ok(json) = resp.json::<serde_json::Value>().await else {
        return;
    };
    let Some(markets) = json.get("markets").and_then(|v| v.as_array()) else {
        return;
    };

    let mut icons = HashMap::new();
    for m in markets {
        let sym = m.get("symbol").and_then(|v| v.as_str()).unwrap_or("").to_uppercase();
        let logo = m
            .get("metadata")
            .and_then(|md| md.get("logoUri").or_else(|| md.get("iconUrl")))
            .and_then(|v| v.as_str())
            .or_else(|| m.get("logoUri").and_then(|v| v.as_str()));
        if !sym.is_empty() {
            let resolved = logo
                .map(|s| s.to_string())
                .unwrap_or_else(|| format!("https://phoenix.trade/assets/tokens/{}.svg", sym.to_lowercase()));
            icons.insert(sym, resolved);
        }
    }

    if !icons.is_empty() {
        let mut w = cache.write().await;
        w.icons.extend(icons);
    }
}

async fn refresh_liquidity_and_scanner(http: &reqwest::Client, cache: &SharedMarketCache) {
    let mut candle_1h_map: HashMap<String, Vec<CandlePoint>> = HashMap::new();
    let mut liq_updates = HashMap::new();
    let mut price_updates = HashMap::new();

    for sym in CORE_HEATMAP_SYMBOLS {
        let (bn_1h, hl_1h, book) = tokio::join!(
            fetch_binance_klines(http, sym, "1h", 120),
            fetch_hyperliquid_candles(http, sym, "1h", 120),
            fetch_combined_book(http, sym),
        );

        let candles = if !bn_1h.is_empty() { bn_1h } else { hl_1h };
        let price = candles.last().map(|c| c.c).unwrap_or(0.0);
        let first_open = candles.first().map(|c| c.o).unwrap_or(price);
        let chg_24h = if candles.len() >= 24 && candles[candles.len() - 24].o > 0.0 {
            let o24 = candles[candles.len() - 24].o;
            ((price - o24) / o24) * 100.0
        } else if first_open > 0.0 {
            ((price - first_open) / first_open) * 100.0
        } else {
            0.0
        };

        let mut depth_usd = 0.0;
        let mut top_wall = 0.0;
        let mut top_wall_usd = 0.0;
        let mut bid_wall = 0.0;
        let mut bid_wall_usd = 0.0;
        let mut ask_wall = 0.0;
        let mut ask_wall_usd = 0.0;

        for lv in &book {
            depth_usd += lv.usd;
            if lv.usd > top_wall_usd {
                top_wall_usd = lv.usd;
                top_wall = lv.p;
            }
            if lv.side == "bid" && lv.p <= price && lv.usd > bid_wall_usd {
                bid_wall_usd = lv.usd;
                bid_wall = lv.p;
            }
            if lv.side == "ask" && lv.p >= price && lv.usd > ask_wall_usd {
                ask_wall_usd = lv.usd;
                ask_wall = lv.p;
            }
        }

        let raw_bids: Vec<L2Level> = book
            .iter()
            .filter(|lv| lv.side == "bid" && lv.p > 0.0)
            .map(|lv| L2Level { price: lv.p, qty: lv.usd / lv.p })
            .collect();
        let raw_asks: Vec<L2Level> = book
            .iter()
            .filter(|lv| lv.side == "ask" && lv.p > 0.0)
            .map(|lv| L2Level { price: lv.p, qty: lv.usd / lv.p })
            .collect();

        let pools = build_leverage_pools(&candles, "1D");
        let map_bins = compute_liq_map_bins(&pools, price, 0.12, 200);
        let real_l2_bins = compute_real_orderflow_profile(&raw_bids, &raw_asks, &[], price, 0.12, 200);

        if price > 0.0 {
            price_updates.insert(sym.to_string(), price);
        }
        candle_1h_map.insert(
            sym.to_string(),
            candles
                .iter()
                .map(|c| CandlePoint {
                    time: c.t.max(0) as u64,
                    close: c.c,
                })
                .collect(),
        );

        liq_updates.insert(
            format!("{sym}:1D"),
            LiquiditySnapshot {
                symbol: sym.to_string(),
                tf: "1D".into(),
                price,
                change_24h_pct: chg_24h,
                depth_usd,
                top_wall,
                nearest_bid_wall: bid_wall,
                nearest_ask_wall: ask_wall,
                candles,
                pools,
                map_bins,
                real_l2_bins,
                updated_ms: now_ms(),
            },
        );
    }

    let mut delta_updates = HashMap::new();
    for phx_sym in PHOENIX_SCAN_SYMBOLS {
        let (phx_candles, (phx_bids, phx_asks, phx_fills)) = tokio::join!(
            fetch_phoenix_candles(http, phx_sym, "1h", 96),
            fetch_phoenix_book_and_fills(http, phx_sym),
        );
        if phx_candles.len() >= 12 {
            if let Some(last) = phx_candles.last() {
                price_updates.insert(phx_sym.to_string(), last.close);
            }
            candle_1h_map.insert(phx_sym.to_string(), phx_candles);
        }

        if !phx_bids.is_empty() || !phx_asks.is_empty() || !phx_fills.is_empty() {
            let micro = compute_microstructure(&phx_bids, &phx_asks, &phx_fills);
            let px = if micro.mid > 0.0 {
                micro.mid
            } else {
                price_updates.get(phx_sym).copied().unwrap_or(0.0)
            };
            let bid_wall = phx_bids
                .iter()
                .max_by(|a, b| (a.price * a.qty).total_cmp(&(b.price * b.qty)))
                .map(|l| l.price)
                .unwrap_or(0.0);
            let ask_wall = phx_asks
                .iter()
                .max_by(|a, b| (a.price * a.qty).total_cmp(&(b.price * b.qty)))
                .map(|l| l.price)
                .unwrap_or(0.0);
            delta_updates.insert(
                phx_sym.to_string(),
                MarketDeltaSnapshot {
                    symbol: phx_sym.to_string(),
                    price: px,
                    cvd_usd: micro.cvd_delta_usd as f64,
                    obi_pct: micro.obi_pct,
                    poc_price: micro.poc_price,
                    absorption_state: micro.absorption_state,
                    nearest_bid_wall: bid_wall,
                    nearest_ask_wall: ask_wall,
                    fills_count: phx_fills.len(),
                    updated_ms: now_ms(),
                },
            );
        }
    }

    let pairs = [
        ("sol-eth", "SOL", "ETH"),
        ("btc-gold", "BTC", "GOLD"),
        ("nvda-qqq", "NVDA", "QQQ"),
        ("spcx-tsla", "SPCX", "TSLA"),
        ("hype-sol", "HYPE", "SOL"),
    ];

    let mut scanner = Vec::new();
    for (id, a, b) in pairs {
        if let (Some(ca), Some(cb)) = (candle_1h_map.get(a), candle_1h_map.get(b)) {
            if !ca.is_empty() && !cb.is_empty() {
                let live_a = price_updates.get(a).copied();
                let live_b = price_updates.get(b).copied();
                let analytics = compute_pair_analytics(ca, cb, live_a, live_b);
                let cost_hurdle_bps = 14.0;
                let net_rev_bps = (analytics.expected_reversion_bps - cost_hurdle_bps).max(0.0);
                let regime_mult = if analytics.is_mean_reverting { 1.0 } else { 0.10 };
                let hurst_weight = (1.0 - analytics.hurst).clamp(0.10, 0.85);
                let hl_denom = analytics.half_life_hours.max(2.0).sqrt();
                let edge_score = if analytics.recommended_invert.is_some() && net_rev_bps > 0.0 {
                    10.0 + ((net_rev_bps / 25.0) * hurst_weight * regime_mult) / hl_denom
                } else {
                    (analytics.z_score.abs() * hurst_weight * regime_mult) / hl_denom
                };
                scanner.push(ScannerPairEntry {
                    id: id.into(),
                    long_sym: a.into(),
                    short_sym: b.into(),
                    suggest_invert: analytics.recommended_invert.unwrap_or(analytics.z_score > 0.0),
                    edge_score,
                    analytics,
                });
            }
        }
    }
    scanner.sort_by(|x, y| {
        y.edge_score
            .partial_cmp(&x.edge_score)
            .unwrap_or(std::cmp::Ordering::Equal)
    });

    let mut w = cache.write().await;
    w.prices.extend(price_updates);
    w.liquidity.extend(liq_updates);
    w.market_delta.extend(delta_updates);
    if !scanner.is_empty() {
        w.scanner_top5 = scanner;
    }
    w.updated_ms = now_ms();
}

pub fn spawn_ingestor(http: reqwest::Client, cache: SharedMarketCache) {
    tokio::spawn(async move {
        refresh_phoenix_metadata(&http, &cache).await;
        loop {
            refresh_liquidity_and_scanner(&http, &cache).await;
            tokio::time::sleep(Duration::from_secs(12)).await;
        }
    });
}
