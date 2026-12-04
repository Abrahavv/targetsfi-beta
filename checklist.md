# TargetsFi — Phoenix Perp Router Mainnet Hackathon Checklist (1st Place Spec)

**Principio arquitectónico:** **100% nativo sobre Phoenix Trade Perps (`@ellipsis-labs/rise` + Phoenix Flight Builder)**. Cero smart contracts propios, cero PDAs propios, cero custodia, cero riesgo de protocolo adicional. Todo interactúa únicamente con el programa oficial de Phoenix en Solana Mainnet.

---

## 1. Infraestructura Solana Mainnet & Router Core (`/perp` + `/delta`)

### Wallet & Signing (Non-Custodial)
- [x] Solana Wallet Standard + wallets inyectadas (Solflare, Phantom, Backpack) sin claves privadas ni backend signer.
- [x] Auto-reconexión de signer tras reload (`protocolStore.ensureWalletSigner()`) implementada en `/perp`.
- [x] **P0:** Reemplazar `walletMode !== 'connected'` por `await protocolStore.ensureWalletSigner()` en `/delta` (`TargetBox.vue`, 4 handlers).
- [x] **P0:** Validar balance mínimo de SOL para gas/rent nativo de Phoenix (ej. `ConditionalOrdersAccount`) antes de compilar la tx y mostrar aviso claro si falta SOL.

### Transacciones V0, Compute Budget & Confiabilidad Mainnet
- [x] **P0 — CU dinámico por simulación:** correr `simulateTransaction` antes de firmar, leer `unitsConsumed` y fijar `setComputeUnitLimit(Math.ceil(unitsConsumed * 1.25))` en lugar de un límite fijo (`900_000`).
- [x] **P0 — Priority Fee dinámico:** consultar `getRecentPrioritizationFees` (percentil 75) en vez de `15_000` microLamports fijos para aterrizar en 1-2 slots bajo congestión Mainnet.
- [x] **P0 — RPC Mainnet dedicado:** configurar `VITE_SOLANA_RPC_URL` (Helius / Triton / QuickNode) con fallback automático; no depender de `publicnode` en la demo en vivo.
- [x] **P0 — Decodificador de errores Phoenix/Solana:** mapear `InstructionError`, `ProgramFailedToComplete` y códigos `Custom(N)` de Phoenix a mensajes claros (*colateral insuficiente*, *lote mínimo no alcanzado*, *FOK sin liquidez*, *falta SOL para rent*).
- [x] **P1 — Address Lookup Tables (ALT):** usar ALTs oficiales de Phoenix cuando una tx multi-leg (`/delta`) o bracket completo (`/perp`) se acerque a `1232 bytes`.

### Phoenix Flight Builder Attribution (Oficial)
- [x] `flight.wrapInstructionWithFlight` integrado en `PhoenixNativeService.js`.
- [x] **P0 — Verificar en Solscan Mainnet:** `BuilderStatePDA` (`91WXQNPPXqoqGgsZXAhcGT7oDoFFEZSxSgHHUrVhfdve`) inicializado on-chain y ejecuciones Mainnet verificadas (`5Uz5VqQA...`, `477rkasL...`, `2fTpBHZe...`).
- [x] **P1:** Desglose transparente de costos en ticket (`Phoenix Taker/Maker + Flight bps = Costo Total`).

