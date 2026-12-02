mod ingestor;
mod solana_tx;

use axum::{
    extract::{DefaultBodyLimit, Path, State},
    http::{header, HeaderValue, Method, StatusCode},
    routing::{get, post},
    Json, Router,
};
use ingestor::{
    spawn_ingestor, LiquiditySnapshot, MarketCache, MarketDeltaSnapshot, ScannerPairEntry,
    SharedMarketCache,
};
use serde::{Deserialize, Serialize};
use solana_tx::{get_account_summary, get_latest_blockhash, post_simulate_tx};
use std::{collections::HashMap, net::SocketAddr, sync::Arc};
use targetsfi_quant::{
    build_leverage_pools, compute_cme_futures, compute_compound_interest, compute_ev_and_kelly,
    compute_forex_lotaje, compute_journal_metrics, compute_liq_map_bins, compute_microstructure,
    compute_option_plan, compute_pair_analytics, compute_perp_risk, compute_synthetic_pair_plan,
    compute_target_perp_order_plan, evaluate_targets_portfolio, CandlePoint, CmeFuturesResult,
    CompoundInterestResult, EvKellyResult, ExecutionStyle, FillEvent, ForexLotResult,
    JournalMetrics, JournalTradeInput, L2Level, LiqMapBinResult, LiqPool, MarketSpec,
    MicrostructureSnapshot, OhlcvCandle, OptionDirection, OptionPlanResult, PairAnalytics,
    PairPlanResult, PerpRiskResult, Side, TargetAssetInput, TargetPerpOrderPlan,
    TargetsPortfolioSummary, WeightingMode,
};
use tokio::sync::RwLock;
use tower_http::cors::{AllowOrigin, CorsLayer};

const MAX_BODY_BYTES: usize = 512 * 1024;
const MAX_CANDLES: usize = 2_000;
const MAX_POOLS: usize = 20_000;
const MAX_BOOK_LEVELS: usize = 2_000;
const MAX_JOURNAL_TRADES: usize = 50_000;
const MAX_TARGET_ASSETS: usize = 1_000;

#[derive(Clone)]
pub struct AppState {
    pub http: reqwest::Client,
    pub cache: SharedMarketCache,
}

#[derive(Serialize)]
struct HealthResponse {
    ok: bool,
    service: &'static str,
    cached_liquidity: usize,
    cached_icons: usize,
}

#[derive(Deserialize)]
struct PairPlanRequest {
    market_a: MarketSpec,
    market_b: MarketSpec,
    asks_a: Vec<L2Level>,
    bids_b: Vec<L2Level>,
    ols_beta: f64,
    margin_usd: f64,
    leverage: u32,
    weighting: WeightingMode,
    style: ExecutionStyle,
    analytics: Option<PairAnalytics>,
    max_impact_bps: Option<f64>,
    allow_override: Option<bool>,
}

#[derive(Serialize)]
struct AgentOpportunityItem {
    pair_id: String,
    action: &'static str,
    risk_gate_passed: bool,
    recommended_long: Option<String>,
    recommended_short: Option<String>,
    confidence: f64,
    z_score: f64,
    hurst: f64,
    half_life_hours: f64,
    ols_beta: f64,
    expected_reversion_bps: f64,
    net_edge_est_bps: f64,
    regime_label: String,
}

#[derive(Serialize)]
struct AgentOpportunitiesResponse {
    as_of_ts_ms: u64,
    venue: &'static str,
    custody: &'static str,
    opportunities: Vec<AgentOpportunityItem>,
}

#[derive(Deserialize)]
struct OptionPlanRequest {
    market: MarketSpec,
    direction: OptionDirection,
    collateral_usdc: f64,
    leverage: u32,
    tp_pct: f64,
    entry_price_usd: f64,
    bids: Vec<L2Level>,
    asks: Vec<L2Level>,
    max_vwap_impact_bps: Option<f64>,
    funding_apr_pct: Option<f64>,
}

