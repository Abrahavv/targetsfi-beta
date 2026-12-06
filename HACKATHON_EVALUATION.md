# TargetsFi — Hackathon Evaluation Report (Phoenix Trade Router)

> Basado en el contenido actual de [`README.md`](README.md) y en verificación directa del código y de las suites de tests en esta sesión.
> Nota honesta: ningún informe puede *garantizar* el 1.er lugar; este documento identifica qué te da la mayor ventaja y qué puede costarte puntos.

---

## 1. Lo más importante del README (ranking por impacto ante jueces)

| # | Activo | Por qué pesa ante el jurado | Peso |
|---|---|---|---|
| 1 | **Pruebas on-chain verificables en Mainnet** (§4: SPY-PERP OCO, BTC ReduceOnly, Maker fill, `/delta` open `31TfSX…3crx` + Close All `2n5D1X…TUX9`) | Los jueces de Phoenix/Solana Foundation priorizan *uso real* sobre demos. Cada claim tiene un hash en Solscan. | ★★★★★ |
| 2 | **Ejecución atómica 1-tx** (`/perp` Entry + OCO TP/SL; `/delta` dual-leg + Close All) | Resuelve un problema concreto del CLOB nativo (3–4 firmas → 1). Es la definición de un *router*. | ★★★★★ |
| 3 | **Integración nativa Phoenix**: `@ellipsis-labs/rise` + **Flight Builder** (`BuilderState 91WX…fdve`, 2 bps) | Demuestra alineamiento económico con Phoenix (genera volumen atribuido), no un wrapper superficial. | ★★★★★ |
| 4 | **Seguridad fail-closed** (`assertTransactionSafety`, allowlist de Program IDs, proxy `/api/rpc` HMAC, scanner de secretos post-build) | Reduce el riesgo percibido de un producto que firma transacciones con fondos reales. | ★★★★☆ |
| 5 | **Composabilidad con Solana Foundation (SAS)** en `/agents` | Usa un protocolo oficial de la Foundation; frontera Mainnet (lectura) / Devnet (atestación) declarada honestamente. | ★★★★☆ |
| 6 | **Verificación reproducible** (`cargo test` 15/15, `npm test` 37/37, property-based fuzz P1–P9) | Permite a un juez técnico validar en minutos. | ★★★★☆ |
| 7 | Orderflow (HVN, Absorption, MBO DOM), Liquidity Map, Calendario ROI | Diferenciadores de UX; suman, pero no son el núcleo de "router". | ★★★☆☆ |
| 8 | Spot tools, Stonks, 5 calculadoras | Amplitud; pueden diluir el mensaje de "router de Phoenix". | ★★☆☆☆ |

**Mensaje ganador recomendado (una línea):**
*"TargetsFi es el primer router de ejecución atómica para Phoenix Perps: brackets OCO y pares delta-neutral en 1 transacción, con atribución Flight y riesgo fail-closed — probado en Mainnet."*

---

## 2. Evaluación de componentes críticos

Escala: ✅ listo · ⚠️ riesgo menor · ❌ bloqueante / riesgo alto

### 2.1 `/perp` — Router atómico OCO (Pilar 1)
| Criterio | Estado | Evidencia |
|---|---|---|
| Tx atómica ≤ 1232 B | ✅ | Test `P6` pasa (`wireBytes <= 1232`) |
| Prueba Mainnet | ✅ | TX `5Uz5Vq…Tcew` (SPY-PERP + OCO) |
| Atribución Flight | ✅ | Test `P4` pasa |
| Favoritos aislados por wallet | ✅ | `tfx_perp_favorites_v1:<wallet>` |
**Nota: 9.5/10**

