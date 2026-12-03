<template>
  <div
    v-if="position"
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
    @click.self="emit('close')"
  >
    <div class="w-full max-w-[390px] rounded-2xl bg-[#11141C] border border-white/[0.1] shadow-2xl p-4 space-y-3.5 text-white">
      <!-- Header -->
      <div class="flex items-center justify-between">
        <h3 class="text-sm font-bold tracking-tight">Share Position</h3>
        <button
          @click="emit('close')"
          class="w-7 h-7 rounded-lg hover:bg-white/[0.08] text-zinc-400 hover:text-white flex items-center justify-center transition-colors"
          aria-label="Close"
        >
          ✕
        </button>
      </div>

      <!-- Mode Toggle: % ROI | USDC -->
      <div class="inline-flex p-0.5 rounded-lg bg-[#090B0F] border border-white/[0.08] text-xs font-mono">
        <button
          @click="displayMode = 'roi'"
          class="px-3 py-1 rounded-md font-semibold transition-colors"
          :class="displayMode === 'roi' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40' : 'text-zinc-400 hover:text-white border border-transparent'"
        >
          % ROI
        </button>
        <button
          @click="displayMode = 'usd'"
          class="px-3 py-1 rounded-md font-semibold transition-colors"
          :class="displayMode === 'usd' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40' : 'text-zinc-400 hover:text-white border border-transparent'"
        >
          USDC
        </button>
      </div>

      <!-- Visual PnL Card Preview -->
      <div
        class="relative rounded-2xl overflow-hidden border p-5 space-y-4"
        :class="isPositive
          ? 'bg-gradient-to-br from-[#0B1D17] via-[#0E151B] to-[#0B0E14] border-emerald-500/25'
          : 'bg-gradient-to-br from-[#231016] via-[#151118] to-[#0B0E14] border-rose-500/25'"
      >
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <img src="/logos/targetsfi-blanco.png" alt="TargetsFi" class="w-4 h-4 object-contain" />
            <span class="text-xs font-bold tracking-wider uppercase text-zinc-200">TargetsFi</span>
            <span class="text-[10px] font-mono text-zinc-500">× Phoenix</span>
          </div>
          <span class="text-[10px] font-mono text-zinc-500">targetsfi.app</span>
        </div>

        <div class="flex items-center gap-2">
          <span class="text-lg font-extrabold tracking-tight text-white">{{ position.symbol }}</span>
          <span
            class="px-2 py-0.5 rounded text-[10.5px] font-bold"
            :class="position.side === 'LONG' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'"
          >
            {{ position.side === 'LONG' ? 'Long' : 'Short' }}
          </span>
          <span class="px-2 py-0.5 rounded bg-white/[0.08] text-zinc-300 text-[10.5px] font-mono font-bold">
            {{ effLeverageLabel }}
          </span>
        </div>

        <div
          class="text-4xl font-extrabold font-mono tabular-nums tracking-tight leading-none"
          :class="isPositive ? 'text-emerald-400' : 'text-rose-400'"
        >
          {{ headlineMetric }}
        </div>

        <div class="grid grid-cols-2 gap-4 pt-1 font-mono tabular-nums">
          <div>
            <div class="text-[10px] font-sans text-zinc-400">Entry Price</div>
            <div class="text-sm font-bold text-white mt-0.5">${{ formatPrice(position.entryPrice) }}</div>
          </div>
          <div>
            <div class="text-[10px] font-sans text-zinc-400">Mark Price</div>
            <div class="text-sm font-bold text-white mt-0.5">${{ formatPrice(markPrice) }}</div>
          </div>
        </div>

        <div v-if="showReferral" class="rounded-xl bg-black/35 border border-white/[0.08] px-3 py-2 flex items-center justify-between">
          <div>
            <div class="text-[9.5px] text-zinc-400">Referral code</div>
            <div class="text-xs font-mono font-bold text-white tracking-wider">{{ referralCode }}</div>
          </div>
          <span class="text-[10px] font-mono text-emerald-300/80">Phoenix Perps</span>
        </div>
      </div>

      <!-- Show Referral Toggle -->
      <label class="flex items-center justify-between text-xs text-zinc-300 cursor-pointer select-none">
        <span>Show referral code</span>
        <input v-model="showReferral" type="checkbox" class="accent-emerald-400 w-4 h-4 rounded" />
      </label>

      <!-- Actions: Copy PNG | Save PNG -->
      <div class="grid grid-cols-2 gap-2.5">
        <button
          @click="copyCardImage"
          :disabled="exporting"
          class="h-10 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-bold text-white flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
        >
          <span>{{ copiedMsg || 'Copy' }}</span>
        </button>
        <button
          @click="downloadCardImage"
          :disabled="exporting"
          class="h-10 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-xs font-bold text-[#090B0F] flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
        >
          <span>Save PNG</span>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { PHOENIX_DEFAULT_REFERRAL_CODE } from '../core/phoenix/PhoenixNativeService.js'

