<template>
  <section id="targets" class="min-h-screen w-full bg-[#090B0F] text-white p-4 lg:p-6 pb-24 md:pb-12">

    <!-- Main Header: Title + Solana Wallet Sync + Backup/Restore -->
    <div class="max-w-6xl mx-auto flex flex-col lg:flex-row justify-between items-start lg:items-center mb-4 gap-4 animate-fade-in-up">
      <div>
        <h2 class="text-xl lg:text-2xl font-bold text-white mb-0">{{ t('tg.title') }}</h2>
        <p class="text-[11px] text-zinc-400">Solana accumulation goals · Rust WASM evaluation + Phoenix PDA sync</p>
      </div>
      
      <!-- Action Controls -->
      <div class="flex flex-wrap items-center w-full lg:w-auto gap-2.5">
        <button
          @click="syncSolanaWalletTargets"
          :disabled="syncingWallet"
          class="bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 px-3.5 py-2 rounded-xl font-bold transition-all flex items-center justify-center gap-2 tracking-wider text-[10px] uppercase whitespace-nowrap disabled:opacity-50"
        >
          <span class="w-1.5 h-1.5 rounded-full" :class="protocolStore.walletAddress ? 'bg-emerald-400' : 'bg-zinc-400'"></span>
          <span>{{ syncingWallet ? 'Syncing...' : 'Sync Solana Wallet' }}</span>
        </button>

        <!-- Botón Importar JSON -->
        <label class="cursor-pointer bg-[#10131A] border border-white/[0.08] text-white px-3 lg:px-4 py-2 rounded-xl font-bold hover:bg-white/5 hover:border-white/20 transition-all flex items-center justify-center gap-2 tracking-wider text-[9px] lg:text-[10px] uppercase whitespace-nowrap">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5 text-blue-400" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-9.707a1 1 0 011.414 0L9 9.586V3a1 1 0 112 0v6.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clip-rule="evenodd" />
          </svg>
          <span>{{ t('tg.importBtn') }}</span>
          <input type="file" accept=".json" class="hidden" @change="importTargets" />
        </label>
        
        <!-- Botón Exportar JSON -->
        <button @click="exportTargets" class="bg-[#10131A] border border-white/[0.08] text-white px-3 lg:px-4 py-2 rounded-xl font-bold hover:bg-white/5 hover:border-white/20 transition-all flex items-center justify-center gap-2 tracking-wider text-[9px] lg:text-[10px] uppercase whitespace-nowrap">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5 text-blue-400" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM6.293 6.707a1 1 0 010-1.414l3-3a1 1 0 011.414 0l3 3a1 1 0 01-1.414 1.414L11 5.414V13a1 1 0 11-2 0V5.414L7.707 6.707a1 1 0 01-1.414 0z" clip-rule="evenodd" />
          </svg>
          <span>{{ t('tg.exportBtn') }}</span>
        </button>
      </div>
    </div>

    <!-- Rust Portfolio Evaluation Strip -->
    <div v-if="portfolioSummary" class="max-w-6xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
      <div class="rounded-2xl bg-[#10131A] border border-white/[0.08] p-3.5">
        <span class="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block">Current Holdings</span>
        <span class="text-lg font-bold font-mono text-white">${{ portfolioSummary.total_current_usd.toLocaleString('en-US', { maximumFractionDigits: 2 }) }}</span>
      </div>
      <div class="rounded-2xl bg-[#10131A] border border-white/[0.08] p-3.5">
        <span class="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block">Portfolio Target</span>
        <span class="text-lg font-bold font-mono text-indigo-300">${{ portfolioSummary.total_target_usd.toLocaleString('en-US', { maximumFractionDigits: 2 }) }}</span>
      </div>
      <div class="rounded-2xl bg-[#10131A] border border-white/[0.08] p-3.5">
        <span class="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block">Unrealized PnL</span>
        <span class="text-lg font-bold font-mono" :class="portfolioSummary.total_unrealized_pnl_usd >= 0 ? 'text-emerald-400' : 'text-rose-400'">
          {{ portfolioSummary.total_unrealized_pnl_usd >= 0 ? '+' : '' }}${{ portfolioSummary.total_unrealized_pnl_usd.toLocaleString('en-US', { maximumFractionDigits: 2 }) }}
        </span>
      </div>
      <div class="rounded-2xl bg-[#10131A] border border-white/[0.08] p-3.5">
        <span class="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block">Overall Progress (Rust WASM)</span>
        <span class="text-lg font-bold font-mono text-emerald-400">{{ portfolioSummary.overall_progress_pct.toFixed(1) }}%</span>
      </div>
    </div>

    <div class="max-w-6xl mx-auto p-3 sm:p-5 rounded-3xl bg-[#10131A]/60 border border-white/[0.06]">

      <!-- Unified Header: Title + Sort controls -->
      <div class="flex justify-between items-center mb-4 px-2">
        <h3 class="text-lg lg:text-xl font-bold text-left text-white">{{ t('tg.mainList') }}</h3>
        <div class="flex space-x-2">
          <button @click="sortTargets('main', 'progress')" class="sort-btn" :class="{active: activeSort==='progress'}" aria-label="Sort by progress">{{ t('tg.progress') }}</button>
          <button @click="sortTargets('main', 'value')" class="sort-btn" :class="{active: activeSort==='value'}" aria-label="Sort by value">{{ t('tg.value') }}</button>
          <button @click="sortTargets('main', 'date')" class="sort-btn" :class="{active: activeSort==='date'}" aria-label="Sort by date">{{ t('tg.date') }}</button>
        </div>
      </div>

      <!-- Unified 2-column Grid for symmetry -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
        
        <!-- FIRST CELL: Form Card -->
        <div class="space-y-4 md:row-span-2">
          <div class="form-card p-4 lg:p-5 rounded-2xl border border-white/[0.08] bg-[#10131A] shadow-xl">
            <h2 class="text-xl lg:text-2xl font-bold mb-4 text-white text-left">{{ t('tg.title') }}</h2>
            <div class="space-y-4">
              <div class="space-y-1.5 relative">
                <label class="block text-[10px] font-bold uppercase tracking-wider text-muted" for="coin-select">{{ t('tg.asset') }}</label>
                <div class="relative flex items-center">
                  <CoinIcon
                    v-if="form.coinId && coins[form.coinId]?.icon"
                    :src="coins[form.coinId].icon"
                    :alt="coins[form.coinId]?.symbol || form.coinId"
                    class="w-5 h-5 rounded-full object-cover absolute left-3 pointer-events-none"
                  />
                  <input
                    id="coin-select"
                    type="text"
                    v-model="coinSearchQuery"
                    @focus="coinDropdownOpen = true"
                    @input="onCoinSearchInput"
                    @blur="closeCoinDropdownDelayed"
                    @keydown.escape="coinDropdownOpen = false"
                    :placeholder="t('tg.select') + ' (e.g. SOL, BTC, BONK or mint...)'"
                    autocomplete="off"
                    :class="[
                      'w-full h-[42px] pr-14 border border-white/10 rounded-xl bg-[#090B0F] text-white focus:border-blue-500 transition-colors outline-none text-sm',
                      form.coinId && coins[form.coinId]?.icon ? 'pl-10' : 'pl-3'
                    ]"
                  />
                  <span v-if="searchingCoins" class="absolute right-8 text-[10px] text-zinc-400 font-mono">...</span>
                  <button
                    v-if="coinSearchQuery || form.coinId"
                    type="button"
                    @mousedown.prevent="clearSelectedCoin"
                    class="absolute right-2.5 text-zinc-400 hover:text-white text-xs px-1"
                    aria-label="Clear token"
                  >✕</button>
                </div>
                <div
                  v-if="coinDropdownOpen"
                  class="absolute z-40 left-0 right-0 mt-1 max-h-64 overflow-y-auto rounded-xl bg-[#0D1017] border border-white/10 shadow-2xl divide-y divide-white/[0.04]"
                >
                  <button
                    v-for="item in filteredCoinResults"
                    :key="item.id"
                    type="button"
                    @mousedown.prevent="selectCoin(item)"
                    class="w-full px-3 py-2 flex items-center justify-between gap-2 hover:bg-white/[0.06] text-left transition-colors"
                  >
                    <div class="flex items-center gap-2.5 min-w-0">
                      <CoinIcon :src="item.icon" :alt="item.symbol" class="w-5 h-5 rounded-full object-cover shrink-0" />
                      <div class="min-w-0">
                        <span class="text-xs font-bold text-white mr-1.5">{{ item.symbol }}</span>
                        <span class="text-xs text-zinc-400 truncate">{{ item.name }}</span>
                      </div>
                    </div>
                    <span v-if="item.price > 0" class="text-[11px] font-mono text-emerald-400 shrink-0">
                      ${{ item.price < 0.01 ? item.price.toFixed(6) : item.price.toLocaleString('en-US', { maximumFractionDigits: 4 }) }}
                    </span>
                  </button>
                  <div v-if="filteredCoinResults.length === 0" class="px-3 py-3 text-xs text-zinc-500 text-center">
                    {{ searchingCoins ? 'Searching Tokens.xyz...' : 'No results' }}
                  </div>
                </div>
              </div>
              <div class="grid grid-cols-2 gap-4">
                <div class="space-y-1.5">
                  <label class="block text-[10px] font-bold uppercase tracking-wider text-muted" for="target-amount">{{ t('tg.toAccumulate') }}</label>
                  <input id="target-amount" type="number" v-model.number="form.targetAmount" :placeholder="t('tg.placeholderAmount')" step="0.0001" min="0.0001" class="w-full h-[42px] px-3 border border-white/10 rounded-xl bg-[#090B0F] text-white focus:border-blue-500 transition-colors outline-none text-sm">
                </div>
                <div class="space-y-1.5">
                  <label class="block text-[10px] font-bold uppercase tracking-wider text-muted" for="current-amount">{{ t('tg.current') }}</label>
                  <input id="current-amount" type="number" v-model.number="form.currentAmount" :placeholder="t('tg.placeholderCurrent')" step="0.0001" min="0" class="w-full h-[42px] px-3 border border-white/10 rounded-xl bg-[#090B0F] text-white focus:border-blue-500 transition-colors outline-none text-sm">
                </div>
              </div>
              <button @click="addTarget" class="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3.5 rounded-xl transition-all shadow-lg active:scale-95 text-xs uppercase tracking-widest">{{ t('tg.add') }}</button>
            </div>
          </div>
          <!-- Message Toast -->
          <transition name="toast">
            <div v-if="message.text" :class="['toast-message p-3 rounded-xl font-medium text-center text-xs', message.type === 'success' ? 'toast-success' : 'toast-error']">
              {{ message.text }}
            </div>
          </transition>
        </div>

        <!-- REMAINING CELLS: Targets -->
        <TransitionGroup name="list" tag="div" class="contents">
          <div v-for="(target, idx) in targets" :key="'target-'+target.id" class="target-card py-5 px-5 rounded-2xl shadow-xl relative border border-white/[0.08] bg-[#10131A]" :style="{ animationDelay: idx * 50 + 'ms' }">
            <button @click="toggleDropdown(target.id)" class="settings-btn absolute -top-[10px] right-3 p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition-all z-10 text-lg" aria-label="Opciones del target">⋮</button>
            <div v-if="openDropdown === target.id" class="dropdown-menu absolute top-10 right-3 rounded-xl z-20 overflow-hidden">
                <button @click.stop="openModal('add', 'main', target.id)" class="flex items-center w-full text-left px-4 py-2.5 text-sm hover:bg-white/5 transition-colors">
                  <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4 mr-2 text-white opacity-80" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" /></svg>
                  {{ t('tg.addMore') }}
                </button>
                <button @click.stop="openModal('edit', 'main', target.id)" class="flex items-center w-full text-left px-4 py-2.5 text-sm hover:bg-white/5 transition-colors">
                  <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4 mr-2 text-white opacity-80" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
                  {{ t('tg.editTarget') }}
                </button>
                <button @click.stop="openModal('delete', 'main', target.id)" class="flex items-center w-full text-left px-4 py-2.5 text-sm text-brand-danger border-t border-white/5 hover:bg-red-500/10 transition-colors">
                  <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4 mr-2 text-white opacity-80" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                  {{ t('tg.delete') }}
                </button>
            </div>
          <div class="space-y-3">
            <div class="flex justify-between items-center">
              <div class="flex items-center gap-3">
                <CoinIcon :symbol="coins[target.coinId]?.symbol || target.coinId" size-class="w-9 h-9" />
                <div>
                  <h3 class="text-base font-bold">{{ coins[target.coinId]?.symbol || target.coinId.toUpperCase() }}</h3>
                  <p class="text-[11px] text-zinc-400 font-mono"><span class="font-semibold text-zinc-200">{{ target.currentAmount }} / {{ target.targetAmount }}</span> {{ coins[target.coinId]?.symbol }}</p>
                </div>
              </div>
              <div class="flex flex-col text-right">
                <span class="text-base font-bold text-white">${{ currentValueUSD(target).toFixed(2) }}</span>
                <div class="flex items-center justify-end gap-1.5 mt-0.5">
                  <span :class="['text-[10px] font-bold', unrealizedPL(target) >=0 ? 'text-brand-success' : 'text-brand-danger']">{{ unrealizedPL(target) >=0 ? '+' : '' }}${{ unrealizedPL(target).toFixed(2) }}</span>
                  <span class="text-[10px] text-gray-500">(${{ (currentPrices[target.coinId]||0).toLocaleString() }})</span>
                </div>
              </div>
            </div>
            <div class="progress-container">
              <div class="progress-bar-fill" :style="{ 
                width: Math.min(100, (target.currentAmount / target.targetAmount)*100) + '%', 
                backgroundColor: coinColor(target),
                boxShadow: `0 0 12px ${coinColor(target)}55`
              }"></div>
            </div>
            <div class="flex justify-between items-center text-[10px] font-bold text-muted">
              <span class="uppercase tracking-wider">{{ t('tg.progress') }}</span>
              <span :style="{ color: coinColor(target) }">{{ ((target.currentAmount / target.targetAmount)*100).toFixed(2) }}%</span>
            </div>
          </div>
        </div>
        </TransitionGroup>

      </div>

      <!-- Empty State -->
      <div v-if="targets.length===0" class="empty-state text-center py-14 px-6 rounded-2xl mt-4">
        <div class="w-11 h-11 rounded-xl bg-blue-500/10 border border-blue-500/25 flex items-center justify-center mx-auto mb-4 text-blue-400">
          <svg xmlns="http://www.w3.org/2000/svg" class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <h3 class="text-lg font-bold text-white mb-2">{{ t('tg.noActiveTargets') }}</h3>
        <p class="text-sm text-muted max-w-xs mx-auto">{{ t('tg.emptyStateDesc') || 'Add your first target to start tracking your accumulation progress.' }}</p>
      </div>

    </div>

    <!-- Modal Overlay -->
    <teleport to="body">
      <transition name="modal">
        <div v-if="modal.show" class="modal-backdrop" @click.self="closeModal">
          <div class="modal-content">
            <!-- Add More Modal -->
            <template v-if="modal.type === 'add'">
              <h3 class="text-lg font-bold text-white mb-1">{{ t('tg.addMore') }}</h3>
              <p class="text-xs text-muted mb-4">{{ coins[modal.coinId]?.symbol }}</p>
              <div class="space-y-1.5 mb-4">
                <label class="block text-[10px] font-bold uppercase tracking-wider text-muted">{{ t('tg.toAccumulate') }}</label>
                <input type="number" v-model.number="modal.value" step="0.0001" min="0.0001" class="w-full h-[42px] px-3 border border-white/10 rounded-xl bg-[#0a0a0f] text-white focus:border-blue-500 transition-colors outline-none text-sm" ref="modalInput">
              </div>
              <div class="flex gap-3">
                <button @click="closeModal" class="flex-1 py-2.5 rounded-xl border border-white/10 text-sm font-bold text-muted hover:bg-white/5 transition-all">{{ t('tg.cancel') }}</button>
                <button @click="confirmAddMore" class="flex-1 py-2.5 rounded-xl bg-blue-600 text-sm font-bold text-white hover:bg-blue-700 transition-all">{{ t('tg.confirm') }}</button>
              </div>
            </template>

            <!-- Edit Modal -->
            <template v-if="modal.type === 'edit'">
              <h3 class="text-lg font-bold text-white mb-1">{{ t('tg.editTarget') }}</h3>
              <p class="text-xs text-muted mb-4">{{ coins[modal.coinId]?.symbol }}</p>
              <div class="space-y-1.5 mb-4">
                <label class="block text-[10px] font-bold uppercase tracking-wider text-muted">{{ t('tg.toAccumulate') }}</label>
                <input type="number" v-model.number="modal.value" step="0.0001" min="0.0001" class="w-full h-[42px] px-3 border border-white/10 rounded-xl bg-[#0a0a0f] text-white focus:border-blue-500 transition-colors outline-none text-sm">
              </div>
              <div class="flex gap-3">
                <button @click="closeModal" class="flex-1 py-2.5 rounded-xl border border-white/10 text-sm font-bold text-muted hover:bg-white/5 transition-all">{{ t('tg.cancel') }}</button>
                <button @click="confirmEdit" class="flex-1 py-2.5 rounded-xl bg-blue-600 text-sm font-bold text-white hover:bg-blue-700 transition-all">{{ t('tg.save') }}</button>
              </div>
            </template>

            <!-- Delete Confirmation Modal -->
            <template v-if="modal.type === 'delete'">
              <div class="text-center">
                <div class="w-11 h-11 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center mx-auto mb-3 text-rose-400">
                  <svg xmlns="http://www.w3.org/2000/svg" class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                </div>
                <h3 class="text-lg font-bold text-white mb-2">{{ t('tg.confirmDelete') }}</h3>
                <p class="text-xs text-muted mb-5">{{ coins[modal.coinId]?.symbol }} — {{ t('tg.deleteWarning') }}</p>
                <div class="flex gap-3">
                  <button @click="closeModal" class="flex-1 py-2.5 rounded-xl border border-white/10 text-sm font-bold text-muted hover:bg-white/5 transition-all">{{ t('tg.cancel') }}</button>
                  <button @click="confirmDelete" class="flex-1 py-2.5 rounded-xl bg-red-600 text-sm font-bold text-white hover:bg-red-700 transition-all">{{ t('tg.delete') }}</button>
                </div>
              </div>
            </template>
          </div>
        </div>
      </transition>
    </teleport>

  </section>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useI18n } from '../i18n.js'