#[derive(Deserialize)]
struct BuildTargetOrderRequest {
    market: MarketSpec,
    side: Side,
    bids: Vec<L2Level>,
    asks: Vec<L2Level>,
    style: ExecutionStyle,
    account_equity_usd: f64,
    daily_target_usd: f64,
    daily_realized_pnl_usd: f64,
    max_daily_loss_usd: f64,
    trade_target_usd: f64,
    trade_risk_usd: f64,
    leverage_cap: u32,
    tp_weights: Option<[u32; 3]>,
    flight_fee_bps: Option<f64>,
    max_impact_bps: Option<f64>,
    lock_on_daily_goal: Option<bool>,
    limit_price_override: Option<f64>,
}

#[derive(Serialize)]
struct AgentTargetOrderResponse {
    plan: TargetPerpOrderPlan,
    flight_builder_authority: Option<String>,
    venue: &'static str,
}

#[derive(Serialize)]
struct AgentTraderScoreResponse {
    wallet: String,
    verified_fills: usize,
    allocatable: bool,
    metrics: JournalMetrics,
}

#[derive(Deserialize)]
struct PairAnalyticsRequest {
    candles_a: Vec<CandlePoint>,
    candles_b: Vec<CandlePoint>,
    live_px_a: Option<f64>,
    live_px_b: Option<f64>,
}

#[derive(Deserialize)]
struct MicrostructureRequest {
    bids: Vec<L2Level>,
    asks: Vec<L2Level>,
    fills: Vec<FillEvent>,
}

#[derive(Deserialize)]
struct TargetsEvalRequest {
    assets: Vec<TargetAssetInput>,
}

#[derive(Deserialize)]
struct JournalMetricsRequest {
    trades: Vec<JournalTradeInput>,
    initial_equity_usd: f64,
}

#[derive(Deserialize)]
struct LiqPoolsRequest {
    candles: Vec<OhlcvCandle>,
    tf_key: String,
}

#[derive(Deserialize)]
struct LiqMapRequest {
    pools: Vec<LiqPool>,
    cur_price: f64,
    range_pct: f64,
    n_bins: usize,
}

#[derive(Deserialize)]
struct PerpRiskRequest {
    account_usd: f64,
    risk_pct: f64,
    entry_px: f64,
    stop_px: f64,
    take_profit_px: f64,
    leverage: f64,
    fee_bps: Option<f64>,
}

#[derive(Deserialize)]
struct ForexLotRequest {
    account_usd: f64,
    risk_pct: f64,
    stop_pips: f64,
    pip_value_per_std_lot: f64,
}

#[derive(Deserialize)]
struct CmeFuturesRequest {
    account_usd: f64,
    risk_pct: f64,
    stop_ticks: f64,
    tick_value_usd: f64,
    margin_per_contract_usd: f64,
}

#[derive(Deserialize)]
struct EvKellyRequest {
    win_rate_pct: f64,
    avg_win_r: f64,
    avg_loss_r: f64,
    trades_count: u32,
}

#[derive(Deserialize)]
struct CompoundRequest {
    principal: f64,
    rate_pct_per_period: f64,
    periods: u32,
    contribution_per_period: Option<f64>,
}

async fn health(State(state): State<AppState>) -> Json<HealthResponse> {
    let r = state.cache.read().await;
    Json(HealthResponse {
        ok: true,
        service: "targetsfi-api",
        cached_liquidity: r.liquidity.len(),
        cached_icons: r.icons.len(),
    })
}

async fn get_scanner_top5(State(state): State<AppState>) -> Json<Vec<ScannerPairEntry>> {
    let r = state.cache.read().await;
    Json(r.scanner_top5.clone())
}

async fn get_cached_liquidity(
    State(state): State<AppState>,
    Path(symbol): Path<String>,
) -> Result<Json<LiquiditySnapshot>, StatusCode> {
    let key = format!("{}:1D", symbol.to_uppercase());
    let r = state.cache.read().await;
    r.liquidity
        .get(&key)
        .cloned()
        .map(Json)
        .ok_or(StatusCode::NOT_FOUND)
}