const props = defineProps({
  position: { type: Object, default: null },
  equityUsd: { type: Number, default: 0 },
  liveMid: { type: Number, default: 0 },
  referralCode: { type: String, default: PHOENIX_DEFAULT_REFERRAL_CODE },
})

const emit = defineEmits(['close'])

const displayMode = ref('roi')
const showReferral = ref(true)
const exporting = ref(false)
const copiedMsg = ref('')

const markPrice = computed(() => {
  if (!props.position) return 0
  return props.liveMid > 0 ? props.liveMid : Number(props.position.markPrice || props.position.entryPrice || 0)
})

const pnlUsd = computed(() => {
  if (!props.position) return 0
  const entry = Number(props.position.entryPrice || 0)
  const size = Number(props.position.size || 0)
  if (entry > 0 && size > 0 && markPrice.value > 0) {
    return props.position.side === 'LONG' ? (markPrice.value - entry) * size : (entry - markPrice.value) * size
  }
  return Number(props.position.unrealizedPnl || 0)
})

const effLeverage = computed(() => {
  if (!props.position) return 1
  const notional = Number(props.position.notionalUsd || 0)
  const eq = Number(props.equityUsd || 0)
  if (notional > 0 && eq > 0) return Math.max(1, notional / eq)
  return 1
})

const effLeverageLabel = computed(() => `${effLeverage.value.toFixed(1)}x`)

const roiPct = computed(() => {
  if (!props.position) return 0
  const eq = Number(props.equityUsd || 0)
  if (eq > 0) return (pnlUsd.value / eq) * 100
  const notional = Number(props.position.notionalUsd || 0)
  return notional > 0 ? (pnlUsd.value / notional) * 100 : 0
})

const isPositive = computed(() => pnlUsd.value >= 0)

const headlineMetric = computed(() => {
  if (displayMode.value === 'usd') {
    return `${pnlUsd.value >= 0 ? '+' : '-'}$${Math.abs(pnlUsd.value).toFixed(2)}`
  }
  const arrow = isPositive.value ? '↑' : '↓'
  return `${roiPct.value >= 0 ? '+' : ''}${roiPct.value.toFixed(2)}% ${arrow}`
})

function formatPrice(px) {
  const n = Number(px) || 0
  if (n >= 1000) return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  if (n >= 10) return n.toFixed(2)
  return n.toFixed(4)
}