import { useProtocolStore } from '../stores/protocol.js'
import { rustApi } from '../core/rust/targetsfiBridge.js'
import { fetchTraderRiskState } from '../core/phoenix/PhoenixNativeService.js'
import { tokensXyzApi } from '../core/api/tokensXyzService.js'
import CoinIcon from './CoinIcon.vue'

const { t } = useI18n()
const protocolStore = useProtocolStore()
const syncingWallet = ref(false)
const portfolioSummary = ref(null)

const coins = reactive({})
const currentPrices = reactive({})
const targets = ref([])
const extraTargets = ref([])
const form = reactive({ coinId: '', targetAmount: null, currentAmount: 0, listType: 'main' })
const coinSearchQuery = ref('')
const coinDropdownOpen = ref(false)
const searchingCoins = ref(false)
const remoteSearchResults = ref([])
let searchDebounceTimer = null
const message = reactive({ text: '', type: '' })
const openDropdown = ref(null)
const activeSort = ref(null)

// Modal state
const modal = reactive({ show: false, type: '', list: '', id: null, value: null, coinId: '' })
const modalInput = ref(null)

function openModal(type, list, id) {
  const targetList = list === 'main' ? targets.value : extraTargets.value
  const tItem = targetList.find(x => x.id === id)
  if (!tItem) return
  openDropdown.value = null
  modal.type = type
  modal.list = list
  modal.id = id
  modal.coinId = tItem.coinId
  modal.value = type === 'edit' ? tItem.targetAmount : null
  modal.show = true
  nextTick(() => { if (modalInput.value) modalInput.value.focus() })
}

