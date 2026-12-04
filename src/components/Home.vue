<template>
  <section class="home-canvas min-h-screen w-full bg-[#090B0F] text-white pb-24 md:pb-14 relative overflow-hidden">
    <!-- Subtle Obsidian Radial Spotlights -->
    <div class="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[900px] h-[420px] rounded-full bg-blue-500/[0.06] blur-[120px]"></div>
    <div class="pointer-events-none absolute top-24 right-[-120px] w-[460px] h-[460px] rounded-full bg-emerald-500/[0.05] blur-[110px]"></div>

    <div class="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 md:pt-10 space-y-8 relative z-10">

      <!-- 1. SPLIT 50/50 INSTITUTIONAL HERO -->
      <header class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <!-- Left Column (6 cols): Commercial Positioning + CTAs + Protocol Proofs -->
        <div class="lg:col-span-6 flex flex-col justify-between rounded-2xl bg-[#0D1017]/90 border border-white/[0.08] p-6 sm:p-8 backdrop-blur-md">
          <div class="space-y-5">
            <!-- Top Protocol Pill -->
            <div class="flex flex-wrap items-center gap-2">
              <span class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-[10.5px] font-mono font-semibold text-emerald-300 tracking-wide">
                <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                SOLANA MAINNET · PHOENIX CLOB
              </span>
              <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-[10.5px] font-mono text-zinc-300">
                Rust WASM
                <span :class="wasmReady ? 'text-emerald-400 font-bold' : 'text-zinc-500'">
                  {{ wasmReady ? wasmLatencyLabel : '…' }}
                </span>
              </span>
            </div>

            <!-- Display Headline -->
            <div class="space-y-3">
              <h1 class="text-3xl sm:text-[40px] font-extrabold tracking-tight leading-[1.08] text-white">
                Trade Phoenix CLOB with
                <span class="bg-gradient-to-r from-emerald-300 via-cyan-300 to-blue-400 bg-clip-text text-transparent">
                  Institutional Edge.
                </span>
              </h1>
              <p class="text-sm sm:text-[15px] text-zinc-400 leading-relaxed max-w-xl">
                Trade perpetuals on Solana with built-in risk controls, real-time liquidity insights, and verified on-chain analytics — all from your own wallet.
              </p>
            </div>

            <!-- Primary CTAs -->
            <div class="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                @click="$emit('navigate', 'targetsperp')"
                class="h-11 px-5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-[#090B0F] text-xs font-extrabold tracking-wide transition-all shadow-lg shadow-emerald-500/15 hover:-translate-y-0.5"
              >
                Launch Perp Terminal →
              </button>
              <button
                @click="$emit('navigate', 'perp_portfolio')"
                class="h-11 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.12] text-white text-xs font-bold transition-all hover:-translate-y-0.5"
              >
                Open Perp Portfolio
              </button>
              <a
                href="/llms.txt"
                target="_blank"
                rel="noopener noreferrer"
                class="h-11 px-3.5 rounded-xl bg-[#090B0F] hover:bg-white/[0.06] border border-white/[0.08] text-zinc-400 hover:text-white text-xs font-mono font-semibold inline-flex items-center transition-colors"
              >
                /llms.txt ↗
              </a>
            </div>
          </div>

          <!-- 2x2 Symmetrical Protocol Proof Strip -->
          <div class="grid grid-cols-2 gap-2.5 pt-6 mt-6 border-t border-white/[0.07]">
            <div class="rounded-xl bg-[#090B0F]/90 border border-white/[0.06] px-3 py-2.5">
              <div class="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Custody</div>
              <div class="text-xs font-mono font-bold text-emerald-400 mt-0.5">0% · Native Trader PDA</div>
            </div>
            <div class="rounded-xl bg-[#090B0F]/90 border border-white/[0.06] px-3 py-2.5">
              <div class="text-[10px] font-mono uppercase tracking-wider text-zinc-500">RPC Layer</div>
              <div class="text-xs font-mono font-bold text-blue-300 mt-0.5">Zero-Trust Helius Proxy</div>
            </div>
            <div class="rounded-xl bg-[#090B0F]/90 border border-white/[0.06] px-3 py-2.5">
              <div class="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Order Safety</div>
              <div class="text-xs font-mono font-bold text-zinc-200 mt-0.5">V0 Pre-Flight + OCO TP/SL</div>
            </div>
            <div class="rounded-xl bg-[#090B0F]/90 border border-white/[0.06] px-3 py-2.5">
              <div class="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Attribution</div>
              <div class="text-xs font-mono font-bold text-indigo-300 mt-0.5">
                Phoenix Flight · {{ flightConfigured ? 'ACTIVE' : 'READY' }}
              </div>
            </div>
          </div>
        </div>

        <!-- Right Column (6 cols): Live Miniature Phoenix CLOB Execution Console -->
        <div class="lg:col-span-6 rounded-2xl bg-[#0D1017]/95 border border-white/[0.1] p-5 flex flex-col justify-between relative overflow-hidden shadow-2xl shadow-black/40">
          <!-- Console Window Header -->
          <div class="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.07]">
            <div class="flex items-center gap-2.5">
              <span class="flex items-center gap-1">
                <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              </span>
              <span class="text-xs font-mono font-bold text-white tracking-tight">SOL-PERP · LIVE CLOB DEPTH</span>
              <span class="px-1.5 py-0.5 rounded bg-white/[0.05] border border-white/[0.08] text-[9.5px] font-mono text-zinc-400">
                {{ solBook.live ? 'WS STREAM' : 'SYNCING' }}
              </span>
            </div>
            <div class="flex items-center gap-2 font-mono tabular-nums">
              <span class="text-sm font-bold text-white">
                {{ solBook.mid > 0 ? `$${solBook.mid.toFixed(2)}` : '—' }}
              </span>
              <span v-if="solSpreadBps !== null" class="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/10 border border-blue-500/20 text-blue-300">
                {{ solSpreadBps.toFixed(1) }} bps
              </span>
            </div>
          </div>

          <!-- Live L2 Orderbook Ladder (4 Asks / Spread / 4 Bids) -->
          <div class="my-3 space-y-1 font-mono tabular-nums text-[11px]">
            <div class="grid grid-cols-3 text-[9.5px] uppercase tracking-wider text-zinc-500 px-2 pb-1">
              <span>Price (USD)</span>
              <span class="text-right">Size (SOL)</span>
              <span class="text-right">Notional</span>
            </div>

            <!-- Asks (top 4, highest to lowest) -->
            <div
              v-for="(row, i) in displayAsks"
              :key="`ask_${i}`"
              class="relative grid grid-cols-3 items-center px-2 py-1 rounded overflow-hidden"
            >
              <div
                class="absolute inset-y-0 right-0 bg-rose-500/[0.13] transition-all duration-300"
                :style="{ width: `${row.pct}%` }"
              ></div>
              <span class="relative text-rose-400 font-semibold">{{ row.px > 0 ? `$${row.px.toFixed(2)}` : '—' }}</span>
              <span class="relative text-right text-zinc-300">{{ row.qty > 0 ? row.qty.toFixed(1) : '—' }}</span>
              <span class="relative text-right text-zinc-400">{{ row.usd > 0 ? `$${formatCompact(row.usd)}` : '—' }}</span>
            </div>

            <!-- Mid / OBI Imbalance Bar -->
            <div class="py-1.5 px-2 my-1 rounded-lg bg-[#090B0F] border border-white/[0.06] space-y-1.5">
              <div class="flex items-center justify-between text-[10.5px]">
                <span class="text-zinc-400">Book OBI (Top 12)</span>
                <span class="font-bold" :class="solBook.obiPct >= 0 ? 'text-emerald-400' : 'text-rose-400'">
                  {{ solBook.obiPct >= 0 ? '+' : '' }}{{ solBook.obiPct.toFixed(1) }}%
                </span>
              </div>
              <div class="w-full h-1.5 rounded-full bg-rose-500/35 overflow-hidden flex">
                <div
                  class="h-full bg-emerald-400 transition-all duration-300"
                  :style="{ width: `${bidPressurePct}%` }"
                ></div>
              </div>
            </div>

            <!-- Bids (top 4) -->
            <div
              v-for="(row, i) in displayBids"
              :key="`bid_${i}`"
              class="relative grid grid-cols-3 items-center px-2 py-1 rounded overflow-hidden"
            >
              <div
                class="absolute inset-y-0 right-0 bg-emerald-500/[0.13] transition-all duration-300"
                :style="{ width: `${row.pct}%` }"
              ></div>
              <span class="relative text-emerald-400 font-semibold">{{ row.px > 0 ? `$${row.px.toFixed(2)}` : '—' }}</span>
              <span class="relative text-right text-zinc-300">{{ row.qty > 0 ? row.qty.toFixed(1) : '—' }}</span>
              <span class="relative text-right text-zinc-400">{{ row.usd > 0 ? `$${formatCompact(row.usd)}` : '—' }}</span>
            </div>
          </div>

          <!-- Console Footer: CVD + Stat-Arb Signal + Direct Trade CTA -->
          <div class="pt-3 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <div class="flex items-center gap-3">
              <span class="text-zinc-400">
                5m CVD:
                <b :class="solBook.cvd5mUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'">
                  {{ solBook.cvd5mUsd >= 0 ? '+' : '-' }}${{ formatCompact(Math.abs(solBook.cvd5mUsd)) }}
                </b>
              </span>
              <span class="text-white/10">|</span>
              <span class="text-zinc-400">
                Top Pair:
                <b class="text-indigo-300">{{ topPair ? `${topPair.longSym}/${topPair.shortSym} (Z=${topPair.zScore.toFixed(2)})` : 'SOL/ETH' }}</b>
              </span>
            </div>
            <button
              @click="$emit('navigate', 'targetsperp')"
              class="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 font-bold text-[10.5px] transition-colors"
            >
              Trade SOL →
            </button>
          </div>
        </div>
      </header>

      <!-- 2. SYMMETRICAL BENTO SUITE (2 Flagship + 3x2 Core Tools — 100% Menu NavIcon Parity) -->
      <section class="space-y-4">
        <div class="flex items-end justify-between px-0.5">
          <div>
            <p class="text-[10px] font-mono uppercase tracking-[0.18em] text-blue-400 font-bold">Suite Architecture</p>
            <h2 class="text-lg sm:text-xl font-bold text-white tracking-tight mt-0.5">Execution, Portfolio & Quant Modules</h2>
          </div>
          <span class="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-mono text-zinc-500">
            8 Modules · Unified Nav Engine
          </span>
        </div>

        <!-- Row 1: 2 Symmetrical Flagship Cards -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <button
            v-for="card in flagshipTools"
            :key="card.key"
            @click="$emit('navigate', card.key)"
            class="group text-left rounded-2xl bg-[#0D1017] hover:bg-[#111622] border border-white/[0.08] hover:border-blue-500/35 p-5 sm:p-6 transition-all duration-200 hover:-translate-y-0.5 flex flex-col justify-between gap-4 relative overflow-hidden"
          >
            <div class="flex items-start justify-between gap-4">
              <div class="flex items-center gap-3.5">
                <div class="w-11 h-11 rounded-xl bg-blue-500/10 border border-blue-500/25 flex items-center justify-center shrink-0 group-hover:bg-blue-500/20 transition-colors">
                  <NavIcon :name="card.key" class="!w-5 !h-5 text-blue-400" />
                </div>
                <div>
                  <div class="flex items-center gap-2">
                    <h3 class="text-base font-bold text-white tracking-tight">{{ card.title }}</h3>
                    <span class="px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/[0.08] text-[10px] font-mono text-zinc-400">
                      {{ card.badge }}
                    </span>
                  </div>
                  <p class="text-xs text-zinc-400 mt-1 leading-relaxed">{{ card.desc }}</p>
                </div>
              </div>
              <span class="text-sm font-mono text-zinc-500 group-hover:text-blue-400 group-hover:translate-x-0.5 transition-all shrink-0">→</span>
            </div>

            <div class="flex flex-wrap items-center gap-1.5 pt-3 border-t border-white/[0.06]">
              <span
                v-for="tag in card.tags"
                :key="tag"
                class="px-2 py-0.5 rounded-md bg-[#090B0F] border border-white/[0.06] text-[10px] font-mono text-zinc-300"
              >
                {{ tag }}
              </span>
            </div>
          </button>
        </div>

        <!-- Rows 2 & 3: Perfect 3x2 Symmetrical Grid (6 Modules) -->
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <button
            v-for="tool in coreTools"
            :key="tool.key"
            @click="$emit('navigate', tool.key)"
            class="group text-left rounded-2xl bg-[#0D1017] hover:bg-[#111622] border border-white/[0.07] hover:border-white/[0.18] p-5 transition-all duration-200 hover:-translate-y-0.5 flex flex-col justify-between gap-3.5"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="w-9 h-9 rounded-xl bg-white/[0.04] group-hover:bg-blue-500/12 border border-white/[0.08] group-hover:border-blue-500/25 flex items-center justify-center transition-colors">
                <NavIcon :name="tool.key" class="text-zinc-300 group-hover:text-blue-400 transition-colors" />
              </div>
              <div class="flex items-center gap-2">
                <span class="px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/[0.07] text-[9.5px] font-mono text-zinc-400">
                  {{ tool.badge }}
                </span>
                <span class="text-xs font-mono text-zinc-600 group-hover:text-white group-hover:translate-x-0.5 transition-all">→</span>
              </div>
            </div>

            <div>
              <h3 class="text-sm font-bold text-white tracking-tight">{{ tool.title }}</h3>
              <p class="text-xs text-zinc-400 mt-1 leading-relaxed">{{ tool.desc }}</p>
            </div>
          </button>
        </div>
      </section>

      <!-- Footer -->
      <footer class="pt-4 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 font-mono">
        <span>TargetsFi © 2026 · Institutional Execution & Quant Terminal</span>
        <span>Solana Mainnet · Phoenix CLOB · Rust WASM · Helius RPC</span>
      </footer>
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import NavIcon from './NavIcon.vue'
import { ensureWasmLoaded } from '../core/rust/targetsfiBridge.js'
import { scanTop5PairsSnapshot } from '../core/phoenix/PhoenixPairEngine.js'
import {
  createLiveMarketDeltaStream,
  isFlightBuilderConfigured,
} from '../core/phoenix/PhoenixNativeService.js'

