import { defineStore } from 'pinia'
import { ref, watch } from 'vue'

const STORAGE_KEY = 'targetsfi_trader_profile'

function loadFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export const useTraderStore = defineStore('trader', () => {
  const saved = loadFromStorage()

  // ── Core profile (persisted) ──────────────────────────────────────────────
  const balance        = ref(saved?.balance        ?? 10000)
  const riskPercent    = ref(saved?.riskPercent    ?? 1)
  const preferredPair  = ref(saved?.preferredPair  ?? 'BTC')
  const preferredLeverage = ref(saved?.preferredLeverage ?? 5)
  const currency       = ref(saved?.currency       ?? 'USD')

  // ── Cross-tool bridge state (session only, not persisted) ─────────────────
  /** Set by Heatmap / MemeSim, read by calculators on mount */
  const bridgeEntryPrice = ref(null)
  const bridgeStopLoss   = ref(null)
  const bridgeAsset      = ref(null)

  /** Set by MemeSim before navigating to Journal */
  const bridgeJournalPrefill = ref(null)

  // ── Persist core profile on every change ──────────────────────────────────
  function persist() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      balance:            balance.value,
      riskPercent:        riskPercent.value,
      preferredPair:      preferredPair.value,
      preferredLeverage:  preferredLeverage.value,
      currency:           currency.value,
    }))
  }

  watch([balance, riskPercent, preferredPair, preferredLeverage, currency], persist, { deep: true })

  // ── Actions ───────────────────────────────────────────────────────────────

  /** Called by Heatmap/MemeSim to bridge a price to a calculator */
  function setBridgePrice(entryPrice, stopLoss = null, asset = null) {
    bridgeEntryPrice.value = entryPrice
    bridgeStopLoss.value   = stopLoss
    bridgeAsset.value      = asset
  }

  /** Called after the target calculator has consumed the bridged price */
  function clearBridgePrice() {
    bridgeEntryPrice.value = null
    bridgeStopLoss.value   = null
    bridgeAsset.value      = null
  }

  /** Set Journal prefill from MemeSim (token, entry, TPs, size) */
  function setJournalPrefill(data) {
    bridgeJournalPrefill.value = data
  }

  function clearJournalPrefill() {
    bridgeJournalPrefill.value = null
  }

  /** Reset profile to defaults */
  function resetProfile() {
    balance.value           = 10000
    riskPercent.value       = 1
    preferredPair.value     = 'BTC'
    preferredLeverage.value = 5
    currency.value          = 'USD'
    persist()
  }

  return {
    // State
    balance,
    riskPercent,
    preferredPair,
    preferredLeverage,
    currency,
    bridgeEntryPrice,
    bridgeStopLoss,
    bridgeAsset,
    bridgeJournalPrefill,
    // Actions
    setBridgePrice,
    clearBridgePrice,
    setJournalPrefill,
    clearJournalPrefill,
    resetProfile,
  }
})