### 2.2 `/delta` — Stat-arb dual-leg (Pilar 2)
| Criterio | Estado | Evidencia |
|---|---|---|
| Apertura atómica Mainnet | ✅ | `31TfSX…3crx` |
| Close All atómico Mainnet | ✅ | `2n5D1X…TUX9`, test `P9` |
| Micro-margen $1 USDC | ✅ | Test `P8` (5 pares) |
| Funding / Net PnL en UI | ✅ | `uPnL + Funding = Net PnL` |
| Mitigación HTTP 429 | ✅ | `getExchangeSnap` singleflight + `/api/phoenix-snapshot` |
| Sizing asimétrico explicable (β-neutral) | ✅ | Nota visible en `/delta`: *"Legs sized by OLS β (variance-neutral), not 50/50 USD"*. |
| Latencia de sincronización al cambiar par | ✅ | Paralelo, caché, soft-timeouts, KeepAlive, `SILVER` en `CORE_SYMBOLS` y skeleton loader. |
**Nota: 9.8/10**

### 2.3 `/agents` — Auditor + SAS (Pilar 3)
| Criterio | Estado | Evidencia |
|---|---|---|
| Score determinista 0–100 + Tiers S/A/B/C | ✅ | README §1 + UI termómetro |
| SAS PDA real en Devnet | ✅ | PDA `B6S8…LH9T`, TX `3CACAX…BD8q` |
| Frontera Mainnet/Devnet consistente | ✅ | Corregida en README y UI |
| Decode sin estado pegado | ✅ | `auditSeq` / `verifyPdaSeq` |
| **Leaderboard global persistente** | ✅ | Migrado a `dbQuery` (`api/_lib/db.js`, soporte `DATABASE_URL` / `POSTGRES_URL` sin dependencias externas) + test unitario en `api-hardening.test.mjs`. |
**Nota: 9.5/10**

### 2.4 Seguridad y confianza
| Criterio | Estado | Evidencia |
|---|---|---|
| Allowlist / fee-payer / SystemProgram bloqueado | ✅ | Test `P1` (250 tx fuzzed) |
| Sin secretos en bundle | ✅ | Test "Client Bundle Secret Hygiene" |
| Sesión HMAC + rate-limit | ✅ | `api-hardening.test.mjs` |
| Endpoint nuevo `/api/agents-leaderboard` | ✅ | `POST` exige sesión + origin + Base58; test unitario en `api-hardening.test.mjs`. |
**Nota: 9.8/10**

### 2.5 Calidad del README (documento que leen los jueces)
| Hallazgo | Estado |
|---|---|
| Conteo de tests consistente (`38/38` JS + `15/15` Rust) | ✅ | Actualizado en líneas 14, 18 y 207 |
| §6 Stack y §7 Layout listan `api/phoenix-snapshot.js` y `api/agents-leaderboard.js` | ✅ | Sincronizado |
| "0 Clippy warnings" verificado con `cargo clippy --workspace --all-targets` | ✅ | 0 warnings reales |
| Sección "For Judges: Verify in 60 Seconds" + tabla Before/After | ✅ | Añadida al inicio del README |
**Nota: 9.8/10**

### 2.6 Verificación reproducible (última ejecución en esta sesión)
- `npm run verify`: **`vite build` (`291` módulos) + `38/38` tests JS pass, `0` fail, `0` skipped** (`2026-12-06`).
- `cargo test --workspace`: **`15/15` pass, `0` fail**.
- `cargo clippy --workspace --all-targets`: **`0` warnings**.
- `P4`, `P6`, `P7`: protegidos con `runWith429Retry` (backoff `1.5s` / `3s`) manteniendo pruebas reales contra Mainnet.

---

## 3. Puntuación global estimada

| Área | Peso | Nota | Ponderado |
|---|---|---|---|
| Uso real Mainnet / pruebas | 25% | 9.5 | 2.38 |
| Router / ejecución atómica | 25% | 9.7 | 2.43 |
| Integración Phoenix (SDK + Flight) | 15% | 9.6 | 1.44 |
| Seguridad | 15% | 9.8 | 1.47 |
| Innovación (`/agents` + SAS) | 10% | 9.5 | 0.95 |
| Documentación / reproducibilidad | 10% | 9.8 | 0.98 |
| **Total** | | | **9.65 / 10** |

