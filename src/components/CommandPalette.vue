<template>
  <Transition name="fade">
    <div
      v-if="isOpen"
      class="fixed inset-0 z-[200] flex items-start justify-center pt-16 sm:pt-24 px-4 bg-black/80 backdrop-blur-md"
      @click.self="close"
      @keydown.esc="close"
    >
      <div class="w-full max-w-xl bg-[#0f0f0f] border border-white/10 rounded-2xl shadow-2xl overflow-hidden animate-fade-in-up flex flex-col max-h-[75vh]">
        <!-- Search Input Header -->
        <div class="p-4 border-b border-white/5 flex items-center gap-3 bg-white/[0.02]">
          <svg xmlns="http://www.w3.org/2000/svg" class="w-5 h-5 text-white/40 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            ref="inputRef"
            v-model="query"
            type="text"
            placeholder="Search tool... (e.g. Target, Target Stonks, Heatmap, Lots)"
            class="w-full bg-transparent text-white placeholder-white/40 text-sm outline-none font-medium"
            @keydown.down.prevent="selectNext"
            @keydown.up.prevent="selectPrev"
            @keydown.enter.prevent="selectCurrent"
          />
          <kbd class="hidden sm:inline-block px-2 py-0.5 text-[9px] font-mono font-bold text-white/40 bg-white/5 border border-white/10 rounded">ESC</kbd>
        </div>

        <!-- Tool Results List -->
        <div class="flex-1 overflow-y-auto p-2 space-y-1 custom-scrollbar">
          <div v-if="filteredTools.length === 0" class="p-8 text-center text-white/40 text-xs">
            No tools found for "{{ query }}"
          </div>

          <div
            v-for="(tool, index) in filteredTools"
            :key="tool.key"
            @click="chooseTool(tool.key)"
            @mouseenter="selectedIndex = index"
            class="flex items-center justify-between p-3 rounded-xl cursor-pointer transition-all"
            :class="selectedIndex === index ? 'bg-white/10 text-white' : 'text-white/70 hover:bg-white/5'"
          >
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-8 h-8 rounded-lg bg-white/5 border border-white/5 flex items-center justify-center shrink-0">
                <img :src="tool.icon" alt="" class="w-4 h-4 object-contain">
              </div>
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <span class="font-bold text-xs text-white truncate">{{ t(tool.labelKey) }}</span>
                </div>
                <span class="text-[10px] text-white/40 block truncate">{{ tool.audience }}</span>
              </div>
            </div>
            <span class="text-white/20 text-xs font-mono">↵</span>
          </div>
        </div>

        <!-- Footer -->
        <div class="p-2.5 px-4 border-t border-white/5 bg-black/40 flex items-center justify-between text-[10px] text-white/30">
          <span>Navega con <kbd class="px-1 bg-white/5 rounded border border-white/10">↑</kbd> <kbd class="px-1 bg-white/5 rounded border border-white/10">↓</kbd></span>
          <span>Presiona <kbd class="px-1 bg-white/5 rounded border border-white/10">Enter</kbd> para abrir</span>
        </div>
      </div>
    </div>
  </Transition>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useI18n } from '../i18n.js'

const { t } = useI18n()
const emit = defineEmits(['navigate', 'close'])

const props = defineProps({
  isOpen: { type: Boolean, default: false }
})

const query = ref('')
const selectedIndex = ref(0)
const inputRef = ref(null)

const allTools = [
  { key: 'home', labelKey: 'sidebar.home', audience: 'General', icon: '/logos/home-icon.svg' },
  { key: 'targetsperp', labelKey: 'sidebar.targetsPerp', audience: 'Phoenix Perps (/perp)', icon: '/logos/targetsfi-blanco.png' },
  { key: 'marketdelta', labelKey: 'sidebar.marketDelta', audience: 'Pairs Stat-Arb (/delta)', icon: '/logos/targetsfi-blanco.png' },
  { key: 'stonks', labelKey: 'sidebar.stonks', audience: 'Target Stonks · Spot Solana', icon: '/logos/oraculo-icon-dark.png' },
  { key: 'heatmap', labelKey: 'sidebar.liquidityHeatmap', audience: 'Liquidity Map', icon: '/logos/crypto-icon-dark.png' },
  { key: 'journaling', labelKey: 'sidebar.journaling', audience: 'Verified Journal', icon: '/logos/docs-icon.svg' },
  { key: 'dex', labelKey: 'sidebar.dexPerp', audience: 'Risk Calculators', icon: '/logos/calculadoracrypto.svg' },
  { key: 'ev', labelKey: 'sidebar.valorEsperado', audience: 'Trade & Risk', icon: '/logos/expect-value-dark.png' },
  { key: 'interes', labelKey: 'sidebar.interesCompuesto', audience: 'Trade & Risk', icon: '/logos/compound-interest-icon-dark.png' },
  { key: 'targets', labelKey: 'sidebar.misTargets', audience: 'Portfolio Targets', icon: '/logos/sniper-icon-dark.png' },
  { key: 'forex', labelKey: 'sidebar.lotajeForex', audience: 'TradFi', icon: '/logos/forex-icon-dark.png' },
  { key: 'cme', labelKey: 'sidebar.futurosCme', audience: 'TradFi', icon: '/logos/futurosCME.svg' },
]

const filteredTools = computed(() => {
  const q = query.value.toLowerCase().trim()
  if (!q) return allTools
  return allTools.filter(tool => {
    const label = t(tool.labelKey).toLowerCase()
    const aud = tool.audience.toLowerCase()
    const k = tool.key.toLowerCase()
    return label.includes(q) || aud.includes(q) || k.includes(q)
  })
})

watch(() => props.isOpen, (open) => {
  if (open) {
    query.value = ''
    selectedIndex.value = 0
    nextTick(() => {
      inputRef.value?.focus()
    })
  }
})

function close() {
  emit('close')
}

function selectNext() {
  if (filteredTools.value.length > 0) {
    selectedIndex.value = (selectedIndex.value + 1) % filteredTools.value.length
  }
}

function selectPrev() {
  if (filteredTools.value.length > 0) {
    selectedIndex.value = (selectedIndex.value - 1 + filteredTools.value.length) % filteredTools.value.length
  }
}

function selectCurrent() {
  if (filteredTools.value[selectedIndex.value]) {
    chooseTool(filteredTools.value[selectedIndex.value].key)
  }
}

function chooseTool(key) {
  emit('navigate', key)
  close()
}
</script>

<style scoped>
.custom-scrollbar::-webkit-scrollbar {
  width: 4px;
}
.custom-scrollbar::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.1);
  border-radius: 4px;
}
</style>