defineEmits(['navigate'])

const wasmReady = ref(false)
const wasmLatencyLabel = ref('<1ms')
const flightConfigured = ref(isFlightBuilderConfigured())
const topPair = ref(null)
const solBook = ref({
  mid: 0,
  bestBid: 0,
  bestAsk: 0,
  obiPct: 0,
  cvd5mUsd: 0,
  bids: [],
  asks: [],
  live: false,
})

let stopDeltaStream = null

const solSpreadBps = computed(() => {
  const { bestBid, bestAsk, mid } = solBook.value
  if (!(bestBid > 0 && bestAsk > 0 && mid > 0)) return null
  return ((bestAsk - bestBid) / mid) * 10_000
})

const bidPressurePct = computed(() => {
  const raw = 50 + (Number(solBook.value.obiPct) || 0) / 2
  return Math.max(8, Math.min(92, raw))
})

function normalizeDepthRows(levels, reverse = false) {
  const slice = (levels || []).slice(0, 4).map(([px, qty]) => ({
    px: Number(px) || 0,
    qty: Number(qty) || 0,
    usd: (Number(px) || 0) * (Number(qty) || 0),
  }))
  while (slice.length < 4) slice.push({ px: 0, qty: 0, usd: 0 })
  const maxUsd = Math.max(1, ...slice.map((r) => r.usd))
  const mapped = slice.map((r) => ({ ...r, pct: r.usd > 0 ? Math.max(8, Math.round((r.usd / maxUsd) * 100)) : 0 }))
  return reverse ? mapped.reverse() : mapped
}

