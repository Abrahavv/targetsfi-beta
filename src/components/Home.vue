<template>
  <section class="min-h-screen w-full bg-[#090B0F] text-white pb-24 md:pb-14">
    <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 md:pt-10 space-y-6">

      <!-- Institutional Command Center Hero -->
      <header class="rounded-2xl bg-[#10131A] border border-white/[0.08] p-6 sm:p-8 space-y-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-[11px] font-mono text-emerald-300">
            <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
            SOLANA MAINNET · PHOENIX CLOB · NON-CUSTODIAL PDAs
          </div>
          <div class="flex flex-wrap items-center gap-2 text-[11px] font-mono">
            <span class="px-2.5 py-1 rounded-lg bg-[#090B0F] border border-white/[0.08]" :class="wasmReady ? 'text-emerald-300' : 'text-zinc-400'">
              Rust WASM: {{ wasmReady ? 'ONLINE (<1ms)' : 'LOADING' }}
            </span>
            <span class="px-2.5 py-1 rounded-lg bg-[#090B0F] border border-white/[0.08]" :class="flightConfigured ? 'text-indigo-300' : 'text-zinc-400'">
              Phoenix Flight: {{ flightConfigured ? 'ACTIVE' : 'READY' }}
            </span>
          </div>
        </div>

        <div class="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div class="space-y-3 max-w-2xl">
            <div class="flex items-center gap-3">
              <img src="/logos/targetsfi-blanco.png" alt="TargetsFi" class="w-9 h-9 object-contain" />
              <h1 class="text-2xl sm:text-4xl font-bold tracking-tight text-white">
                Targets Perp + Actual Market Delta
              </h1>
            </div>
            <p class="text-sm sm:text-base text-zinc-400 leading-relaxed">
              Institutional perpetuals execution on <span class="text-white font-semibold">Phoenix CLOB</span> with automated daily/weekly/monthly goal ladders, fail-closed Rust WASM Daily Drawdown Lock, live WebSocket L2 + CVD orderflow, and non-custodial native PDAs.
            </p>
          </div>

          <!-- Primary CTAs -->
          <div class="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              @click="$emit('navigate', 'targetsperp')"
              class="h-11 px-5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-[#090B0F] text-xs font-bold transition-colors"
            >
              Abrir Targets Perp →
            </button>
            <button
              @click="$emit('navigate', 'marketdelta')"
              class="h-11 px-4 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/40 text-indigo-200 text-xs font-bold transition-colors"
            >
              Market Delta (Stat-Arb) →
            </button>
            <a
              href="/llms.txt"
              target="_blank"
              rel="noopener noreferrer"
              class="h-11 px-4 rounded-xl bg-[#090B0F] hover:bg-white/[0.06] border border-white/[0.1] text-zinc-300 hover:text-white text-xs font-mono font-semibold inline-flex items-center transition-colors"
            >
              Agent API (/llms.txt) ↗
            </a>
          </div>
        </div>

        <!-- Live Telemetry Strip -->
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3 pt-4 border-t border-white/[0.07]">
          <!-- SOL Actual Market Delta -->
          <div class="rounded-xl bg-[#090B0F] border border-white/[0.07] p-4 space-y-1.5">
            <div class="flex items-center justify-between text-[11px] font-mono">
              <span class="text-zinc-500 uppercase tracking-wider">SOL Actual Market Delta</span>
              <span :class="solDelta.live ? 'text-emerald-400' : 'text-zinc-500'">
                {{ solDelta.live ? 'LIVE WS/L2' : 'REST SYNC' }}
              </span>
            </div>
            <div class="flex items-baseline justify-between font-mono tabular-nums">
              <span class="text-lg font-bold text-white">
                {{ solDelta.mid > 0 ? `$${solDelta.mid.toFixed(2)}` : '—' }}
              </span>
              <span class="text-xs" :class="solDelta.cvd5m >= 0 ? 'text-emerald-400' : 'text-rose-400'">
                CVD 5m: {{ solDelta.cvd5m >= 0 ? '+' : '' }}${{ Math.round(solDelta.cvd5m).toLocaleString('en-US') }}
              </span>
            </div>
            <div class="flex items-center justify-between text-[11px] font-mono text-zinc-400">
              <span>Book OBI (Top 5)</span>
              <span :class="solDelta.obi >= 0 ? 'text-emerald-300' : 'text-rose-300'">
                {{ (solDelta.obi * 100).toFixed(1) }}%
              </span>
            </div>
          </div>

          <!-- Top Stat-Arb Signal -->
          <div class="rounded-xl bg-[#090B0F] border border-white/[0.07] p-4 space-y-1.5">
            <div class="flex items-center justify-between text-[11px] font-mono">
              <span class="text-zinc-500 uppercase tracking-wider">Phoenix Top Pair Signal</span>
              <span
                class="px-1.5 py-0.5 rounded text-[10px] font-bold"
                :class="topPair?.action === 'ENTER_PAIR'
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-white/[0.06] text-zinc-400'"
              >
                {{ topPair ? topPair.action : 'SCANNING' }}
              </span>
            </div>
            <div class="flex items-baseline justify-between font-mono tabular-nums">
              <span class="text-lg font-bold text-white">
                {{ topPair ? `${topPair.longSym}/${topPair.shortSym}` : 'SOL/ETH' }}
              </span>
              <span class="text-xs text-indigo-300">
                Z = {{ topPair ? topPair.zScore.toFixed(2) : '—' }}
              </span>
            </div>
            <div class="flex items-center justify-between text-[11px] font-mono text-zinc-400">
              <span>Hurst / Gate</span>
              <span>{{ topPair ? `H=${topPair.hurst.toFixed(2)}` : 'H<0.50 Mean-Rev' }}</span>
            </div>
          </div>

          <!-- Custody & Builder Architecture -->
          <div class="rounded-xl bg-[#090B0F] border border-white/[0.07] p-4 space-y-1.5">
            <div class="flex items-center justify-between text-[11px] font-mono">
              <span class="text-zinc-500 uppercase tracking-wider">Custody & Risk Gate</span>
              <span class="text-emerald-400">0% CUSTODY</span>
            </div>
            <div class="text-sm font-semibold text-white">
              Trader PDA + Isolated Subaccount #1
            </div>
            <p class="text-[11px] text-zinc-400 leading-snug">
              Direct deposits to Phoenix Ember USDC. Atomic <span class="font-mono text-zinc-300">ReduceOnly</span> close and integer lot sizes verified before signing.
            </p>
          </div>
        </div>
      </header>

      <!-- Group 1: Phoenix Perps Execution -->
      <section class="space-y-3">
        <div class="flex items-center justify-between px-1">
          <div>
            <h2 class="text-xs font-bold uppercase tracking-[0.14em] text-zinc-300">Phoenix Perps Execution</h2>
            <p class="text-[11px] text-zinc-500">On-chain modules connected to `@ellipsis-labs/rise` and CLOB microstructure.</p>
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <button
            v-for="tool in phoenixTools"
            :key="tool.key"
            @click="$emit('navigate', tool.key)"
            class="group text-left rounded-2xl bg-[#10131A] hover:bg-[#141822] border border-white/[0.08] hover:border-white/[0.18] p-4 transition-all flex items-start gap-3.5"
          >
            <div class="w-10 h-10 rounded-xl bg-[#090B0F] border border-white/[0.08] flex items-center justify-center shrink-0">
              <img :src="tool.icon" alt="" class="w-5 h-5 object-contain opacity-85 group-hover:opacity-100" />
            </div>
            <div class="min-w-0 flex-1 space-y-1">
              <div class="flex items-center justify-between gap-2">
                <h3 class="text-sm font-bold text-white truncate">{{ tool.title }}</h3>
                <span class="px-1.5 py-0.5 rounded bg-white/[0.05] text-[9.5px] font-mono text-zinc-400 shrink-0">{{ tool.badge }}</span>
              </div>
              <p class="text-xs text-zinc-400 leading-relaxed">{{ tool.desc }}</p>
            </div>
          </button>
        </div>
      </section>

      <!-- Group 2: Tools & Calculators -->
      <section class="space-y-3">
        <div class="px-1">
          <h2 class="text-xs font-bold uppercase tracking-[0.14em] text-zinc-300">Tools & Calculators</h2>
          <p class="text-[11px] text-zinc-500">Salidas spot en Jupiter Trigger, seguimiento de portafolio Solana y calculadoras deterministas.</p>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <button
            v-for="tool in utilityTools"
            :key="tool.key"
            @click="$emit('navigate', tool.key)"
            class="group text-left rounded-2xl bg-[#10131A] hover:bg-[#141822] border border-white/[0.08] hover:border-white/[0.16] p-4 transition-all space-y-2.5"
          >
            <div class="flex items-center justify-between">
              <div class="w-9 h-9 rounded-xl bg-[#090B0F] border border-white/[0.08] flex items-center justify-center">
                <img :src="tool.icon" alt="" class="w-4 h-4 object-contain opacity-80 group-hover:opacity-100" />
              </div>
              <span class="text-xs font-mono text-zinc-500 group-hover:text-white transition-colors">→</span>
            </div>
            <div>
              <h3 class="text-sm font-bold text-white">{{ tool.title }}</h3>
              <p class="text-xs text-zinc-400 mt-1 leading-relaxed">{{ tool.desc }}</p>
            </div>
          </button>
        </div>
      </section>

      <!-- Footer -->
      <footer class="pt-4 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 font-mono">
        <span>TargetsFi © 2026 · Solana Phoenix CLOB Terminal</span>
        <span>{{ t('home.trust') }}</span>
      </footer>
    </div>
  </section>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { useI18n } from '../i18n.js'