async fn get_market_icons(State(state): State<AppState>) -> Json<HashMap<String, String>> {
    let r = state.cache.read().await;
    Json(r.icons.clone())
}

async fn get_agent_opportunities(State(state): State<AppState>) -> Json<AgentOpportunitiesResponse> {
    let r = state.cache.read().await;
    let cost_hurdle_bps = 14.0;
    let opportunities = r
        .scanner_top5
        .iter()
        .map(|entry| {
            let a = &entry.analytics;
            let net_edge_est_bps = (a.expected_reversion_bps - cost_hurdle_bps).max(0.0);
            let (action, rec_long, rec_short, gate_ok) = match a.recommended_invert {
                Some(false) if net_edge_est_bps > 0.0 => (
                    "ENTER_PAIR",
                    Some(entry.long_sym.clone()),
                    Some(entry.short_sym.clone()),
                    true,
                ),
                Some(true) if net_edge_est_bps > 0.0 => (
                    "ENTER_PAIR",
                    Some(entry.short_sym.clone()),
                    Some(entry.long_sym.clone()),
                    true,
                ),
                _ => ("WAIT", None, None, false),
            };
            AgentOpportunityItem {
                pair_id: entry.id.clone(),
                action,
                risk_gate_passed: gate_ok,
                recommended_long: rec_long,
                recommended_short: rec_short,
                confidence: a.confidence,
                z_score: a.z_score,
                hurst: a.hurst,
                half_life_hours: a.half_life_hours,
                ols_beta: a.ols_beta,
                expected_reversion_bps: a.expected_reversion_bps,
                net_edge_est_bps,
                regime_label: a.regime_label.clone(),
            }
        })
        .collect();

    Json(AgentOpportunitiesResponse {
        as_of_ts_ms: r.updated_ms,
        venue: "phoenix-perps-solana",
        custody: "non-custodial-client-signed",
        opportunities,
    })
}

async fn post_pair_plan(Json(req): Json<PairPlanRequest>) -> Result<Json<PairPlanResult>, StatusCode> {
    if req.asks_a.len() > MAX_BOOK_LEVELS || req.bids_b.len() > MAX_BOOK_LEVELS {
        return Err(StatusCode::PAYLOAD_TOO_LARGE);
    }
    Ok(Json(compute_synthetic_pair_plan(
        &req.market_a,
        &req.market_b,
        &req.asks_a,
        &req.bids_b,
        req.ols_beta,
        req.margin_usd,
        req.leverage,
        req.weighting,
        req.style,
        req.analytics.as_ref(),
        req.max_impact_bps.unwrap_or(45.0),
        req.allow_override.unwrap_or(false),
    )))
}

async fn post_option_plan(Json(req): Json<OptionPlanRequest>) -> Result<Json<OptionPlanResult>, StatusCode> {
    if req.bids.len() > MAX_BOOK_LEVELS || req.asks.len() > MAX_BOOK_LEVELS {
        return Err(StatusCode::PAYLOAD_TOO_LARGE);
    }
    Ok(Json(compute_option_plan(
        &req.market,
        req.direction,
        req.collateral_usdc,
        req.leverage,
        req.tp_pct,
        req.entry_price_usd,
        &req.bids,
        &req.asks,
        req.max_vwap_impact_bps.unwrap_or(45.0),
        req.funding_apr_pct.unwrap_or(0.0),
    )))
}

async fn get_agent_market_delta(
    State(state): State<AppState>,
    Path(symbol): Path<String>,
) -> Result<Json<MarketDeltaSnapshot>, StatusCode> {
    let clean = symbol.trim().to_uppercase();
    if clean.is_empty() || clean.len() > 12 || !clean.bytes().all(|b| b.is_ascii_alphanumeric()) {
        return Err(StatusCode::BAD_REQUEST);
    }
    let r = state.cache.read().await;
    r.market_delta
        .get(&clean)
        .cloned()
        .map(Json)
        .ok_or(StatusCode::NOT_FOUND)
}