function closeModal() {
  modal.show = false
  modal.type = ''
  modal.value = null
}

function confirmAddMore() {
  if (!modal.value || modal.value <= 0) return
  const targetList = modal.list === 'main' ? targets.value : extraTargets.value
  const tItem = targetList.find(x => x.id === modal.id)
  if (tItem) {
    tItem.currentAmount = parseFloat(tItem.currentAmount) + parseFloat(modal.value)
    saveTargetsToLocalStorage()
    showMessage(t('tg.targetAdded'))
  }
  closeModal()
}

function confirmEdit() {
  if (!modal.value || modal.value <= 0) return
  const targetList = modal.list === 'main' ? targets.value : extraTargets.value
  const tItem = targetList.find(x => x.id === modal.id)
  if (tItem) {
    tItem.targetAmount = parseFloat(modal.value)
    saveTargetsToLocalStorage()
    showMessage(t('tg.targetEdited'))
  }
  closeModal()
}

function confirmDelete() {
  if (modal.list === 'main') {
    targets.value = targets.value.filter(x => x.id !== modal.id)
  } else {
    extraTargets.value = extraTargets.value.filter(x => x.id !== modal.id)
  }
  saveTargetsToLocalStorage()
  showMessage(t('tg.targetDeleted'), 'success')
  closeModal()
}

