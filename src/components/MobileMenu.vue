<template>
  <div class="fixed inset-0 z-[100] bg-black/95 backdrop-blur-2xl flex flex-col p-6 safe-area-inset overflow-y-auto custom-scrollbar">
    <!-- Header -->
    <div class="flex items-center justify-between mb-8">
      <div class="flex items-center gap-3">
        <img src="/logos/targetsfi-blanco.png" alt="logo" class="w-8 h-8">
        <h1 class="font-bold text-xl text-white tracking-tight">TargetsFi</h1>
      </div>
      <button @click="$emit('close')" class="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-white/50 hover:text-white transition-all">
        <svg xmlns="http://www.w3.org/2000/svg" class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>

    <!-- Grouped Grid Menu -->
    <div class="flex-1 space-y-5">
      <div v-for="group in menuGroups" :key="group.id" class="space-y-2">
        <div class="text-[9.5px] font-black uppercase tracking-[0.14em] text-white/35 px-1">
          {{ t(group.titleKey) }}
        </div>
        <div class="grid grid-cols-2 gap-2.5">
          <component 
            v-for="item in group.items" 
            :key="item.key"
            :is="item.url ? 'a' : 'button'"
            :href="item.url"
            :target="item.url ? '_blank' : undefined"
            @click="!item.url && handleNavigate(item.key)"
            :class="[
              'p-3 rounded-2xl border transition-all flex flex-col items-start gap-2.5 active:scale-95',
              isItemActive(item) 
                ? 'bg-white/10 border-white/20 text-white shadow-lg shadow-white/5' 
                : 'bg-white/5 border-white/5 text-white/60'
            ]"
          >
            <div class="w-8 h-8 rounded-xl bg-white/5 flex items-center justify-center border border-white/5">
              <img :src="item.icon" alt="" class="w-4 h-4 object-contain" :class="isItemActive(item) ? 'brightness-125' : 'opacity-40 grayscale'">
            </div>
            <span class="text-[10.5px] font-bold text-left leading-tight tracking-tight">{{ t(item.labelKey) }}</span>
          </component>
        </div>
      </div>
    </div>

    <!-- Footer -->
    <div class="mt-8 pt-5 border-t border-white/5 flex flex-col items-center gap-5">
      <!-- Socials Row -->
      <div class="flex items-center gap-5">
        <a v-for="social in socialLinks" :key="social.url" :href="social.url" target="_blank" 
           class="w-9 h-9 flex items-center justify-center bg-white/[0.03] backdrop-blur-md border border-white/10 rounded-xl hover:bg-white/[0.08] transition-all active:scale-95 group">
          <img :src="social.icon" class="w-3.5 h-3.5 object-contain opacity-60 group-hover:opacity-100 transition-opacity" style="filter: brightness(0) invert(1);">
        </a>
      </div>
      
      <p class="text-[9px] text-white/20 uppercase tracking-widest font-bold">© 2026 TargetsFi</p>
    </div>
  </div>
</template>

<script setup>
import { useI18n } from '../i18n.js'

const { t } = useI18n()
const emit = defineEmits(['navigate', 'close'])

const props = defineProps({
  active: { type: String, required: true }
})

const menuGroups = [
  {
    id: 'phoenix',
    titleKey: 'sidebar.catPhoenix',
    items: [
      { key: 'home',        labelKey: 'sidebar.home',             icon: '/logos/home-icon.svg' },
      { key: 'targetsperp', labelKey: 'sidebar.targetsPerp',      icon: '/logos/targetsfi-blanco.png' },
      { key: 'marketdelta', labelKey: 'sidebar.marketDelta',      icon: '/logos/targetsfi-blanco.png', matchKeys: ['marketdelta', 'targetbox'] },
      { key: 'heatmap',     labelKey: 'sidebar.liquidityHeatmap', icon: '/logos/crypto-icon-dark.png' },
      { key: 'journaling',  labelKey: 'sidebar.journaling',       icon: '/logos/docs-icon.svg' },
    ],
  },
  {
    id: 'tools',
    titleKey: 'sidebar.catTools',
    items: [
      { key: 'stonks',  labelKey: 'sidebar.stonks',       icon: '/logos/oraculo-icon-dark.png' },
      { key: 'targets', labelKey: 'sidebar.misTargets',   icon: '/logos/sniper-icon-dark.png' },
      { key: 'dex',     labelKey: 'sidebar.riskTerminal', icon: '/logos/calculadorariesgo.svg', matchKeys: ['dex', 'crypto_risk', 'forex', 'cme', 'ev', 'streak', 'interes'] },
    ],
  },
]

const socialLinks = [
  { url: 'https://x.com/targetsfi', icon: '/logos/twitter-icon-dark.png' },
]

function isItemActive(item) {
  if (Array.isArray(item.matchKeys)) return item.matchKeys.includes(props.active)
  return props.active === item.key
}

function handleNavigate(key) {
  emit('navigate', key)
}
</script>

<style scoped>
.safe-area-inset {
  padding-top: calc(env(safe-area-inset-top) + 1.5rem);
  padding-bottom: calc(env(safe-area-inset-bottom) + 2rem);
}

.custom-scrollbar::-webkit-scrollbar { width: 0; }
</style>
