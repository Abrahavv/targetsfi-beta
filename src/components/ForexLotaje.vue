<template>
  <section id="forex-lotaje" class="p-3 sm:p-4 lg:p-6">

    <div class="container mx-auto max-w-6xl space-y-4">
      <!-- Top Bar: Pair + Direction -->
      <div class="card p-3.5 sm:p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="flex items-center gap-2.5 flex-wrap">
          <select
            v-model="selectedPair"
            class="px-3 py-2 min-h-[44px] text-xs font-bold rounded-xl bg-[#07080A] border border-white/[0.1] text-white focus:border-blue-500 cursor-pointer"
          >
            <option v-for="p in pairs" :key="p.symbol" :value="p.symbol" class="bg-[#0E1116]">
              {{ p.symbol }} (Pip ${{ p.pipValuePerLot }}/lot)
            </option>
          </select>
          <span class="px-2.5 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.07] text-[10.5px] font-mono text-zinc-300">
            1 Lot = 100,000 uds · 1 Pip = {{ activePair.pipSize }}
          </span>
        </div>

        <div class="flex items-center gap-1 p-1 rounded-xl bg-[#07080A] border border-white/[0.08] self-start sm:self-auto">
          <button
            @click="direction = 'long'"
            :class="['px-4 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all', direction === 'long' ? 'bg-emerald-600 text-white' : 'text-zinc-400 hover:text-white']"
          >
            Long
          </button>
          <button
            @click="direction = 'short'"
            :class="['px-4 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all', direction === 'short' ? 'bg-rose-600 text-white' : 'text-zinc-400 hover:text-white']"
          >
            Short
          </button>
        </div>
      </div>

      <!-- Main 2-Column Grid -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <!-- LEFT: Inputs -->
        <div class="lg:col-span-5 card p-4 rounded-2xl space-y-3.5">
          <div class="grid grid-cols-2 gap-3">
            <div class="space-y-1">
              <label for="fx-bal" class="field-label">Account Equity (USD)</label>
              <input id="fx-bal" v-model.number="accountBalance" type="number" min="1" step="any" class="field-input font-mono" />
            </div>
            <div class="space-y-1">
              <label for="fx-risk" class="field-label">Max Risk (%)</label>
              <input id="fx-risk" v-model.number="riskPercent" type="number" min="0.1" max="100" step="0.1" class="field-input font-mono" />
              <div class="flex gap-1 pt-0.5">
                <button v-for="r in [0.5, 1, 2, 3]" :key="r" @click="riskPercent = r"
                  :class="['chip-btn', riskPercent === r ? 'chip-active' : '']">{{ r }}%</button>
              </div>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3 pt-2 border-t border-white/[0.06]">
            <div class="space-y-1">
              <label for="fx-sl" class="field-label text-rose-400">Stop Loss (Pips)</label>
              <input id="fx-sl" v-model.number="slPips" type="number" min="1" step="0.5" class="field-input font-mono border-rose-500/25 focus:border-rose-500" />
            </div>
            <div class="space-y-1">
              <label for="fx-tp" class="field-label text-emerald-400">Take Profit (Pips)</label>
              <input id="fx-tp" v-model.number="tpPips" type="number" min="1" step="0.5" class="field-input font-mono border-emerald-500/25 focus:border-emerald-500" />
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3 pt-2 border-t border-white/[0.06]">
            <div class="space-y-1">
              <label for="fx-comm" class="field-label">Commission / Lot (USD)</label>
              <input id="fx-comm" v-model.number="commissionPerLot" type="number" min="0" step="0.5" class="field-input font-mono" />
            </div>
            <div class="space-y-1">
              <label for="fx-lev" class="field-label">Apalancamiento</label>
              <select id="fx-lev" v-model.number="leverage" class="field-input font-mono">
                <option :value="30">1:30</option>
                <option :value="50">1:50</option>
                <option :value="100">1:100</option>
                <option :value="200">1:200</option>
                <option :value="500">1:500</option>
              </select>
            </div>
          </div>
        </div>

        <!-- RIGHT: Quant Outputs -->
        <div class="lg:col-span-7 space-y-3">
          <div v-if="marginWarning" class="px-3.5 py-2.5 rounded-xl bg-amber-950/50 border border-amber-500/40 text-amber-200 text-xs font-semibold">
            {{ marginWarning }}
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div class="kpi-card border-blue-500/30">
              <span class="kpi-label">Lotaje Exacto (Neto)</span>
              <span class="kpi-value text-white font-mono">{{ exactLots.toFixed(2) }} <span class="text-xs text-zinc-400">Lotes</span></span>
              <span class="text-[10px] font-mono text-blue-300">{{ Math.round(exactLots * 100_000).toLocaleString('en-US') }} unidades</span>
            </div>

            <div class="kpi-card border-cyan-500/25">
              <span class="kpi-label">Valor por Pip</span>
              <span class="kpi-value text-cyan-300 font-mono">${{ pipValueUsd.toFixed(2) }}</span>
              <span class="text-[10px] font-mono text-zinc-400">Por cada {{ activePair.pipSize }} mov.</span>
            </div>

            <div class="kpi-card col-span-2 sm:col-span-1">
              <span class="kpi-label">Margen Estimado</span>
              <span class="kpi-value text-white font-mono">${{ estimatedMarginUsd.toFixed(2) }}</span>
              <span class="text-[10px] font-mono text-zinc-400">Apalancamiento 1:{{ leverage }}</span>
            </div>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div class="kpi-card">
              <span class="kpi-label">Riesgo Real (SL)</span>
              <span class="text-base font-bold font-mono text-rose-400">-${{ totalRiskUsd.toFixed(2) }}</span>
              <span class="text-[10px] font-mono text-zinc-400">{{ riskPercent.toFixed(2) }}% cuenta</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Net Profit (TP)</span>
              <span class="text-base font-bold font-mono text-emerald-400">+${{ netProfitUsd.toFixed(2) }}</span>
              <span class="text-[10px] font-mono text-zinc-400">{{ tpPips }} pips</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Ratio R:R Neto</span>
              <span class="text-base font-bold font-mono text-blue-300">1 : {{ netRR.toFixed(2) }}</span>
              <span class="text-[10px] font-mono text-zinc-400">Winrate BE: {{ breakEvenWinrate.toFixed(1) }}%</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Total Commission</span>
              <span class="text-base font-bold font-mono text-amber-300">${{ totalCommissionUsd.toFixed(2) }}</span>
              <span class="text-[10px] font-mono text-zinc-400">${{ commissionPerLot }}/lot</span>
            </div>
          </div>

          <div v-if="wasmParityLots !== null" class="flex items-center justify-between px-3 py-1.5 rounded-lg bg-emerald-500/5 border border-emerald-500/20 text-[10.5px] font-mono text-zinc-400">
            <span>Rust WASM Forex Parity</span>
            <span class="text-emerald-400 font-bold">{{ wasmParityLots.toFixed(2) }} std lots</span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useTraderStore } from '../stores/trader.js'
