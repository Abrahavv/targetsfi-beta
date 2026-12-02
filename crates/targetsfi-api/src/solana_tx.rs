use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use serde::{Deserialize, Serialize};
use crate::AppState;

const MAINNET_RPC: &str = "https://solana-rpc.publicnode.com";
const DEVNET_RPC: &str = "https://api.devnet.solana.com";

fn rpc_url_for(network: &str) -> Option<&'static str> {
    if network.eq_ignore_ascii_case("devnet") {
        Some(DEVNET_RPC)
    } else if network.eq_ignore_ascii_case("mainnet") {
        Some(MAINNET_RPC)
    } else {
        None
    }
}

fn is_valid_base58_pubkey(s: &str) -> bool {
    let len = s.len();
    (32..=44).contains(&len)
        && s.bytes().all(|b| {
            matches!(b, b'1'..=b'9' | b'A'..=b'H' | b'J'..=b'N' | b'P'..=b'Z' | b'a'..=b'k' | b'm'..=b'z')
        })
}

fn is_valid_base64_tx(s: &str) -> bool {
    let len = s.len();
    (1..=4096).contains(&len)
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'+' | b'/' | b'='))
}

#[derive(Deserialize)]
pub struct SimulateTxRequest {
    pub tx_base64: String,
    pub network: Option<String>,
}

#[derive(Serialize)]
pub struct SimulateTxResponse {
    pub ok: bool,
    pub err: Option<serde_json::Value>,
    pub units_consumed: Option<u64>,
    pub logs: Vec<String>,
}

#[derive(Serialize)]
pub struct BlockhashResponse {
    pub blockhash: String,
    pub last_valid_block_height: u64,
}

#[derive(Serialize)]
pub struct AccountSummaryResponse {
    pub pubkey: String,
    pub network: String,
    pub lamports: u64,
    pub sol_balance: f64,
}

pub async fn post_simulate_tx(
    State(state): State<AppState>,
    Json(req): Json<SimulateTxRequest>,
) -> Result<Json<SimulateTxResponse>, StatusCode> {
    let tx_trimmed = req.tx_base64.trim();
    if !is_valid_base64_tx(tx_trimmed) {
        return Err(StatusCode::BAD_REQUEST);
    }
    let url = rpc_url_for(req.network.as_deref().unwrap_or("mainnet"))
        .ok_or(StatusCode::BAD_REQUEST)?;
    let body = serde_json::json!({
        "jsonrpc": "2.0",
        "id": 1,
        "method": "simulateTransaction",
        "params": [
            tx_trimmed,
            {
                "encoding": "base64",
                "commitment": "processed",
                "sigVerify": false,
                "replaceRecentBlockhash": true
            }
        ]
    });

    let resp = state
        .http
        .post(url)
        .json(&body)
        .send()
        .await
        .map_err(|_| StatusCode::BAD_GATEWAY)?;
    let json: serde_json::Value = resp.json().await.map_err(|_| StatusCode::BAD_GATEWAY)?;

    let val = json.get("result").and_then(|r| r.get("value"));
    let err = val.and_then(|v| v.get("err")).filter(|e| !e.is_null()).cloned();
    let units = val.and_then(|v| v.get("unitsConsumed")).and_then(|u| u.as_u64());
    let logs = val
        .and_then(|v| v.get("logs"))
        .and_then(|l| l.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|x| x.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default();

    Ok(Json(SimulateTxResponse {
        ok: err.is_none(),
        err,
        units_consumed: units,
        logs,
    }))
}

pub async fn get_latest_blockhash(
    State(state): State<AppState>,
    Path(network): Path<String>,
) -> Result<Json<BlockhashResponse>, StatusCode> {
    let url = rpc_url_for(&network).ok_or(StatusCode::BAD_REQUEST)?;
    let body = serde_json::json!({
        "jsonrpc": "2.0",
        "id": 1,
        "method": "getLatestBlockhash",
        "params": [{ "commitment": "confirmed" }]
    });

    let resp = state
        .http
        .post(url)
        .json(&body)
        .send()
        .await
        .map_err(|_| StatusCode::BAD_GATEWAY)?;
    let json: serde_json::Value = resp.json().await.map_err(|_| StatusCode::BAD_GATEWAY)?;
    let val = json
        .get("result")
        .and_then(|r| r.get("value"))
        .ok_or(StatusCode::BAD_GATEWAY)?;

    let blockhash = val
        .get("blockhash")
        .and_then(|s| s.as_str())
        .ok_or(StatusCode::BAD_GATEWAY)?
        .to_string();
    let height = val
        .get("lastValidBlockHeight")
        .and_then(|n| n.as_u64())
        .unwrap_or(0);

    Ok(Json(BlockhashResponse {
        blockhash,
        last_valid_block_height: height,
    }))
}

pub async fn get_account_summary(
    State(state): State<AppState>,
    Path((network, pubkey)): Path<(String, String)>,
) -> Result<Json<AccountSummaryResponse>, StatusCode> {
    let pk = pubkey.trim();
    if !is_valid_base58_pubkey(pk) {
        return Err(StatusCode::BAD_REQUEST);
    }
    let url = rpc_url_for(&network).ok_or(StatusCode::BAD_REQUEST)?;
    let body = serde_json::json!({
        "jsonrpc": "2.0",
        "id": 1,
        "method": "getBalance",
        "params": [pk, { "commitment": "confirmed" }]
    });

    let resp = state
        .http
        .post(url)
        .json(&body)
        .send()
        .await
        .map_err(|_| StatusCode::BAD_GATEWAY)?;
    let json: serde_json::Value = resp.json().await.map_err(|_| StatusCode::BAD_GATEWAY)?;
    let lamports = json
        .get("result")
        .and_then(|r| r.get("value"))
        .and_then(|v| v.as_u64())
        .unwrap_or(0);

    Ok(Json(AccountSummaryResponse {
        pubkey,
        network,
        lamports,
        sol_balance: lamports as f64 / 1_000_000_000.0,
    }))
}