import { ensureWasmLoaded, rustApi } from '../core/rust/targetsfiBridge.js'
import { scanTop5PairsSnapshot } from '../core/phoenix/PhoenixPairEngine.js'
import {
  createLiveMarketDeltaStream,
  isFlightBuilderConfigured,
} from '../core/phoenix/PhoenixNativeService.js'

const { t } = useI18n()
defineEmits(['navigate'])

const wasmReady = ref(false)
const flightConfigured = ref(isFlightBuilderConfigured())
const topPair = ref(null)
const solDelta = ref({ mid: 0, cvd5m: 0, obi: 0, live: false })

let stopDeltaStream = null

const phoenixTools = [
  {
    key: 'targetsperp',
    title: 'Targets Perp',
    badge: '/perp',
    icon: '/logos/targetsfi-blanco.png',
    desc: 'Single-asset perpetuals on Phoenix CLOB with Daily/Weekly/Monthly targets, Daily Loss Lock, and ReduceOnly TP ladder.',
  },
  {
    key: 'marketdelta',
    title: 'Market Delta',
    badge: '/delta',
    icon: '/logos/targetsfi-blanco.png',
    desc: 'Beta-Neutral Pairs (SOL/ETH, BTC/GOLD, NVDA/QQQ) with cointegration, Z-score, and atomic FOK execution without legging risk.',
  },
  {
    key: 'heatmap',
    title: 'Liquidity Map',
    badge: 'Live Book',
    icon: '/logos/crypto-icon-dark.png',
    desc: 'Real-time L2 Bid/Ask order book walls with direct execution routing to Targets Perp or Market Delta.',
  },
  {
    key: 'journaling',
    title: 'Verified Journal',
    badge: 'On-Chain',
    icon: '/logos/docs-icon.svg',
    desc: 'Quantitative trade audit with direct Solana signature verification and on-demand exports.',
  },
]

