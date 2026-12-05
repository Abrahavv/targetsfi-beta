# TargetsFi Phoenix Perp Router — Formal Invariants & Property-Based Proofs

Formal specification of safety invariants, mathematical properties, and counterexamples verified against **Solana Mainnet-Beta** (`@ellipsis-labs/rise` + Phoenix Flight Builder + Rust WASM `targetsfi-quant`).

- **Router Builder Authority:** `332xM3WW4ekckVhgLpRExdxoLw9byXgLtN8LNZVV4Uxt`
- **Fee Collector Trader PDA:** `CqZNWXVN6uoJThG5eb1Ey8pZyhnCbQXXD99YpygUCf1A`
- **Flight BuilderState PDA (Mainnet Active):** `91WXQNPPXqoqGgsZXAhcGT7oDoFFEZSxSgHHUrVhfdve` (`F1ightu9cujFYo34k9CabifLrJT8qzfDVM2Q7BqhJn2W`)
- **Official Referral Code:** `8199BEQA`
- **Phoenix Perps Program ID:** `EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih`
- **Phoenix Ember Wrapper Program ID:** `EMBERpYNE6ehWmXymZZS2skiFmCa9V5dp14e1iduM5qy`
- **Executable Proof Suites:**
  - JS / Solana V0 / Concurrency / SAS PDA Fuzzing (`34/34` passing): `npm test` ([tests/agent-attestation.test.mjs](tests/agent-attestation.test.mjs), [tests/api-hardening.test.mjs](tests/api-hardening.test.mjs), [tests/router-properties.test.mjs](tests/router-properties.test.mjs), [tests/summit-invariants.test.mjs](tests/summit-invariants.test.mjs), [tests/targetsfi.test.mjs](tests/targetsfi.test.mjs))
  - Rust Quant & WASM Engine (`15/15` passing): `cargo test --workspace` ([crates/targetsfi-quant](crates/targetsfi-quant))

---

## 1. Formal Invariant → Executable Property Matrix

| ID | Invariant Domain | Formal Property ($\forall x$) | Executable Verification |
| :--- | :--- | :--- | :--- |
| **I-1** | **Non-Custodial Allowlist Gate** | $\forall \text{tx}, \pi$: `assertTransactionSafety(tx, \pi)` passes $\iff \text{feePayer}(\text{tx}) = \pi.\text{expectedFeePayer} \land \forall ix \in \text{tx}: \text{prog}(ix) \in \mathcal{A}(\pi) \setminus \{\text{SystemProgram}\}$ | `P1` (`250` fuzzed adversarial txs) |
| **I-2** | **Fail-Closed Stat-Arb Edge Gate** | $\forall e \in \mathbb{R} \cup \{\text{NaN}, \pm\infty\}$: `passed` $\iff (\text{rev}^+ + \text{clamp}_{[-500,500]}(\text{carry})) > (s_A^+ + s_B^+ + 2(\text{phx}+\text{flt}) + \text{slip}^+)$ | `P2` (`300` fuzzed inputs) + Rust `stat_arb` |
| **I-3** | **Deep-Link Sanitization** | $\forall q$: emitted symbols $\in \text{ValidMarkets}$, $\text{long} \neq \text{short}$, $\text{lev} \in [1, \text{maxLev}]$, $\text{alloc} \in [0.05, 1.0]$ | `P3` (`250` XSS/overflow trials) |
| **I-4** | **Phoenix Flight Attribution** | $\forall W \neq \text{BUILDER}$ when `BuilderState` is initialized: `outerProg(ix) = FLIGHT` $\land$ `feeCollector = TraderPDA(BUILDER,0,0)` $\land$ $W = \text{BUILDER} \implies \text{no self-fee}$ | `P4` + Mainnet PDA `91WXQN...` |
| **I-5** | **Virgin Onboarding (`8199BEQA`)** | $\forall W = \text{BUILDER}: \text{eligibleForReferral} = \text{false} \land \text{activate}(\text{BUILDER}) = \bot$; virgin users co-sign `activateReferralTx` prior to first deposit | `P5` |
| **I-6** | **V0 MTU & OCO Lot Conservation** | $\forall \text{valid plan}$: $\text{wireBytes}(\text{tx}) \le 1232\text{B}$, $\sum \text{lots}_{TP_i} \le \text{lots}_{\text{entry}}$, Maker omits premature `ReduceOnly`, `BigInt` RPC values safely normalized | `P6` + Rust `target_perp_daily_loss_lock` |
| **I-7** | **Monotonic Delta Rebalance** | $\forall P$: $\|\Delta\| < \$5 \implies \neg\text{needed}$; $\|\Delta\| \ge \$5 \implies \|\Delta_{\text{proj}}\| < \|\Delta\| \land \text{closeSide} = \neg\text{positionSide}$ | `P7` |
| **I-8** | **Zero-Trust RPC, Session & 1k Coalescing** | `/api/rpc` enforces strict same-origin + `HttpOnly` HMAC cookie, 16 methods (`batch <= 5`, `body <= 64KB`), `1,000` concurrent calls coalesce to `1` upstream fetch; `dist/assets/*.js` contains `0` occurrences of `api-key=` | `summit-invariants.test.mjs` + `api-hardening.test.mjs` |
| **I-9** | **Official Solana Attestation Service PDA** | $\forall \text{attest}$: Official SAS (`22zoJMtd...4BdG`) PDA $= \text{findPDA}(\text{"attestation"}, C, S, W_{\text{agent}})$, `score` $\in [0,100]$, `wireBytes` $\le 1232\text{B}$, top-level `SystemProgram` blocked | `agent-attestation.test.mjs` (live Devnet sim) |