async fn post_agent_build_target_order(
    Json(req): Json<BuildTargetOrderRequest>,
) -> Result<Json<AgentTargetOrderResponse>, StatusCode> {
    if req.bids.len() > MAX_BOOK_LEVELS || req.asks.len() > MAX_BOOK_LEVELS {
        return Err(StatusCode::PAYLOAD_TOO_LARGE);
    }
    let plan = compute_target_perp_order_plan(
        &req.market,
        req.side,
        &req.bids,
        &req.asks,
        req.style,
        req.account_equity_usd,
        req.daily_target_usd,
        req.daily_realized_pnl_usd,
        req.max_daily_loss_usd,
        req.trade_target_usd,
        req.trade_risk_usd,
        req.leverage_cap,
        req.tp_weights.unwrap_or([40, 40, 20]),
        req.flight_fee_bps.unwrap_or(2.0),
        req.max_impact_bps.unwrap_or(45.0),
        req.lock_on_daily_goal.unwrap_or(false),
        req.limit_price_override,
    );
    let builder = std::env::var("TARGETSFI_BUILDER_AUTHORITY")
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| (32..=44).contains(&s.len()));

    Ok(Json(AgentTargetOrderResponse {
        plan,
        flight_builder_authority: builder,
        venue: "phoenix-perps-solana",
    }))
}

async fn get_agent_trader_score(
    State(state): State<AppState>,
    Path(wallet): Path<String>,
) -> Result<Json<AgentTraderScoreResponse>, StatusCode> {
    let w = wallet.trim();
    let valid_pk = (32..=44).contains(&w.len())
        && w.bytes().all(|b| {
            matches!(b, b'1'..=b'9' | b'A'..=b'H' | b'J'..=b'N' | b'P'..=b'Z' | b'a'..=b'k' | b'm'..=b'z')
        });
    if !valid_pk {
        return Err(StatusCode::BAD_REQUEST);
    }

    let url = format!("{}/v1/trader/{w}/trades-history?limit=100", ingestor::PHOENIX_API_BASE);
    let resp = state.http.get(&url).send().await.map_err(|_| StatusCode::BAD_GATEWAY)?;
    let json: serde_json::Value = resp.json().await.map_err(|_| StatusCode::BAD_GATEWAY)?;

    let mut inputs = Vec::new();
    if let Some(arr) = json.get("data").and_then(|v| v.as_array()) {
        for (idx, f) in arr.iter().enumerate() {
            let pnl = f.get("realizedPnl").or_else(|| f.get("pnl")).and_then(|v| v.as_f64().or_else(|| v.as_str()?.parse().ok())).unwrap_or(0.0);
            let fee = f.get("fee").or_else(|| f.get("feeUsdc")).and_then(|v| v.as_f64().or_else(|| v.as_str()?.parse().ok())).unwrap_or(0.0).abs();
            let quote = f.get("quoteQty").and_then(|v| v.as_f64().or_else(|| v.as_str()?.parse().ok())).unwrap_or(0.0).abs();
            let sig = f.get("transactionSignature").and_then(|v| v.as_str()).unwrap_or("fill");
            inputs.push(JournalTradeInput {
                id: format!("{sig}_{idx}"),
                pnl_usd: pnl,
                risk_usd: (quote * 0.02).max(1.0),
                fees_usd: fee,
            });
        }
    }

    let metrics = compute_journal_metrics(&inputs, 1000.0);
    let allocatable = inputs.len() >= 10 && metrics.profit_factor >= 1.25 && metrics.max_drawdown_pct <= 25.0;

    Ok(Json(AgentTraderScoreResponse {
        wallet: w.to_string(),
        verified_fills: inputs.len(),
        allocatable,
        metrics,
    }))
}

async fn post_pair_analytics(Json(req): Json<PairAnalyticsRequest>) -> Result<Json<PairAnalytics>, StatusCode> {
    if req.candles_a.len() > MAX_CANDLES || req.candles_b.len() > MAX_CANDLES {
        return Err(StatusCode::PAYLOAD_TOO_LARGE);
    }
    Ok(Json(compute_pair_analytics(
        &req.candles_a, &req.candles_b, req.live_px_a, req.live_px_b,
    )))
}