function showMessage(text, type='success'){
  message.text = text; message.type = type
  setTimeout(()=>{ message.text = '' }, 3000)
}

function applyCoinCatalog(data) {
  data.forEach(coin => {
    coins[coin.id] = {
      name: coin.name,
      symbol: (coin.symbol || '').toUpperCase(),
      icon: coin.image,
      mint: coin.mint || ''
    }
    if (coin.current_price !== undefined && coin.current_price !== null) {
      currentPrices[coin.id] = coin.current_price
    }
  })
}

async function fetchCoinList(){
  const cacheKey = 'tokensXyzCoinListCache_v1'
  const cacheTimeKey = 'tokensXyzCoinListCacheTime_v1'
  const now = Date.now()
  const cached = localStorage.getItem(cacheKey)
  const cachedTime = localStorage.getItem(cacheTimeKey)
  
  // Use cache if it exists and is less than 12 hours old (43200000 ms)
  if (cached && cachedTime && (now - parseInt(cachedTime)) < 43200000) {
    try {
      applyCoinCatalog(JSON.parse(cached))
      return
    } catch(e) { /* ignore parse error and fetch fresh */ }
  }

  try{
    const res = await tokensXyzApi.getCuratedAssets(250, 0)
    const assets = Array.isArray(res?.assets) ? res.assets : []
    if (assets.length === 0) throw new Error('Empty Tokens.xyz curated assets')

    const data = assets.map(a => ({
      id: a.assetId,
      name: a.name,
      symbol: a.symbol,
      image: a.imageUrl || a.primaryVariant?.market?.logoURI || '',
      current_price: Number(a.stats?.price ?? a.primaryVariant?.market?.price ?? 0),
      mint: a.primaryVariant?.mint || ''
    }))
    
    // Save to cache
    localStorage.setItem(cacheKey, JSON.stringify(data))
    localStorage.setItem(cacheTimeKey, now.toString())
    applyCoinCatalog(data)
  }catch(e){ 
    // Fallback to old cache if fetch fails
    if (cached) {
      try {
        applyCoinCatalog(JSON.parse(cached))
        return
      } catch(ex) {}
    }
    console.error('fetchCoinList', e); 
    showMessage(t('tg.errorLoadingCoins'), 'error') 
  }
}