const displayAsks = computed(() => normalizeDepthRows(solBook.value.asks, true))
const displayBids = computed(() => normalizeDepthRows(solBook.value.bids, false))

function formatCompact(n) {
  const v = Number(n || 0)
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`
  if (v >= 1e3) return `${(v / 1e3).toFixed(1)}k`
  return v.toFixed(0)
}

const flagshipTools = [
  {
    key: 'targetsperp',
    title: 'Perp Terminal',
    badge: '/perp',
    desc: 'Single-asset perpetuals execution on Phoenix CLOB with Daily Loss Lock, live L2 VWAP impact, and atomic ReduceOnly TP/SL ladders.',
    tags: ['L2 VWAP Walk', 'OCO TP/SL On-Chain', 'Daily Loss Lock', 'Flight 2bps'],
  },
  {
    key: 'perp_portfolio',
    title: 'Perp Portfolio',
    badge: '/portfolio',
    desc: 'Live multi-subaccount equity & PnL curves, cross/isolated collateral health, exposure breakdown, and read-only Ghost Mode auditing.',
    tags: ['Multi-Subaccount', 'Ghost Mode (?ghost=)', 'Margin Health', '1-Click Close'],
  },
]

const coreTools = [
  {
    key: 'marketdelta',
    title: 'Delta Neutral',
    badge: '/delta',
    desc: 'Beta-neutral pairs with OLS cointegration, Z-score, Hurst regime filter, and atomic FOK execution.',
  },
  {
    key: 'heatmap',
    title: 'Liquidity Map',
    badge: 'Live Book',
    desc: 'Real-time L2 Bid/Ask liquidity walls with direct routing into Perp Terminal or Delta Neutral.',
  },
  {
    key: 'journaling',
    title: 'On-Chain Journal',
    badge: 'Verified',
    desc: 'Paginated Phoenix CLOB fill sync, TWAP closed-trade aggregation, Rust WASM Profit Factor, and Solscan proofs.',
  },
  {
    key: 'targets',
    title: 'Targets Spot',
    badge: '/targets-spot',
    desc: 'Spot accumulation targets with live Tokens.xyz pricing and Solana wallet balance sync.',
  },
  {
    key: 'stonks',
    title: 'Target Stonks',
    badge: 'DexScreener',
    desc: 'Solana spot & meme market-cap exit-ladder planner with live DexScreener telemetry and liquidity guard.',
  },
  {
    key: 'dex',
    title: 'Calculators',
    badge: 'Rust WASM',
    desc: 'Deterministic Perp, Forex, CME, EV/Kelly, and Compound Interest calculators verified by Rust WASM.',
  },
]

onMounted(async () => {
  try {
    const t0 = performance.now()
    const wasm = await ensureWasmLoaded()
    const dt = performance.now() - t0
    wasmReady.value = Boolean(wasm)
    if (wasm) wasmLatencyLabel.value = dt < 1 ? '<1ms' : `${dt.toFixed(1)}ms`
  } catch {
    wasmReady.value = false
  }

  try {
    stopDeltaStream = createLiveMarketDeltaStream('SOL', (snap) => {
      if (!snap) return
      solBook.value = {
        mid: Number(snap.mid || solBook.value.mid || 0),
        bestBid: Number(snap.bestBid || solBook.value.bestBid || 0),
        bestAsk: Number(snap.bestAsk || solBook.value.bestAsk || 0),
        obiPct: Number(snap.obiPct ?? solBook.value.obiPct ?? 0),
        cvd5mUsd: Number(snap.cvd5mUsd ?? solBook.value.cvd5mUsd ?? 0),
        bids: Array.isArray(snap.bids) ? snap.bids : solBook.value.bids,
        asks: Array.isArray(snap.asks) ? snap.asks : solBook.value.asks,
        live: Boolean(snap.wsConnected || snap.mid > 0),
      }
    })
  } catch {
    // non-fatal
  }

  try {
    const pairs = await scanTop5PairsSnapshot()
    if (Array.isArray(pairs) && pairs.length > 0) {
      const sorted = [...pairs].sort((a, b) => Math.abs(b.zScore || 0) - Math.abs(a.zScore || 0))
      topPair.value = sorted[0]
    }
  } catch {
    // non-fatal offline fallback
  }
})

onUnmounted(() => {
  if (typeof stopDeltaStream === 'function') {
    stopDeltaStream()
    stopDeltaStream = null
  }
})
</script>

<style scoped>
.home-canvas {
  background-image: radial-gradient(rgba(255, 255, 255, 0.045) 1px, transparent 1px);
  background-size: 24px 24px;
}
</style>