import { rustApi } from '../core/rust/targetsfiBridge.js'

const traderStore = useTraderStore()

const pairs = [
  { symbol: 'EUR/USD', pipSize: '0.0001', pipValuePerLot: 10 },
  { symbol: 'GBP/USD', pipSize: '0.0001', pipValuePerLot: 10 },
  { symbol: 'XAU/USD', pipSize: '0.10',   pipValuePerLot: 10 },
  { symbol: 'USD/JPY', pipSize: '0.01',   pipValuePerLot: 6.7 },
  { symbol: 'AUD/USD', pipSize: '0.0001', pipValuePerLot: 10 },
  { symbol: 'USD/CAD', pipSize: '0.0001', pipValuePerLot: 7.3 },
  { symbol: 'USD/CHF', pipSize: '0.0001', pipValuePerLot: 11.2 },
]

const selectedPair = ref('EUR/USD')
const direction = ref('long')
const accountBalance = ref(traderStore.balance || 10000)
const riskPercent = ref(traderStore.riskPercent || 1)
const slPips = ref(20)
const tpPips = ref(60)
const commissionPerLot = ref(7)
const leverage = ref(100)

watch(accountBalance, (v) => { if (v > 0) traderStore.balance = v })
watch(riskPercent, (v) => { if (v > 0) traderStore.riskPercent = v })