---

## 2. Detailed Proofs & Resolved Counterexamples

### I-1 — Non-Custodial Transaction Isolation (`SolanaWalletService.js`)
$$\forall \text{tx}: \text{keys}[0] = W_{\text{user}} \;\land\; \forall ix \in \text{tx.ixs}: \text{prog}(ix) \in \mathcal{A}_{\text{op}} \;\land\; \text{SystemProgram} \notin \{\text{prog}(ix)\}$$
where $\mathcal{A}_{\text{trade}} = \{\text{ComputeBudget}, \text{Memo}, \text{PhoenixPerp}, \text{Flight}\}$ and $\mathcal{A}_{\text{funds}} = \mathcal{A}_{\text{trade}} \cup \{\text{SPLToken}, \text{ATA}, \text{PhoenixEmber}\}$.
- **Counterexample Resolved (`CE-4`):** Phoenix USDC deposits/withdrawals invoke `EMBERpYNE6ehWmXymZZS2skiFmCa9V5dp14e1iduM5qy`. `PHOENIX_EMBER_PROGRAM_ID` is permitted strictly when `allowSplToken === true`, and `securityPolicy` is enforced across `/perp`, `/portfolio`, `/delta`, `Deposit`, `Withdraw`, `RegisterBuilder`, and `ActivateReferral`.

### I-4 — Phoenix Flight Builder CPI Attribution (`PhoenixNativeService.js`)
- `resolvePhoenixProgramId` extracts `snap.exchange.programId` (`EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih`).
- `maybeWrapWithFlight` verifies on-chain initialization of `BuilderStatePDA` (`91WXQNPPXqoqGgsZXAhcGT7oDoFFEZSxSgHHUrVhfdve`) with a 60s TTL cache so user orders fail-safe if uninitialized, wraps all executable legs (`PerpEntry`, `PerpClose`, `DeltaFok`, `DeltaMaker`, `DeltaClose`, `DeltaRebalance`) at `2 bps`, and blocks self-attribution when `signer === PHOENIX_BUILDER_AUTHORITY`.

### I-6 — Exact Position & Journal Accounting Identity (`PhoenixPairEngine.js`)
- Phoenix V2 trade history (`getTraderTradeHistoryV2`) paginates via `nextCursor` (`<= 5,000` fills) and groups closing fills by `parentTwapId` or `(signature, symbol, subaccountIndex)`.
- Entry cost basis is reconstructed deterministically across longs, shorts, partial closes, and single-fill position flips (`baseBefore * baseAfter < 0`, where `closedQty = |baseLotsBefore|`):
  $$\text{EntryCostBasis} = \begin{cases} \text{ExitNotional} - \text{RealizedPnL} & \text{if LONG} \\ \text{ExitNotional} + \text{RealizedPnL} & \text{if SHORT} \end{cases}$$
  Verified to the cent against Mainnet whale `G1ETRKzCnWB5Moa78Vph6pu5SZynbJQNW3a1y2xLegR` (`1,737` fills $\to$ `7` closed TWAP/CLOB trades, `+$788,801.00` gross realized PnL) and `332xM3WW4ekckVhgLpRExdxoLw9byXgLtN8LNZVV4Uxt` (`SPY` & `BTC` fills).

### I-8 — Zero-Trust Helius RPC & Historical Window Bounds
- All client Solana JSON-RPC traffic routes through `/api/rpc` (`api/rpc.js`), keeping `HELIUS_API_KEY` server-only.
- Portfolio historical queries (`getTraderPortfolioValues`, `getTraderPnlValues`) enforce millisecond `startTime`/`endTime` strictly bounded within `364 days` (`<= 365d` API invariant) with in-memory TTL caching and in-flight promise deduplication.
