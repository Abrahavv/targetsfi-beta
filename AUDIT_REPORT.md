# TargetsFi — Security, Efficiency & Execution Audit Report

**Audit Scope:** Full repository (`src/`, `api/`, `crates/targetsfi-quant`, `crates/targetsfi-wasm`, `crates/targetsfi-api`, `vercel.json`, `vite.config.js`, `tests/`)  
**Methodology:** Source-first trust-boundary verification (`security-audit` discipline) + property-based fuzzing + live Solana Mainnet reconciliation.

---

## 1. Trust Boundaries Audited

1. **Client → Wallet Signer Boundary (`src/core/domain/SolanaWalletService.js`)**
   - **Control:** `assertTransactionSafety(tx, securityPolicy)` inspects compiled V0 message account keys and every top-level instruction before invoking `signTransaction` / `signAndSendTransaction`.
   - **Verified Invariants:** `feePayer === connectedWallet`, top-level `SystemProgram` (`1111...1111`) unconditionally rejected, strict separation between trade allowlist (`ComputeBudget`, `Memo`, `PhoenixPerp`, `Flight`) and collateral allowlist (`+ SPLToken`, `ATA`, `PhoenixEmber`). Verified across **250 fuzzed adversarial transactions** (`P1`).
2. **Browser → Upstream RPC / API Secret Boundary (`api/*.js`, `vite.config.js`, `dist/`)**
   - **Finding S-1 (High — Remediated):** Local `.env` previously used `VITE_SOLANA_RPC_URL`, causing Vite static replacement to embed the Helius API key inside `dist/assets/*.js`.
   - **Fix & Regression Proof:** Migrated credential to server-only `HELIUS_API_KEY`, routed browser JSON-RPC via Zero-Trust `/api/rpc` (`16` allowlisted Solana methods, `batch <= 5`, `payload <= 64 KB`, production origin check), and added an automated post-build bundle scanner in `tests/summit-invariants.test.mjs` verifying `0` occurrences of `api-key=` across `dist/assets/*.js`.
3. **External Webhook & Analytics Boundary (`api/helius-webhook.js`, `api/wallet-pnl.js`)**
   - **Finding S-2 (Medium — Remediated):** Indexers previously matched only legacy Phoenix Spot (`PhoeNiXZ...`), omitting Phoenix Perps (`EtrnLzgb...`) and Flight (`F1ight...`), and accepted unvalidated signature strings.
   - **Fix & Regression Proof:** Added `PHOENIX_PERP_PROGRAM_ID` and `PHOENIX_FLIGHT_PROGRAM_ID`, enforced Base58 `SIGNATURE_RE` (`64..96` chars), bounded `market <= 32` chars, capped webhook body at `256 KB`, retained constant-time SHA-256 `timingSafeEqual` auth and parameterized SQL (`$1..$8`), and verified via `tests/summit-invariants.test.mjs`.
4. **Untrusted URL / Deep-Link Boundary (`src/core/domain/deepLinkSanitizer.js`)**
   - **Control:** `sanitizePerpQuery` and `sanitizeDeltaQuery` validate symbols against live exchange markets, reject `long === short`, clamp leverage/risk/allocation bounds, and drop XSS/prototype-pollution payloads. Verified across **250 fuzzed inputs** (`P3`).
5. **Untrusted Numeric / Market Feed Boundary (`crates/targetsfi-quant`, `PhoenixPairEngine.js`)**
   - **Control:** Rust quant functions reject `NaN`, `±Inf`, zero/negative prices, and oversized vectors (`MAX_CANDLES = 2,000`, `MAX_BOOK_LEVELS = 2,000`, `MAX_BODY_BYTES = 512 KB` in `targetsfi-api`), returning fail-closed plans (`valid = false`). L2 staleness (`> 5s`) disables FOK execution. Verified by `hostile_nan_inf_and_dos_bounds_fail_closed` and `P2` (`300` fuzzed edge tuples).
6. **External Abuse & High-Concurrency Boundary (`api/_lib/security.js`, `api/_lib/cache.js`, `api/session.js`)**
   - **Control:** All frontend proxies enforce strict same-origin validation (rejecting wildcard `*.vercel.app` and missing-origin `POST`), `HttpOnly; Secure; SameSite=Strict` HMAC-SHA256 session cookies (`timingSafeEqual` + User-Agent hash), bounded per-IP rate limiting, O(1) LRU + singleflight coalescing, and automatic public RPC failover. Verified via `tests/api-hardening.test.mjs` (`1,000` concurrent `/api/rpc` calls coalesced into `1` upstream fetch in `<300ms`).
7. **Official Solana Attestation Service (`SAS`) PDA Boundary (`src/core/phoenix/AgentAttestationService.js`)**
   - **Control:** Uses Solana Foundation's official `22zoJMtdu4tQc2PzL74ZUT7FrwgB1Udec8DdW4yw4BdG` program (`Credential` + `Schema` `TFX_AGENT_V1` + `Attestation` PDA, zero custom smart contracts) compiled into atomic V0 transactions passing `assertTransactionSafety` (`allowSas: true`) while keeping top-level `SystemProgram` transfers unconditionally blocked. Verified via `tests/agent-attestation.test.mjs` including live Devnet RPC simulation.

---

## 2. Efficiency & Runtime Performance Profile

- **Sub-Millisecond Client Quant Execution:** Orderbook L2 VWAP walks, OLS beta-residual cointegration, Ornstein-Uhlenbeck half-life, Hurst exponent, journal metrics, liquidity bins, and all 5 risk calculators run in compiled **Rust WebAssembly** (`430 kB` raw / `144 kB` gzip) with `<1ms` execution latency and zero backend round-trips.
- **PWA Precache Slimming (`-37%` / `-1.37 MB`):** Heavy export libraries (`html2pdf.js` `976 kB`, `xlsx` `429 kB`) are dynamically imported strictly on user export click and excluded from Service Worker precaching (`2,288 KiB` precache).
- **Zero-429 Request Deduplication:** `cachedPhoenixFetch` deduplicates concurrent in-flight promises and applies short TTL caches (`4s` subaccount state, `15s` historical series & paginated fills) while decoupling wallet USDC RPC reads from Phoenix Equity rendering.

---

## 3. Reproducible Verification Summary

| Suite | Command | Result |
| :--- | :--- | :--- |
| **Rust Workspace Tests** | `cargo test --workspace` | **15 / 15 passed** (`0` failed) |
| **Production Bundle Build** | `npm run build` | **Succeeded** (`0` errors, `0` chunk warnings, `dist/` clean) |
| **JS Property, Fuzz, Concurrency & SAS PDA Suite** | `npm test` | **33 / 33 passed** (`0` failed) |
| **Unified One-Command Gate** | `npm run verify` | **PASS** |