function saveTargetsToLocalStorage(){ 
  localStorage.setItem('cryptoTargets', JSON.stringify(targets.value))
  localStorage.setItem('cryptoExtraTargets', JSON.stringify(extraTargets.value))
}

function loadTargetsFromLocalStorage(){
  try {
    const saved = localStorage.getItem('cryptoTargets')
    if (saved) {
      const parsed = JSON.parse(saved)
      if (Array.isArray(parsed)) targets.value = parsed
    }
    const savedExtra = localStorage.getItem('cryptoExtraTargets')
    if (savedExtra) {
      const parsedExtra = JSON.parse(savedExtra)
      if (Array.isArray(parsedExtra)) extraTargets.value = parsedExtra
    }
  } catch {
    targets.value = []
    extraTargets.value = []
  }
}

const filteredCoinResults = computed(() => {
  const q = coinSearchQuery.value.trim().toLowerCase()
  const isSelectedLabel = form.coinId && coins[form.coinId] &&
    coinSearchQuery.value === `${coins[form.coinId].symbol} · ${coins[form.coinId].name}`
  const effectiveQ = isSelectedLabel ? '' : q

  const localItems = Object.entries(coins)
    .map(([id, c]) => ({
      id,
      name: c.name || id,
      symbol: (c.symbol || id).toUpperCase(),
      icon: c.icon || '',
      mint: c.mint || '',
      price: Number(currentPrices[id] || 0),
    }))
    .filter(item =>
      !effectiveQ ||
      item.symbol.toLowerCase().includes(effectiveQ) ||
      item.name.toLowerCase().includes(effectiveQ) ||
      item.id.toLowerCase().includes(effectiveQ) ||
      (item.mint && item.mint.toLowerCase() === effectiveQ)
    )

  if (!effectiveQ) return localItems.slice(0, 25)

  const seen = new Set(localItems.map(i => i.id))
  const merged = [...localItems]
  for (const r of remoteSearchResults.value) {
    if (!seen.has(r.id)) {
      seen.add(r.id)
      merged.push(r)
    }
  }
  return merged.slice(0, 25)
})

