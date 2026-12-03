# TargetsFi Phoenix Perp Router — Pruebas de Propiedades e Invariantes Formales

Especificación formal de propiedades, demostraciones de invariantes y contraejemplos verificados contra Solana Mainnet-Beta (`@ellipsis-labs/rise` + Phoenix Flight Builder).

- **Router Builder Authority:** `332xM3WW4ekckVhgLpRExdxoLw9byXgLtN8LNZVV4Uxt`
- **Fee Collector Trader PDA:** `CqZNWXVN6uoJThG5eb1Ey8pZyhnCbQXXD99YpygUCf1A`
- **Flight BuilderState PDA:** `91WXQNPPXqoqGgsZXAhcGT7oDoFFEZSxSgHHUrVhfdve` (`F1ightu9cujFYo34k9CabifLrJT8qzfDVM2Q7BqhJn2W`)
- **Referral Code Oficial:** `8199BEQA`
- **Phoenix Perps Program ID:** `EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih`
- **Phoenix Ember Wrapper Program ID:** `EMBERpYNE6ehWmXymZZS2skiFmCa9V5dp14e1iduM5qy`
- **Suite ejecutable:** [tests/router-properties.test.mjs](file:///c:/Users/USUARIO/Desktop/Proyects/TargetsFi%20App%20Beta/tests/router-properties.test.mjs) (`npm test`, **19/19** passing)

---

## 1. Matriz Bug Corregido $\to$ Test de Propiedades

| # | Bug Corregido | Propiedad Formal ($\forall x$) | Test Ejecutable |
| :--- | :--- | :--- | :--- |
| **B-1** | Allowlist incompleta / omitida en Deposit, Withdraw y `/delta` | $\forall \text{tx}, \pi$: `assertTransactionSafety(tx, \pi)` pasa $\iff \text{feePayer}(\text{tx}) = \pi.\text{expectedFeePayer} \land \forall ix \in \text{tx}: \text{prog}(ix) \in \text{Allow}(\pi) \setminus \{\text{SystemProgram}\}$ | `P1` en [router-properties.test.mjs](file:///c:/Users/USUARIO/Desktop/Proyects/TargetsFi%20App%20Beta/tests/router-properties.test.mjs) |
| **B-2** | Edge Gate ausente en `/delta` | $\forall e \in \mathbb{R} \cup \{\text{NaN}, \pm\infty\}$: `passed` $\iff (\text{rev}^+ + \text{clamp}_{[-500,500]}(\text{carry})) > (s_A^+ + s_B^+ + 2(\text{phx}+\text{flt}) + \text{slip}^+)$ | `P2` en [router-properties.test.mjs](file:///c:/Users/USUARIO/Desktop/Proyects/TargetsFi%20App%20Beta/tests/router-properties.test.mjs) |
| **B-3** | Deep-links `/perp` y `/delta` sin sanitización | $\forall q$: todo símbolo emitido $\in \text{ValidMarkets}$, $\text{long} \neq \text{short}$, $\text{lev} \in [1, \text{maxLev}]$, $\text{alloc} \in [0.05, 1.0]$ | `P3` en [router-properties.test.mjs](file:///c:/Users/USUARIO/Desktop/Proyects/TargetsFi%20App%20Beta/tests/router-properties.test.mjs) |
| **B-4** | `snap.exchange.phoenixProgramAddress` era `undefined` (Flight apagado y `assertTransactionSafety` bloqueando `/perp`) | `resolvePhoenixProgramId(snap) = EtrnLzgb...` y $\forall W \neq \text{BUILDER}$ con `BuilderState` activo: `flightWrapped = true` y $\text{BUILDER} \in \text{keys}(\text{tx})$ | `P4` en [router-properties.test.mjs](file:///c:/Users/USUARIO/Desktop/Proyects/TargetsFi%20App%20Beta/tests/router-properties.test.mjs) |
| **B-5** | Usuarios vírgenes no activaban referido `8199BEQA` ni `whitelisted` | $\forall W$: $W = \text{BUILDER} \implies \text{eligibleForReferral} = \text{false} \land \text{activate}(\text{BUILDER}) = \bot$; código por defecto $= \text{8199BEQA}$ | `P5` en [router-properties.test.mjs](file:///c:/Users/USUARIO/Desktop/Proyects/TargetsFi%20App%20Beta/tests/router-properties.test.mjs) |
| **B-6** | Lotes TP en `0` / Maker con `ReduceOnly` prematuro / sin modo sin-SL / MTU $> 1232\text{B}$ | $\forall \text{plan}$ válido: $\text{wireBytes}(\text{tx}) \le 1232$, `noSl.ixCount < sl.ixCount`, Maker omite `ReduceOnly` | `P6` + `targetsfi.test.mjs` |
| **B-7** | Drift de Delta en `/delta` sin rebalanceo 1-click | $\forall P$: $\|\Delta\| < 5 \implies \neg\text{needed}$; $\|\Delta\| \ge 5 \implies \|\Delta_{\text{proj}}\| < \|\Delta\| \land \text{closeSide} = \neg\text{positionSide}$ | `P7` en [router-properties.test.mjs](file:///c:/Users/USUARIO/Desktop/Proyects/TargetsFi%20App%20Beta/tests/router-properties.test.mjs) |
| **B-8** | Saldo USDC del wallet devolvía `$0.00` si `VITE_SOLANA_RPC_URL` daba `401` | $\forall W \in \text{Pubkey}, \forall u_{\text{bad}}$: `fetchWalletUsdcBalance(W, u_bad)` $\in [0, \infty)$ sin propagar `401`/`403` | `P7` en [router-properties.test.mjs](file:///c:/Users/USUARIO/Desktop/Proyects/TargetsFi%20App%20Beta/tests/router-properties.test.mjs) |
| **B-9** | Crash `BigInt` en `@solana/web3.js` v3 (`solLamports / 1e9` y `unitsConsumed * 1.25`) | $\forall W$ con $0$ SOL: error determinista `Insufficient SOL (0.0000 SOL)`; $\forall W$ fondeado: `computeUnits` entero $\in [250\text{k}, 1.4\text{M}]$ | `P4` & `P6` en [router-properties.test.mjs](file:///c:/Users/USUARIO/Desktop/Proyects/TargetsFi%20App%20Beta/tests/router-properties.test.mjs) |

---

## 2. Invariantes Implícitos, Demostraciones y Contraejemplos Hallados

### Invariante I-1 — Seguridad Non-Custodial y Aislamiento On-Chain (Fail-Closed)
$$\forall \text{tx} \text{ enviada a wallet}: \text{keys}[0] = W_{\text{user}} \;\land\; \forall ix \in \text{tx.ixs}: \text{prog}(ix) \in \mathcal{A}_{\text{op}} \;\land\; \text{SystemProgram} \notin \{\text{prog}(ix)\}$$
donde $\mathcal{A}_{\text{trade}} = \{\text{ComputeBudget}, \text{Memo}, \text{PhoenixPerp}, \text{Flight}\}$ y $\mathcal{A}_{\text{funds}} = \mathcal{A}_{\text{trade}} \cup \{\text{SPLToken}, \text{ATA}, \text{PhoenixEmber}\}$.

- **Demostración:** `assertTransactionSafety` ([SolanaWalletService.js](file:///c:/Users/USUARIO/Desktop/Proyects/TargetsFi%20App%20Beta/src/core/domain/SolanaWalletService.js#L272-L300)) construye el conjunto finito $\text{allowed}$ según `policy.allowSplToken`. Verifica `keys.length > 0 && ixs.length > 0`, exige `keys[0] === expectedFeePayer`, y recorre exhaustivamente cada instrucción top-level rechazando `SYSTEM_PROGRAM_ID` (`1111...1111`) o cualquier `pid` fuera de `allowed`.
- **Contraejemplo encontrado y corregido (`CE-4`):** `buildDepositIxs`/`buildWithdrawIxs` emiten instrucciones contra **Phoenix Ember** (`EMBERpYNE6ehWmXymZZS2skiFmCa9V5dp14e1iduM5qy`), que no estaba en `allowed`, y ni [GlobalFundsModal.vue](file:///c:/Users/USUARIO/Desktop/Proyects/TargetsFi%20App%20Beta/src/components/GlobalFundsModal.vue) ni [TargetBox.vue](file:///c:/Users/USUARIO/Desktop/Proyects/TargetsFi%20App%20Beta/src/components/TargetBox.vue) pasaban `securityPolicy`. Se añadió `PHOENIX_EMBER_PROGRAM_ID` exclusivamente bajo `allowSplToken: true` y se cableó `securityPolicy` en todas las rutas de firma (`/perp`, `/delta`, `Deposit`, `Withdraw`, `RegisterBuilder`, `ActivateReferral`).

---

### Invariante I-2 — Conservación y No-Custodia en Depósito / Retiro
$$\forall a \in \mathbb{R}: \text{Deposit}(W, a) \implies a \ge 1.00 \;\land\; \text{dest}(\text{USDC}) = \text{TraderPDA}(W, 0, 0)$$
$$\forall a \in \mathbb{R}: \text{Withdraw}(W, a) \implies a \ge 0.01 \;\land\; \text{dest}(\text{USDC}) = \text{ATA}(W, \text{USDC})$$

- **Demostración:** `buildPhoenixDepositTx` y `buildPhoenixWithdrawTx` ([PhoenixNativeService.js](file:///c:/Users/USUARIO/Desktop/Proyects/TargetsFi%20App%20Beta/src/core/phoenix/PhoenixNativeService.js#L938-L1115)) delegan la derivación de cuentas exclusivamente en `client.ixs.buildDepositIxs` / `buildWithdrawIxs` con `authority = cleanAuth`, cuantizando `microUsdc = BigInt(Math.round(amt * 1_000_000))`. Ninguna instrucción acepta dirección destinataria externa ni `SystemProgram.transfer`.
- **Contraejemplo encontrado y corregido (`CE-5` + `CE-8`):** Un RPC primario con `401` dejaba `walletUsdcBalance = 0` y abortaba `getLatestBlockhash` al depositar/retirar. `fetchWalletUsdcBalance` y `getLatestBlockhashWithFallback` ahora encadenan `MAINNET_RPC_URL -> PUBLIC_FALLBACK_RPC_URL` conservando el mismo `activeRpcUrl` en simulación y envío.

---

### Invariante I-3 — Onboarding de Usuario Virgen con Código `8199BEQA`
$$\forall W \in \text{Pubkey} \setminus \{\text{BUILDER}\}: \neg\text{whitelisted}(W) \xrightarrow{\text{1er Depósito}} \text{activateReferralTx}(W, \text{8199BEQA}) \implies \text{whitelisted}(W) \land \text{TraderPDA}(W,0,0) \text{ activo}$$

- **Demostración:** En Mainnet `exchange.gated = true`. Un usuario nuevo consulta `checkWallet(W)` retornando `{ whitelisted: false, invite_code_used: null }`. Al confirmar el primer depósito en [GlobalFundsModal.vue](file:///c:/Users/USUARIO/Desktop/Proyects/TargetsFi%20App%20Beta/src/components/GlobalFundsModal.vue), `activateVirginUserReferral` construye la tx co-firmada de Phoenix (`buildActivateReferralTxRequest` con `referralCode = '8199BEQA'`), la valida con `assertTransactionSafety`, solicita firma non-custodial de `W` y la envía a `activateReferralTx` (dejando `whitelisted = true`, `invite_code_used = '8199BEQA'` y `TraderPDA` creado) antes de emitir el depósito sin `buildRegisterTrader` redundante.
- **Contraejemplo encontrado y corregido (`CE-3`):** Antes solo se ejecutaba `buildRegisterTrader`, dejando `invite_code_used = null` y al usuario sin whitelist bajo modo `gated`. Además, la guarda `cleanAuth === PHOENIX_BUILDER_AUTHORITY` impide por construcción el auto-referido (`P5`).

---

### Invariante I-4 — Atribución de Comisiones Router (Phoenix Flight) a `332xM3WW4ekckVhgLpRExdxoLw9byXgLtN8LNZVV4Uxt`
$$\forall W \neq \text{BUILDER}, \;\forall \text{op} \in \{\text{PerpEntry}, \text{PerpClose}, \text{DeltaFok}, \text{DeltaMaker}, \text{DeltaClose}, \text{DeltaRebalance}\}:$$
$$\text{OnChain}(\text{BuilderStatePDA}) \implies \text{outerProg}(ix_{\text{op}}) = \text{FLIGHT} \;\land\; \text{feeCollector} = \text{TraderPDA}(\text{BUILDER}, 0, 0) \;\land\; \text{feeBps} = 2$$
$$\land\quad W = \text{BUILDER} \implies \text{outerProg}(ix_{\text{op}}) = \text{PHOENIX\_PERP} \quad (\text{cero auto-comisión})$$

- **Demostración:** `maybeWrapWithFlight` ([PhoenixNativeService.js](file:///c:/Users/USUARIO/Desktop/Proyects/TargetsFi%20App%20Beta/src/core/phoenix/PhoenixNativeService.js#L140-L180)) verifica: (1) `signerAuthority !== PHOENIX_BUILDER_AUTHORITY`, (2) `resolvePhoenixProgramId` no vacío, (3) `BuilderStatePDA` inicializado on-chain vía `checkFlightBuilderStateOnChain` (fail-safe para no revertir órdenes de usuarios si el PDA aún no se inicializó), y (4) envuelve la instrucción con `builderAuthority = 332xM3WW...` y `resolveFeeCollectorTraderAddress(0, 0) = CqZNWXVN...`.
- **Contraejemplos encontrados y corregidos (`CE-1`, `CE-2`):**
  1. `CE-1`: `snap.exchange.phoenixProgramAddress` era `undefined` porque el campo real del snapshot es `snap.exchange.programId` (`EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih`). Esto apagaba `maybeWrapWithFlight` (`flightWrapped: false` siempre). Corregido en `resolvePhoenixProgramId`.
  2. `CE-2`: Al consultar Solana Mainnet RPC hoy, `BuilderStatePDA` (`91WXQNPPXqoqGgsZXAhcGT7oDoFFEZSxSgHHUrVhfdve`) tiene `lamports = 0` (`exists: false`). Se agregó fail-safe en runtime + `buildRegisterFlightBuilderTx` + botón de 1 click en [GlobalFundsModal.vue](file:///c:/Users/USUARIO/Desktop/Proyects/TargetsFi%20App%20Beta/src/components/GlobalFundsModal.vue) al conectar tu wallet `332xM3WW...`, además de envolver también `PerpClose`, `DeltaMaker`, `DeltaClose` y `DeltaRebalance`.

---

### Invariante I-5 — Atomicidad, Cuantización y Límites de Ejecución
$$\forall \text{tx} \in \text{OrderBuilders}: \text{bytes}(\text{tx}) \le 1232 \;\land\; \Bigl(\text{FOK} \implies \sum_{i} \text{lots}_{TP_i} \le \text{lots}_{\text{entry}}\Bigr) \;\land\; \Bigl(\text{Maker} \implies \text{ReduceOnly} \notin \text{flags}\Bigr)$$

- **Demostración:** En [PhoenixNativeService.js](file:///c:/Users/USUARIO/Desktop/Proyects/TargetsFi%20App%20Beta/src/core/phoenix/PhoenixNativeService.js#L1419-L1578), FOK exige `minBaseLotsToFill = totalLots` (todo-o-nada) de modo que `tpLadderIx` y `slCondIx` nunca queden huérfanos sin posición; Maker omite `tpLadderIx` y `slCondIx`; si `wireBytes >= 1050` se resuelven ALTs y si excede `1232B` se descarta `Memo` o falla cerrado antes de firmar.
- **Contraejemplos encontrados y corregidos (`CE-6`, `CE-7`):** `@solana/web3.js` v3 retorna `bigint` en `conn.getBalance` y `sim.value.unitsConsumed`, lo que lanzaba `TypeError: Cannot mix BigInt and other types` en `solLamports / 1e9` (cuentas con `< 0.0035 SOL`) y en `unitsConsumed * 1.25` (todas las simulaciones exitosas en Mainnet). Normalizado con `Number(...)` en `PhoenixNativeService.js` y `PhoenixPairEngine.js`.

---

### Invariante I-6 — Resiliencia RPC y Consistencia de `blockhash`
$$\text{rpc}(\text{compile}) = \text{rpc}(\text{simulate}) = \text{rpc}(\text{sendRawTransaction}) \in \{\text{MAINNET\_RPC\_URL}, \text{PUBLIC\_FALLBACK\_RPC\_URL}\}$$

- **Demostración:** Todo builder retorna `activeRpcUrl` proveniente de `getLatestBlockhashWithFallback`. Las 3 vistas ([GlobalFundsModal.vue](file:///c:/Users/USUARIO/Desktop/Proyects/TargetsFi%20App%20Beta/src/components/GlobalFundsModal.vue), [TargetsPerp.vue](file:///c:/Users/USUARIO/Desktop/Proyects/TargetsFi%20App%20Beta/src/components/TargetsPerp.vue), [TargetBox.vue](file:///c:/Users/USUARIO/Desktop/Proyects/TargetsFi%20App%20Beta/src/components/TargetBox.vue)) simulan y envían contra ese mismo `activeRpcUrl`.

---

## 3. Precondición Única en Mainnet para Cobrar Comisiones al 100%

1. **Inicializar `BuilderStatePDA` (1 sola vez):** conecta `332xM3WW4ekckVhgLpRExdxoLw9byXgLtN8LNZVV4Uxt` en TargetsFi, abre **Deposit** y haz clic en **"Activate Router Flight Fee Collector (2 bps, One-Time)"** (crea `91WXQNPPXqoqGgsZXAhcGT7oDoFFEZSxSgHHUrVhfdve` on-chain).
2. **RPC Dedicado:** reemplaza la API key vencida (`401`) de `VITE_SOLANA_RPC_URL` en `.env` por una válida de Helius/Triton.
