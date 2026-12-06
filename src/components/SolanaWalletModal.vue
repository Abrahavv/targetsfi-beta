<template>
  <div
    v-if="protocolStore.walletModalOpen"
    class="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    @click.self="protocolStore.closeWalletModal()"
  >
    <div class="w-full max-w-sm rounded-2xl bg-[#11151F] border border-white/[0.12] shadow-2xl overflow-hidden">
      <!-- Header -->
      <div class="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
        <div>
          <h3 class="text-sm font-bold text-white tracking-tight">
            {{ protocolStore.walletAddress ? 'Solana Wallet Connected' : 'Connect a wallet on Solana' }}
          </h3>
          <p class="text-[11px] text-zinc-400 mt-0.5">
            {{ protocolStore.walletAddress ? '100% Non-Custodial · Solana Mainnet' : 'Solana Wallet Standard · 100% Non-Custodial' }}
          </p>
        </div>
        <button
          @click="protocolStore.closeWalletModal()"
          class="w-7 h-7 rounded-lg hover:bg-white/[0.08] text-zinc-400 hover:text-white flex items-center justify-center text-xs transition-colors"
        >
          ✕
        </button>
      </div>

      <!-- Connected View -->
      <div v-if="protocolStore.walletAddress" class="p-5 space-y-4">
        <div class="p-3.5 rounded-xl bg-[#090B0F] border border-white/[0.08] space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-[11px] text-zinc-400 uppercase font-semibold">{{ protocolStore.walletProvider || 'Solana' }}</span>
            <span class="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[10px] font-bold">Mainnet</span>
          </div>
          <div class="font-mono text-xs text-white break-all select-all">
            {{ protocolStore.walletAddress }}
          </div>
          <div class="flex items-center justify-between pt-2 border-t border-white/[0.06] text-xs font-mono tabular-nums">
            <span class="text-zinc-400 font-sans">Phoenix Equity</span>
            <span class="text-emerald-400 font-bold">${{ protocolStore.phoenixEquityUsd.toFixed(2) }}</span>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-2">
          <button
            @click="copyAddress"
            class="h-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-xs font-semibold text-zinc-200 transition-colors"
          >
            {{ copied ? 'Copied ✓' : 'Copy Address' }}
          </button>
          <a
            :href="`https://solscan.io/account/${protocolStore.walletAddress}`"
            target="_blank"
            rel="noopener noreferrer"
            class="h-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-xs font-semibold text-zinc-200 flex items-center justify-center transition-colors"
          >
            View on Solscan ↗
          </a>
        </div>

        <button
          v-if="protocolStore.walletMode !== 'connected'"
          @click="handleReconnect"
          :disabled="connectingId === 'reconnect'"
          class="w-full h-10 rounded-xl bg-emerald-400 hover:bg-emerald-300 disabled:opacity-50 text-[#090B0F] text-xs font-bold transition-colors"
        >
          {{ connectingId === 'reconnect' ? 'Awaiting wallet approval...' : 'Reconnect Wallet to Sign' }}
        </button>

        <button
          @click="handleDisconnect"
          class="w-full h-10 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-xs font-bold transition-colors"
        >
          Disconnect Wallet
        </button>
      </div>

      <!-- Connect Selector View: Solflare -> Phantom -> Backpack -->
      <div v-else class="p-4 space-y-2">
        <button
          v-for="w in orderedWallets"
          :key="w.id"
          @click="connectSpecific(w)"
          :disabled="connectingId === w.id"
          class="w-full px-3.5 py-3 rounded-xl bg-[#090B0F] hover:bg-white/[0.06] border border-white/[0.08] hover:border-white/[0.2] flex items-center justify-between transition-all disabled:opacity-50 group"
        >
          <div class="flex items-center gap-3">
            <!-- Official Wallet Standard Icon -->
            <img
              v-if="w.icon"
              :src="w.icon"
              :alt="w.name"
              class="w-8 h-8 rounded-lg object-contain bg-white/[0.04] p-1 border border-white/[0.1] shrink-0"
            />
            <!-- Solflare Fallback Icon -->
            <div v-else-if="w.id === 'solflare'" class="w-8 h-8 rounded-lg bg-[#FC7227]/15 border border-[#FC7227]/35 flex items-center justify-center shrink-0">
              <svg class="w-5 h-5" viewBox="0 0 32 32" fill="none">
                <path d="M16 4L26.5 11.5L16 28L5.5 11.5L16 4Z" fill="#FC7227" />
                <path d="M16 9L21.5 13L16 22L10.5 13L16 9Z" fill="#FFF3E8" />
              </svg>
            </div>
            <!-- Phantom Icon -->
            <div v-else-if="w.id === 'phantom'" class="w-8 h-8 rounded-lg bg-[#AB9FF2]/15 border border-[#AB9FF2]/35 flex items-center justify-center shrink-0">
              <svg class="w-5 h-5" viewBox="0 0 32 32" fill="none">
                <path d="M26.5 15.8C26.5 22.3 20.6 27 12.8 27C8.2 27 5.5 24.4 5.5 20.6C5.5 12.2 12.4 5 20.2 5C24.2 5 26.5 8.1 26.5 15.8Z" fill="#AB9FF2" />
                <circle cx="15.2" cy="14.5" r="1.7" fill="#11151F" />
                <circle cx="20.4" cy="14.5" r="1.7" fill="#11151F" />
              </svg>
            </div>
            <!-- Backpack Icon -->
            <div v-else-if="w.id === 'backpack'" class="w-8 h-8 rounded-lg bg-[#E33E3F]/15 border border-[#E33E3F]/35 flex items-center justify-center shrink-0">
              <svg class="w-5 h-5" viewBox="0 0 32 32" fill="none">
                <path d="M12 8.5C12 6.6 13.8 5 16 5C18.2 5 20 6.6 20 8.5" stroke="#E33E3F" stroke-width="2.4" stroke-linecap="round" />
                <rect x="7" y="9" width="18" height="17.5" rx="5.5" fill="#E33E3F" />
                <circle cx="16" cy="17.5" r="3.2" fill="#11151F" />
              </svg>
            </div>
            <!-- Generic Standard Wallet Icon -->
            <div v-else class="w-8 h-8 rounded-lg bg-white/[0.08] border border-white/[0.14] flex items-center justify-center text-xs font-bold text-white shrink-0">
              {{ w.name.slice(0, 2).toUpperCase() }}
            </div>

            <div class="text-left">
              <div class="text-sm font-bold text-white group-hover:text-emerald-300 transition-colors">{{ w.name }}</div>
              <div class="text-[10.5px] text-zinc-500">
                {{ connectingId === w.id ? 'Awaiting approval...' : w.detected ? 'Extension detected' : 'Install extension ↗' }}
              </div>
            </div>
          </div>

          <span
            class="px-2 py-0.5 rounded-md text-[10px] font-semibold"
            :class="w.detected ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30' : 'bg-white/[0.05] text-zinc-400'"
          >
            {{ w.detected ? 'Detected' : 'Get' }}
          </span>
        </button>

        <div v-if="errorMsg" class="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-300">
          {{ errorMsg }}
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useProtocolStore } from '../stores/protocol.js'
import { detectSolanaWallets } from '../core/domain/SolanaWalletService.js'

