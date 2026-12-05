<template>
  <div class="h-screen w-full bg-[#090B0F] flex flex-col md:flex-row overflow-hidden">
    <!-- Mobile Top Bar (< 768px) -->
    <div class="md:hidden fixed top-0 left-0 w-full flex items-center justify-between px-5 py-3.5 bg-[#090B0F]/90 backdrop-blur-2xl border-b border-white/[0.06] z-40">
      <button @click="navigateTo('home')" class="flex items-center gap-2.5">
        <img src="/logos/targetsfi-blanco.png" alt="TargetsFi logo" class="w-7 h-7">
        <span class="font-bold text-base text-white tracking-tight">TargetsFi</span>
      </button>

      <!-- Top Bar Actions Area -->
      <div class="flex items-center gap-2">
        <button
          @click="commandPaletteOpen = true"
          class="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-white/70 active:scale-95 transition-all"
          aria-label="Search tool"
        >
          <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </button>
        <a
          v-for="social in socialLinks"
          :key="'m-' + social.url"
          :href="social.url"
          target="_blank"
          rel="noopener noreferrer"
          class="w-8 h-8 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] flex items-center justify-center transition-colors"
        >
          <img :src="social.icon" alt="" class="w-3.5 h-3.5 object-contain opacity-75 hover:opacity-100" style="filter: brightness(0) invert(1);" />
        </a>
        <button
          @click="protocolStore.openFundsModal('deposit')"
          class="h-8 px-2.5 rounded-lg bg-[#1F2430] hover:bg-[#2A3142] border border-white/[0.12] text-white text-[11px] font-semibold transition-colors"
        >
          Deposit
        </button>
        <button
          @click="handleGlobalWalletClick"
          class="h-8 px-2.5 rounded-lg text-[11px] font-semibold transition-colors tabular-nums border"
          :class="protocolStore.walletAddress
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
            : 'bg-white text-[#090B0F] border-white hover:bg-zinc-200'"
        >
          {{ globalWalletLabel }}
        </button>
      </div>
    </div>

    <!-- Mobile Menu Overlay (Full Screen) -->
    <transition name="page">
      <MobileMenu
        v-if="sidebarOpen"
        :active="currentToolKey"
        @navigate="navigateAndClose"
        @close="sidebarOpen = false"
        class="md:hidden"
      />
    </transition>

    <!-- Modern Vertical Sidebar (Desktop / Tablet >= 768px) -->
    <Sidebar
      :active="currentToolKey"
      @navigate="navigateTo"
      @open-search="commandPaletteOpen = true"
    />

    <!-- Main Viewport -->
    <div class="flex-1 flex flex-col min-w-0 min-h-0 relative">
      <!-- Unified Global Desktop Header: Deposit | Withdraw | Balance | Connect Wallet -->
      <header class="hidden md:flex h-12 px-5 bg-[#090B0F] border-b border-white/[0.07] items-center justify-end gap-2 shrink-0 z-30">
        <a
          v-for="social in socialLinks"
          :key="'m-' + social.url"
          :href="social.url"
          target="_blank"
          rel="noopener noreferrer"
          class="w-8 h-8 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] flex items-center justify-center transition-colors"
        >
          <img :src="social.icon" alt="" class="w-3.5 h-3.5 object-contain opacity-75 hover:opacity-100" style="filter: brightness(0) invert(1);" />
        </a>
        <button
          @click="protocolStore.openFundsModal('deposit')"
          class="h-8 px-3.5 rounded-lg bg-[#1F2430] hover:bg-[#2A3142] border border-white/[0.12] text-white text-xs font-semibold transition-colors"
        >
          Deposit
        </button>
        <button
          @click="protocolStore.openFundsModal('withdraw')"
          class="h-8 px-3.5 rounded-lg bg-[#131720] hover:bg-[#1D2330] border border-white/[0.1] text-zinc-200 text-xs font-semibold transition-colors"
        >
          Withdraw
        </button>
        <button
          @click="navigateTo('perp_portfolio')"
          class="h-8 px-3 rounded-lg bg-[#0D1017] border border-white/[0.08] hover:border-white/[0.18] text-xs font-mono font-bold tabular-nums text-white transition-colors"
          title="Open Phoenix Perp Portfolio"
        >
          {{ protocolStore.phoenixEquityUsd.toFixed(2) }} $
        </button>
        <button
          @click="handleGlobalWalletClick"
          class="h-8 px-3.5 rounded-lg text-xs font-semibold transition-colors tabular-nums border"
          :class="protocolStore.walletAddress
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/15 font-mono'
            : 'bg-white text-[#090B0F] border-white hover:bg-zinc-200'"
        >
          {{ globalWalletLabel }}
        </button>
      </header>

      <!-- Portada Socials (Mobile Only; Desktop has them in Sidebar) -->
      <div v-if="currentToolKey === 'home'" class="flex md:hidden absolute top-[4.5rem] right-5 gap-2.5 z-30">
        <a v-for="social in socialLinks" :key="social.url" :href="social.url" target="_blank"
            class="w-9 h-9 md:w-10 md:h-10 flex items-center justify-center bg-white/[0.03] backdrop-blur-md border border-white/10 rounded-xl hover:bg-white/[0.08] hover:border-blue-500/50 transition-all hover:-translate-y-0.5 group">
          <img :src="social.icon" class="w-4 h-4 object-contain transition-all group-hover:drop-shadow-[0_0_8px_#3b82f6]" style="filter: brightness(0) invert(1);">
        </a>
      </div>

      <!-- Main Content Area -->
      <main ref="mainContent" class="flex-1 h-full overflow-y-auto w-full pt-14 md:pt-0 bg-[#090B0F]" role="main">
        <div class="mx-auto flex flex-col" :class="currentToolKey === 'targetsperp' ? 'max-w-[1800px]' : currentToolKey === 'perp_portfolio' ? 'max-w-[1600px]' : 'max-w-[1400px]'">
          <RouterView v-slot="{ Component }">
            <transition name="page" mode="out-in">
              <KeepAlive :include="['TargetsPerp', 'TargetBox']">
                <component :is="Component" :key="$route.path" @navigate="navigateTo" />
              </KeepAlive>
            </transition>
          </RouterView>

          <!-- Espaciador Global para Navegación Móvil -->
          <div class="h-28 md:hidden shrink-0"></div>
        </div>
      </main>

      <!-- Pinned Bottom Ticker Bar (Constant across all pages) -->
      <footer class="hidden md:flex h-7 px-4 bg-[#090B0F] border-t border-white/[0.07] items-center justify-between text-[11px] font-mono tabular-nums shrink-0 z-30 select-none">
        <div class="flex items-center gap-4 min-w-0">
          <!-- System Status -->
          <div class="flex items-center gap-1.5 text-emerald-400">
            <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
            <span class="font-sans text-[10px] font-semibold tracking-wide">Online</span>
          </div>

          <span class="text-white/10">|</span>

          <!-- BTC -->
          <div class="flex items-center gap-1.5">
            <span class="text-zinc-400 font-sans text-[10px] font-bold">BTC</span>
            <span class="text-white font-semibold">
              {{ marketStore.btcPrice ? '$' + marketStore.btcPrice.toLocaleString('en-US', { maximumFractionDigits: 0 }) : '-' }}
            </span>
            <span
              v-if="marketStore.btcPrice"
              class="text-[10px]"
              :class="marketStore.btcChange24h >= 0 ? 'text-emerald-400' : 'text-rose-400'"
            >
              {{ marketStore.btcChange24h >= 0 ? '+' : '' }}{{ marketStore.btcChange24h.toFixed(2) }}%
            </span>
          </div>

          <span class="text-white/10">|</span>

          <!-- SOL -->
          <div class="flex items-center gap-1.5">
            <span class="text-zinc-400 font-sans text-[10px] font-bold">SOL</span>
            <span class="text-white font-semibold">
              {{ marketStore.solPrice ? '$' + marketStore.solPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-' }}
            </span>
            <span
              v-if="marketStore.solPrice"
              class="text-[10px]"
              :class="marketStore.solChange24h >= 0 ? 'text-emerald-400' : 'text-rose-400'"
            >
              {{ marketStore.solChange24h >= 0 ? '+' : '' }}{{ marketStore.solChange24h.toFixed(2) }}%
            </span>
          </div>

        </div>

        <div class="flex items-center gap-2.5 text-[10px] text-zinc-500 font-sans">
          <span>Solana Mainnet</span>
          <span class="text-white/15">·</span>
          <span class="text-zinc-300 font-semibold">Phoenix CLOB</span>
          <span class="text-white/15">·</span>
          <span class="font-mono text-zinc-400">TargetsFi</span>
        </div>
      </footer>
    </div>

    <!-- Bottom Navigation (Mobile Only < 768px) -->
    <BottomNav :active="currentToolKey" @navigate="navigateTo" @toggle-sidebar="sidebarOpen = !sidebarOpen" />

    <!-- Global Notifications System -->
    <Toast />

    <!-- Global Solana Wallet Kit Modal (Solflare -> Phantom -> Backpack) -->
    <SolanaWalletModal v-if="protocolStore.walletModalOpen" />

    <!-- Global Non-Custodial Deposit / Withdraw Modal -->
    <GlobalFundsModal v-if="protocolStore.fundsModalOpen" />

    <!-- Command Palette (Ctrl+K) -->
    <CommandPalette
      v-if="commandPaletteOpen"
      :isOpen="commandPaletteOpen"
      @close="commandPaletteOpen = false"
      @navigate="navigateTo"
    />

    <!-- PWA Install Banner (Discreet floating bottom-right) -->
    <div v-if="deferredPrompt && !isInstalled && !pwaDismissed"
         class="fixed bottom-20 md:bottom-6 right-4 md:right-6 max-w-xs bg-[#0a0a0a]/95 backdrop-blur-xl text-white p-3 rounded-2xl shadow-2xl flex items-center gap-3 z-50 animate-fade-in-up border border-[#00C0FF]/30 cursor-pointer hover:bg-white/[0.05] transition-all"
         @click="installPWA">
      <div class="w-8 h-8 bg-[#00C0FF]/20 rounded-full flex items-center justify-center shrink-0">
        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-[#00C0FF]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
        </svg>
      </div>
      <div class="flex-1 min-w-0">
        <p class="font-bold text-xs text-[#00C0FF] truncate">{{ t('pwa.installTitle') }}</p>
        <p class="text-[10px] opacity-70 truncate">{{ t('pwa.installDesc') }}</p>
      </div>
      <button @click.stop="dismissPrompt" class="p-1 text-white/40 hover:text-white transition-colors" aria-label="Close">
        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, defineAsyncComponent, onMounted, onBeforeUnmount, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import Sidebar from './components/Sidebar.vue'
import BottomNav from './components/BottomNav.vue'
import MobileMenu from './components/MobileMenu.vue'
import Toast from './components/Toast.vue'
import { marketStore } from './stores/market.js'

const CommandPalette = defineAsyncComponent(() => import('./components/CommandPalette.vue'))
const SolanaWalletModal = defineAsyncComponent(() => import('./components/SolanaWalletModal.vue'))
const GlobalFundsModal = defineAsyncComponent(() => import('./components/GlobalFundsModal.vue'))
import { useProtocolStore } from './stores/protocol.js'
import { shortenAddress } from './core/domain/SolanaWalletService.js'
import { useI18n } from './i18n.js'
import { getRoutePath, getToolKey, TOOL_ROUTES } from './router/index.js'

const router = useRouter()
const route  = useRoute()
const { t, lang, setLang } = useI18n()
const protocolStore = useProtocolStore()

const globalWalletLabel = computed(() => {
  if (!protocolStore.walletAddress) return 'Connect Wallet'
  return shortenAddress(protocolStore.walletAddress)
})

function handleGlobalWalletClick() {
  protocolStore.openWalletModal()
}

watch(
  () => protocolStore.walletAddress,
  () => {
    protocolStore.refreshPhoenixFunds()
  },
  { immediate: true },
)

const sidebarOpen  = ref(false)
const commandPaletteOpen = ref(false)
const mainContent  = ref(null)
const deferredPrompt = ref(null)
const isInstalled  = ref(false)
const pwaDismissed = ref(localStorage.getItem('pwa_dismissed') === 'true')

const socialLinks = [
  { url: 'https://x.com/targetsfi',         icon: '/logos/twitter-icon-dark.png' },
]

// ── Derived state ─────────────────────────────────────────────────────────────
const currentToolKey = computed(() => getToolKey(route))

// ── Navigation ────────────────────────────────────────────────────────────────
function navigateTo(toolKey) {
  const path = getRoutePath(toolKey, lang.value)
  router.push(path)
}

function navigateAndClose(toolKey) {
  navigateTo(toolKey)
  sidebarOpen.value = false
}

// ── SEO: update title + meta on route change ──────────────────────────────────
function updateSEO() {
  const key = currentToolKey.value
  const labelKey = 'sidebar.' + (
    key === 'home'       ? 'home'                :
    key === 'targetsperp'? 'targetsPerp'         :
    key === 'marketdelta'? 'marketDelta'         :
    key === 'targetbox'  ? 'marketDelta'         :
    key === 'stonks'     ? 'stonks'              :
    key === 'heatmap'    ? 'liquidityHeatmap'     :
    key === 'journaling' ? 'journaling'           :
    key === 'targets'    ? 'misTargets'           :
    key === 'interes'    ? 'interesCompuesto'     :
    key === 'forex'      ? 'lotajeForex'          :
    key === 'crypto_risk'? 'cryptoPositionSizeTitle':
    key === 'cme'        ? 'futurosCme'           :
    key === 'dex'        ? 'dexPerp'              :
    key === 'ev'         ? 'valorEsperado'        :
    key === 'streak'     ? 'streakProbability'    :
    'documentacion'
  )
  const pageTitle =
    key === 'perp_portfolio' ? 'Perp Portfolio' :
    key === 'agent_audit'    ? 'Agent Audit'    :
    t(labelKey)
  document.title = `${pageTitle} | TargetsFi`

  const descKey = 'home.desc' + key.charAt(0).toUpperCase() + key.slice(1)
  const desc = t(descKey) || 'Institutional Solana trading and quantitative risk suite.'

  const metaMap = {
    'description':        desc,
    'og:title':           `${pageTitle} | TargetsFi`,
    'og:description':     desc,
    'twitter:title':      `${pageTitle} | TargetsFi`,
    'twitter:description':desc,
  }
  Object.entries(metaMap).forEach(([name, content]) => {
    const el = document.querySelector(`meta[name="${name}"]`) ||
               document.querySelector(`meta[property="${name}"]`)
    if (el) el.setAttribute('content', content)
  })
}

watch(route, updateSEO, { immediate: true })
watch(lang,  () => {
  // Re-navigate to same tool in new language
  navigateTo(currentToolKey.value)
})

function handleGlobalKeydown(e) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    commandPaletteOpen.value = !commandPaletteOpen.value
  }
}

// ── Lifecycle ─────────────────────────────────────────────────────────────────
let marketTimer = null

onMounted(async () => {
  window.addEventListener('keydown', handleGlobalKeydown)
  marketStore.fetchBtcPrice()
  marketTimer = setInterval(() => marketStore.fetchBtcPrice(), 60000)

  if (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone) {
    isInstalled.value = true
  }
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferredPrompt.value = e
  })
  window.addEventListener('appinstalled', () => {
    isInstalled.value    = true
    deferredPrompt.value = null
  })
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleGlobalKeydown)
  if (marketTimer) clearInterval(marketTimer)
})

function installPWA() {
  if (deferredPrompt.value) {
    deferredPrompt.value.prompt()
    deferredPrompt.value.userChoice.then(() => {
      deferredPrompt.value = null
    })
  }
}

function dismissPrompt() {
  deferredPrompt.value = null
  pwaDismissed.value = true
  localStorage.setItem('pwa_dismissed', 'true')
}
</script>

<style>
body { overflow: hidden; }

/* Page Transitions */
.page-enter-active {
  animation: pageIn 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
.page-leave-active {
  animation: pageOut 0.15s ease forwards;
}

@keyframes pageIn {
  from { opacity: 0; transform: translateY(8px); }
  to   { opacity: 1; transform: translateY(0); }
}

@keyframes pageOut {
  from { opacity: 1; }
  to   { opacity: 0; }
}

/* Fix Global para visibilidad en móviles (Redmi 9A y otros) */
@media (max-width: 1024px) {
  section {
    padding-bottom: 160px !important;
  }
}

/* Fade transition for overlay */
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.25s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