function renderCardToBlob() {
  return new Promise((resolve) => {
    const w = 720
    const h = showReferral.value ? 460 : 380
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return resolve(null)

    const grad = ctx.createLinearGradient(0, 0, w, h)
    if (isPositive.value) {
      grad.addColorStop(0, '#0B241C')
      grad.addColorStop(0.55, '#0E161E')
      grad.addColorStop(1, '#090B0F')
    } else {
      grad.addColorStop(0, '#2B1018')
      grad.addColorStop(0.55, '#17111A')
      grad.addColorStop(1, '#090B0F')
    }
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, w, h)

    ctx.strokeStyle = isPositive.value ? 'rgba(16,185,129,0.35)' : 'rgba(244,63,94,0.35)'
    ctx.lineWidth = 3
    ctx.strokeRect(1.5, 1.5, w - 3, h - 3)

    // Brand header
    ctx.fillStyle = '#E4E4E7'
    ctx.font = 'bold 20px system-ui, sans-serif'
    ctx.fillText('TARGETSFI × PHOENIX', 40, 56)
    ctx.fillStyle = '#71717A'
    ctx.font = '16px ui-monospace, monospace'
    ctx.textAlign = 'right'
    ctx.fillText('targetsfi.app', w - 40, 56)
    ctx.textAlign = 'left'

    // Symbol + Side + Leverage
    ctx.fillStyle = '#FFFFFF'
    ctx.font = 'bold 34px system-ui, sans-serif'
    const symTxt = String(props.position.symbol || '')
    ctx.fillText(symTxt, 40, 122)
    const symW = ctx.measureText(symTxt).width
    const sideX = 40 + symW + 16
    ctx.fillStyle = props.position.side === 'LONG' ? 'rgba(16,185,129,0.22)' : 'rgba(244,63,94,0.22)'
    ctx.fillRect(sideX, 95, 76, 32)
    ctx.fillStyle = props.position.side === 'LONG' ? '#34D399' : '#FB7185'
    ctx.font = 'bold 18px system-ui, sans-serif'
    ctx.fillText(props.position.side === 'LONG' ? 'Long' : 'Short', sideX + 14, 117)

    ctx.fillStyle = 'rgba(255,255,255,0.1)'
    ctx.fillRect(sideX + 86, 95, 72, 32)
    ctx.fillStyle = '#D4D4D8'
    ctx.font = 'bold 17px ui-monospace, monospace'
    ctx.fillText(effLeverageLabel.value, sideX + 100, 117)

    // Big PnL headline
    ctx.fillStyle = isPositive.value ? '#34D399' : '#FB7185'
    ctx.font = 'bold 68px ui-monospace, monospace'
    ctx.fillText(headlineMetric.value, 40, 218)

    // Entry & Mark prices
    ctx.fillStyle = '#A1A1AA'
    ctx.font = '16px system-ui, sans-serif'
    ctx.fillText('Entry Price', 40, 276)
    ctx.fillText('Mark Price', 270, 276)
    ctx.fillStyle = '#FFFFFF'
    ctx.font = 'bold 26px ui-monospace, monospace'
    ctx.fillText(`$${formatPrice(props.position.entryPrice)}`, 40, 310)
    ctx.fillText(`$${formatPrice(markPrice.value)}`, 270, 310)

    if (showReferral.value) {
      ctx.fillStyle = 'rgba(0,0,0,0.4)'
      ctx.fillRect(40, 348, w - 80, 76)
      ctx.strokeStyle = 'rgba(255,255,255,0.12)'
      ctx.lineWidth = 1.5
      ctx.strokeRect(40, 348, w - 80, 76)
      ctx.fillStyle = '#A1A1AA'
      ctx.font = '15px system-ui, sans-serif'
      ctx.fillText('Referral code', 58, 376)
      ctx.fillStyle = '#FFFFFF'
      ctx.font = 'bold 24px ui-monospace, monospace'
      ctx.fillText(props.referralCode, 58, 408)
    }

    canvas.toBlob((blob) => resolve(blob), 'image/png')
  })
}

async function copyCardImage() {
  if (!props.position) return
  exporting.value = true
  try {
    const blob = await renderCardToBlob()
    if (blob && typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      copiedMsg.value = 'Copied PNG!'
    } else {
      const txt = `${props.position.symbol} ${props.position.side} (${effLeverageLabel.value}) ${headlineMetric.value} | Entry $${formatPrice(props.position.entryPrice)} · Mark $${formatPrice(markPrice.value)}${showReferral.value ? ` | Ref: ${props.referralCode}` : ''}`
      await navigator.clipboard.writeText(txt)
      copiedMsg.value = 'Copied text!'
    }
    setTimeout(() => { copiedMsg.value = '' }, 2000)
  } catch {
    copiedMsg.value = 'Copy failed'
    setTimeout(() => { copiedMsg.value = '' }, 2000)
  } finally {
    exporting.value = false
  }
}

async function downloadCardImage() {
  if (!props.position) return
  exporting.value = true
  try {
    const blob = await renderCardToBlob()
    if (!blob) return
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `targetsfi-${props.position.symbol}-${props.position.side.toLowerCase()}.png`
    a.click()
    URL.revokeObjectURL(url)
  } finally {
    exporting.value = false
  }
}
</script>