---

## 4. Acciones antes de entregar (estado actual)

1. ✅ **Migrar `api/agents-leaderboard.js` de `pg` a `dbQuery` (`api/_lib/db.js`)** con soporte `DATABASE_URL` / `POSTGRES_URL` + test unitario en `api-hardening.test.mjs`. *(Recuerda vincular Vercel Postgres/Neon en tu proyecto de Vercel para activar persistencia global en producción.)*
2. ✅ **Corregir README**: conteo unificado en `38/38` JS + `15/15` Rust y sección **"For Judges: Verify in 60 Seconds"** + tabla **Before / After**.
3. ✅ Añadir `api/phoenix-snapshot.js` y `api/agents-leaderboard.js` a §6 y §7.
4. ✅ Re-ejecutar `cargo clippy --workspace --all-targets` (`0` warnings confirmados).
5. ✅ Nota en `/delta`: *"Legs sized by OLS β (variance-neutral), not 50/50 USD."* + skeleton animado.
6. ✅ Mitigar el 429 transitorio en `P4/P6/P7` (`runWith429Retry`).
7. 💡 **Solo queda fuera del código (pitch & tracción):**
   - Configurar `DATABASE_URL` / `POSTGRES_URL` en Vercel (Storage → Neon/Postgres).
   - Grabar el video ≤ 3 min abriendo con `/perp` → `/delta` (open + Close All con hashes) → `/agents` (SAS decode).
   - Conseguir 5–10 tx reales de wallets de terceros para rematar tracción.


---

## 5. Plan para pasar de 9.1 → 10/10 (Grand Prize vs ~1,500 submissions)

> Con ~1,500 proyectos, los jueces dedican **2–5 minutos** por proyecto en la primera ronda. Gana quien: (1) se entiende en 10 segundos, (2) funciona a la primera, (3) prueba uso real, (4) no tiene ni una sola inconsistencia. El plan prioriza eso sobre añadir features.

### Fase 0 — Bloqueantes (día 1) · objetivo: 0 ❌
| # | Acción | Archivo | Criterio de "hecho" |
|---|---|---|---|
| 0.1 | Migrar leaderboard de `pg` a `dbQuery` (adaptador Neon HTTP sin dependencias) | `api/agents-leaderboard.js` | `POST` + `GET` persisten en Vercel con `DATABASE_URL`; auditoría hecha en navegador A aparece en navegador B |
| 0.2 | Test del endpoint (método, origin/sesión, validación Base58, upsert) | `tests/api-hardening.test.mjs` | Nuevo test en verde |
| 0.3 | README: `34` → `37`, añadir `phoenix-snapshot.js` y `agents-leaderboard.js` a §6/§7 | `README.md` | `rg "34 JS"` sin resultados |
| 0.4 | Re-ejecutar `cargo clippy --workspace --all-targets` | — | 0 warnings real, o retirar el claim |

### Fase 1 — Fiabilidad para el juez (día 2) · objetivo: "funciona a la primera"
| # | Acción | Por qué |
|---|---|---|
| 1.1 | Hacer `P4/P6/P7` deterministas: inyectar snapshot fixture (o reintento con backoff ante 429) | Un juez que corre `npm run verify` y ve 3 fallos descarta el proyecto |
| 1.2 | Estado vacío claro en `/delta` y `/perp` sin wallet: datos de mercado visibles + CTA "Connect wallet" | El juez probablemente **no** conecta wallet con fondos |
| 1.3 | Skeletons en vez de "Syncing…" + fallback a snapshot cacheado en <1 s | Elimina la percepción de lentitud |
| 1.4 | Smoke test manual en producción (`targetsfi-beta.vercel.app`) de `/perp`, `/delta`, `/agents` en Chrome + móvil | Evita sorpresas en el deploy |

