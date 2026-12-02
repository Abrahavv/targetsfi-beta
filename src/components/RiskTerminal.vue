<template>
  <section class="w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-4">
    <div class="flex flex-col lg:flex-row items-start gap-4">
      <!-- Vertical Calculator Menu (Desktop Left Rail / Compact Scrollable Row on Mobile) -->
      <aside class="w-full lg:w-56 shrink-0 lg:sticky lg:top-4 rounded-2xl bg-[#0E1116] border border-white/[0.07] p-2.5 space-y-2.5">
        <div class="hidden lg:flex items-center gap-2.5 px-2 py-1 border-b border-white/[0.06] pb-2.5">
          <div class="w-7 h-7 rounded-lg bg-blue-500/10 border border-blue-500/30 flex items-center justify-center shrink-0">
            <img src="/logos/calculadorariesgo.svg" alt="" class="w-3.5 h-3.5 object-contain" />
          </div>
          <div class="min-w-0">
            <h1 class="text-xs font-bold tracking-tight text-white truncate">Calculadoras</h1>
            <p class="text-[10px] text-zinc-500 truncate">Phoenix · RWA &amp; TradFi</p>
          </div>
        </div>

        <nav class="flex flex-row lg:flex-col gap-1 overflow-x-auto lg:overflow-visible" aria-label="Calculators menu">
          <button
            v-for="tab in tabs"
            :key="tab.key"
            @click="selectMode(tab.key)"
            :class="[
              'px-3 py-2 rounded-xl text-[11.5px] font-semibold transition-colors whitespace-nowrap shrink-0 text-left flex items-center justify-between',
              activeMode === tab.key
                ? 'bg-blue-600 text-white'
                : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
            ]"
          >
            <span>{{ tab.label }}</span>
          </button>
        </nav>
      </aside>

      <!-- Active Calculator -->
      <div class="flex-1 w-full min-w-0">
        <component :is="activeComponent" @navigate="$emit('navigate', $event)" />
      </div>
    </div>
  </section>
</template>

<script setup>
import { ref, computed, watch, defineAsyncComponent } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getRoutePath } from '../router/index.js'
import { useI18n } from '../i18n.js'

defineEmits(['navigate'])

const route = useRoute()
const router = useRouter()
const { lang } = useI18n()

const DexPerp          = defineAsyncComponent(() => import('./DexPerp.vue'))
const ForexLotaje      = defineAsyncComponent(() => import('./ForexLotaje.vue'))
const CmeFutures       = defineAsyncComponent(() => import('./CmeFutures.vue'))
const EV               = defineAsyncComponent(() => import('./EV.vue'))
const InteresCompuesto = defineAsyncComponent(() => import('./InteresCompuesto.vue'))

const tabs = [
  { key: 'dex',     label: 'Crypto Perp' },
  { key: 'forex',   label: 'Forex / FX' },
  { key: 'cme',     label: 'CME / RWA' },
  { key: 'ev',      label: 'Valor Esperado' },
  { key: 'interes', label: 'Compound Interest' },
]

function resolveMode(toolKey) {
  if (toolKey === 'forex') return 'forex'
  if (toolKey === 'cme') return 'cme'
  if (toolKey === 'ev' || toolKey === 'streak') return 'ev'
  if (toolKey === 'interes') return 'interes'
  return 'dex'
}

const activeMode = ref(resolveMode(route.meta?.toolKey))

watch(
  () => route.meta?.toolKey,
  (nextKey) => {
    activeMode.value = resolveMode(nextKey)
  }
)

const componentMap = {
  dex: DexPerp,
  forex: ForexLotaje,
  cme: CmeFutures,
  ev: EV,
  interes: InteresCompuesto,
}

const activeComponent = computed(() => componentMap[activeMode.value] || DexPerp)

function selectMode(modeKey) {
  activeMode.value = modeKey
  const targetPath = getRoutePath(modeKey, lang.value)
  if (route.path !== targetPath) {
    router.replace(targetPath)
  }
}
</script>
