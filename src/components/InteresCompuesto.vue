<template>
  <section id="interes-compuesto" class="p-4 lg:p-6">

    <h2 class="text-xl lg:text-2xl font-bold mb-4 text-left text-white">{{ t('ic.title') }}</h2>
    <div class="container mx-auto max-w-6xl">
      
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4">
        <!-- Panel de Control -->
        <div class="lg:col-span-1">
          <div class="card p-6 h-full border border-white/5 bg-dark-card shadow-xl backdrop-blur-sm">
            
            <form @submit.prevent="calcularInteresCompuesto" class="space-y-3 text-left">
              <div class="space-y-1.5">
                <label class="block text-[10px] font-bold uppercase tracking-wider text-muted ml-1">{{ t('ic.initialCapital') }}</label>
                <div class="flex items-center w-full border border-white/10 rounded-xl bg-[#121212] px-3 py-2.5 focus-within:border-blue-500 transition-all">
                  <span class="text-white font-bold text-sm mr-2">$</span>
                  <input type="number" v-model.number="capital" step="0.01" required
                    class="w-full bg-transparent text-sm text-white focus:outline-none font-medium p-0 border-none outline-none">
                </div>
              </div>
              
              <div class="space-y-1.5">
                <label class="block text-[10px] font-bold uppercase tracking-wider text-muted ml-1">{{ t('ic.interestRate') }}</label>
                <div class="flex items-center w-full border border-white/10 rounded-xl bg-[#121212] px-3 py-2.5 focus-within:border-blue-500 transition-all">
                  <input type="number" v-model.number="interes" step="0.01" required
                    class="w-full bg-transparent text-sm text-white focus:outline-none font-medium p-0 border-none outline-none">
                  <span class="text-white font-bold text-sm ml-2">%</span>
                </div>
              </div>
              
              <div class="space-y-1.5">
                <label class="block text-[10px] font-bold uppercase tracking-wider text-muted ml-1">{{ t('ic.period') }}</label>
                <input type="number" v-model.number="periodos" required
                  class="w-full px-3 py-2.5 text-sm border border-white/10 rounded-xl bg-[#121212] text-white focus:border-blue-500 transition-all outline-none">
              </div>
              <button type="submit" class="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3.5 rounded-xl transition-all shadow-lg shadow-blue-600/20 active:scale-[0.98] text-xs mt-1 uppercase tracking-widest">
                {{ t('common.calculate') }}
              </button>
            </form>
          </div>
        </div>

        <!-- Fórmula y Resumen -->
        <div class="lg:col-span-2">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4 h-full">
            <div class="card p-4 border border-white/5 bg-dark-card shadow-xl backdrop-blur-sm">
               <div class="card-header mb-4 text-left">
                <h3 class="text-lg font-bold text-white">{{ t('ic.formula') }}</h3>
                <p class="text-[11px] text-muted">A = P(1 + r)<sup>t</sup></p>
              </div>
              <div class="formula-explanation space-y-2">
                <div v-for="(item, index) in [
                  {l:'A', t:t('ic.montoFinal'), s:t('ic.capitalPlus'), c:'#00C0FF'},
                  {l:'P', t:t('ic.capitalInicial'), s:t('ic.montoInvertido'), c:'#f97316'},
                  {l:'r', t:t('ic.tasaInteres'), s:t('ic.tasaAnual'), c:'#00C0FF'},
                  {l:'t', t:t('ic.tiempo'), s:t('ic.numPeriodos'), c:'#EB3434'}
                ]" :key="index" class="flex items-center gap-4 text-left">
                  <div class="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" :style="{background: item.c}">
                    <span class="text-black font-bold text-sm">{{ item.l }}</span>
                  </div>
                  <div>
                    <div class="text-sm text-white font-medium">{{ item.t }}</div>
                    <div class="text-[10px] text-muted">{{ item.s }}</div>
                  </div>
                </div>
              </div>
            </div>

            <div class="flex flex-col gap-3">
              <div v-if="loading" class="flex-1 card p-5 border border-white/5 bg-dark-card shadow-xl flex items-center justify-center">
                 <div class="animate-spin rounded-full h-6 w-6 border-t-2 border-b-2 border-blue-500 mr-3"></div>
                 <span class="text-muted text-sm">{{ t('ic.calculating') }}</span>
              </div>

              <template v-if="mostrarResultados && !loading">
                <div class="grid grid-cols-2 gap-3 flex-1">
                  <!-- Capital Final -->
                  <div class="card py-4 px-2 border border-white/5 bg-dark-card shadow-xl flex flex-col items-center justify-center relative overflow-hidden">
                    <div class="absolute top-0 left-0 w-full h-0.5 bg-blue-500/30"></div>
                    <span class="text-[8px] sm:text-[9px] text-muted uppercase tracking-widest mb-1 text-center">{{ t('ic.finalCapital') }}</span>
                    <span class="text-base sm:text-xl font-bold text-c-green">{{ formatearNumeroGrande(resultadoFinal.capitalFinal, true) }}</span>
                  </div>
                  <!-- Ganancias -->
                  <div class="card py-4 px-2 border border-white/5 bg-dark-card shadow-xl flex flex-col items-center justify-center relative overflow-hidden">
                    <div class="absolute top-0 left-0 w-full h-0.5 bg-[#00EB9D]/30"></div>
                    <span class="text-[8px] sm:text-[9px] text-muted uppercase tracking-widest mb-1 text-center">{{ t('ic.totalEarnings') }}</span>
                    <span class="text-base sm:text-xl font-bold text-c-green">{{ formatearNumeroGrande(resultadoFinal.gananciaTotal, true) }}</span>
                  </div>
                  <!-- Retorno (ROI) -->
                  <div class="card py-4 px-2 border border-white/5 bg-dark-card shadow-xl flex flex-col items-center justify-center relative overflow-hidden">
                    <div class="absolute top-0 left-0 w-full h-0.5" style="background: rgba(0, 192, 255, 0.3);"></div>
                    <span class="text-[8px] sm:text-[9px] text-muted uppercase tracking-widest mb-1 text-center">{{ t('ic.returnRoi') }}</span>
                    <span class="text-base sm:text-xl font-bold text-c-green">{{ resultadoFinal.porcentajeGanancia.toFixed(2) }}%</span>
                  </div>
                  <!-- Multiplicador Total -->
                  <div class="card py-4 px-2 border border-white/5 bg-gradient-to-br from-blue-500/10 to-transparent shadow-xl flex flex-col items-center justify-center relative overflow-hidden group">
                    <div class="absolute top-0 left-0 w-full h-0.5 bg-blue-500/50"></div>
                    <span class="text-[8px] sm:text-[9px] text-c-green uppercase tracking-widest mb-1 font-bold text-center">{{ t('ic.totalMultiplier') }}</span>
                    <span class="text-base sm:text-xl font-black text-white group-hover:scale-110 transition-transform duration-500">
                      {{ multiplicadorX.toFixed(2) }}x
                    </span>
                  </div>
                </div>
              </template>
              
              <div v-if="!mostrarResultados" class="flex-1 card p-6 border border-white/5 bg-dark-card shadow-xl flex items-center justify-center text-center">
                <p class="text-xs text-muted italic">{{ t('ic.noResults') }}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Gráficos -->
      <div v-show="mostrarResultados" class="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
        <div class="card p-6 border border-white/5 bg-dark-card shadow-xl">
          <h3 class="text-lg font-bold mb-4 text-white text-left">{{ t('ic.capitalEvolution') }}</h3>
          <div class="h-64 relative">
            <canvas id="capitalChart"></canvas>
          </div>
        </div>
        <div class="card p-6 border border-white/5 bg-dark-card shadow-xl">
          <h3 class="text-lg font-bold mb-4 text-white text-left">{{ t('ic.accumulatedEarnings') }}</h3>
          <div class="h-64 relative">
            <canvas id="interestChart"></canvas>
          </div>
        </div>
      </div>

      <!-- Detalle por periodos -->
      <div v-show="mostrarResultados" class="card p-6 border border-white/5 bg-dark-card shadow-xl">
        <div class="flex justify-between items-center mb-4">
          <h3 class="text-xl font-bold text-white">{{ t('ic.profitabilityTable') }}</h3>
          <button @click="exportarAExcel" class="px-4 py-2 bg-[#00EB9D]/10 text-[#00EB9D] text-xs font-bold rounded-lg border border-[#00EB9D]/30 hover:bg-[#00EB9D]/20 transition-all flex items-center gap-2">
            <span>{{ t('common.exportCsv') }}</span>
          </button>
        </div>
        
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="text-muted uppercase text-[10px] tracking-wider border-b border-white/5">
                <th class="p-3 text-left">{{ t('ic.period') }}</th>
                <th class="p-3 text-left">{{ t('ic.startCapital') }}</th>
                <th class="p-3 text-left">{{ t('ic.endCapital') }}</th>
                <th class="p-3 text-left">{{ t('ic.periodEarnings') }}</th>
                <th class="p-3 text-left">{{ t('ic.profitability') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-white/5">
              <tr v-for="fila in resultados" :key="fila.periodo" class="hover:bg-white/5 transition-colors">
                <td class="p-3 text-left font-medium">{{ fila.periodo }}</td>
                <td class="p-3 text-left opacity-70">{{ formatearNumeroGrande(fila.capitalInicial, true) }}</td>
                <td class="p-3 text-left font-bold text-white">{{ formatearNumeroGrande(fila.capitalFinal, true) }}</td>
                <td class="p-3 text-left text-c-green font-bold">{{ formatearNumeroGrande(fila.gananciaPeriodo, true) }}</td>
                <td class="p-3 text-left font-bold text-c-green">{{ fila.porcentajeGanancia.toFixed(2) }}%</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { ref, watch, onMounted, onBeforeUnmount, nextTick } from 'vue';
import Chart from 'chart.js/auto';
import { useI18n } from '../i18n.js';
import { rustApi } from '../core/rust/targetsfiBridge.js';

const { t, lang } = useI18n();

watch(() => lang.value, () => {
  if (mostrarResultados.value) inicializarGraficos();
});

// --- ESTADO REACTIVO ---
const capital = ref(1000);
const interes = ref(5);
const periodos = ref(10);
const loading = ref(false);
const mostrarResultados = ref(false);
const resultados = ref([]);
const resultadoFinal = ref({ capitalFinal: 0, gananciaTotal: 0, porcentajeGanancia: 0 });

// Resultados Adicionales
const multiplicadorX = ref(0);
const multiplicadorPct = ref(0);
const wasmCompoundFinal = ref(null);

// Variables para instancias de Chart.js
let capitalChartInstance = null;
let interestChartInstance = null;

// --- LÓGICA DE FORMATEO ---
const formatearNumeroGrande = (valor, esMoneda = false) => {
  if (!isFinite(valor)) return (esMoneda ? '$' : '') + "∞";
  const prefijo = esMoneda ? '$' : '';
  
  if (valor >= 1e12) return prefijo + (valor / 1e12).toFixed(3) + 'B';
  if (valor >= 1e9) return prefijo + (valor / 1e9).toFixed(3) + 'MM';
  
  return prefijo + valor.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

// --- CÁLCULO PRINCIPAL ---
const calcularInteresCompuesto = () => {
  loading.value = true;

  setTimeout(async () => {
    const cap = Math.max(1, Number(capital.value) || 0);
    const r = (Number(interes.value) || 0) / 100;
    const t = Math.max(1, Math.min(100, Math.trunc(Number(periodos.value) || 1)));
    capital.value = cap;
    periodos.value = t;

    const listaResultados = [];
    
    for (let i = 0; i <= t; i++) {
      const capitalTotal = cap * Math.pow(1 + r, i);
      const gananciaAcumulada = capitalTotal - cap;
      
      listaResultados.push({
        periodo: i,
        capitalInicial: i === 0 ? cap : listaResultados[i-1].capitalFinal,
        capitalFinal: capitalTotal,
        gananciaPeriodo: i === 0 ? 0 : capitalTotal - listaResultados[i-1].capitalFinal,
        gananciaAcumulada: gananciaAcumulada,
        porcentajeGanancia: (gananciaAcumulada / cap) * 100
      });
    }

    resultados.value = listaResultados;
    const ultimo = listaResultados[listaResultados.length - 1];
    resultadoFinal.value = {
      capitalFinal: ultimo.capitalFinal,
      gananciaTotal: ultimo.gananciaAcumulada,
      porcentajeGanancia: ultimo.porcentajeGanancia
    };

    // Cálculos adicionales
    multiplicadorX.value = ultimo.capitalFinal / cap;
    multiplicadorPct.value = (ultimo.capitalFinal / cap) * 100;

    rustApi.calcCompound({
      principal: cap,
      rate_pct_per_period: Number(interes.value) || 0,
      periods: t,
      contribution_per_period: 0,
    }).then((res) => {
      wasmCompoundFinal.value = Number.isFinite(res?.final_balance) ? res.final_balance : null;
    }).catch(() => {
      wasmCompoundFinal.value = null;
    });

    loading.value = false;
    mostrarResultados.value = true;

    await nextTick();
    inicializarGraficos();
  }, 300);
};

// --- GRÁFICOS ---
const inicializarGraficos = () => {
  const ctxCap = document.getElementById('capitalChart');
  const ctxInt = document.getElementById('interestChart');

  if (!ctxCap || !ctxInt) return;

  if (capitalChartInstance) capitalChartInstance.destroy();
  if (interestChartInstance) interestChartInstance.destroy();

  const labels = resultados.value.map(d => d.periodo.toString());

  capitalChartInstance = new Chart(ctxCap, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [{
        label: t('ic.finalCapital') + ' ($)',
        data: resultados.value.map(d => d.capitalFinal),
        backgroundColor: 'rgba(0, 192, 255, 0.3)',
        borderColor: '#00C0FF',
        borderWidth: 2,
        borderRadius: 4
      }]
    },
    options: { 
      responsive: true, 
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false }
      },
      scales: {
        y: { ticks: { color: '#9ca3af' }, grid: { color: 'rgba(255,255,255,0.05)' } },
        x: { ticks: { color: '#9ca3af' }, grid: { display: false } }
      }
    }
  });

  interestChartInstance = new Chart(ctxInt, {
    type: 'line',
    data: {
      labels: labels,
      datasets: [{
        label: t('ic.accumulatedEarnings') + ' ($)',
        data: resultados.value.map(d => d.gananciaAcumulada),
        borderColor: '#00EB9D',
        backgroundColor: 'rgba(67, 229, 110, 0.1)',
        fill: true,
        tension: 0.4
      }]
    },
    options: { 
      responsive: true, 
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false }
      },
      scales: {
        y: { ticks: { color: '#9ca3af' }, grid: { color: 'rgba(255,255,255,0.05)' } },
        x: { ticks: { color: '#9ca3af' }, grid: { display: false } }
      }
    }
  });
};

// --- EXCEL (Lazy-loaded on demand) ---
const exportarAExcel = async () => {
  const XLSX = await import('xlsx');
  const worksheetData = [
    [t('ic.period'), t('ic.startCapital'), t('ic.endCapital'), t('ic.periodEarnings'), t('ic.accumulatedEarnings')],
    ...resultados.value.map(f => [f.periodo, f.capitalInicial, f.capitalFinal, f.gananciaPeriodo, f.gananciaAcumulada])
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(worksheetData);
  XLSX.utils.book_append_sheet(wb, ws, t('ic.title'));
  XLSX.writeFile(wb, 'reporte_inversion.xlsx');
};

onMounted(() => {
  calcularInteresCompuesto();
});

onBeforeUnmount(() => {
  if (capitalChartInstance) capitalChartInstance.destroy();
  if (interestChartInstance) interestChartInstance.destroy();
});
</script>

<style scoped>
.card {
  background-color: var(--dark-card);
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}
</style>
