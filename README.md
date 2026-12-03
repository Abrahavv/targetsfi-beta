# TargetsFi

**Institutional Solana Perpetuals, Delta-Neutral Statistical Pairs, and Quantitative Risk Terminal**  
100% Native on **Phoenix Trade Perps** & **Solana Mainnet-Beta** · Licensed under **Apache-2.0**.

TargetsFi combines a deterministic **Rust WASM** quantitative risk engine with **Phoenix CLOB** (`@ellipsis-labs/rise`) on-chain execution, **Solflare** / Wallet Standard non-custodial signing, and **Tokens.xyz** market telemetry.

---

## Architecture

```mermaid
flowchart LR
  UI["Vue 3 + Pinia UI"] --> WASM["Rust WASM RiskGate"]
  WASM --> Phoenix["Phoenix CLOB (@ellipsis-labs/rise)"]
  UI --> Wallet["Solflare / Wallet Standard"]
  Wallet --> Solana["Solana Mainnet-Beta"]
  Phoenix --> Solana
  UI --> Proxy["Vercel Serverless Proxies (/api/*)"]
  Proxy --> Tokens["Tokens.xyz API v1"]
  Proxy --> Helius["Helius RPC & Webhooks"]
```

### Core Modules
- **`/perp` — Targets Perp**: Single-asset perpetuals on Phoenix CLOB with 20-session compounding ladders, fail-closed Rust WASM Daily Drawdown Lock, live WebSocket L2 + CVD orderflow chart, and atomic `ReduceOnly` TP/SL execution.
- **`/delta` — Market Delta**: Beta-neutral statistical pairs (`SOL/ETH`, `BTC/GOLD`, `NVDA/QQQ`, `SPCX/TSLA`, `HYPE/SOL`) with Ornstein-Uhlenbeck half-life, Hurst regime filter, Z-score signal gate, and atomic FOK execution.
- **`/liquidity-heatmap` — Liquidity Map**: Real-time L2 Bid/Ask depth walls with direct execution routing to `/perp`.
- **`/trading-journal` — Verified Journal**: On-chain Solana/Phoenix trade auditing, calendar PnL heatmap, quantitative KPIs (EV, Sharpe, Kelly, Z-Score), and JSON/PDF exports.
- **`/stonks` — Target Stonks**: Solana StonkFun & meme exit-ladder planner with single-target or multi-tranche MC projections.
- **`/investment-targets` — Portfolio Targets**: Spot accumulation goals powered by Tokens.xyz API v1 live pricing and Solana/Phoenix wallet sync.
- **Risk Calculators**: Perpetuals, Expected Value, Compound Interest, Forex, and CME Futures calculators.

---

## Native Phoenix Router & Fail-Closed Execution

TargetsFi is **100% native on Phoenix Trade Perps** (`@ellipsis-labs/rise` + Phoenix Flight Builder) on Solana Mainnet-Beta — zero custom smart contracts, zero custom PDAs, zero custody, and zero additional protocol risk.