async fn post_microstructure(Json(req): Json<MicrostructureRequest>) -> Result<Json<MicrostructureSnapshot>, StatusCode> {
    if req.bids.len() > MAX_BOOK_LEVELS
        || req.asks.len() > MAX_BOOK_LEVELS
        || req.fills.len() > MAX_BOOK_LEVELS
    {
        return Err(StatusCode::PAYLOAD_TOO_LARGE);
    }
    Ok(Json(compute_microstructure(&req.bids, &req.asks, &req.fills)))
}

async fn post_targets_eval(Json(req): Json<TargetsEvalRequest>) -> Result<Json<TargetsPortfolioSummary>, StatusCode> {
    if req.assets.len() > MAX_TARGET_ASSETS {
        return Err(StatusCode::PAYLOAD_TOO_LARGE);
    }
    Ok(Json(evaluate_targets_portfolio(&req.assets)))
}

async fn post_journal_metrics(Json(req): Json<JournalMetricsRequest>) -> Result<Json<JournalMetrics>, StatusCode> {
    if req.trades.len() > MAX_JOURNAL_TRADES {
        return Err(StatusCode::PAYLOAD_TOO_LARGE);
    }
    Ok(Json(compute_journal_metrics(&req.trades, req.initial_equity_usd)))
}

async fn post_liq_pools(Json(req): Json<LiqPoolsRequest>) -> Result<Json<Vec<LiqPool>>, StatusCode> {
    if req.candles.len() > MAX_CANDLES {
        return Err(StatusCode::PAYLOAD_TOO_LARGE);
    }
    Ok(Json(build_leverage_pools(&req.candles, &req.tf_key)))
}

async fn post_liq_map(Json(req): Json<LiqMapRequest>) -> Result<Json<LiqMapBinResult>, StatusCode> {
    if req.pools.len() > MAX_POOLS || req.n_bins > 2_000 {
        return Err(StatusCode::BAD_REQUEST);
    }
    Ok(Json(compute_liq_map_bins(&req.pools, req.cur_price, req.range_pct, req.n_bins)))
}

async fn post_calc_perp(Json(req): Json<PerpRiskRequest>) -> Json<PerpRiskResult> {
    Json(compute_perp_risk(
        req.account_usd, req.risk_pct, req.entry_px, req.stop_px, req.take_profit_px,
        req.leverage, req.fee_bps.unwrap_or(3.5),
    ))
}

async fn post_calc_forex(Json(req): Json<ForexLotRequest>) -> Json<ForexLotResult> {
    Json(compute_forex_lotaje(
        req.account_usd, req.risk_pct, req.stop_pips, req.pip_value_per_std_lot,
    ))
}

async fn post_calc_cme(Json(req): Json<CmeFuturesRequest>) -> Json<CmeFuturesResult> {
    Json(compute_cme_futures(
        req.account_usd, req.risk_pct, req.stop_ticks, req.tick_value_usd,
        req.margin_per_contract_usd,
    ))
}

async fn post_calc_ev(Json(req): Json<EvKellyRequest>) -> Json<EvKellyResult> {
    Json(compute_ev_and_kelly(
        req.win_rate_pct, req.avg_win_r, req.avg_loss_r, req.trades_count,
    ))
}

async fn post_calc_compound(Json(req): Json<CompoundRequest>) -> Json<CompoundInterestResult> {
    Json(compute_compound_interest(
        req.principal, req.rate_pct_per_period, req.periods,
        req.contribution_per_period.unwrap_or(0.0),
    ))
}

