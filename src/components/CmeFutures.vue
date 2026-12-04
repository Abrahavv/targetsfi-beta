<template>
  <section id="cme-futures" class="p-3 sm:p-4 lg:p-6">

    <div class="container mx-auto max-w-6xl space-y-4">
      <!-- Top Bar: Contract + Direction -->
      <div class="card p-3.5 sm:p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="flex items-center gap-2.5 flex-wrap">
          <select
            v-model="selectedSymbol"
            class="px-3 py-2 min-h-[44px] text-xs font-bold rounded-xl bg-[#07080A] border border-white/[0.1] text-white focus:border-blue-500 cursor-pointer"
          >
            <option v-for="c in contracts" :key="c.symbol" :value="c.symbol" class="bg-[#0E1116]">
              {{ c.symbol }} · {{ c.name }}
            </option>
          </select>
          <span class="px-2.5 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.07] text-[10.5px] font-mono text-zinc-300">
            Tick: {{ activeContract.tickSize }} (${{ activeContract.tickValue }}) · Punto: ${{ activeContract.pointValue }}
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
              <label for="cme-bal" class="field-label">Account Equity (USD)</label>
              <input id="cme-bal" v-model.number="accountBalance" type="number" min="1" step="any" class="field-input font-mono" />
            </div>
            <div class="space-y-1">
              <label for="cme-risk" class="field-label">Max Risk (%)</label>
              <input id="cme-risk" v-model.number="riskPercent" type="number" min="0.1" max="100" step="0.1" class="field-input font-mono" />
              <div class="flex gap-1 pt-0.5">
                <button v-for="r in [0.5, 1, 2, 3]" :key="r" @click="riskPercent = r"
                  :class="['chip-btn', riskPercent === r ? 'chip-active' : '']">{{ r }}%</button>
              </div>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3 pt-2 border-t border-white/[0.06]">
            <div class="space-y-1">
              <label for="cme-sl" class="field-label text-rose-400">Stop Loss (Puntos)</label>
              <input id="cme-sl" v-model.number="slPoints" type="number" min="0.25" step="0.25" class="field-input font-mono border-rose-500/25 focus:border-rose-500" />
            </div>
            <div class="space-y-1">
              <label for="cme-tp" class="field-label text-emerald-400">Take Profit (Puntos)</label>
              <input id="cme-tp" v-model.number="tpPoints" type="number" min="0.25" step="0.25" class="field-input font-mono border-emerald-500/25 focus:border-emerald-500" />
            </div>
          </div>

          <div class="space-y-1 pt-2 border-t border-white/[0.06]">
            <label for="cme-fee" class="field-label">Round-Trip Fee / Contract (USD)</label>
            <input id="cme-fee" v-model.number="feePerContract" type="number" min="0" step="0.1" class="field-input font-mono" />
          </div>
        </div>

        <!-- RIGHT: Outputs -->
        <div class="lg:col-span-7 space-y-3">
          <div v-if="exactContracts === 0" class="px-3.5 py-2.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-rose-200 text-xs font-semibold">
            Tu presupuesto de riesgo (${{ riskBudgetUsd.toFixed(2) }}) no cubre 1 contrato de {{ activeContract.symbol }} con SL de {{ slPoints }} pts (${{ riskPerContractUsd.toFixed(2) }}). Usa un contrato Micro (MNQ / MES / MGC).
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div class="kpi-card border-blue-500/30">
              <span class="kpi-label">Contratos Exactos</span>
              <span class="kpi-value text-white font-mono">{{ exactContracts }} <span class="text-xs text-zinc-400">{{ activeContract.symbol }}</span></span>
              <span class="text-[10px] font-mono text-blue-300">Riesgo/ct: ${{ riskPerContractUsd.toFixed(2) }}</span>
            </div>

            <div class="kpi-card border-cyan-500/25">
              <span class="kpi-label">Valor por Punto</span>
              <span class="kpi-value text-cyan-300 font-mono">${{ (exactContracts * activeContract.pointValue).toFixed(2) }}</span>
              <span class="text-[10px] font-mono text-zinc-400">${{ activeContract.pointValue }}/pt por contrato</span>
            </div>

            <div class="kpi-card col-span-2 sm:col-span-1">
              <span class="kpi-label">Est. Intraday Margin</span>
              <span class="kpi-value text-white font-mono">${{ (exactContracts * activeContract.intradayMargin).toLocaleString('en-US') }}</span>
              <span class="text-[10px] font-mono text-zinc-400">${{ activeContract.intradayMargin }}/ct</span>
            </div>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div class="kpi-card">
              <span class="kpi-label">Riesgo Real (SL)</span>
              <span class="text-base font-bold font-mono text-rose-400">-${{ totalRiskUsd.toFixed(2) }}</span>
              <span class="text-[10px] font-mono text-zinc-400">{{ realRiskPct.toFixed(2) }}% cuenta</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Net Profit (TP)</span>
              <span class="text-base font-bold font-mono text-emerald-400">+${{ netProfitUsd.toFixed(2) }}</span>
              <span class="text-[10px] font-mono text-zinc-400">{{ tpPoints }} pts</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Ratio R:R Neto</span>
              <span class="text-base font-bold font-mono text-blue-300">1 : {{ netRR.toFixed(2) }}</span>
              <span class="text-[10px] font-mono text-zinc-400">Winrate BE: {{ breakEvenWinrate.toFixed(1) }}%</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Commissions</span>
              <span class="text-base font-bold font-mono text-amber-300">${{ totalFeesUsd.toFixed(2) }}</span>
              <span class="text-[10px] font-mono text-zinc-400">${{ feePerContract }}/ct</span>
            </div>
          </div>

          <div v-if="wasmParityContracts !== null" class="flex items-center justify-between px-3 py-1.5 rounded-lg bg-emerald-500/5 border border-emerald-500/20 text-[10.5px] font-mono text-zinc-400">
            <span>Rust WASM CME Parity</span>
            <span class="text-emerald-400 font-bold">{{ wasmParityContracts }} contracts</span>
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

