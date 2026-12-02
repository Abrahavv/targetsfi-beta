<template>
  <section id="exit-lab" class="min-h-[calc(100vh-48px)] w-full bg-[#090B0F] text-white">
    <div class="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-6">

      <!-- Top Bar: Title + Universal DexScreener Search + Share -->
      <div class="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <div class="text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-500">
            SOLANA STONKFUN · LIVE
          </div>
          <h1 class="text-2xl sm:text-3xl font-bold tracking-tight text-white mt-0.5">
            Target Stonks
          </h1>
        </div>

        <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
          <div class="relative flex-1 lg:w-[360px]">
            <input
              v-model="searchQuery"
              @input="onSearchInput"
              @keydown.enter.prevent="runSearch"
              type="text"
              placeholder="Search Solana token or paste mint address..."
              aria-label="Search token or Contract Address on DexScreener"
              class="w-full h-10 pl-3.5 pr-9 rounded-full bg-[#0A0A0D] border border-white/[0.10] focus:border-white/40 text-xs font-mono text-white placeholder-zinc-500 outline-none transition-colors"
            />
            <button
              v-if="searchQuery"
              @click="clearSearch"
              aria-label="Clear search"
              class="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white text-xs font-mono"
            >
              ×
            </button>
          </div>

          <button
            @click="copyPlanUrl"
            class="h-10 px-4 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.10] text-xs font-semibold text-zinc-200 transition-colors shrink-0"
          >
            {{ copiedLink ? 'Link Copied' : 'Share Plan' }}
          </button>
        </div>
      </div>

      <!-- Live Market Strip -->
      <div class="space-y-3">
        <div class="flex flex-wrap items-center justify-end gap-2">

          <button
            @click="loadTrending"
            :disabled="loadingFeed"
            class="text-[11px] font-mono text-zinc-500 hover:text-white disabled:opacity-40 transition-colors"
          >
            {{ loadingFeed ? 'Updating...' : 'Refresh Live ↻' }}
          </button>
        </div>

        <!-- Compact Horizontal Token Selector Strip -->
        <div v-if="loadingFeed && tokens.length === 0" class="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <div v-for="n in 5" :key="n" class="h-14 rounded-xl bg-[#08080A] border border-white/[0.06] animate-pulse"></div>
        </div>

        <div v-else-if="tokens.length > 0" class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          <button
            v-for="tk in tokens.slice(0, 12)"
            :key="`${tk.chainId}-${tk.address}`"
            @click="selectToken(tk)"
            class="group flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-all"
            :class="selectedToken?.address === tk.address
              ? 'bg-white/[0.08] border-white/40'
              : 'bg-[#060608] border-white/[0.07] hover:border-white/[0.18]'"
          >
            <div class="w-7 h-7 rounded-full bg-[#111115] border border-white/[0.08] flex items-center justify-center text-[10px] font-mono font-bold text-zinc-300 overflow-hidden shrink-0">
              <img
                v-if="tk.imageUrl"
                :src="tk.imageUrl"
                :alt="tk.symbol"
                class="w-full h-full object-cover"
                @error="$event.target.style.display = 'none'"
              />
              <span v-else>{{ tk.symbol.slice(0, 2) }}</span>
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center justify-between gap-1">
                <span class="text-xs font-bold text-white truncate">{{ tk.symbol }}</span>
                <span
                  class="text-[10px] font-mono tabular-nums"
                  :class="tk.change24h >= 0 ? 'text-emerald-400' : 'text-rose-400'"
                >
                  {{ tk.change24h >= 0 ? '+' : '' }}{{ tk.change24h.toFixed(1) }}%
                </span>
              </div>
              <div class="flex items-center justify-between gap-1 text-[10px] font-mono text-zinc-500 mt-0.5">
                <span class="uppercase">{{ tk.chainLabel }}</span>
                <span class="tabular-nums text-zinc-400">${{ formatCompact(tk.marketCapUsd) }}</span>
              </div>
            </div>
          </button>
        </div>

        <div v-else class="py-4 text-xs font-mono text-zinc-500">
          No DexScreener results for "{{ searchQuery }}". Try another ticker or Contract Address.
        </div>
      </div>

      <!-- Main 2-Column Minimalist Exit Workspace -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-2">

        <!-- LEFT (7 cols): Active Token Telemetry + Position Inputs + Exit Ladder -->
        <div class="lg:col-span-7 space-y-6">

          <!-- Active Token Telemetry Strip -->
          <div v-if="selectedToken" class="flex flex-wrap items-center justify-between gap-4 border-y border-white/[0.08] py-4">
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-9 h-9 rounded-full bg-[#111115] border border-white/[0.10] flex items-center justify-center text-xs font-mono font-bold text-white overflow-hidden shrink-0">
                <img
                  v-if="selectedToken.imageUrl"
                  :src="selectedToken.imageUrl"
                  :alt="selectedToken.symbol"
                  class="w-full h-full object-cover"
                  @error="$event.target.style.display = 'none'"
                />
                <span v-else>{{ selectedToken.symbol.slice(0, 2) }}</span>
              </div>
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <span class="text-base font-bold text-white">{{ selectedToken.symbol }}</span>
                  <span class="px-2 py-0.5 rounded-full bg-white/[0.06] text-[10px] font-mono uppercase text-zinc-300">
                    {{ selectedToken.chainLabel }}
                  </span>
                  <a
                    v-if="selectedToken.url"
                    :href="selectedToken.url"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="text-[10px] font-mono text-zinc-500 hover:text-white underline underline-offset-2"
                  >
                    DexScreener ↗
                  </a>
                </div>
                <div class="text-[11px] font-mono text-zinc-500 truncate">
                  {{ shortenAddress(selectedToken.address) }} · {{ selectedToken.dexId }}
                </div>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-5 text-xs font-mono">
              <div>
                <div class="text-white font-bold tabular-nums">${{ formatPrice(selectedToken.priceUsd) }}</div>
                <div class="text-[10px] text-zinc-500 uppercase">PRECIO</div>
              </div>
              <div>
                <div class="text-white font-bold tabular-nums">${{ formatCompact(selectedToken.marketCapUsd) }}</div>
                <div class="text-[10px] text-zinc-500 uppercase">MCAP</div>
              </div>
              <div>
                <div class="text-zinc-300 tabular-nums">${{ formatCompact(selectedToken.liquidityUsd) }}</div>
                <div class="text-[10px] text-zinc-500 uppercase">LIQUIDEZ</div>
              </div>
              <div>
                <div class="text-zinc-300 tabular-nums">${{ formatCompact(selectedToken.volume24hUsd) }}</div>
                <div class="text-[10px] text-zinc-500 uppercase">VOL 24H</div>
              </div>
            </div>
          </div>

          <!-- Position Parameters -->
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label class="block space-y-1.5">
              <span class="text-[10px] font-mono uppercase tracking-[0.14em] text-zinc-500">Investment (USD)</span>
              <input
                v-model.number="investmentUsd"
                type="number"
                min="1"
                step="50"
                class="w-full h-11 px-3.5 rounded-xl bg-[#08080A] border border-white/[0.10] focus:border-white/40 text-sm font-mono font-bold text-white tabular-nums outline-none"
              />
            </label>

            <label class="block space-y-1.5">
              <span class="text-[10px] font-mono uppercase tracking-[0.14em] text-zinc-500">Entry MC (USD)</span>
              <input
                v-model.number="entryMcUsd"
                type="number"
                min="1000"
                step="10000"
                class="w-full h-11 px-3.5 rounded-xl bg-[#08080A] border border-white/[0.10] focus:border-white/40 text-sm font-mono font-bold text-white tabular-nums outline-none"
              />
            </label>

            <label class="block space-y-1.5">
              <span class="text-[10px] font-mono uppercase tracking-[0.14em] text-zinc-500">Fee + Slippage (%)</span>
              <input
                v-model.number="totalExitFeePct"
                type="number"
                min="0"
                max="25"
                step="0.1"
                class="w-full h-11 px-3.5 rounded-xl bg-[#08080A] border border-white/[0.10] focus:border-white/40 text-sm font-mono font-bold text-white tabular-nums outline-none"
              />
            </label>
          </div>

          <!-- Strategy Presets -->
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-1.5">
              <button
                v-for="p in strategyPresets"
                :key="p.id"
                @click="applyPreset(p.id)"
                class="px-3 py-1.5 rounded-full text-[11px] font-mono font-semibold border transition-colors"
                :class="activePreset === p.id
                  ? 'bg-white text-black border-white'
                  : 'bg-[#08080A] border-white/[0.09] text-zinc-400 hover:text-white'"
              >
                {{ p.label }}
              </button>
            </div>
            <button
              @click="addTranche"
              :disabled="tranches.length >= 6"
              class="text-[11px] font-mono text-zinc-400 hover:text-white disabled:opacity-30 transition-colors"
            >
              + Add Target
            </button>
          </div>

          <!-- Exit Ladder Table -->
          <div class="border border-white/[0.08] rounded-2xl overflow-hidden bg-[#050507]">
            <div class="grid grid-cols-12 gap-2 px-4 py-2.5 border-b border-white/[0.06] text-[10px] font-mono uppercase tracking-[0.12em] text-zinc-500">
              <div class="col-span-2">Level</div>
              <div class="col-span-4">Target MC ($)</div>
              <div class="col-span-2 text-right">Mult</div>
              <div class="col-span-2 text-right">Sell %</div>
              <div class="col-span-2 text-right">Net</div>
            </div>

            <div class="divide-y divide-white/[0.05]">
              <div
                v-for="(row, idx) in trancheRows"
                :key="idx"
                class="grid grid-cols-12 gap-2 items-center px-4 py-2.5 text-xs font-mono"
              >
                <div class="col-span-2 flex items-center gap-2">
                  <span class="text-white font-bold">Target {{ idx + 1 }}</span>
                  <button
                    v-if="tranches.length > 1"
                    @click="removeTranche(idx)"
                    aria-label="Remove tranche"
                    class="text-zinc-600 hover:text-rose-400 text-xs"
                  >
                    ×
                  </button>
                </div>

                <div class="col-span-4">
                  <input
                    v-model.number="tranches[idx].targetMc"
                    type="number"
                    min="1000"
                    step="10000"
                    class="w-full h-8 px-2.5 rounded-lg bg-[#0A0A0D] border border-white/[0.08] focus:border-white/30 text-xs font-mono text-white tabular-nums outline-none"
                  />
                </div>

                <div class="col-span-2 text-right text-zinc-400 tabular-nums">
                  {{ row.mult.toFixed(1) }}x
                </div>

                <div class="col-span-2">
                  <input
                    v-model.number="tranches[idx].sellPct"
                    type="number"
                    min="1"
                    max="100"
                    step="5"
                    class="w-full h-8 px-2 rounded-lg bg-[#0A0A0D] border border-white/[0.08] focus:border-white/30 text-xs font-mono text-right text-white tabular-nums outline-none"
                  />
                </div>

                <div class="col-span-2 text-right font-bold text-emerald-400 tabular-nums">
                  ${{ formatCompact(row.netUsd) }}
                </div>
              </div>
            </div>

            <div class="flex items-center justify-between px-4 py-2.5 border-t border-white/[0.06] bg-[#08080A] text-[11px] font-mono">
              <span class="text-zinc-500">
                Total sold:
                <strong :class="totalSellPct > 100 ? 'text-rose-400' : 'text-white'">{{ totalSellPct }}%</strong>
              </span>
              <span class="text-zinc-500">
                Remaining Moonbag:
                <strong class="text-zinc-300">{{ Math.max(0, 100 - totalSellPct) }}%</strong>
              </span>
            </div>
          </div>
        </div>

        <!-- RIGHT (5 cols): Pure Typography Outcome + Visual Exit Bar + Execution -->
        <div class="lg:col-span-5 flex flex-col justify-between space-y-6 lg:border-l lg:border-white/[0.08] lg:pl-8">

          <div class="space-y-6">
            <!-- Hero Return Readout -->
            <div class="space-y-1 border-b border-white/[0.08] pb-5">
              <div class="text-[10px] font-mono uppercase tracking-[0.16em] text-zinc-500">
                PROJECTED NET RETURN
              </div>
              <div class="text-4xl sm:text-5xl font-mono font-bold tabular-nums tracking-tight text-white">
                ${{ summary.totalNetUsd.toLocaleString('en-US', { maximumFractionDigits: 2 }) }}
              </div>
              <div class="flex items-center gap-3 text-xs font-mono pt-1">
                <span :class="summary.netProfitUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'" class="font-bold tabular-nums">
                  {{ summary.netProfitUsd >= 0 ? '+' : '' }}${{ summary.netProfitUsd.toLocaleString('en-US', { maximumFractionDigits: 2 }) }}
                </span>
                <span class="text-zinc-600">·</span>
                <span :class="summary.roiPct >= 0 ? 'text-emerald-400' : 'text-rose-400'" class="tabular-nums">
                  {{ summary.roiPct >= 0 ? '+' : '' }}{{ summary.roiPct.toFixed(1) }}% ROI
                </span>
                <span class="text-zinc-600">·</span>
                <span class="text-zinc-300 tabular-nums">{{ summary.netMultiple.toFixed(2) }}x</span>
              </div>
            </div>

            <!-- Secondary KPIs -->
            <div class="grid grid-cols-2 gap-4">
              <div>
                <div class="text-lg font-mono font-bold text-white tabular-nums">{{ summary.breakEvenLabel }}</div>
                <div class="text-[10px] font-mono uppercase tracking-[0.14em] text-zinc-500 mt-0.5">BREAK-EVEN</div>
              </div>
              <div class="text-right">
                <div class="text-lg font-mono font-bold text-zinc-200 tabular-nums">{{ Math.max(0, 100 - totalSellPct) }}%</div>
                <div class="text-[10px] font-mono uppercase tracking-[0.14em] text-zinc-500 mt-0.5">MOONBAG</div>
              </div>
            </div>

            <!-- Proportional Visual Distribution Bar -->
            <div class="space-y-2">
              <div class="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.14em] text-zinc-500">
                <span>EXIT DISTRIBUTION</span>
                <span>{{ totalSellPct }}% / 100%</span>
              </div>
              <div class="h-2.5 w-full rounded-full bg-[#111115] overflow-hidden flex gap-0.5">
                <div
                  v-for="(row, idx) in trancheRows"
                  :key="idx"
                  :style="{ width: `${Math.min(100, Math.max(0, row.sellPct))}%` }"
                  :class="barColors[idx % barColors.length]"
                  class="h-full transition-all duration-300"
                ></div>
              </div>
            </div>

            <!-- Liquidity Impact Guard -->
            <div
              v-if="liquidityAlert"
              class="p-3.5 rounded-xl bg-amber-500/[0.08] border border-amber-500/30 text-[11px] font-mono text-amber-300 leading-relaxed"
            >
              {{ liquidityAlert }}
            </div>

            <div
              v-if="totalSellPct > 100"
              class="p-3.5 rounded-xl bg-rose-500/[0.08] border border-rose-500/30 text-[11px] font-mono text-rose-300"
            >
              Total sell allocation cannot exceed 100%.
            </div>
          </div>

          <!-- Action Buttons -->
          <div class="space-y-2.5 pt-2">
            <button
              @click="copyExecutionPlan"
              :disabled="totalSellPct > 100"
              class="w-full h-12 rounded-full bg-white hover:bg-zinc-200 disabled:opacity-40 text-black font-bold text-sm tracking-wide transition-colors"
            >
              {{ copiedPlan ? 'Plan Copied to Clipboard' : 'Copy Exit Plan' }}
            </button>
          </div>

        </div>
      </div>

    </div>
  </section>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'

const strategyPresets = [
  { id: 'single', label: 'Single Target' },
  { id: 'conservative', label: 'Conservative' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'aggressive', label: 'Aggressive' },
  { id: 'moonbag', label: 'Moonbag' },
]

const barColors = [
  'bg-white',
  'bg-emerald-400',
  'bg-amber-400',
  'bg-sky-400',
  'bg-zinc-400',
  'bg-zinc-600',
]

const activeChain = ref('solana')
const activePreset = ref('balanced')
const searchQuery = ref('')
const loadingFeed = ref(false)
const tokens = ref([])
const selectedToken = ref(null)

const investmentUsd = ref(500)
const entryMcUsd = ref(250_000)
const totalExitFeePct = ref(1.0)
const tranches = ref([
  { targetMc: 500_000, sellPct: 35 },
  { targetMc: 1_250_000, sellPct: 30 },
  { targetMc: 2_500_000, sellPct: 20 },
  { targetMc: 5_000_000, sellPct: 10 },
])

const copiedLink = ref(false)
const copiedPlan = ref(false)

let searchDebounce = null
let copyTimer = null

const CHAIN_LABELS = {
  solana: 'SOL',
  ethereum: 'ETH',
  base: 'BASE',
  bsc: 'BSC',
  arbitrum: 'ARB',
  polygon: 'POL',
  sui: 'SUI',
  avalanche: 'AVAX',
  optimism: 'OP',
  ton: 'TON',
}

function normalizePair(p) {
  const address = p?.baseToken?.address || ''
  if (!address) return null
  const chainId = String(p.chainId || 'solana').toLowerCase()
  return {
    address,
    chainId,
    chainLabel: CHAIN_LABELS[chainId] || chainId.slice(0, 4).toUpperCase(),
    dexId: p.dexId || 'dex',
    symbol: p.baseToken?.symbol || 'TOKEN',
    name: p.baseToken?.name || p.baseToken?.symbol || 'Token',
    imageUrl: p.info?.imageUrl || '',
    priceUsd: Number(p.priceUsd || 0),
    marketCapUsd: Number(p.marketCap || p.fdv || 0),
    liquidityUsd: Number(p.liquidity?.usd || 0),
    volume24hUsd: Number(p.volume?.h24 || 0),
    change24h: Number(p.priceChange?.h24 || 0),
    url: p.url || `https://dexscreener.com/${chainId}/${address}`,
  }
}

function dedupePairs(rawPairs, chainFilter) {
  const byKey = new Map()
  for (const p of (Array.isArray(rawPairs) ? rawPairs : [])) {
    const row = normalizePair(p)
    if (!row || row.marketCapUsd <= 0) continue
    if (chainFilter !== 'all' && row.chainId !== chainFilter) continue
    const k = `${row.chainId}:${row.address}`
    const prev = byKey.get(k)
    if (!prev || row.liquidityUsd > prev.liquidityUsd) byKey.set(k, row)
  }
  return [...byKey.values()].sort((a, b) => b.volume24hUsd - a.volume24hUsd)
}

async function fetchDexSearch(q) {
  const clean = q.trim()
  if (!clean) return loadTrending()
  loadingFeed.value = true
  try {
    const res = await fetch(`https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(clean)}`)
    if (!res.ok) return
    const data = await res.json()
    const rows = dedupePairs(data?.pairs || [], activeChain.value)
    tokens.value = rows.slice(0, 10)
    if (rows.length > 0 && (clean.length >= 30 || !selectedToken.value)) {
      selectToken(rows[0])
    }
  } catch {
    tokens.value = []
  } finally {
    loadingFeed.value = false
  }
}

const FEATURED_STONKS_MINTS = [
  '6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx', // $STONK
  '4MMQY9bwkxxTtsK3W227Q5ABT6yFY8Pmn9Ze7wmAXKY8', // $ALLINU
  '8t5C4AWDg4CroMChxdo7rG2e8nJM31QG2GG7Czx9X7x2', // $SNDK (Sand Kitten)
  'HcRLc9VDgjLeK154xDawfb1dmVJ98DoSqcwTHGqiDeJR', // $ZCAT (Anonymous Cat)
  'DEW9dSN6QpWyNthphCpMmAbZP1Q4cEKR9xQXAri98WDP', // $SI (Super Inu)
  'HuAXPyDWDaMYFKuwQHpqL1oPnj93zdzWmtvFGzCeCUa7', // $MASK (Nullmask)
  'B32ocrADBEo1XHsGVnxqP81SaK2NiZkQmmAoTnmT8Ybu', // $BANKROLL
  '8RNUw4N655VSrZKuhGdywhbSMDTrheguFPfxbpE2NZHQ', // $PURR (Hypurr)
  '8RVBk8vxLiUHueLUW1f4izFVqN3nWippLhkohKg6EGkS', // $KNOTS
  '6UtY9iTZMQQ5QZVrbzFnNaJntV7oySm9k97mvwnuZcxr', // $NEARKAT
  'HTmQz7My6MehV7bjhJ6jde8nDND1yvsz68d24LP7YgUQ', // $GP (RuneScape Gold)
  'GWTP6M5bxhaJ1k2Kxvf8hhYaHE6jZMhh4cKzFuCpnc83', // $USEFUL
]

async function loadTrending() {
  loadingFeed.value = true
  try {
    const res = await fetch(`https://api.dexscreener.com/tokens/v1/solana/${FEATURED_STONKS_MINTS.join(',')}`)
    if (!res.ok) {
      tokens.value = []
      return
    }
    const raw = await res.json()
    const rows = dedupePairs(raw, 'solana')
    const order = new Map(FEATURED_STONKS_MINTS.map((m, i) => [m, i]))
    rows.sort((a, b) => (order.get(a.address) ?? 99) - (order.get(b.address) ?? 99))
    tokens.value = rows
    if (rows.length > 0 && (!selectedToken.value || !FEATURED_STONKS_MINTS.includes(selectedToken.value.address))) {
      selectToken(rows[0])
    }
  } catch {
    tokens.value = []
  } finally {
    loadingFeed.value = false
  }
}

function selectChain(chainId) {
  activeChain.value = chainId
  if (searchQuery.value.trim()) fetchDexSearch(searchQuery.value)
  else loadTrending()
}

function onSearchInput() {
  clearTimeout(searchDebounce)
  searchDebounce = setTimeout(() => {
    if (searchQuery.value.trim().length >= 2) fetchDexSearch(searchQuery.value)
    else loadTrending()
  }, 320)
}

function runSearch() {
  clearTimeout(searchDebounce)
  fetchDexSearch(searchQuery.value)
}

function clearSearch() {
  searchQuery.value = ''
  loadTrending()
}

function selectToken(tk) {
  selectedToken.value = tk
  if (tk.marketCapUsd > 0) {
    entryMcUsd.value = Math.round(tk.marketCapUsd)
    applyPreset(activePreset.value)
  }
}

function applyPreset(presetId) {
  activePreset.value = presetId
  const base = Math.max(1000, Number(entryMcUsd.value) || 250_000)
  if (presetId === 'conservative') {
    tranches.value = [
      { targetMc: Math.round(base * 1.5), sellPct: 50 },
      { targetMc: Math.round(base * 2.5), sellPct: 30 },
      { targetMc: Math.round(base * 4.0), sellPct: 20 },
    ]
  } else if (presetId === 'single') {
    tranches.value = [
      { targetMc: Math.round(base * 2), sellPct: 100 },
    ]
  } else if (presetId === 'aggressive') {
    tranches.value = [
      { targetMc: Math.round(base * 3), sellPct: 25 },
      { targetMc: Math.round(base * 8), sellPct: 30 },
      { targetMc: Math.round(base * 15), sellPct: 25 },
      { targetMc: Math.round(base * 30), sellPct: 15 },
    ]
  } else if (presetId === 'moonbag') {
    tranches.value = [
      { targetMc: Math.round(base * 2), sellPct: 50 },
      { targetMc: Math.round(base * 5), sellPct: 20 },
      { targetMc: Math.round(base * 10), sellPct: 10 },
    ]
  } else {
    tranches.value = [
      { targetMc: Math.round(base * 2), sellPct: 35 },
      { targetMc: Math.round(base * 5), sellPct: 30 },
      { targetMc: Math.round(base * 10), sellPct: 20 },
      { targetMc: Math.round(base * 20), sellPct: 10 },
    ]
  }
}

function addTranche() {
  if (tranches.value.length >= 6) return
  const lastMc = tranches.value[tranches.value.length - 1]?.targetMc || entryMcUsd.value * 2
  tranches.value.push({ targetMc: Math.round(lastMc * 2), sellPct: 5 })
}

function removeTranche(idx) {
  if (tranches.value.length <= 1) return
  tranches.value.splice(idx, 1)
}

const totalSellPct = computed(() =>
  tranches.value.reduce((acc, t) => acc + Math.max(0, Number(t.sellPct) || 0), 0)
)

const trancheRows = computed(() => {
  const inv = Math.max(0, Number(investmentUsd.value) || 0)
  const baseMc = Math.max(1, Number(entryMcUsd.value) || 1)
  const feeFactor = Math.max(0, 1 - (Number(totalExitFeePct.value) || 0) / 100)

  return tranches.value.map((t, idx) => {
    const targetMc = Math.max(0, Number(t.targetMc) || 0)
    const sellPct = Math.max(0, Number(t.sellPct) || 0)
    const mult = targetMc / baseMc
    const netUsd = inv * (sellPct / 100) * mult * feeFactor
    return { idx, targetMc, sellPct, mult, netUsd }
  })
})

const summary = computed(() => {
  const inv = Math.max(0, Number(investmentUsd.value) || 0)
  const totalNetUsd = trancheRows.value.reduce((s, r) => s + r.netUsd, 0)
  const netProfitUsd = totalNetUsd - inv
  const roiPct = inv > 0 ? (netProfitUsd / inv) * 100 : 0
  const netMultiple = inv > 0 ? totalNetUsd / inv : 0

  let cum = 0
  let breakEvenLabel = 'Not reached'
  for (const r of trancheRows.value) {
    cum += r.netUsd
    if (cum >= inv && inv > 0) {
      breakEvenLabel = `Target ${r.idx + 1} (${r.mult.toFixed(1)}x)`
      break
    }
  }
  return { totalNetUsd, netProfitUsd, roiPct, netMultiple, breakEvenLabel }
})

const liquidityAlert = computed(() => {
  const lp = selectedToken.value?.liquidityUsd || 0
  if (!lp) return ''
  const maxTranche = Math.max(0, ...trancheRows.value.map((r) => r.netUsd))
  if (maxTranche > lp * 0.02) {
    return `LP Impact: largest tranche ($${formatCompact(maxTranche)}) exceeds 2% of liquidity ($${formatCompact(lp)}). Split it to reduce slippage.`
  }
  return ''
})

async function copyExecutionPlan() {
  const tk = selectedToken.value
  const lines = [
    `Target Stonks · ${tk ? `${tk.symbol} (${tk.chainLabel})` : 'Custom'}`,
    `Entry: $${investmentUsd.value} @ MC $${formatCompact(entryMcUsd.value)}`,
    ...trancheRows.value.map((r, i) => `Target ${i + 1}: ${r.sellPct}% @ $${formatCompact(r.targetMc)} (${r.mult.toFixed(1)}x) -> $${r.netUsd.toFixed(2)}`),
    `Net Return: $${summary.value.totalNetUsd.toFixed(2)} (+${summary.value.roiPct.toFixed(1)}% ROI)`,
  ].join('\n')
  try {
    await navigator.clipboard.writeText(lines)
    copiedPlan.value = true
    clearTimeout(copyTimer)
    copyTimer = setTimeout(() => { copiedPlan.value = false }, 2000)
  } catch { /* ignore */ }
}

async function copyPlanUrl() {
  try {
    const params = new URLSearchParams({
      inv: String(investmentUsd.value),
      mc: String(entryMcUsd.value),
      fee: String(totalExitFeePct.value),
    })
    if (selectedToken.value?.address) params.set('ca', selectedToken.value.address)
    const shareUrl = `${window.location.origin}${window.location.pathname}${window.location.hash.split('?')[0]}?${params.toString()}`
    await navigator.clipboard.writeText(shareUrl)
    copiedLink.value = true
    clearTimeout(copyTimer)
    copyTimer = setTimeout(() => { copiedLink.value = false }, 2000)
  } catch { /* ignore */ }
}

function formatCompact(n) {
  const v = Number(n) || 0
  if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`
  if (v >= 1e3) return `${(v / 1e3).toFixed(1)}K`
  return v.toFixed(0)
}

function formatPrice(p) {
  const v = Number(p) || 0
  if (v === 0) return '0.00'
  if (v >= 1) return v.toFixed(2)
  if (v >= 0.01) return v.toFixed(4)
  return v.toPrecision(3)
}

function shortenAddress(addr) {
  if (!addr || addr.length < 10) return addr || ''
  return `${addr.slice(0, 4)}...${addr.slice(-4)}`
}

onMounted(() => {
  const hashQuery = window.location.hash.split('?')[1]
  if (hashQuery) {
    const p = new URLSearchParams(hashQuery)
    if (p.get('inv')) investmentUsd.value = Number(p.get('inv')) || 500
    if (p.get('mc')) entryMcUsd.value = Number(p.get('mc')) || 250_000
    if (p.get('fee')) totalExitFeePct.value = Number(p.get('fee')) || 1.0
    if (p.get('ca')) {
      searchQuery.value = p.get('ca')
      fetchDexSearch(p.get('ca'))
      return
    }
  }
  loadTrending()
})

onBeforeUnmount(() => {
  clearTimeout(searchDebounce)
  clearTimeout(copyTimer)
})
</script>
