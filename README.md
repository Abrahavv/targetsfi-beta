# TargetsFi

**Institutional Execution, Multi-Subaccount Portfolio & Quantitative Risk Layer for Phoenix CLOB on Solana Mainnet**  
100% Non-Custodial · Native on **Phoenix Trade Perps** (`@ellipsis-labs/rise`) · **Rust WASM** (`<1ms`) · **Zero-Trust Helius RPC** · Licensed under **Apache-2.0**.

TargetsFi upgrades raw CLOB trading on Solana into an institutional-grade execution and analytics suite: **1-Tx Atomic V0 Brackets (Entry + OCO TP/SL)**, **1-Tx Dual-Leg Statistical Arbitrage**, **Live Multi-Subaccount Portfolio with Ghost Mode**, **Paginated On-Chain Trade Auditing**, and a **Fail-Closed Rust WASM Risk Engine** — with **zero custom smart contracts, zero custom PDAs, and zero custody risk**.

---

## Architecture

```mermaid
flowchart LR
  UI["Vue 3 + Pinia Terminal UI"] --> WASM["Rust WASM Engine (<1ms)<br/>targetsfi-quant / targetsfi-wasm"]
  WASM --> Router["Atomic V0 Tx Router<br/>@ellipsis-labs/rise + Flight 2bps"]
  Router --> Gate["Fail-Closed Allowlist Gate<br/>assertTransactionSafety + Pre-Flight Sim"]
  Gate --> Wallet["Solflare / Wallet Standard"]
  Wallet --> RPC["Zero-Trust Helius Proxy (/api/rpc)"]
  RPC --> Solana["Solana Mainnet-Beta<br/>Phoenix Perps (EtrnLzgb...)"]
```

### Core Suite (8 Modules)
- **`/perp` — Perp Terminal**: Single-asset perpetuals on Phoenix CLOB with compact Favorites ribbon, live WebSocket L2 + MBO DOM + CVD orderflow, 20-session compounding roadmap, Rust WASM `Max Daily Loss Lock`, and **1-Tx Atomic OCO TP/SL execution**. Clicking any open position or order switches the active chart immediately.
- **`/portfolio` — Perp Portfolio**: Live Phoenix Perps portfolio dashboard (`Value`, `Cumulative PnL`, `Daily PnL` across `1D`–`All`), multi-subaccount `Summary` / `Account Health` / `Exposure Breakdown`, active `TP`/`SL` conditional orders, 1-click `ReduceOnly` position close, and read-only **Ghost Mode** (`/portfolio?ghost=<WALLET>`) to audit any Solana whale in real time.
- **`/delta` — Delta Neutral**: Beta-neutral statistical pairs (`SOL/ETH`, `BTC/GOLD`, `NVDA/QQQ`, `SPCX/TSLA`, `HYPE/SOL`) with OLS minimum-variance beta, Ornstein-Uhlenbeck half-life ($\tau_{1/2}$), Hurst regime filter ($H < 0.50$), fail-closed Net-of-Cost Edge Gate, and **1-Tx Atomic Dual-Leg execution** + 1-click Delta Rebalance.
- **`/liquidity-heatmap` — Liquidity Map**: Real-time L2 Bid/Ask liquidity walls and liquidation density bins (`wasm_compute_liq_map_bins`) with direct execution handoff to `/perp` and `/delta`.
- **`/trading-journal` — On-Chain Journal**: Cursor-paginated Phoenix V2 fill history (`<= 5,000` fills), TWAP & multi-fill closed-trade aggregation, exact entry/exit VWAP reconstruction across longs/shorts/flips, and `<1ms` Rust WASM Profit Factor, Sharpe, Kelly, and Peak-to-Valley Drawdown against real account equity.
- **`/targets-spot` — Targets Spot**: Spot accumulation tracker with live `Tokens.xyz` pricing and Solana wallet sync.
- **`/stonks` — Target Stonks**: Automated Solana spot take-profit exit ladders powered by Jupiter Trigger orders.
- **`/crypto-perp-calculator` (+ Forex, CME, EV/Kelly, Compound)**: 5 deterministic risk & sizing calculators backed 100% by compiled Rust WASM (`crates/targetsfi-quant/src/calculators.rs`).

---

## Phoenix Native UI vs. TargetsFi Institutional Layer

| Capability | Phoenix Native UI | TargetsFi Terminal & Router |
| :--- | :--- | :--- |
| **Bracket Execution (Entry + TP + SL)** | 3–4 separate transactions & wallet popups | **1 Atomic V0 Transaction** (1 signature, native OCO, 0 leg-risk) |
| **Dual-Leg Stat-Arb Pairs (`/delta`)** | Manual 2-leg execution with legging risk | **1 Atomic Dual-Leg V0 Transaction** + Hurst & Net-Edge Gate |
| **Pre-Sign Client Security** | Wallet simulation only | **Program ID Allowlist Gate + Mandatory RPC Pre-Flight** (`SystemProgram` blocked) |
| **Compute & Priority Fees** | Static defaults | **Dynamic Simulated CU (`×1.25`) + Dynamic p75 Priority Fee** |
| **Quant Risk & Sizing Engine** | Manual order entry | **Client-Side Rust WASM (`<1ms`)**: L2 VWAP impact, Daily Loss Lock, Kelly/Sharpe |
| **RPC Secret Hygiene** | Client RPC URL | **Zero-Trust `/api/rpc` Helius Proxy** (16-method allowlist, 0 client keys) |
| **Builder Attribution** | N/A | **Official Phoenix Flight CPI (`2 bps`)** with automatic self-fee guard |