- **1-Tx Atomic Bracket Router (`/perp`):** Bundles `ComputeBudget` + auto-init of Phoenix `ConditionalOrders` + Entry (`FOK` / `Post-Only Maker`) + `ReduceOnly` TP Ladder + Pre-Liquidation Conditional Stop-Loss + SPL Memo into a single V0 transaction.
- **1-Tx Atomic Dual-Leg Pairs (`/delta`):** Opens and closes statistical pairs (`buildAtomicPairMainnetTx`) in one atomic transaction with zero leg-risk, Ornstein-Uhlenbeck half-life, and Hurst regime filter (`H < 0.50`).
- **Non-Custodial Wallet Auto-Reconnection:** Solana Wallet Standard + Solflare/Phantom/Backpack signer auto-recovery (`ensureWalletSigner()`) across `/perp` and `/delta`, plus pre-compile SOL rent/gas validation.
- **Fail-Closed Security Gate (`SolanaWalletService.js`):** Central **Program ID Allowlist Gate** (Phoenix Perp, Phoenix Flight, ComputeBudget, SPL Token, ATA, SPL Memo; top-level System Program blocked), `feePayer`/`authority` integrity checks, mandatory RPC Pre-Flight simulation before wallet popup, L2 Staleness Guard (`> 5s`), VWAP Impact & Slippage Ceiling, and `/delta` Net-of-Cost Edge Gate.
- **Mainnet Execution Reliability:** Dynamic Compute Units (`simulateTransaction` × 1.25), dynamic Priority Fees (`getRecentPrioritizationFees` p75), dedicated Helius RPC with fallback, and Phoenix/Solana error decoding.
- **Deterministic Rust/WASM RiskGate (`targetsfi-quant`, `targetsfi-wasm`):** 20-session compounding schedule, `Max Daily Loss Lock`, `Goal Lock`, and `BigInt` tick/lot quantization.
- **Official Phoenix Flight Builder Attribution:** `flight.wrapInstructionWithFlight` integrated across order execution with transparent fee breakdown (`Phoenix + Flight bps`).

---

## Phoenix Native UI vs. TargetsFi Router

| Capability | Phoenix Native UI | TargetsFi Router |
| --- | --- | --- |
| **Bracket Execution (Entry + TP + SL)** | 3–4 separate transactions & wallet signatures | **1 Atomic V0 Transaction** (1 signature, 0 leg-risk) |
| **Dual-Leg Pairs (`/delta`)** | Manual 2-leg execution with leg-risk | **1 Atomic Dual-Leg V0 Transaction** |
| **Pre-Sign Safety Gate** | Wallet-level simulation only | **Program ID Allowlist + Mandatory RPC Pre-Flight** |
| **Compute & Priority Fees** | Static defaults | **Dynamic CU (`×1.25`) + Dynamic p75 Priority Fee** |
| **Risk & Cost Guards** | Manual sizing | **Rust/WASM RiskGate + L2 Staleness + Net-of-Cost Edge Gate** |
| **Builder Attribution** | N/A | **Phoenix Flight Builder CPI (`feeBpsOverride`)** |

---

## Mainnet Verification (Solscan Proof)

- **`/perp` 1-Tx Atomic Bracket (Entry + TP + SL + Flight):** _Pending Mainnet signature_
- **`/perp` Reduce-Only Close:** _Pending Mainnet signature_
- **`/delta` 1-Tx Atomic Dual-Leg Pair *(optional)*:** _Pending Mainnet signature_

---

## Open-Source Components

| Component | Role |
| --- | --- |
| `@ellipsis-labs/rise` | Phoenix Perps SDK, market snapshots, L3 orderbook decoder & Flight Builder |
| `@solana/web3.js` | V0 transaction compilation, RPC simulation & Mainnet submission |
| `vue`, `pinia`, `vue-router`, `tailwindcss` | Reactive terminal UI, state stores & client routing |
| `chart.js` | Quantitative telemetry & PnL charting |
| Rust (`wasm-bindgen`, `serde`, `serde-wasm-bindgen`) | Deterministic WASM RiskGate & statistical pair analytics |

---

## Tech Stack
- **Frontend**: Vue 3, Vite, Pinia, Tailwind CSS, Vue Router
- **Quant Engine**: Rust (`crates/targetsfi-quant`, `crates/targetsfi-wasm`) compiled to WebAssembly
- **On-Chain Execution**: `@ellipsis-labs/rise`, `@solana/web3.js`, Solflare / Solana Wallet Standard
- **Market Data & Indexing**: Tokens.xyz API v1, Helius RPC / Enhanced Webhooks, DexScreener

---

## Local Development

```bash
# 1. Install dependencies
npm install

# 2. Configure server-only environment variables
cp .env.example .env.local

# 3. Start Vite dev server
npm run dev

# 4. Build production bundle
npm run build
```

---

## License
Copyright 2026 TargetsFi. Licensed under the **Apache License, Version 2.0**. See [LICENSE](LICENSE) for details.