const protocolStore = useProtocolStore()
const detectedList = ref([])
const connectingId = ref('')
const errorMsg = ref('')
const copied = ref(false)

const PRIMARY_WALLETS = [
  { id: 'solflare', name: 'Solflare', url: 'https://solflare.com/' },
  { id: 'phantom', name: 'Phantom', url: 'https://phantom.app/' },
  { id: 'backpack', name: 'Backpack', url: 'https://backpack.app/' },
]

function refreshDetected() {
  detectedList.value = detectSolanaWallets()
}

watch(
  () => protocolStore.walletModalOpen,
  (open) => {
    if (open) {
      errorMsg.value = ''
      copied.value = false
      refreshDetected()
      setTimeout(refreshDetected, 150)
    }
  },
  { immediate: true },
)

const orderedWallets = computed(() => {
  const det = detectedList.value
  const findDetected = (primaryId, primaryName) =>
    det.find((d) => d.id === primaryId || d.name.toLowerCase() === primaryName.toLowerCase())

  const list = PRIMARY_WALLETS.map((pw) => {
    const hit = findDetected(pw.id, pw.name)
    return {
      id: pw.id,
      connectId: hit?.id || pw.id,
      name: pw.name,
      url: pw.url,
      icon: hit?.icon || '',
      detected: Boolean(hit),
    }
  })

  for (const extra of det) {
    const norm = extra.name.toLowerCase()
    if (!list.some((x) => x.name.toLowerCase() === norm || x.id === extra.id)) {
      list.push({
        id: extra.id,
        connectId: extra.id,
        name: extra.name,
        url: '',
        icon: extra.icon || '',
        detected: true,
      })
    }
  }
  return list
})

async function connectSpecific(w) {
  errorMsg.value = ''
  if (!w.detected && w.url) {
    window.open(w.url, '_blank', 'noopener,noreferrer')
    return
  }
  connectingId.value = w.id
  try {
    const ok = await protocolStore.connectExtensionWallet(w.connectId)
    if (ok) {
      await protocolStore.refreshPhoenixFunds()
      protocolStore.closeWalletModal()
    } else {
      errorMsg.value = protocolStore.lastError || `No se pudo conectar ${w.name}`
    }
  } catch (err) {
    errorMsg.value = err?.message || `Error conectando ${w.name}`
  } finally {
    connectingId.value = ''
  }
}

async function copyAddress() {
  if (!protocolStore.walletAddress) return
  try {
    await navigator.clipboard.writeText(protocolStore.walletAddress)
    copied.value = true
    setTimeout(() => { copied.value = false }, 1500)
  } catch {}
}

async function handleReconnect() {
  errorMsg.value = ''
  connectingId.value = 'reconnect'
  try {
    const ok = await protocolStore.ensureWalletSigner()
    if (ok) {
      await protocolStore.refreshPhoenixFunds()
      protocolStore.closeWalletModal()
    } else {
      errorMsg.value = protocolStore.lastError || 'No se pudo reconectar la wallet'
    }
  } finally {
    connectingId.value = ''
  }
}

async function handleDisconnect() {
  await protocolStore.disconnectWallet()
  protocolStore.closeWalletModal()
}
</script>
