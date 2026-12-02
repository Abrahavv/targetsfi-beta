# TargetsFi

**Institutional Solana Perpetuals, Delta-Neutral Statistical Pairs, and Quantitative Risk Terminal**  
Built for the **Solana Foundation · Phoenix · Solflare Hackathon** · Licensed under **Apache-2.0**.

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