### Flujo de Fondos Nativo Phoenix (Sin PDAs propios)
- [x] Deposit / Withdraw directo de Mainnet USDC hacia/desde la cuenta nativa de Phoenix (subcuenta #0) vía instrucciones oficiales del SDK.
- [x] Creación automática de la cuenta nativa `ConditionalOrders` de Phoenix dentro de la misma tx atómica si aún no existe.

---

## 2. Seguridad & Fail-Closed Hardening (Criterio Clave de 1er Lugar)

### Aislamiento On-Chain & Integridad de Transacciones
- [x] **P0 — Program ID Allowlist Gate (Fail-Closed):** antes de pasar cualquier `VersionedTransaction` a `signTransaction`, validar en un gate central (`SolanaWalletService.js`) que **cada instrucción** apunte exclusivamente a Program IDs oficiales permitidos:
  - Phoenix Perp Program (resuelto del snapshot oficial)
  - Phoenix Flight Program (`F1ight...`, resuelto del SDK)
  - `ComputeBudget111111111111111111111111111111`
  - `TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA` (SPL Token, solo Deposit/Withdraw)
  - `ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL` (ATA, solo Deposit/Withdraw)
  - `EMBERpYNE6ehWmXymZZS2skiFmCa9V5dp14e1iduM5qy` (Phoenix Ember USDC↔PhUSD, solo Deposit/Withdraw)
  - `MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr` (SPL Memo)
  - `11111111111111111111111111111111` (System Program bloqueado top-level)
- [x] **P0 — Auto-Pre-Flight obligatorio antes de abrir la wallet:** simular contra RPC antes de invocar Phantom/Solflare. Si falla la simulación, abortar y mostrar el motivo exacto en UI (el usuario nunca ve un popup rojo *"Los fondos pueden perderse"* en Phantom).
- [x] **P0 — Integridad de `feePayer` y `authority`:** verificar que `feePayer === connectedWallet` y que ninguna instrucción delegue autoridad o transfiera fondos fuera de las cuentas oficiales de Phoenix del propio usuario.

### Protección contra Riesgo de Mercado & Errores Operativos
- [x] **P0 — Staleness Guard (Fail-Closed):** si el stream L2 de Phoenix lleva `> 5s` sin actualización o el WS está desconectado, mostrar badge `STALE` y bloquear ejecución FOK.
- [x] **P0 — Validación de margen y lote mínimo en RiskGate:** bloquear antes de compilar si `notional < minOrderNotional` o `requiredMargin > freeCollateralUsd` (evita reverts con cuentas pequeñas).
- [x] **P0 — Slippage Ceiling & Fat-Finger Guard:** tope duro configurable de slippage en bps sobre el L2 real y confirmación explícita si el notional supera un umbral del equity o apalancamiento alto.
- [x] **Precisión numérica determinista:** lotes y ticks en `BigInt` / cuantización Rust-WASM (`targetsfi_wasm`) sin drift de punto flotante en los paquetes de orden.

### Higiene Web3 & Frontend
- [x] `localStorage` almacena únicamente dirección pública y `providerId` (cero secretos, cero firmas en caché).
- [x] **P1 — Sanitización estricta de deep-links:** validar todos los query params (`/perp?sym=...`, `/delta?long=...`) contra la lista viva de mercados de Phoenix y rangos numéricos acotados (previene links maliciosos).
- [x] **P1 — Headers de seguridad en deploy (Vercel):** `Content-Security-Policy`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` y `rel="noopener noreferrer"` en enlaces externos.

---

## 3. `/perp` — Atomic Single-Market Execution Router (`TargetsPerp.vue`)

- [x] **1-Tx Atomic Bracket & OCO Nativo:** `ComputeBudget + [CreateConditionalOrders?] + Entry (FOK / Post-Only Maker) + OCO Nativo TP+SL` (`buildTakeProfitStopLossTriggerOrders` en 1-Target FOK sin orden TP huérfana al tocar SL) o `TP Ladder 40/40/20 + SL Condicional + Memo`.
- [x] **Microestructura y Gráfico Interactivo estilo Phoenix:** WS L2 + Fills (`CVD 1m/5m/Session`, `OBI`), `MBO DOM` limpio (solo barras sincronizadas al L2), Posición + `TP · OCO` + `SL · Cond` dibujados con split pills (`PnL` / `Est.`), cierre/cancelación en `✕`, drag-to-edit en vivo y pre-ejecución (`Preview`), controles flotantes `− / + / ↺`, y HUD responsivo.
- [x] **Terminal 3 Columnas & Barra Constante:** layout compacto estilo Phoenix (`Sidebar 178px`, `Order Book / Trade List` alineado al alto del gráfico sin desbordar al panel inferior, ticket `272px`, barra de estado inferior constante en toda la web, sin cinta de Favoritos).
- [x] **Discipline & Compounding Guard:** meta mensual (+5%/10%/15%), `Roadmap 20-Session Plan` calculado sobre el equity real (sin piso de `$25`) mostrando `%` objetivo por día y ROI diario vivo positivo/negativo, sizing exacto por `% del balance actual` sin recortes silenciosos, `Max Daily Loss Lock` y `Goal Lock`.
- [x] **Gestión completa de Posiciones, Órdenes e Historial:** Close Reduce-Only 1-click, `Share Position` (tarjeta PNG descargable/copiable `% ROI` | `USDC` con código `8199BEQA`), `Cancel All` sin errores (límites `buildCancelAll` + condicionales `1..=191` vía `decodeConditionalOrderCollection`), guard de órdenes huérfanas y pestaña `History` con fills reales y links a Solscan.
- [x] **P0 — Estimador VWAP de impacto en L2:** calcular precio promedio real recorriendo el libro para el tamaño de la orden y bloquear si excede el slippage máximo.
- [x] **P0 — Auto Maker/Taker + Desglose de Costos:** recomendación en vivo (`Post-Only Maker` vs `Instant FOK`) según spread bps + costo desglosado (`spread + Phoenix + Flight bps`).
- [x] **P1 — Modo Entry + TP sin SL condicional:** permitir operar cuando el usuario no quiere/puede pagar rent de `ConditionalOrders`, con advertencia explícita.
- [x] **P1 — Edición atómica de TP/SL y cancelación individual:** desde tabla o arrastrando líneas en el gráfico (preservando la pierna opuesta en slots OCO).

---

## 4. `/delta` — Atomic Statistical Pairs & Delta-Neutral Router (`TargetBox.vue`)

- [x] **Ejecución Atómica Dual-Leg (`buildAtomicPairMainnetTx`):** apertura y cierre (`action: 'close'`) de ambas patas en una sola transacción (cero leg-risk).
- [x] **Motor estadístico base:** Spread deviation, Z-Score, Ornstein-Uhlenbeck half-life ($\tau_{1/2}$), filtro de régimen **Hurst ($H < 0.50$)** que bloquea pares en tendencia, y scanner de presets.
- [x] **Share URL:** botón para compartir setup.
- [x] **P0 — Paridad de signer y pre-flight:** `ensureWalletSigner()` + simulación RPC antes de abrir la wallet en `TargetBox.vue`.
- [x] **P1 — CU/Priority Fee dinámicos en `PhoenixPairEngine.js`** (solo si `/delta` entra en el submission; si no, mantener foco en `/perp`).
- [x] **P0 — Fail-Closed Edge Gate net-of-cost:** exigir `Expected Reversion (bps) > Spread_A + Spread_B + 2*(PhoenixFee + FlightFee) + Slippage` antes de habilitar Execute.
- [x] **P1 — Net Funding Carry en vivo:** mostrar `Funding(Short) - Funding(Long)` por hora y APR, integrado al edge neto del par.
- [x] **P1 — Rebalanceo de Delta en 1 click:** tx atómica mínima para devolver `Net Account Delta` a `≈ $0` cuando el drift de precio/beta desbalancea el par.
- [x] **P1 — Deep-link hidratable completo:** abrir `/delta?long=SOL&short=ETH...` y cargar exactamente el setup para que cualquier juez pruebe el par en 1 click.
- [x] **Recomendación direccional siempre activa (`directionRecommendation`):** tarjeta `Recommended` / `Quant Bias` sobre el selector Long/Short usando `Z-Score` + `Net Funding Carry`, badge `ALIGNED` y botón 1-clic `Apply`.
- [x] **Soporte de micro-capital (`≥ $1 USDC` en balance):** eliminado el piso de `$25` en sizing/compounding/handlers, recálculo exacto de lotes mínimos (`>= 1 lot`) con cross-margin real del mercado, apalancamiento `2x / 5x / 10x / 20x` y botón 1-clic `Use 100% · 10x`.

---

## 5. Entregables de 1er Lugar — Solana Perps & Prediction Markets Hackathon (Cierre: 8 Dic, 4:00pm ET)

- [ ] **P0 — Prueba E2E con Solflare (juez):** conectar Solflare (desktop + mobile) → Deposit USDC → Load Quota → Execute → confirmar on-chain.
- [ ] **P0 — Verificar Flight en Solscan Mainnet:** firmar con wallet distinta a `PHOENIX_BUILDER_AUTHORITY` y confirmar atribución en Solscan.
- [ ] **P0 — Evidencia Mainnet verificable en Solscan (hashes reales):**
  1. `/perp`: apertura atómica (Entry + TP + SL + Flight) en 1 tx.
  2. Cierre Reduce-Only con actualización de balance/PnL en tiempo real.
  3. (Opcional, solo si queda listo antes del 6 Dic) `/delta`: apertura atómica Dual-Leg (Long + Short) en 1 tx.
- [ ] **P0 — Usuarios reales en Mainnet:** 5-10 traders externos ejecutando en Mainnet antes del 8 Dic (volumen y wallets verificables vía Flight).
- [ ] **P0 — Deploy público HTTPS (Vercel):** `npm run build` sin errores (ya validado local), 0 mocks, 0 errores en consola, onboarding de 30s para jueces.
- [x] **P0 — README & Submission ("Built during the hackathon"):**
  - Listar explícitamente lo construido durante el hackathon (bracket atómico 1-tx, auto-reconexión, pre-flight, Program Allowlist Gate, Helius + CU/fees dinámicos, RiskGate WASM, Flight).
  - Declarar componentes open-source (`@ellipsis-labs/rise`, `@solana/web3.js`, Vue, etc.).
  - Comparativa cuantitativa: *"Phoenix Native UI (3-4 txs, leg-risk)"* vs *"TargetsFi Router (1 Atomic V0 Tx, 0 leg-risk, Program Allowlist, Flight)"*.
- [ ] **P1 — Demo en video (< 3 min):** problema (UI nativa 3-4 firmas) → Solflare → Execute → 1 firma → Solscan (instrucciones atómicas + Flight) → RiskGate bloqueando exceso de pérdida diaria.

---

## 6. Pruebas de Propiedades, Invariantes Formales & Blindaje Total del Router Phoenix

**Documento de demostraciones formales:** [PHOENIX_ROUTER_PROOFS.md](PHOENIX_ROUTER_PROOFS.md) · [AUDIT_REPORT.md](AUDIT_REPORT.md)  
**Suite ejecutable (`23/23` JS + `15/15` Rust passing en `npm run verify` & `cargo test --workspace`):** [tests/router-properties.test.mjs](tests/router-properties.test.mjs) + [tests/summit-invariants.test.mjs](tests/summit-invariants.test.mjs) + [tests/targetsfi.test.mjs](tests/targetsfi.test.mjs)

### Invariantes Formales Demostrados (I-1 a I-6)
- [x] **I-1 Seguridad Fail-Closed:** `assertTransactionSafety` valida `feePayer === connectedWallet`, bloquea `SystemProgram` top-level y restringe cada instrucción al allowlist (`ComputeBudget`, `Memo`, `PhoenixPerp`, `Flight`, y `SPL/ATA/Ember` solo con `allowSplToken: true`). Aplicado en `/perp`, `/delta` (`TargetBox.vue`), `GlobalFundsModal.vue`, `activateVirginUserReferral` y `buildRegisterFlightBuilderTx`.
- [x] **I-2 Conservación & No-Custodia en Depósito/Retiro:** cuantización exacta `microUsdc` hacia/desde `TraderPDA(user, 0, 0)` con validación previa de saldo wallet USDC (`getTokenAccountsByOwner` + fallback ATA + fallback RPC).
- [x] **I-3 Onboarding Automático de Usuario Virgen + Referido `8199BEQA`:** `checkVirginReferralStatus` + `activateVirginUserReferral` (tx co-firmada `buildActivateReferralTxRequest` → `activateReferralTx`) deja al usuario nuevo `whitelisted`, vinculado a `8199BEQA` y con `TraderPDA` activo antes de su 1er depósito; auto-referido bloqueado para `PHOENIX_BUILDER_AUTHORITY`.
- [x] **I-4 Atribución Router (Phoenix Flight) a `332xM3WW4ekckVhgLpRExdxoLw9byXgLtN8LNZVV4Uxt`:** `resolvePhoenixProgramId` lee `snap.exchange.programId` (`EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih`); envuelve todas las patas ejecutables (`/perp` Entry & Close + `/delta` FOK, Maker, Close & Rebalance) hacia `FeeCollector TraderPDA` (`CqZNWXVN6uoJThG5eb1Ey8pZyhnCbQXXD99YpygUCf1A`) a `2 bps`, bloqueando auto-fee cuando firma `PHOENIX_BUILDER_AUTHORITY`.
- [x] **I-5 Atomicidad, Cuantización & Límites:** MTU `<= 1232B` (con ALTs + drop de Memo si hace falta), FOK todo-o-nada (`minBaseLotsToFill = totalLots`), Maker sin `ReduceOnly` prematuro, modo Entry+TP sin SL condicional, y normalización estricta de `BigInt` en `@solana/web3.js` v3 (`getBalance` y `unitsConsumed`).
- [x] **I-6 Resiliencia RPC & Consistencia de `blockhash`:** `getLatestBlockhashWithFallback` + propagación de `activeRpcUrl` en compilación, simulación y `sendRawTransaction`.

### Contraejemplos Críticos Detectados y Corregidos (CE-1 a CE-16)
- [x] **CE-1:** `snap.exchange.phoenixProgramAddress` era `undefined` (el campo real es `snap.exchange.programId`), lo que apagaba Flight y bloqueaba `/perp` en `assertTransactionSafety`.
- [x] **CE-2:** `BuilderStatePDA` (`91WXQNPPXqoqGgsZXAhcGT7oDoFFEZSxSgHHUrVhfdve`) no existe aún on-chain → añadido guard fail-safe `checkFlightBuilderStateOnChain` + `buildRegisterFlightBuilderTx` + botón 1-click exclusivo para `332xM3WW...` en `GlobalFundsModal.vue`.
- [x] **CE-3:** Usuarios vírgenes solo ejecutaban `buildRegisterTrader` sin `activateReferralTx('8199BEQA')` bajo `exchange.gated = true`.
- [x] **CE-4:** `Phoenix Ember` (`EMBERpYN...`) faltaba en el allowlist de Deposit/Withdraw y `securityPolicy` faltaba en `GlobalFundsModal.vue` y `TargetBox.vue`.
- [x] **CE-5:** Builders de órdenes y `PhoenixPairEngine.js` no tenían fallback ante HTTP `401/403` del RPC primario.
- [x] **CE-6 & CE-7:** Crash `TypeError: Cannot mix BigInt and other types` en `solLamports / 1e9` (wallets con `< 0.0035 SOL`) y `unitsConsumed * 1.25` (simulaciones exitosas on-chain en `@solana/web3.js` v3), detectados por `P4`/`P6` y corregidos con `Number(...)`.
- [x] **CE-8:** `buildCancelConditionalOrderIx` pasaba `{ orderId }` en lugar del schema real `{ conditionalOrderIndex: 1..=191, disableFirst, disableSecond }` leído desde `decodeConditionalOrderCollection`.
- [x] **CE-9:** En `1 Target (100%)` FOK, la orden TP límite sobrevivía al ejecutarse el SL condicional; resuelto migrando a OCO nativo (`buildTakeProfitStopLossTriggerOrders`).
- [x] **CE-10:** WASM `max_daily_loss_usd` recortaba silenciosamente el SL explícito del usuario (ej. `3%`) y el roadmap aplicaba un piso artificial de `$25`; corregidos ambos para operar sobre el balance real.
- [x] **CE-11 (`/perp` & `/delta` L2):** `createLiveMarketDeltaStream` bloqueaba `connectWs()` detrás de `await Promise.allSettled([getOrderbook, getMarketFills, getFundingOverviewBySymbol])` sin timeout, dejando el Order Book en `Syncing...` y el precio en el fallback viejo; corregido arrancando WS de inmediato con REST paralelos de `4.5s` y caché de velas `0ms`.
- [x] **CE-12 (`/delta` micro-capital):** `computeSyntheticPairPlan`, `computeTargetPerpCompounding` y los guards de `TargetBox.vue` imponían un piso fijo de `$25.00 USDC`; reemplazados por soporte real desde `$1.00 USDC` con cálculo exacto de lotes mínimos y cross-margin.
- [x] **CE-13 (`/delta` Post-Only Edge Gate):** `evaluatePairNetEdge` cobraba `spreadABps + spreadBBps` incluso en modo `Post-Only` (Maker); fijado a `0 bps` en Maker para reflejar el costo real.
- [x] **CE-14 (`/delta` Override):** `executeAtomicPair` no respetaba `proOverride` cuando `edgeGate.passed === false` y el checkbox quedaba oculto; corregido para permitir ejecución discrecional explícita manteniendo fail-closed por defecto.
- [x] **CE-15 (`/delta` Custom Error `24578`):** `buildAtomicPairMainnetTx` enviaba `fokLimitTicks` con collar de `±0.08%` sobre un snapshot viejo provocando `OrderIocMinimumNotMet (24578)` en la pata B; corregido refrescando el top-of-book L2 en paralelo (`1.5s`) con collar `±0.50%` en `BigInt`.
- [x] **CE-16 (`/delta` falso modal de Deposit):** `onchainMarginReady` ignoraba el equity ya confirmado en Phoenix (`protocolStore.phoenixEquityUsd > 0`) y abría el modal de depósito; corregido en `refreshWalletStatus`, `executeAtomicPair` y `closeAtomicPair`.

### Property-Based Tests (`tests/router-properties.test.mjs`)
- [x] **P1:** Allowlist & `feePayer` fuzzing (`250` txs aleatorias + Ember + `SystemProgram`).
- [x] **P2:** Invariante fail-closed de `evaluatePairNetEdge` (`300` tuplas con `NaN`/`±Inf`/límites).
- [x] **P3:** Fuzzing XSS/overflow/patas iguales en `sanitizePerpQuery` & `sanitizeDeltaQuery` (`250` casos).
- [x] **P4:** Atribución Flight, bloqueo auto-fee, `buildRegisterFlightBuilderTx` y error limpio `Insufficient SOL`.
- [x] **P5:** Bloqueo de auto-referido y código fijo `8199BEQA`.
- [x] **P6:** Atomicidad `/perp`, `wireBytes <= 1232B`, OCO nativo (`ocoAttached`), `buildCancelAllOrdersTx` y modo sin SL condicional.
- [x] **P7:** Reducción monotónica de drift en `computeDeltaRebalancePlan`, allowlist Deposit/Withdraw y fallback RPC `401`.

### Acción Única en Mainnet para Activar Cobro de Comisiones al 100%
- [x] **P0 — Inicializar `BuilderStatePDA` (1 sola vez en la vida):** activado en Mainnet por `332xM3WW4ekckVhgLpRExdxoLw9byXgLtN8LNZVV4Uxt` (`91WXQNPPXqoqGgsZXAhcGT7oDoFFEZSxSgHHUrVhfdve` en `F1ight...`).
- [x] **P0 — Migrar key de Helius a `HELIUS_API_KEY` server-only (`/api/rpc`):** eliminada `VITE_SOLANA_RPC_URL` del bundle público y añadido escáner automático anti-leak sobre `dist/assets/*.js`.