const contracts = [
  { symbol: 'MNQ', name: 'Micro E-mini Nasdaq 100', tickSize: 0.25, tickValue: 0.5,  pointValue: 2,   intradayMargin: 100 },
  { symbol: 'MES', name: 'Micro E-mini S&P 500',    tickSize: 0.25, tickValue: 1.25, pointValue: 5,   intradayMargin: 50  },
  { symbol: 'MGC', name: 'Micro Gold Futures',      tickSize: 0.10, tickValue: 1.0,  pointValue: 10,  intradayMargin: 150 },
  { symbol: 'NQ',  name: 'E-mini Nasdaq 100',       tickSize: 0.25, tickValue: 5.0,  pointValue: 20,  intradayMargin: 1000 },
  { symbol: 'ES',  name: 'E-mini S&P 500',          tickSize: 0.25, tickValue: 12.5, pointValue: 50,  intradayMargin: 500  },
  { symbol: 'GC',  name: 'Gold Futures',            tickSize: 0.10, tickValue: 10.0, pointValue: 100, intradayMargin: 1500 },
  { symbol: 'CL',  name: 'Crude Oil WTI',           tickSize: 0.01, tickValue: 10.0, pointValue: 1000, intradayMargin: 1000 },
]

const selectedSymbol = ref('MNQ')
const direction = ref('long')
const accountBalance = ref(traderStore.balance || 10000)
const riskPercent = ref(traderStore.riskPercent || 1)
const slPoints = ref(25)
const tpPoints = ref(75)
const feePerContract = ref(1.2)

watch(accountBalance, (v) => { if (v > 0) traderStore.balance = v })
watch(riskPercent, (v) => { if (v > 0) traderStore.riskPercent = v })

const activeContract = computed(() => contracts.find((c) => c.symbol === selectedSymbol.value) || contracts[0])
const riskBudgetUsd = computed(() => (Math.max(0, Number(accountBalance.value) || 0) * Math.max(0, Number(riskPercent.value) || 0)) / 100)
const riskPerContractUsd = computed(() => Math.max(0, Number(slPoints.value) || 0) * activeContract.value.pointValue + Math.max(0, Number(feePerContract.value) || 0))
const exactContracts = computed(() => (riskPerContractUsd.value > 0 ? Math.floor(riskBudgetUsd.value / riskPerContractUsd.value) : 0))

const totalFeesUsd = computed(() => exactContracts.value * Math.max(0, Number(feePerContract.value) || 0))
const totalRiskUsd = computed(() => exactContracts.value * riskPerContractUsd.value)
const realRiskPct = computed(() => (accountBalance.value > 0 ? (totalRiskUsd.value / accountBalance.value) * 100 : 0))
const netProfitUsd = computed(() => Math.max(0, exactContracts.value * Math.max(0, Number(tpPoints.value) || 0) * activeContract.value.pointValue - totalFeesUsd.value))
const netRR = computed(() => (totalRiskUsd.value > 0 ? netProfitUsd.value / totalRiskUsd.value : 0))
const breakEvenWinrate = computed(() => (netRR.value > 0 ? (1 / (1 + netRR.value)) * 100 : 0))

const wasmParityContracts = ref(null)
watch(
  [accountBalance, riskPercent, slPoints, activeContract],
  async () => {
    try {
      const stopTicks = (Number(slPoints.value) || 0) / Math.max(1e-6, activeContract.value.tickSize)
      const res = await rustApi.calcCmeFutures({
        account_usd: Number(accountBalance.value) || 0,
        risk_pct: Number(riskPercent.value) || 0,
        stop_ticks: stopTicks,
        tick_value_usd: activeContract.value.tickValue,
        margin_per_contract_usd: activeContract.value.intradayMargin,
      })
      wasmParityContracts.value = Number.isFinite(res?.contracts) ? res.contracts : null
    } catch {
      wasmParityContracts.value = null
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