function onCoinSearchInput() {
  form.coinId = ''
  coinDropdownOpen.value = true
  const q = coinSearchQuery.value.trim()
  if (searchDebounceTimer) clearTimeout(searchDebounceTimer)
  if (q.length < 2) {
    remoteSearchResults.value = []
    searchingCoins.value = false
    return
  }

  searchingCoins.value = true
  searchDebounceTimer = setTimeout(async () => {
    try {
      const res = await tokensXyzApi.searchAssets(q, 15)
      const list = Array.isArray(res?.results) ? res.results : []
      const mapped = list.map(a => ({
        id: a.assetId,
        name: a.name || a.assetId,
        symbol: (a.symbol || a.assetId).toUpperCase(),
        icon: a.imageUrl || a.primaryVariant?.market?.logoURI || '',
        mint: a.primaryVariant?.mint || '',
        price: Number(a.stats?.price ?? a.primaryVariant?.market?.price ?? 0),
      }))

      if (mapped.length === 0 && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(q)) {
        const resolved = await tokensXyzApi.resolveAsset({ mint: q }).catch(() => null)
        if (resolved?.assetId) {
          mapped.push({
            id: resolved.assetId,
            name: resolved.name || resolved.assetId,
            symbol: (resolved.symbol || resolved.assetId).toUpperCase(),
            icon: resolved.imageUrl || resolved.primaryVariant?.market?.logoURI || '',
            mint: resolved.primaryVariant?.mint || q,
            price: Number(resolved.stats?.price ?? resolved.primaryVariant?.market?.price ?? 0),
          })
        }
      }
      remoteSearchResults.value = mapped
    } catch {
      remoteSearchResults.value = []
    } finally {
      searchingCoins.value = false
    }
  }, 250)
}

function selectCoin(item) {
  coins[item.id] = {
    name: item.name,
    symbol: item.symbol,
    icon: item.icon,
    mint: item.mint || '',
  }
  if (item.price > 0) currentPrices[item.id] = item.price
  form.coinId = item.id
  coinSearchQuery.value = `${item.symbol} · ${item.name}`
  coinDropdownOpen.value = false
}

function clearSelectedCoin() {
  form.coinId = ''
  coinSearchQuery.value = ''
  remoteSearchResults.value = []
  coinDropdownOpen.value = true
}

function closeCoinDropdownDelayed() {
  setTimeout(() => { coinDropdownOpen.value = false }, 150)
}

function clearForm(){ form.coinId=''; coinSearchQuery.value=''; remoteSearchResults.value=[]; form.targetAmount=null; form.currentAmount=0; form.listType='main' }

function addTarget(){
  if(!form.coinId || !form.targetAmount || form.targetAmount<=0){ showMessage(t('tg.errorInvalidTarget'), 'error'); return }
  const newTarget = { id: Date.now(), coinId: form.coinId, targetAmount: form.targetAmount, currentAmount: form.currentAmount || 0, initialPrice: currentPrices[form.coinId] || 0 }
  
  if (form.listType === 'main') {
    targets.value.push(newTarget)
  } else {
    extraTargets.value.push(newTarget)
  }
  
  saveTargetsToLocalStorage(); clearForm(); showMessage(t('tg.targetAdded'))
}

function toggleDropdown(id){ openDropdown.value = openDropdown.value===id? null : id }

function sortTargets(list, sortBy){
  activeSort.value = sortBy
  if(sortBy==='progress') targets.value = [...targets.value].sort((a,b)=> (b.currentAmount/b.targetAmount)-(a.currentAmount/a.targetAmount))
  if(sortBy==='value') targets.value = [...targets.value].sort((a,b)=> (b.currentAmount*(currentPrices[b.coinId]||0)) - (a.currentAmount*(currentPrices[a.coinId]||0)))
  if(sortBy==='date') targets.value = [...targets.value].sort((a,b)=> b.id - a.id)
}

function currentValueUSD(t){ return (t.currentAmount * (currentPrices[t.coinId] || 0)) }
function targetValueUSD(t){ return (t.targetAmount * (currentPrices[t.coinId] || 0)) }
function unrealizedPL(t){ const initial = (t.currentAmount * (t.initialPrice||0)); return currentValueUSD(t) - initial }
function coinColor(t){ 
  const symbol = coins[t.coinId]?.symbol?.toLowerCase() || 'default'; 
  const COIN_COLORS = { 
    'btc': '#F7931A', 'eth': '#627EEA', 'sol': '#14F195', 'bnb': '#F3BA2F',
    'ada': '#0052FF', 'usdt': '#26A17B', 'xrp': '#D1D5DB', 'xlm': '#E5E7EB',
    'dot': '#E6007A', 'matic': '#8247E5', 'avax': '#E84142', 'link': '#2A5ADA',
    'uni': '#FF007A', 'trx': '#FF0013', 'doge': '#C2A633', 'ltc': '#345D9D',
    'shib': '#FFA100', 'atom': '#2E3148', 'near': '#5BC691', 'ftm': '#1969FF',
    'default': '#00C0FF'
  }; 
  return COIN_COLORS[symbol] || COIN_COLORS['default'];
}