---

## Verifiable Solana Mainnet Proofs (Solscan)

- **Phoenix Perps Program ID:** [`EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih`](https://solscan.io/account/EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih)
- **Phoenix Flight Program ID:** [`F1ightu9cujFYo34k9CabifLrJT8qzfDVM2Q7BqhJn2W`](https://solscan.io/account/F1ightu9cujFYo34k9CabifLrJT8qzfDVM2Q7BqhJn2W)
- **Router Builder Authority:** [`332xM3WW4ekckVhgLpRExdxoLw9byXgLtN8LNZVV4Uxt`](https://solscan.io/account/332xM3WW4ekckVhgLpRExdxoLw9byXgLtN8LNZVV4Uxt)
- **Initialized Flight `BuilderStatePDA`:** [`91WXQNPPXqoqGgsZXAhcGT7oDoFFEZSxSgHHUrVhfdve`](https://solscan.io/account/91WXQNPPXqoqGgsZXAhcGT7oDoFFEZSxSgHHUrVhfdve)
- **Fee Collector `TraderPDA`:** [`CqZNWXVN6uoJThG5eb1Ey8pZyhnCbQXXD99YpygUCf1A`](https://solscan.io/account/CqZNWXVN6uoJThG5eb1Ey8pZyhnCbQXXD99YpygUCf1A)
- **Live Mainnet `SPY-PERP` Market Order (with active OCO TP `$730.98` / SL `$739.57`):** [`5Uz5VqQAqBwkFmarphARyqDGZKxffXu9qaGznqa84kut4QQFRAf8KdXS7QxdwpWg7weKrhMsoAMPSz5u8EAQTCew`](https://solscan.io/tx/5Uz5VqQAqBwkFmarphARyqDGZKxffXu9qaGznqa84kut4QQFRAf8KdXS7QxdwpWg7weKrhMsoAMPSz5u8EAQTCew)
- **Live Mainnet `BTC-PERP` Atomic `ReduceOnly` Close:** [`477rkasL3MCXDvSxLwoHdcs8mEtJHqdJU9AYwrKS6s96YmEMsQqhh4qo2tKZRkyUwdFUpsogkyPhDMKTXu1tktE7`](https://solscan.io/tx/477rkasL3MCXDvSxLwoHdcs8mEtJHqdJU9AYwrKS6s96YmEMsQqhh4qo2tKZRkyUwdFUpsogkyPhDMKTXu1tktE7)
- **Live Mainnet `BTC-PERP` Post-Only Maker Fill:** [`2fTpBHZeJ4ndvvNzNc5ofPRneUM5e5w48CCC1h53ao11X9fsvfJ3wZdfsqN7PtcXP9niLyPhZC84AYBWccEcp8mk`](https://solscan.io/tx/2fTpBHZeJ4ndvvNzNc5ofPRneUM5e5w48CCC1h53ao11X9fsvfJ3wZdfsqN7PtcXP9niLyPhZC84AYBWccEcp8mk)

---

## Automated Verification & Formal Proofs

Every security boundary, mathematical invariant, and bundle hygiene rule is backed by executable tests (see [PHOENIX_ROUTER_PROOFS.md](PHOENIX_ROUTER_PROOFS.md) and [AUDIT_REPORT.md](AUDIT_REPORT.md)):

```bash
# 1. Run Rust workspace unit tests (15/15 passing: orderbook VWAP, OCO conservation, stat-arb, NaN/Inf guards)
cargo test --workspace

# 2. Build production bundle + run all 23 JS/Solana property, fuzz, and zero-secret bundle tests
npm run verify
```

---

## Open-Source Stack

| Layer | Technology |
| :--- | :--- |
| **Quant & Risk Engine** | Rust (`crates/targetsfi-quant`, `crates/targetsfi-wasm`, `crates/targetsfi-api`) → WebAssembly |
| **On-Chain CLOB & Attribution** | `@ellipsis-labs/rise` (Phoenix Perps SDK, L2/MBO streams, Conditional OCO, Flight Builder) |
| **Solana Execution & Signing** | `@solana/web3.js` v3 (V0 Transactions + ALTs), Solflare / Solana Wallet Standard |
| **Frontend & Performance** | Vue 3, Pinia, Vue Router, Tailwind CSS, Chart.js, Vite + Slim PWA (`html2pdf`/`xlsx` lazy-loaded) |
| **Zero-Trust Infrastructure** | Vercel Serverless Functions (`api/rpc.js`, `api/solana-rpc.js`, `api/tokens.js`, `api/helius-webhook.js`) |

---

## Local Development

```bash
npm install
cp .env.example .env   # Set server-only HELIUS_API_KEY and TOKENS_XYZ_API_KEY (never prefix secrets with VITE_)
npm run dev
```

## License
Copyright 2026 TargetsFi. Licensed under the **Apache License, Version 2.0**. See [LICENSE](LICENSE).