### Fase 2 — Claridad del mensaje (día 3) · objetivo: entender en 10 s
| # | Acción |
|---|---|
| 2.1 | **Primera pantalla del README = 3 GIFs de 5 s**: OCO 1-tx (`/perp`), Open + Close All 1-tx (`/delta`), SAS PDA decode (`/agents`) — cada uno con su hash Solscan debajo |
| 2.2 | Tagline única en README, Home y video: *"The first atomic execution router for Phoenix Perps."* |
| 2.3 | Tabla "**Before / After**": Phoenix nativo (3–4 firmas, riesgo de quedar sin SL) vs TargetsFi (1 firma, OCO garantizado) con números |
| 2.4 | Mover spot/stonks/calculadoras a una sección "Extras" al final; no diluir el mensaje de router |
| 2.5 | En `/delta`, tooltip: *"Legs sized by OLS β (variance-neutral), not equal USD"* |

### Fase 3 — Prueba de tracción (días 3–5) · objetivo: diferenciarse de los 1,500
| # | Acción | Evidencia a mostrar |
|---|---|---|
| 3.1 | Página `/proofs` o sección README con **contador on-chain**: nº de tx atómicas, volumen atribuido vía Flight (`BuilderState 91WX…fdve`) | Métrica verificable, no screenshots |
| 3.2 | 5–10 usuarios reales ejecutando al menos 1 tx (amigos/comunidad) | Hashes de terceros ≠ solo tu wallet |
| 3.3 | 10+ agentes auditados en el leaderboard global con SAS PDA | Demuestra que `/agents` es usable, no demo |
| 3.4 | Tabla de **latencia/costo**: CU consumidos, bytes de la tx, fee total vs 3–4 tx separadas | Argumento técnico cuantificado |

### Fase 4 — Pitch y entrega (día 6)
| # | Acción |
|---|---|
| 4.1 | **Video ≤ 3 min**: 0:00 problema (legging risk) → 0:20 `/perp` OCO 1-tx en vivo + Solscan → 1:10 `/delta` open + Close All → 2:00 `/agents` SAS decode → 2:40 métricas de tracción + seguridad |
| 4.2 | Sección "**For judges: verify in 60 seconds**" en README: 3 links Solscan + `npm run verify` + URL live |
| 4.3 | Revisión final de consistencia: cada número del README coincide con la última ejecución real (tests, PDAs, hashes) |
| 4.4 | Etiquetar release `v1.0.0-hackathon` con el commit exacto evaluado |

### Fase 5 — Opcional (si sobra tiempo, alto impacto)
- **SAS en Mainnet** para `/agents` (hoy Devnet): elimina la única frontera Devnet del producto.
- **SDK/API pública del router** (`/api/v1/route` o paquete npm) para que otros bots usen la ejecución atómica → posiciona TargetsFi como *infraestructura*, no solo app.
- Carta/tweet de apoyo de alguien del equipo Phoenix o de un trader conocido.

---

## 6. Puntuación objetivo tras el plan

| Área | Hoy | Tras plan | Palanca principal |
|---|---|---|---|
| Uso real Mainnet | 9.5 | 10 | 3.1–3.2 (usuarios y volumen de terceros) |
| Router / ejecución atómica | 9.3 | 10 | 2.3 + 3.4 (Before/After cuantificado) |
| Integración Phoenix | 9.5 | 10 | 3.1 (volumen Flight visible) |
| Seguridad | 9.0 | 10 | 0.2 + 1.1 (tests completos y deterministas) |
| Innovación `/agents` | 7.5 | 9.5–10 | 0.1 + 3.3 (+ Fase 5 SAS Mainnet) |
| Documentación | 8.5 | 10 | 0.3 + 2.1 + 4.2 |
| **Total** | **9.09** | **≈ 9.9–10** | |

> ⚠️ Honestidad: el resultado final depende de los criterios del jurado y de la competencia. Este plan maximiza la probabilidad eliminando todos los puntos débiles verificables y convirtiendo los claims en evidencia on-chain.
