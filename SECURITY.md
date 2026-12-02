# Security Policy

## Non-Custodial Architecture
TargetsFi is **100% non-custodial**:
- Private keys and seed phrases are never requested, stored, or transmitted.
- All Solana Mainnet transactions are signed client-side via **Solflare**, **Phantom**, **Backpack**, or **Solana Wallet Standard** (`signTransaction` / `signMessage`).
- Pre-flight RPC simulation (`skipPreflight: false`, `preflightCommitment: 'confirmed'`) runs before broadcasting transactions.
- Position sizing, daily drawdown locks, and VWAP/fee gates are enforced deterministically by the Rust WASM `RiskGate` engine before transaction compilation.

## Server-Side Secret Isolation
- Upstream API keys (`TOKENS_XYZ_API_KEY`, `HELIUS_API_KEY`, `HELIUS_WEBHOOK_SECRET`, `DATABASE_URL`) are strictly server-only environment variables consumed inside `api/*.js` Vercel Serverless Functions.
- No secret keys are prefixed with `VITE_` or bundled into client assets.
- All proxy endpoints enforce strict path allowlists, payload size limits, and `X-Content-Type-Options: nosniff`.
- Webhook ingestion (`api/helius-webhook.js`) verifies Bearer secrets using constant-time SHA-256 `timingSafeEqual`.

## Reporting a Vulnerability
If you discover a security issue, please open a private security advisory on GitHub or contact the TargetsFi maintainers directly before public disclosure.