const activePair = computed(() => pairs.find((p) => p.symbol === selectedPair.value) || pairs[0])
const riskBudgetUsd = computed(() => (Math.max(0, Number(accountBalance.value) || 0) * Math.max(0, Number(riskPercent.value) || 0)) / 100)

// Exact lot size net of round-trip broker commission per lot
const exactLots = computed(() => {
  const sl = Math.max(0, Number(slPips.value) || 0)
  const comm = Math.max(0, Number(commissionPerLot.value) || 0)
  const costPerLot = sl * activePair.value.pipValuePerLot + comm
  if (costPerLot <= 0 || riskBudgetUsd.value <= 0) return 0
  return Math.max(0, riskBudgetUsd.value / costPerLot)
})

const pipValueUsd = computed(() => exactLots.value * activePair.value.pipValuePerLot)
const totalCommissionUsd = computed(() => exactLots.value * Math.max(0, Number(commissionPerLot.value) || 0))
const totalRiskUsd = computed(() => slPips.value * pipValueUsd.value + totalCommissionUsd.value)
const netProfitUsd = computed(() => Math.max(0, tpPips.value * pipValueUsd.value - totalCommissionUsd.value))
const netRR = computed(() => (totalRiskUsd.value > 0 ? netProfitUsd.value / totalRiskUsd.value : 0))
const breakEvenWinrate = computed(() => (netRR.value > 0 ? (1 / (1 + netRR.value)) * 100 : 0))
const estimatedMarginUsd = computed(() => (exactLots.value * 100_000) / Math.max(1, leverage.value))

const marginWarning = computed(() => {
  if (estimatedMarginUsd.value > (Number(accountBalance.value) || 0)) {
    return `Estimated margin ($${estimatedMarginUsd.value.toFixed(0)}) exceeds account equity. Reduce risk or adjust leverage.`
  }
  return ''
})

const wasmParityLots = ref(null)
watch(
  [accountBalance, riskPercent, slPips, activePair],
  async () => {
    try {
      const res = await rustApi.calcForexLotaje({
        account_usd: Number(accountBalance.value) || 0,
        risk_pct: Number(riskPercent.value) || 0,
        stop_pips: Number(slPips.value) || 0,
        pip_value_per_std_lot: activePair.value.pipValuePerLot,
      })
      wasmParityLots.value = Number.isFinite(res?.standard_lots) ? res.standard_lots : null
    } catch {
      wasmParityLots.value = null
    }
  },
  { immediate: true },
)
</script>

<style scoped>
.card { background: #0E1116; border: 1px solid rgba(255,255,255,0.07); }
.kpi-card { background: #0E1116; border: 1px solid rgba(255,255,255,0.07); border-radius: 1rem; padding: 0.9rem; display: flex; flex-direction: column; gap: 0.2rem; }
.kpi-label { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.07em; color: #94a3b8; }
.kpi-value { font-size: 1.25rem; font-weight: 800; line-height: 1.2; }
.field-label { display: block; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #94a3b8; }
.field-input { width: 100%; height: 44px; padding: 0 0.75rem; font-size: 0.82rem; font-weight: 600; border-radius: 0.65rem; background: #07080A; border: 1px solid rgba(255,255,255,0.09); color: #fff; outline: none; }
.field-input:focus { border-color: #2563eb; }
.chip-btn { padding: 0.15rem 0.45rem; border-radius: 0.4rem; font-size: 9.5px; font-weight: 700; background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08); color: #94a3b8; }
.chip-active { background: rgba(37,99,235,0.22); border-color: rgba(59,130,246,0.5); color: #93c5fd; }
input::-webkit-outer-spin-button, input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
</style>