const utilityTools = [
  {
    key: 'stonks',
    title: 'Target Stonks',
    icon: '/logos/oraculo-icon-dark.png',
    desc: 'Solana spot TP exit ladders with Jupiter Trigger and live metrics.',
  },
  {
    key: 'targets',
    title: 'Portfolio Targets',
    icon: '/logos/sniper-icon-dark.png',
    desc: 'Spot accumulation goals with Tokens.xyz live pricing and Solana + Phoenix wallet sync.',
  },
  {
    key: 'dex',
    title: 'Risk Calculators',
    icon: '/logos/calculadoracrypto.svg',
    desc: 'Perpetuals, expected value, compound interest calculators, and one-click handoff to /perp.',
  },
]

onMounted(async () => {
  try {
    const wasm = await ensureWasmLoaded()
    wasmReady.value = Boolean(wasm)
  } catch {
    wasmReady.value = false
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

  try {
    const snap = await rustApi.agentMarketDelta('SOL')
    if (snap && Number(snap.mid_px) > 0) {
      solDelta.value = {
        mid: Number(snap.mid_px),
        cvd5m: Number(snap.cvd_5m_usd || 0),
        obi: Number(snap.obi_top5 || 0),
        live: true,
      }
    }
  } catch {
    // fall back to direct Phoenix WS stream below
  }

  try {
    stopDeltaStream = createLiveMarketDeltaStream('SOL', (snap) => {
      if (!snap) return
      solDelta.value = {
        mid: Number(snap.midPx || solDelta.value.mid || 0),
        cvd5m: Number(snap.cvd5mUsd ?? solDelta.value.cvd5m),
        obi: Number(snap.obiTop5 ?? solDelta.value.obi),
        live: Boolean(snap.wsConnected || snap.midPx > 0),
      }
    })
  } catch {
    // non-fatal
  }
})

onUnmounted(() => {
  if (typeof stopDeltaStream === 'function') {
    stopDeltaStream()
    stopDeltaStream = null
  }
})
</script>