async fn get_rpc_health(
    State(state): State<AppState>,
    Path(symbol): Path<String>,
) -> Result<Json<serde_json::Value>, StatusCode> {
    let clean = symbol.trim().to_uppercase();
    if clean.is_empty() || clean.len() > 12 || !clean.bytes().all(|b| b.is_ascii_alphanumeric()) {
        return Err(StatusCode::BAD_REQUEST);
    }
    let r = state.cache.read().await;
    let has_liq = r.liquidity.contains_key(&format!("{clean}:1D"));
    let payload = serde_json::json!({
        "symbol": clean,
        "engine": "targetsfi-quant-rust",
        "cached": has_liq,
        "updated_ms": r.updated_ms,
    });
    Ok(Json(payload))
}

fn build_cors_layer() -> CorsLayer {
    let mut origins: Vec<HeaderValue> = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "https://targetsfi.app",
        "https://www.targetsfi.app",
    ]
    .into_iter()
    .filter_map(|o| HeaderValue::from_str(o).ok())
    .collect();

    if let Ok(extra) = std::env::var("TARGETSFI_ALLOWED_ORIGINS") {
        for raw in extra.split(',') {
            let trimmed = raw.trim();
            if let Ok(val) = HeaderValue::from_str(trimmed) {
                origins.push(val);
            }
        }
    }

    CorsLayer::new()
        .allow_origin(AllowOrigin::list(origins))
        .allow_methods([Method::GET, Method::POST, Method::OPTIONS])
        .allow_headers([header::CONTENT_TYPE, header::ACCEPT])
}

#[tokio::main]
async fn main() {
    let http = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());
    let cache: SharedMarketCache = Arc::new(RwLock::new(MarketCache::default()));
    spawn_ingestor(http.clone(), cache.clone());

    let state = AppState { http, cache };
    let cors = build_cors_layer();

    let app = Router::new()
        .route("/health", get(health))
        .route("/api/v1/scanner/top5", get(get_scanner_top5))
        .route("/api/v1/agent/opportunities", get(get_agent_opportunities))
        .route("/api/v1/agent/evaluate-pair", post(post_pair_plan))
        .route("/api/v1/agent/market-delta/:symbol", get(get_agent_market_delta))
        .route("/api/v1/agent/build-target-order", post(post_agent_build_target_order))
        .route("/api/v1/agent/trader-score/:wallet", get(get_agent_trader_score))
        .route("/api/v1/liquidity/:symbol", get(get_cached_liquidity))
        .route("/api/v1/markets/icons", get(get_market_icons))
        .route("/api/v1/tx/simulate", post(post_simulate_tx))
        .route("/api/v1/tx/blockhash/:network", get(get_latest_blockhash))
        .route("/api/v1/account/:network/:pubkey", get(get_account_summary))
        .route("/api/v1/plan/pair", post(post_pair_plan))
        .route("/api/v1/plan/option", post(post_option_plan))
        .route("/api/v1/analytics/pair", post(post_pair_analytics))
        .route("/api/v1/microstructure", post(post_microstructure))
        .route("/api/v1/targets/evaluate", post(post_targets_eval))
        .route("/api/v1/journal/metrics", post(post_journal_metrics))
        .route("/api/v1/liquidity/pools", post(post_liq_pools))
        .route("/api/v1/liquidity/map", post(post_liq_map))
        .route("/api/v1/calc/perp", post(post_calc_perp))
        .route("/api/v1/calc/forex", post(post_calc_forex))
        .route("/api/v1/calc/cme", post(post_calc_cme))
        .route("/api/v1/calc/ev", post(post_calc_ev))
        .route("/api/v1/calc/compound", post(post_calc_compound))
        .route("/api/v1/status/:symbol", get(get_rpc_health))
        .layer(DefaultBodyLimit::max(MAX_BODY_BYTES))
        .layer(cors)
        .with_state(state);

    let addr = SocketAddr::from(([127, 0, 0, 1], 8787));
    println!("targetsfi-api listening on http://{addr}");
    match tokio::net::TcpListener::bind(addr).await {
        Ok(listener) => {
            if let Err(err) = axum::serve(listener, app).await {
                eprintln!("targetsfi-api server error: {err}");
                std::process::exit(1);
            }
        }
        Err(err) => {
            eprintln!("targetsfi-api failed to bind {addr}: {err}");
            std::process::exit(1);
        }
    }
}
