<template>
  <aside
    :class="[
      'hidden md:flex flex-col h-screen bg-[#0B0D12] border-r border-white/[0.07] z-40 transition-all duration-200 shrink-0 select-none overflow-hidden',
      collapsed ? 'w-[64px]' : 'w-[228px]'
    ]"
    aria-label="Sidebar navigation"
  >
    <!-- Brand + Collapse -->
    <div class="h-12 px-3 flex items-center justify-between border-b border-white/[0.06] shrink-0">
      <button
        @click="emit('navigate', 'home')"
        class="flex items-center gap-2 min-w-0 group focus:outline-none"
        aria-label="TargetsFi Home"
      >
        <img src="/logos/targetsfi-blanco.png" alt="TargetsFi" class="w-5 h-5 object-contain shrink-0" />
        <span v-if="!collapsed" class="font-bold text-[13.5px] tracking-tight text-white truncate">TargetsFi</span>
      </button>

      <button
        @click="toggleCollapse"
        :title="collapsed ? 'Expand menu' : 'Collapse menu'"
        aria-label="Toggle sidebar"
        class="w-6 h-6 rounded-md bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.06] flex items-center justify-center text-zinc-400 hover:text-white transition-colors shrink-0"
      >
        <svg xmlns="http://www.w3.org/2000/svg" class="w-3 h-3 transition-transform duration-200" :class="collapsed ? 'rotate-180' : ''" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
        </svg>
      </button>
    </div>

    <!-- Zero-Scroll Compact Vertical Nav -->
    <nav class="flex-1 px-2 py-2 flex flex-col justify-start gap-2.5 overflow-hidden">
      <div v-for="group in menuGroups" :key="group.id" class="space-y-0.5">
        <div
          v-if="!collapsed"
          class="px-2.5 pb-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-zinc-500"
        >
          {{ group.title }}
        </div>
        <div v-else class="mx-auto my-1.5 w-4 h-px bg-white/[0.07]"></div>

        <button
          v-for="item in group.items"
          :key="item.key"
          :title="collapsed ? item.label : undefined"
          @click="emit('navigate', item.key)"
          :class="[
            'nav-item group',
            isItemActive(item) ? 'active' : '',
            collapsed ? 'justify-center px-0' : 'px-2.5'
          ]"
        >
          <span v-if="isItemActive(item)" class="active-bar"></span>
          <div class="w-4 h-4 flex items-center justify-center shrink-0">
            <img
              :src="item.icon"
              alt=""
              class="w-3.5 h-3.5 object-contain transition-all"
              :class="isItemActive(item) ? 'brightness-125 opacity-100' : 'opacity-60 grayscale group-hover:opacity-100 group-hover:grayscale-0'"
            />
          </div>
          <span v-if="!collapsed" class="flex-1 text-[11.5px] font-medium tracking-tight truncate text-left">
            {{ item.label }}
          </span>
        </button>
      </div>
    </nav>
  </aside>
</template>

<script setup>
import { ref } from 'vue'

const COLLAPSE_KEY = 'targetsfi_sidebar_collapsed'

const props = defineProps({
  active: { type: String, required: true },
})

const emit = defineEmits(['navigate'])

const collapsed = ref(localStorage.getItem(COLLAPSE_KEY) === 'true')

function toggleCollapse() {
  collapsed.value = !collapsed.value
  try {
    localStorage.setItem(COLLAPSE_KEY, String(collapsed.value))
  } catch { /* ignore */ }
}

const menuGroups = [
  {
    id: 'phoenix',
    title: 'Phoenix Perps',
    items: [
      { key: 'home',        label: 'Home',               icon: '/logos/home-icon.svg' },
      { key: 'targetsperp', label: 'Targets Perp',       icon: '/logos/targetsfi-blanco.png' },
      { key: 'marketdelta', label: 'Market Delta',       icon: '/logos/targetsfi-blanco.png', matchKeys: ['marketdelta', 'targetbox'] },
      { key: 'heatmap',     label: 'Liquidity Map',      icon: '/logos/crypto-icon-dark.png' },
      { key: 'journaling',  label: 'Verified Journal',   icon: '/logos/docs-icon.svg' },
    ],
  },
  {
    id: 'tools',
    title: 'Tools & Spot',
    items: [
      { key: 'stonks',  label: 'Target Stonks',     icon: '/logos/oraculo-icon-dark.png' },
      { key: 'targets', label: 'Portfolio Targets', icon: '/logos/sniper-icon-dark.png' },
      { key: 'dex',     label: 'Risk Calculators',  icon: '/logos/calculadorariesgo.svg', matchKeys: ['dex', 'crypto_risk', 'forex', 'cme', 'ev', 'streak', 'interes'] },
    ],
  },
]

const socialLinks = [
  { url: 'https://x.com/targetsfi',         icon: '/logos/twitter-icon-dark.png' },
]

function isItemActive(item) {
  if (Array.isArray(item.matchKeys)) return item.matchKeys.includes(props.active)
  return props.active === item.key
}
</script>

<style scoped>
.nav-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.55rem;
  height: 30px;
  border-radius: 0.5rem;
  width: 100%;
  color: #94a3b8;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.nav-item:hover {
  background: rgba(255, 255, 255, 0.04);
  color: #f8fafc;
}

.nav-item.active {
  background: rgba(37, 99, 235, 0.12);
  color: #ffffff;
  font-weight: 600;
}

.active-bar {
  position: absolute;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 3px;
  height: 16px;
  border-radius: 0 3px 3px 0;
  background: #3b82f6;
}
</style>
