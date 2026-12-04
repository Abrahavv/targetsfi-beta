<template>
  <section id="ev-section" class="p-4 lg:p-6 space-y-8">

    <!-- ── 1. CALCULADORA DE VALOR ESPERADO ── -->
    <div>
      <h2 class="text-xl lg:text-2xl font-bold mb-4 text-white text-left">{{ t('ev.title') }}</h2>
      <div class="container mx-auto max-w-5xl">
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <!-- Input Panel (Left) -->
          <div class="lg:col-span-5">
            <div class="card p-6 border border-white/5 bg-dark-card shadow-2xl backdrop-blur-md rounded-2xl">
              <form id="ev-form" class="space-y-6 text-left" @submit.prevent="calculateEV">
                <div class="space-y-2">
                  <label for="capital-ev" class="block text-[10px] font-bold uppercase tracking-wider text-muted">{{ t('common.balance') }}</label>
                  <div class="flex items-center w-full border border-white/10 rounded-xl bg-dark-bg px-3 py-2.5 focus-within:border-blue-500 transition-all">
                    <span class="text-white font-bold text-sm mr-2">$</span>
                    <input type="number" id="capital-ev" required v-model.number="capital" class="w-full bg-transparent text-sm text-white focus:outline-none font-medium p-0 border-none outline-none">
                  </div>
                </div>
                
                <div class="grid grid-cols-2 gap-5">
                  <div class="space-y-2">
                    <label for="risk-percent-ev" class="block text-[10px] font-bold uppercase tracking-wider text-muted">{{ t('fx.riskPercent') }}</label>
                    <div class="relative">
                      <input type="number" id="risk-percent-ev" step="0.1" required v-model.number="riskPercent" class="w-full px-4 py-3 text-sm border border-white/10 rounded-xl bg-dark-bg text-white focus:border-blue-500 transition-all outline-none">
                      <span class="absolute right-4 top-1/2 -translate-y-1/2 text-muted/50 text-xs">%</span>
                    </div>
                  </div>
                  <div class="space-y-2">
                    <label for="win-rate" class="block text-[10px] font-bold uppercase tracking-wider text-muted">{{ t('ev.winRate') }}</label>
                    <div class="relative">
                    <input type="number" id="win-rate" step="0.1" required v-model.number="winRate" class="w-full px-4 py-3 text-sm border border-white/10 rounded-xl bg-dark-bg text-white focus:border-brand-success/50 transition-all outline-none">
                      <span class="absolute right-4 top-1/2 -translate-y-1/2 text-muted/50 text-xs">%</span>
                    </div>
                  </div>
                </div>

                <div class="space-y-2">
                  <label for="risk-reward-ratio" class="block text-[10px] font-bold uppercase tracking-wider text-muted">{{ t('ev.rrRatioLabel') }}</label>
                  <div class="flex items-center w-full border border-white/10 rounded-xl bg-dark-bg px-4 py-3 focus-within:border-blue-500 transition-all">
                    <span class="text-muted/50 text-xs font-bold mr-2">1:</span>
                    <input type="number" id="risk-reward-ratio" step="0.1" required v-model.number="riskRewardRatio" class="w-full bg-transparent text-sm text-white focus:outline-none font-medium p-0 border-none outline-none">
                  </div>
                </div>

                <button type="submit" class="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-4 rounded-xl transition-all shadow-lg active:scale-[0.98] text-xs mt-2 uppercase tracking-widest">
                  {{ t('ev.calculate') }}
                </button>
              </form>
            </div>
          </div>

          <!-- Results Panel (Right) -->
          <div class="lg:col-span-7 space-y-6">
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div class="card p-6 border border-white/5 bg-dark-card shadow-xl flex flex-col items-center justify-center text-center relative overflow-hidden transition-transform hover:scale-[1.02]">
                  <div class="absolute top-0 left-0 w-full h-1" :class="parseFloat(evDollar) >= 0 ? 'bg-brand-success/50' : 'bg-brand-danger/50'"></div>
                  <span class="text-[9px] text-muted uppercase tracking-widest mb-2 font-bold">{{ t('ev.expectedValue') }} (USD)</span>
                  <span class="text-3xl font-bold" :class="parseFloat(evDollar) >= 0 ? 'text-brand-success' : 'text-brand-danger'">$ {{ evDollar }}</span>
                  <p class="text-[10px] text-muted mt-2">{{ t('ev.avgPerTrade') }}</p>
              </div>

              <div class="card p-6 border border-white/5 bg-dark-card shadow-xl flex flex-col items-center justify-center text-center relative overflow-hidden transition-transform hover:scale-[1.02]">
                  <div class="absolute top-0 left-0 w-full h-1" :class="parseFloat(evPercent) >= 0 ? 'bg-brand-success/50' : 'bg-brand-danger/50'"></div>
                  <span class="text-[9px] text-muted uppercase tracking-widest mb-2 font-bold">{{ t('ev.expectedYield') }} (%)</span>
                  <span class="text-3xl font-bold" :class="parseFloat(evPercent) >= 0 ? 'text-brand-success' : 'text-brand-danger'">{{ evPercent }}%</span>
                  <p class="text-[10px] text-muted mt-2">{{ t('ev.onTotalCapital') }}</p>
              </div>
            </div>

            <!-- Profitability Table -->
            <div class="card p-6 border border-white/5 bg-dark-card shadow-xl rounded-2xl mt-8">
              <h3 class="text-xs font-bold text-muted uppercase tracking-widest mb-4 text-center">{{ t('ev.profitabilityTable') }}</h3>
              <div class="overflow-hidden rounded-xl border border-dark-border">
                <div class="overflow-x-auto">
                  <table class="w-full text-center border-collapse">
                    <thead>
                      <tr class="text-[10px] text-white bg-dark-border">
                        <th class="py-1.5 px-2 font-bold border border-dark-border">{{ t('ev.rrRatioCol') }}</th>
                        <th class="py-1.5 px-2 font-bold border border-dark-border">20%</th>
                        <th class="py-1.5 px-2 font-bold border border-dark-border">30%</th>
                        <th class="py-1.5 px-2 font-bold border border-dark-border">40%</th>
                        <th class="py-1.5 px-2 font-bold border border-dark-border">50%</th>
                        <th class="py-1.5 px-2 font-bold border border-dark-border">60%</th>
                        <th class="py-1.5 px-2 font-bold border border-dark-border">70%</th>
                        <th class="py-1.5 px-2 font-bold border border-dark-border">80%</th>
                        <th class="py-1.5 px-2 font-bold border border-dark-border">90%</th>
                      </tr>
                    </thead>
                    <tbody class="text-[10px] font-bold text-white">
                      <tr v-for="row in tableData" :key="row.rr" class="bg-dark-card">
                        <td class="py-2 px-2 border border-dark-border text-center">{{ row.rr }}</td>
                        <td v-for="(status, idx) in row.statuses" :key="idx" class="py-2 px-1 border border-dark-border" :class="getStatusClass(status)" :style="getStatusStyle(status)">
                          <div class="w-full h-full flex items-center justify-center">{{ t('ev.' + getTranslationKey(status)) }}</div>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ── 2. PROBABILIDAD DE RACHAS DE PÉRDIDAS ── -->
    <div class="container mx-auto max-w-5xl pt-4 border-t border-white/5">
      <div class="card p-6 border border-white/5 bg-dark-card shadow-xl rounded-2xl overflow-hidden relative">
        <!-- Decoration -->
        <div class="absolute top-0 right-0 w-32 h-32 bg-blue-500/5 blur-3xl rounded-full -mr-16 -mt-16"></div>
        
        <div class="text-center mb-4 relative z-10">
          <h3 class="text-sm lg:text-base font-bold text-white uppercase tracking-widest mb-2 flex items-center justify-center">
            <span>{{ t('streak.title') }}</span>
          </h3>
          <p class="text-[10px] text-muted uppercase tracking-[0.2em] font-medium">
            {{ t('streak.reading') }}
          </p>
        </div>

        <!-- Table Container -->
        <div class="overflow-x-auto rounded-xl border border-white/10 bg-black/20 backdrop-blur-sm">
          <table class="w-full text-[10px] font-mono border-collapse min-w-[800px]">
            <thead>
              <tr class="bg-white/5 text-white shadow-sm">
                <th class="p-3 border border-white/5 text-left sticky left-0 bg-[#121212] z-20">Win Rate</th>
                <th v-for="x in 10" :key="x" class="p-3 border border-white/5 text-center">Losses ({{ x }})</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, wr) in streakData" :key="wr" class="group transition-colors hover:bg-white/5">
                <td class="p-3 font-bold text-white bg-[#121212] border border-white/5 text-left sticky left-0 z-10 group-hover:bg-white/10 transition-colors">
                  {{ wr }}
                </td>
                <td 
                  v-for="(prob, idx) in row" 
                  :key="idx" 
                  class="p-3 border border-white/5 text-center font-bold transition-all duration-300"
                  :style="getStreakCellStyle(prob)"
                >
                  {{ prob }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Insights & Conclusion Grid -->
        <div class="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div class="lg:col-span-7 space-y-6">
            <div class="flex items-center gap-3">
              <div class="w-1.5 h-6 bg-brand-success rounded-full"></div>
              <h4 class="text-xs font-bold text-brand-success uppercase tracking-widest">
                {{ t('streak.insightsTitle') }}
              </h4>
            </div>
            
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div v-for="i in 5" :key="i" class="p-4 rounded-xl bg-white/5 border border-white/5 hover:border-white/10 transition-all">
                <p class="text-[11px] text-white/80 leading-relaxed">
                  {{ t('streak.insight' + i) }}
                </p>
              </div>
            </div>
          </div>
          
          <div class="lg:col-span-5">
            <div class="h-full bg-gradient-to-br from-blue-600/10 to-transparent p-6 rounded-2xl border border-blue-500/20 flex flex-col justify-center relative overflow-hidden">
              <div class="absolute -bottom-8 -right-8 w-24 h-24 bg-blue-500/10 blur-2xl rounded-full"></div>
              <h4 class="text-xs font-bold text-blue-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                {{ t('streak.conclusionTitle') }}
              </h4>
              <p class="text-[12px] text-white/90 leading-relaxed font-medium">
                "{{ t('streak.conclusionText') }}"
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { ref, watch, onMounted } from 'vue';
import { useI18n } from '../i18n.js';
import { useTraderStore } from '../stores/trader.js';
import { rustApi } from '../core/rust/targetsfiBridge.js';

const { t } = useI18n();
const traderStore = useTraderStore();

const capital = ref(traderStore.balance);
const riskPercent = ref(traderStore.riskPercent);
const riskRewardRatio = ref(1.5);
const winRate = ref(55);

// Sync back
watch(capital,     v => { traderStore.balance     = v; calculateEV(); })
watch(riskPercent, v => { traderStore.riskPercent = v; calculateEV(); })
watch([riskRewardRatio, winRate], () => calculateEV())

onMounted(() => {
  calculateEV()
})

const evDollar = ref('40.00');
const wasmKellyPct = ref(null);
const evPercent = ref('0.40');

const tableData = [
  { rr: '1:1', statuses: ['No rentable', 'No rentable', 'No rentable', 'Break Even', 'Rentable', 'Rentable', 'Rentable', 'Rentable'] },
  { rr: '1:2', statuses: ['No rentable', 'No rentable', 'Rentable', 'Rentable', 'Rentable', 'Rentable', 'Rentable', 'Rentable'] },
  { rr: '1:3', statuses: ['No rentable', 'Rentable', 'Rentable', 'Rentable', 'Rentable', 'Rentable', 'Rentable', 'Rentable'] },
  { rr: '1:4', statuses: ['Break Even', 'Rentable', 'Rentable', 'Rentable', 'Rentable', 'Rentable', 'Rentable', 'Rentable'] },
  { rr: '1:5', statuses: ['Rentable', 'Rentable', 'Rentable', 'Rentable', 'Rentable', 'Rentable', 'Rentable', 'Rentable'] }
];

function getStatusClass(status) {
  return '';
}

function getTranslationKey(status) {
  if (status === 'Rentable') return 'profitable';
  if (status === 'No rentable') return 'notProfitable';
  return 'breakEven';
}

function getStatusStyle(status) {
  if (status === 'Rentable')    return { backgroundColor: '#00EB9D', color: '#111' };
  if (status === 'Break Even' || status === 'Breakeven') return { backgroundColor: '#FACC00', color: '#111' };
  return { backgroundColor: '#EB3434', color: '#fff' };
}

function calculateEV() {
  const c = parseFloat(capital.value);
  const rPerc = parseFloat(riskPercent.value);
  const rr = parseFloat(riskRewardRatio.value);
  const wr = parseFloat(winRate.value);

  if (isNaN(c) || c <= 0 || isNaN(rPerc) || isNaN(rr) || isNaN(wr) || wr < 0 || wr > 100) {
    evDollar.value = '0.00';
    evPercent.value = '0.00';
    return;
  }

  const riskAmount = c * (rPerc / 100);
  const rewardAmount = riskAmount * rr;
  const winProbability = wr / 100;
  const lossProbability = 1 - winProbability;
  
  const expectedGain = winProbability * rewardAmount;
  const expectedLoss = lossProbability * riskAmount;
  const expectedValue = expectedGain - expectedLoss;
  const expectedValuePercent = (expectedValue / c) * 100;

  evDollar.value = expectedValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  evPercent.value = expectedValuePercent.toFixed(2);

  rustApi.calcEvKelly({
    win_rate_pct: wr,
    avg_win_r: rr,
    avg_loss_r: 1,
    trades_count: 100,
  }).then((res) => {
    wasmKellyPct.value = Number.isFinite(res?.kelly_fraction_pct) ? res.kelly_fraction_pct : null;
  }).catch(() => {
    wasmKellyPct.value = null;
  });
}

/* ─────────── STREAK PROBABILITY DATA ─────────── */
const streakData = {
  '5%':  ['NA','NA','NA','NA','NA','NA','NA','NA','NA','NA'],
  '10%': ['NA','NA','NA','NA','NA','NA','NA','NA','NA','NA'],
  '15%': ['100.00%','100.00%','100.00%','100.00%','99.98%','99.87%','99.62%','98.96%','97.67%','95.11%'],
  '20%': ['100.00%','100.00%','100.00%','100.00%','99.97%','99.77%','99.04%','97.21%','93.77%','87.56%'],
  '25%': ['100.00%','100.00%','100.00%','100.00%','99.91%','99.30%','97.13%','92.36%','84.66%','74.67%'],
  '30%': ['100.00%','100.00%','100.00%','99.99%','99.68%','97.73%','92.14%','82.19%','69.22%','55.44%'],
  '35%': ['100.00%','100.00%','100.00%','99.94%','98.83%','93.57%','82.09%','66.33%','49.99%','35.47%'],
  '40%': ['100.00%','100.00%','100.00%','99.73%','96.31%','84.91%','66.73%','47.57%','31.66%','19.89%'],
  '45%': ['100.00%','100.00%','99.99%','98.93%','90.34%','70.99%','48.51%','30.12%','17.65%','9.52%'],
  '50%': ['100.00%','100.00%','99.94%','96.43%','79.36%','53.46%','31.25%','16.85%','8.70%','4.39%'],
  '55%': ['100.00%','100.00%','99.67%','90.38%','63.52%','35.77%','17.79%','8.33%','3.79%','1.71%'],
  '60%': ['100.00%','100.00%','98.31%','79.00%','45.25%','21.07%','8.91%','3.62%','1.45%','0.53%'],
  '65%': ['100.00%','100.00%','94.81%','62.29%','28.28%','10.82%','3.88%','1.36%','0.47%','0.15%'],
  '70%': ['100.00%','100.00%','85.83%','40.90%','15.19%','3.76%','1.44%','0.43%','0.13%','0.04%'],
  '75%': ['100.00%','99.51%','69.45%','24.97%','6.82%','1.73%','0.43%','0.11%','0.03%','0.01%'],
  '80%': ['100.00%','96.86%','47.22%','11.74%','2.44%','0.49%','0.10%','0.02%','0.00%','0.00%'],
  '85%': ['100.00%','86.38%','24.70%','4.10%','0.62%','0.09%','0.01%','0.00%','0.00%','0.00%'],
  '90%': ['100.00%','59.85%','8.42%','0.87%','0.09%','0.01%','0.00%','0.00%','0.00%','0.00%'],
  '95%': ['100.00%','21.07%','1.16%','0.06%','0.00%','0.00%','0.00%','0.00%','0.00%','0.00%']
};

function getStreakCellStyle(prob) {
  if (prob === 'NA') return { color: '#555566', backgroundColor: 'transparent' };
  
  const val = parseFloat(prob.replace('%', ''));
  if (isNaN(val)) return {};

  let r, g, b;
  const t = val / 100;
  
  if (t < 0.5) {
    const f = t * 2;
    r = 0 + (250 - 0) * f;
    g = 235 + (204 - 235) * f;
    b = 157 + (0 - 157) * f;
  } else {
    const f = (t - 0.5) * 2;
    r = 250 + (235 - 250) * f;
    g = 204 + (52 - 204) * f;
    b = 0 + (52 - 0) * f;
  }

  return {
    backgroundColor: `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, 0.85)`,
    color: val > 65 ? '#fff' : '#000',
    boxShadow: val > 95 ? 'inset 0 0 10px rgba(0,0,0,0.2)' : 'none'
  };
}
</script>

<style scoped>
.card {
  background: rgba(30, 30, 30, 0.4);
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.05);
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.card:hover { 
  border-color: rgba(59, 130, 246, 0.3); 
}

input::-webkit-outer-spin-button,
input::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

input[type=number] {
  -moz-appearance: textfield;
  appearance: textfield;
}

#capital-ev {
  padding-left: 0 !important;
}

.overflow-x-auto {
  scrollbar-width: thin;
  scrollbar-color: rgba(255,255,255,0.1) transparent;
}

.overflow-x-auto::-webkit-scrollbar {
  height: 6px;
}

.overflow-x-auto::-webkit-scrollbar-track {
  background: transparent;
}

.overflow-x-auto::-webkit-scrollbar-thumb {
  background-color: rgba(255,255,255,0.1);
  border-radius: 20px;
}
</style>
