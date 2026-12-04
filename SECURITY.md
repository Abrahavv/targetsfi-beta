# Security Policy & Trust-Boundary Architecture

## 1. Non-Custodial On-Chain Execution
TargetsFi is **100% non-custodial** with zero custom smart contracts and zero custom PDAs:
- **Zero Key Access:** Private keys and seed phrases are never requested, stored, logged, or transmitted. `localStorage` stores only public Base58 addresses and wallet provider IDs.
- **Fail-Closed Program ID Allowlist Gate (`src/core/domain/SolanaWalletService.js`):** Before any `VersionedTransaction` reaches a wallet (`Solflare`, `Phantom`, `Backpack`, or Wallet Standard), `assertTransactionSafety(tx, policy)` verifies:
  1. `keys[0] === expectedFeePayer` (connected user wallet).
  2. Top-level `SystemProgram` (`11111111111111111111111111111111`) instructions are unconditionally rejected (prevents native SOL drains).
  3. Every instruction targets strictly allowlisted official Program IDs:
     - **Trading (`allowSplToken: false`):** `ComputeBudget`, `SPL Memo`, `Phoenix Perp` (`EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih`), and `Phoenix Flight` (`F1ightu9cujFYo34k9CabifLrJT8qzfDVM2Q7BqhJn2W`).
     - **Deposits/Withdrawals (`allowSplToken: true`):** Adds `SPL Token`, `Associated Token Account`, and `Phoenix Ember` (`EMBERpYNE6ehWmXymZZS2skiFmCa9V5dp14e1iduM5qy`) exclusively for `TraderPDA(user, 0, 0)` collateral flows.
     - **Agent Attestations (`allowSas: true`):** Adds Solana Foundation's official **Solana Attestation Service** (`22zoJMtdu4tQc2PzL74ZUT7FrwgB1Udec8DdW4yw4BdG`) strictly for non-custodial `Credential` / `Schema` / `Attestation` PDAs on Devnet.
- **Mandatory V0 Pre-Flight Simulation:** Transactions are simulated (`sigVerify: false`, `replaceRecentBlockhash: true`) prior to opening the wallet prompt; dynamic Compute Units (`unitsConsumed × 1.25`) and p75 priority fees are applied automatically.
- **Deterministic Rust WASM `RiskGate` (`crates/targetsfi-quant`):** Enforces daily drawdown locks, goal locks, L2 VWAP slippage ceilings, and `BigInt` lot/tick quantization (`NaN`/`±Inf` inputs fail closed).

## 2. Server-Side Secret Isolation & Zero-Trust Proxies (`api/*.js`)
- **Zero Client Secret Exposure:** Upstream credentials (`HELIUS_API_KEY`, `TOKENS_XYZ_API_KEY`, `HELIUS_WEBHOOK_SECRET`, `DATABASE_URL`, `API_SESSION_SECRET`) are strictly server-only environment variables. Automated regression test (`tests/summit-invariants.test.mjs`) scans `dist/assets/*.js` on every build to guarantee zero leaked keys.
- **Strict Same-Origin + `HttpOnly` HMAC Session Gate (`api/_lib/security.js`, `api/session.js`):**
  - All production requests to `/api/rpc`, `/api/tokens`, `/api/solana-rpc`, and `/api/wallet-pnl` enforce strict same-origin validation (`targetsfi.com`, `targetsfi.app`, `reqHost`, and explicit `ALLOWED_ORIGINS`; wildcard `*.vercel.app` and missing-origin `POST` calls are rejected `403`).
  - Browser clients obtain a short-lived (`1800s`) `HttpOnly; Secure; SameSite=Strict` `__Host-tfx_sid` cookie signed with HMAC-SHA256 (`timingSafeEqual` verification, User-Agent bound) via `POST /api/session`; unauthenticated scripts receive `401`.
  - Bounded per-IP sliding/fixed-window rate limiting (`429` + `Retry-After`) protects upstream quotas against per-IP bursts. For global edge DDoS absorption across serverless cold starts, enable **Vercel Firewall / WAF Rate Limiting** on `/api/*`.
- **High-Concurrency Singleflight & Bounded LRU Micro-Caching (`api/_lib/cache.js`):**
  - Coalesces concurrent identical requests (`getLatestBlockhash`, `getSlot`, `getAccountInfo`, wallet holdings, Tokens.xyz market snapshots) so 1,000+ simultaneous users trigger **1** upstream call, with automatic public RPC failover and stale-on-error serving.
- **Zero-Trust Helius JSON-RPC Proxy (`api/rpc.js`):** Enforces `POST` only, `<= 64 KB` payload cap, batch size `<= 5`, strict origin + session validation, and an explicit 16-method Solana JSON-RPC allowlist (blocking expensive/abusive calls such as `getProgramAccounts`).
- **Hardened Data & Webhook Endpoints:**
  - `api/tokens.js`: Regex path validation, prefix allowlist (`health`, `assets/`, `news/`), and `32 KB` POST cap.
  - `api/solana-rpc.js` & `api/wallet-pnl.js`: Strict Base58 validation, `GET` enforcement, and `AbortController` timeouts.
  - `api/helius-webhook.js`: Constant-time SHA-256 `timingSafeEqual` Bearer verification, Base58 signature validation (`64..96` chars), `256 KB` payload cap, and batched multi-row parameterized PostgreSQL queries (`$1..$N`).
- **HTTP Security Headers (`vercel.json`):** `Strict-Transport-Security`, `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and `Cross-Origin-Opener-Policy`.

## 3. Executable Security Proofs
Run `npm run verify` and `cargo test --workspace` to execute all **33 Node/JS security, concurrency, SAS PDA & property tests** (including 800+ fuzzed adversarial inputs, `tests/api-hardening.test.mjs` proving 1,000-concurrent-user `/api/rpc` singleflight coalescing alongside `src/core/api/sessionGuard.js`, and `tests/agent-attestation.test.mjs` verifying `I-9` Official Solana Attestation Service PDA safety & live Devnet simulation) and **15 Rust quant invariant tests**. See [PHOENIX_ROUTER_PROOFS.md](PHOENIX_ROUTER_PROOFS.md) and [AUDIT_REPORT.md](AUDIT_REPORT.md).

## Reporting a Vulnerability
Please open a private GitHub Security Advisory or contact the TargetsFi maintainers before public disclosure.