async function fetchPrices(){
  // Only fetch prices for coins that are actually in targets
  const targetCoinIds = [...new Set([...targets.value, ...extraTargets.value].map(t => t.coinId).filter(Boolean))]
  if(targetCoinIds.length === 0) return

  try{
    const mintToCoinIds = new Map()
    const unresolvedIds = []

    for (const coinId of targetCoinIds) {
      const mint = coins[coinId]?.mint
      if (mint) {
        if (!mintToCoinIds.has(mint)) mintToCoinIds.set(mint, [])
        mintToCoinIds.get(mint).push(coinId)
      } else {
        unresolvedIds.push(coinId)
      }
    }

    if (mintToCoinIds.size > 0) {
      const snapshots = await tokensXyzApi.getMarketSnapshots([...mintToCoinIds.keys()])
      if (Array.isArray(snapshots)) {
        for (const item of snapshots) {
          const px = Number(item?.token?.price)
          if (!Number.isFinite(px) || px <= 0) continue
          const matchedIds = mintToCoinIds.get(item.address) || []
          for (const cid of matchedIds) currentPrices[cid] = px
        }
      }
    }

    if (unresolvedIds.length > 0) {
      await Promise.allSettled(
        unresolvedIds.map(async (coinId) => {
          const detail = await tokensXyzApi.getAssetDetail(coinId, 'markets')
          const px = Number(detail?.stats?.price ?? detail?.primaryVariant?.market?.price)
          if (Number.isFinite(px) && px > 0) currentPrices[coinId] = px
          if (detail && !coins[coinId]) {
            coins[coinId] = {
              name: detail.name || coinId,
              symbol: (detail.symbol || coinId).toUpperCase(),
              icon: detail.imageUrl || detail.primaryVariant?.market?.logoURI || '',
              mint: detail.primaryVariant?.mint || ''
            }
          }
        })
      )
    }
  }catch(e){ console.error('fetchPrices',e) }
}

function exportTargets() {
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(
    JSON.stringify({
      targets: targets.value,
      extraTargets: extraTargets.value
    }, null, 2)
  )
  const downloadAnchor = document.createElement('a')
  downloadAnchor.setAttribute("href", dataStr)
  downloadAnchor.setAttribute("download", "targetsfi-targets.json")
  document.body.appendChild(downloadAnchor)
  downloadAnchor.click()
  downloadAnchor.remove()
}

function importTargets(event) {
  const file = event.target.files[0]
  if (!file) return

  const reader = new FileReader()
  reader.onload = async (e) => {
    try {
      const parsed = JSON.parse(e.target.result)
      
      const loadedTargets = parsed.targets
      const loadedExtraTargets = parsed.extraTargets || []

      if (!Array.isArray(loadedTargets)) {
        showMessage(t('tg.importEmpty'), 'error')
        return
      }

      targets.value = loadedTargets
      extraTargets.value = loadedExtraTargets

      saveTargetsToLocalStorage()
      await fetchPrices()
      showMessage(t('tg.importSuccess'), 'success')
    } catch (err) {
      console.error(err)
      showMessage(t('tg.importError'), 'error')
    }
    // Reset file input value so same file can be selected again
    event.target.value = ''
  }
  reader.readAsText(file)
}

async function refreshRustPortfolioSummary() {
  if (!targets.value.length) {
    portfolioSummary.value = null
    return
  }
  const assets = targets.value.map((tgt) => {
    const px = Number(currentPrices[tgt.coinId] || 0)
    const curAmt = Math.max(0, Number(tgt.currentAmount || 0))
    const tgtAmt = Math.max(0, Number(tgt.targetAmount || 0))
    const qty = curAmt > 0 ? curAmt : 1
    const curPx = curAmt > 0 ? px : 0
    const tgtPx = curAmt > 0 ? px * (tgtAmt / curAmt) : px * tgtAmt
    return {
      id: String(tgt.id),
      symbol: coins[tgt.coinId]?.symbol || tgt.coinId.toUpperCase(),
      current_price_usd: curPx,
      qty,
      target_price_usd: tgtPx,
      cost_basis_usd: curAmt * Number(tgt.initialPrice || 0),
    }
  })
  try {
    portfolioSummary.value = await rustApi.evaluateTargets(assets)
  } catch {
    let totalCur = 0
    let totalTgt = 0
    let totalCost = 0
    for (const tgt of targets.value) {
      const px = Number(currentPrices[tgt.coinId] || 0)
      totalCur += (tgt.currentAmount || 0) * px
      totalTgt += (tgt.targetAmount || 0) * px
      totalCost += (tgt.currentAmount || 0) * (tgt.initialPrice || 0)
    }
    portfolioSummary.value = {
      total_current_usd: totalCur,
      total_target_usd: totalTgt,
      total_cost_usd: totalCost,
      total_unrealized_pnl_usd: totalCur - totalCost,
      overall_progress_pct: totalTgt > 0 ? Math.min(100, (totalCur / totalTgt) * 100) : 0,
    }
  }
}

