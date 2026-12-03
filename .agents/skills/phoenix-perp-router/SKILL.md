---
name: phoenix-perp-router
description: Design, optimize, and verify an order router for Phoenix Trade Perpetuals (Solana) using its official SDK. Trigger only when building, debugging, profiling, or auditing routing, quoting, execution, or router tests.
---

# Phoenix Perps Router — Extreme Engineering Protocol

## 1. Token Discipline (Mandatory)
- **Surgical SDK inspection:** Never read full SDK files or scan the whole repo. Inspect only types, IDL, instruction signatures, and constants from the locally installed SDK. Verify before coding; never guess methods or accounts.
- **Short plan before edits:** For non-trivial changes, output a max 6-line plan (files, affected invariants, verification test) and execute in one coherent pass.
- **Quiet terminal:** Filter test/benchmark output to show only failures, delta metrics, and reproducible seeds. Never echo unchanged code.
- **Loop breaker:** If a hypothesis fails twice consecutively, stop, report the exact counterexample, and change approach.

## 2. Phoenix SDK Architecture
- **Full SDK delegation:** Use the official SDK for PDA derivation, instruction building, market account deserialization, and `ticks`/`lots` conversion. Never reimplement SDK functionality.
- **Deterministic math:** Zero floating-point (`number`/`f64`) for prices, sizes, fees, margin, or PnL. Use fixed-point integers (`BigInt`/`BN` or `u64`/`i64`/`u128`) with conservative rounding against the router.
- **Decoupled hot path:** Maintain L2/L3 book state in memory via streaming (WebSocket/gRPC)—never RPC polling on the quote path.

## 3. Hardcore Engineering Rules (Apply Every Iteration)
1. **Latency & CUs (100x faster):** Profile the hot path before optimizing. Eliminate redundant clones/allocations while quoting, precompute static accounts, pack instructions within the 1232-byte tx limit (use ALTs if needed), and tighten `SetComputeUnitLimit` to measured CU usage.
2. **Aggressive pruning (Delete half without breaking):** Once tests pass, audit the diff and strip unnecessary wrappers, speculative abstractions, duplicate state, and dead branches. Keep identical behavior with less code and fewer dependencies.
3. **Bugs to Property Tests (PBT):** Never close a bug with a single static unit test. Convert every fix into a generative property (`node:test`, `fast-check` in TS, or `proptest` in Rust) covering the full input domain (empty books, partial fills, boundary sizes, reconnects).
4. **Invariants & Counterexamples:** Before marking any function done, list its implicit invariants and try to break them with adversarial inputs:
   - **Market:** prices exact multiples of `tickSize`, sizes exact multiples of `lotSize`.
   - **Book:** `bestBid < bestAsk` after every update; resilient to out-of-order or stale deltas.
   - **Execution:** effective fill price never worse than `maxSlippage`; strict margin, leverage, and `reduceOnly` enforcement.
   - **Solana:** idempotency via `clientOrderId` across retries/expired blockhashes; zero overflow, underflow, or `NaN`.
   - **TargetsFi Mainnet Invariants:** Resolve program ID from `snap.exchange.programId`; wrap external taker Ixs with Flight (`F1ight...`) only when `BuilderState` exists on-chain; prefer native OCO (`buildTakeProfitStopLossTriggerOrders`) for 1-Target FOK TP+SL; enforce Fail-Closed Allowlist (`EMBER...` allowed only on Deposit/Withdraw).

## 4. Output Format
Report only: modified files, net lines added/removed, verified invariants, new properties, and latency/CU deltas.