async function syncSolanaWalletTargets() {
  syncingWallet.value = true
  try {
    if (!protocolStore.walletAddress) {
      const ok = await protocolStore.connectExtensionWallet('auto')
      if (!ok) {
        showMessage(protocolStore.lastError || 'Connect your Solana wallet first.', 'error')
        return
      }
    }
    await protocolStore.refreshBalances()
    const phx = await fetchTraderRiskState(protocolStore.walletAddress).catch(() => null)
    const solBal = Number(protocolStore.solAmount || 0)
    const usdcBal = Number(phx?.equityUsd ?? 0)

    const upsert = (coinId, amount, defaultTarget) => {
      const idx = targets.value.findIndex((item) => item.coinId === coinId)
      if (idx >= 0) {
        targets.value[idx].currentAmount = Number(amount.toFixed(4))
      } else if (amount > 0) {
        targets.value.push({
          id: Date.now() + Math.floor(Math.random() * 1000),
          coinId,
          targetAmount: Math.max(defaultTarget, Math.ceil(amount * 2)),
          currentAmount: Number(amount.toFixed(4)),
          initialPrice: currentPrices[coinId] || (coinId === 'usd-coin' ? 1 : 0),
        })
      }
    }
    if (solBal >= 0) upsert('solana', solBal, 10)
    if (usdcBal > 0) upsert('usd-coin', usdcBal, 1000)

    saveTargetsToLocalStorage()
    await fetchPrices()
    await refreshRustPortfolioSummary()
    showMessage(`Wallet sincronizada: ${solBal.toFixed(2)} SOL · $${usdcBal.toFixed(2)} Phoenix USDC`, 'success')
  } catch (err) {
    showMessage(err?.message || 'Unable to sync Solana/Phoenix', 'error')
  } finally {
    syncingWallet.value = false
  }
}

watch(
  [targets, () => Object.keys(currentPrices).length],
  () => { refreshRustPortfolioSummary() },
  { deep: true },
)

let priceTimer = null
onMounted(async () => {
  await fetchCoinList()
  loadTargetsFromLocalStorage()
  await fetchPrices()
  await refreshRustPortfolioSummary()
  priceTimer = setInterval(fetchPrices, 300000)
})
onBeforeUnmount(() => {
  if (priceTimer) clearInterval(priceTimer)
  if (searchDebounceTimer) clearTimeout(searchDebounceTimer)
})
</script>

<style scoped>
.target-card {
  background-color: #10131A;
  transition: transform 0.25s var(--transition-smooth), box-shadow 0.25s ease;
  animation: fadeInUp 0.4s var(--transition-smooth) backwards;
}
.target-card:hover {
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.5);
}

.form-card {
  transition: box-shadow 0.3s ease;
}
.form-card:focus-within {
  box-shadow: 0 0 0 1px var(--accent-subtle), 0 8px 32px rgba(0, 0, 0, 0.4);
}

.progress-container {
  height: 10px;
  background: rgba(255, 255, 255, 0.04);
  border-radius: 10px;
  overflow: hidden;
}
.progress-bar-fill {
  height: 100%;
  border-radius: 10px;
  transition: width 0.8s cubic-bezier(0.16, 1, 0.3, 1);
  position: relative;
}
.progress-bar-fill::after {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.15) 50%, transparent 100%);
  animation: shimmerBar 2s infinite;
}

@keyframes shimmerBar {
  0% { transform: translateX(-100%); }
  100% { transform: translateX(200%); }
}

@keyframes fadeInUp {
  from { opacity: 0; transform: translateY(12px); }
  to { opacity: 1; transform: translateY(0); }
}

.dropdown-menu {
  background-color: var(--dark-card) !important;
  border: 1px solid rgba(255, 255, 255, 0.1) !important;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.6) !important;
}
.dropdown-menu button {
  color: var(--text) !important;
}

/* Sort buttons */
.sort-btn {
  padding: 4px 10px;
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.06);
  color: var(--muted);
  transition: all 0.2s ease;
}
.sort-btn:hover {
  background: rgba(255, 255, 255, 0.08);
  color: var(--text);
}
.sort-btn.active {
  background: var(--accent-subtle);
  color: var(--accent-light);
  border-color: rgba(37, 99, 235, 0.2);
}

/* Empty State */
.empty-state {
  background: radial-gradient(ellipse at center, rgba(37, 99, 235, 0.06) 0%, transparent 70%);
  border: 1px dashed rgba(255, 255, 255, 0.08);
}
.empty-icon {
  font-size: 48px;
  animation: floatEmoji 3s ease-in-out infinite;
}

@keyframes floatEmoji {
  0%, 100% { transform: translateY(0) scale(1); }
  50% { transform: translateY(-8px) scale(1.05); }
}

/* Toast Messages */
.toast-message {
  animation: slideInUp 0.3s var(--transition-smooth);
}
.toast-success {
  background: rgba(16, 185, 129, 0.1);
  border: 1px solid rgba(16, 185, 129, 0.2);
  color: var(--success);
}
.toast-error {
  background: rgba(239, 68, 68, 0.1);
  border: 1px solid rgba(239, 68, 68, 0.2);
  color: var(--danger);
}

@keyframes slideInUp {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}

/* Vue Transitions */
.toast-enter-active { animation: slideInUp 0.3s ease; }
.toast-leave-active { animation: slideInUp 0.2s ease reverse; }

.dropdown-enter-active { animation: fadeInUp 0.15s ease; }
.dropdown-leave-active { transition: opacity 0.15s ease; opacity: 0; }

.modal-enter-active { transition: opacity 0.15s ease; }
.modal-enter-from { opacity: 0; }
.modal-leave-active { transition: opacity 0.1s ease; }
.modal-leave-to { opacity: 0; }

/* List transitions for Target cards */
.list-move,
.list-enter-active,
.list-leave-active {
  transition: all 0.4s ease;
}
.list-enter-from,
.list-leave-to {
  opacity: 0;
  transform: scale(0.95) translateY(10px);
}
.list-leave-active {
  z-index: 0;
}

.coin-icon {
  transition: transform 0.2s ease;
}
.target-card:hover .coin-icon {
  transform: scale(1.1);
}
</style>
