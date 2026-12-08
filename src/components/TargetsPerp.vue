<template>
  <section id="targets-perp" class="min-h-screen w-full bg-[#090B0F] text-white pb-24 md:pb-10">
    <div class="max-w-[1680px] mx-auto px-2.5 pt-2 space-y-2">

      <!-- 0. Compact Favorites Ribbon (Phoenix Trade Style) -->
      <div
        v-if="favoriteMarketRows.length > 0"
        class="rounded-xl bg-[#10131A]/90 border border-white/[0.07] px-3 py-1.5 flex items-center gap-2 overflow-x-auto no-scrollbar"
      >
        <button
          type="button"
          @click="openMarketPicker('favorites')"
          class="flex items-center gap-1 text-[11px] font-semibold text-zinc-400 hover:text-amber-300 transition-colors shrink-0 pr-1.5 border-r border-white/[0.08]"
          title="Manage Favorites"
        >
          <span class="text-amber-400">★</span>
          <span>Favorites</span>
        </button>

        <button
          v-for="m in favoriteMarketRows"
          :key="`fav_${m.symbol}`"
          type="button"
          @click="selectSymbol(m.symbol)"
          class="flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-[11px] font-mono tabular-nums transition-colors shrink-0 border"
          :class="normalizeSymKey(m.symbol) === normalizeSymKey(selectedSymbol)
            ? 'bg-white/[0.1] border-white/[0.2] text-white font-bold'
            : 'bg-transparent border-transparent text-zinc-300 hover:bg-white/[0.05] hover:text-white'"
        >
          <CoinIcon :symbol="m.symbol" size-class="w-3.5 h-3.5" />
          <span class="font-sans font-semibold">{{ m.symbol }}</span>
          <span
            v-if="m.priceUsd > 0"
            class="text-[10.5px] font-semibold"
            :class="(m.change24hPct || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'"
          >
            {{ (m.change24hPct || 0) >= 0 ? '+' : '' }}{{ (m.change24hPct || 0).toFixed(2) }}%
          </span>
        </button>
      </div>

      <!-- 1. Market Ticker, Symbol Selector Dropdown & Live 24h Stats Bar -->
      <header class="rounded-xl bg-[#10131A] border border-white/[0.08] px-3.5 py-2 flex flex-wrap items-center justify-between gap-3 relative z-30">
        <!-- Left: Star + Symbol Switcher + Max Leverage -->
        <div class="flex items-center gap-2 relative" ref="marketPickerWrap">
          <button
            @click="toggleFavorite(selectedSymbol)"
            class="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-white/[0.06] transition-colors"
            :title="isFavorite(selectedSymbol) ? 'Remove from favorites' : 'Add to favorites'"
          >
            <svg
              class="w-4 h-4 transition-colors"
              :class="isFavorite(selectedSymbol) ? 'text-amber-400' : 'text-zinc-600 hover:text-zinc-300'"
              viewBox="0 0 20 20"
              fill="currentColor"
            >
              <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
            </svg>
          </button>

          <button
            @click="showMarketPicker = !showMarketPicker"
            class="h-9 px-2.5 rounded-xl bg-[#161B26] hover:bg-[#1D2433] border border-white/[0.1] flex items-center gap-2 transition-colors"
          >
            <CoinIcon :symbol="selectedSymbol" size-class="w-5 h-5" />
            <span class="text-sm font-bold text-white tracking-tight">{{ selectedSymbol }}</span>
            <span class="px-1.5 py-0.5 rounded bg-white/[0.08] text-[10px] font-mono font-bold text-zinc-300">
              {{ activeMarket.max_leverage }}x
            </span>
            <svg class="w-3.5 h-3.5 text-zinc-400 transition-transform" :class="showMarketPicker ? 'rotate-180' : ''" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8">
              <path d="M4 6l4 4 4-4" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>

          <!-- Searchable Pro Market Switcher Popover -->
          <div
            v-if="showMarketPicker"
            class="absolute left-0 top-11 w-[460px] max-w-[92vw] rounded-2xl bg-[#11151F] border border-white/[0.12] shadow-2xl p-3 z-50 space-y-2.5"
          >
            <div class="flex items-center gap-2">
              <div class="relative flex-1">
                <input
                  v-model="marketSearch"
                  type="text"
                  placeholder="Search market (BTC, SOL, GOLD, SPY, NVDA...)"
                  class="w-full h-8 pl-8 pr-3 rounded-lg bg-[#090B0F] border border-white/[0.1] text-xs text-white placeholder-zinc-500 outline-none focus:border-emerald-400/50"
                />
                <svg class="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-2.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M17 17l-4-4m1.5-4.5a6 6 0 11-12 0 6 6 0 0112 0z" stroke-linecap="round" />
                </svg>
              </div>
              <button @click="showMarketPicker = false" class="h-8 px-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] text-xs">✕</button>
            </div>

            <!-- Category Tabs -->
            <div class="flex items-center gap-1 overflow-x-auto no-scrollbar text-[11px]">
              <button
                v-for="cat in MARKET_CATEGORIES"
                :key="cat.id"
                @click="marketCategory = cat.id"
                class="px-2.5 py-1 rounded-lg font-semibold transition-colors shrink-0"
                :class="marketCategory === cat.id ? 'bg-white/[0.12] text-white' : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]'"
              >
                {{ cat.label }}
                <span class="text-[10px] text-zinc-500 font-mono ml-0.5">({{ categoryCount(cat.id) }})</span>
              </button>
            </div>

            <!-- Table Header -->
            <div class="grid grid-cols-[1.5fr_1fr_0.9fr_1fr] px-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              <span>Market</span>
              <span class="text-right">Mark</span>
              <span class="text-right">24h %</span>
              <span class="text-right">Vol 24h</span>
            </div>

            <!-- Market Rows -->
            <div class="max-h-72 overflow-y-auto space-y-0.5 pr-0.5">
              <div
                v-for="m in filteredPickerMarkets"
                :key="m.symbol"
                @click="selectSymbol(m.symbol)"
                class="grid grid-cols-[1.5fr_1fr_0.9fr_1fr] items-center px-2 py-1.5 rounded-lg cursor-pointer transition-colors text-xs"
                :class="m.symbol === selectedSymbol ? 'bg-emerald-500/15 border border-emerald-500/30' : 'hover:bg-white/[0.05] border border-transparent'"
              >
                <div class="flex items-center gap-2 min-w-0">
                  <button
                    @click.stop="toggleFavorite(m.symbol)"
                    class="p-0.5 rounded hover:bg-white/[0.08]"
                    :title="isFavorite(m.symbol) ? 'Remove favorite' : 'Add favorite'"
                  >
                    <svg class="w-3.5 h-3.5" :class="isFavorite(m.symbol) ? 'text-amber-400' : 'text-zinc-600 hover:text-zinc-400'" viewBox="0 0 20 20" fill="currentColor">
                      <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                    </svg>
                  </button>
                  <CoinIcon :symbol="m.symbol" size-class="w-4 h-4" />
                  <span class="font-bold text-white truncate">{{ m.symbol }}</span>
                  <span class="px-1 py-0.5 rounded bg-white/[0.07] text-[9.5px] font-mono text-zinc-400">{{ m.maxLeverage || 20 }}x</span>
                </div>
                <span class="text-right font-mono tabular-nums text-zinc-200">
                  {{ m.priceUsd > 0 ? `$${formatPrice(m.priceUsd)}` : '--' }}
                </span>
                <span
                  class="text-right font-mono tabular-nums font-semibold"
                  :class="(m.change24hPct || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'"
                >
                  {{ m.priceUsd > 0 ? `${(m.change24hPct || 0) >= 0 ? '+' : ''}${(m.change24hPct || 0).toFixed(2)}%` : '--' }}
                </span>
                <span class="text-right font-mono tabular-nums text-zinc-400">
                  {{ m.volume24hUsd > 0 ? `$${formatCompactUsd(m.volume24hUsd)}` : '--' }}
                </span>
              </div>
              <div v-if="!filteredPickerMarkets.length" class="py-6 text-center text-xs text-zinc-500">
                No markets matching "{{ marketSearch }}"
              </div>
            </div>
          </div>
        </div>

        <!-- Center/Right: Live Market Telemetry Strip (Fixed Single-Row Height — Zero Layout Jump) -->
        <div class="flex items-center gap-x-4 text-xs font-mono tabular-nums flex-1 min-w-0 overflow-x-auto no-scrollbar whitespace-nowrap">
          <div>
            <span class="text-[9.5px] text-zinc-500 font-sans flex items-center gap-1 leading-none mb-0.5">
              <span class="w-1.5 h-1.5 rounded-full" :class="isFeedStale ? 'bg-amber-400' : 'bg-emerald-400'"></span>
              Mark
              <span v-if="isFeedStale" class="px-1 rounded bg-amber-500/20 text-amber-300 text-[8.5px] font-mono font-bold">STALE</span>
            </span>
            <span class="font-bold text-white">${{ formatPrice(liveMid) }}</span>
          </div>
          <div>
            <span class="text-[9.5px] text-zinc-500 font-sans block leading-none mb-0.5">Index</span>
            <span class="text-zinc-200">${{ formatPrice(activeMarket.indexPrice || liveMid) }}</span>
          </div>
          <div>
            <span class="text-[9.5px] text-zinc-500 font-sans block leading-none mb-0.5">24h Change</span>
            <span class="font-semibold" :class="(activeMarket.change24hPct || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'">
              {{ (activeMarket.change24hUsd || 0) >= 0 ? '+' : '-' }}${{ formatPrice(Math.abs(activeMarket.change24hUsd || 0)) }}
              ({{ (activeMarket.change24hPct || 0) >= 0 ? '+' : '' }}{{ (activeMarket.change24hPct || 0).toFixed(2) }}%)
            </span>
          </div>
          <div class="hidden sm:block">
            <span class="text-[9.5px] text-zinc-500 font-sans block leading-none mb-0.5">24h Volume</span>
            <span class="text-zinc-200">{{ activeMarket.volume24hUsd > 0 ? `$${formatCompactUsd(activeMarket.volume24hUsd)}` : '--' }}</span>
          </div>
          <div class="hidden md:block">
            <span class="text-[9.5px] text-zinc-500 font-sans block leading-none mb-0.5">Open Interest</span>
            <span class="text-zinc-200">{{ activeMarket.openInterestUsd > 0 ? `$${formatCompactUsd(activeMarket.openInterestUsd)}` : '--' }}</span>
          </div>
          <div class="hidden lg:block">
            <span class="text-[9.5px] text-zinc-500 font-sans block leading-none mb-0.5">1h Funding</span>
            <span :class="(activeMarket.fundingRate1h || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'">
              {{ ((activeMarket.fundingRate1h || 0) * 100).toFixed(4) }}%
              <span class="text-zinc-400 ml-1">{{ fundingCountdown }}</span>
            </span>
          </div>
          <div v-if="activeMarket.marketCapUsd > 0" class="hidden xl:block">
            <span class="text-[9.5px] text-zinc-500 font-sans block leading-none mb-0.5">Market Cap</span>
            <span class="text-zinc-200">${{ formatCompactUsd(activeMarket.marketCapUsd) }}</span>
          </div>
          <div class="hidden 2xl:block">
            <span class="text-[9.5px] text-zinc-500 font-sans block leading-none mb-0.5">CVD 5m / OBI</span>
            <span>
              <b :class="streamState.cvd5mUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'">
                {{ streamState.cvd5mUsd >= 0 ? '+' : '' }}${{ formatCompactUsd(streamState.cvd5mUsd) }}
              </b>
              <span class="text-zinc-500 mx-1">·</span>
              <span :class="streamState.obiPct >= 0 ? 'text-emerald-400' : 'text-rose-400'">
                {{ streamState.obiPct >= 0 ? '+' : '' }}{{ streamState.obiPct.toFixed(1) }}%
              </span>
            </span>
          </div>
        </div>

        <div v-if="flightEnabled" class="flex items-center gap-1.5 shrink-0">
          <span class="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 text-[10px] font-mono hidden sm:inline">
            Flight {{ PHOENIX_FLIGHT_FEE_BPS }}bps
          </span>
        </div>
      </header>

      <!-- TargetsFi Discipline & Compounding Goal Guard Strip (Core Differentiator) -->
      <div class="rounded-xl bg-[#10131A] border border-white/[0.08] px-3.5 py-2 flex flex-wrap items-center justify-between gap-3">
        <!-- Monthly Goal + Session Stepper -->
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-[11px] font-semibold text-zinc-400">Goal/Mo</span>
          <div class="inline-flex p-0.5 rounded-lg bg-[#090B0F] border border-white/[0.08] text-[10.5px] font-mono">
            <button
              v-for="pct in [5, 10, 15]"
              :key="pct"
              @click="setMonthlyCompoundPct(pct)"
              class="px-2 py-0.5 rounded font-semibold transition-colors"
              :class="goals.monthlyGoalPct === pct
                ? 'bg-emerald-500/20 text-emerald-200'
                : 'text-zinc-500 hover:text-zinc-200'"
            >
              +{{ pct }}%
            </button>
          </div>

          <div class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#090B0F] border border-white/[0.08] text-[11px] font-mono">
            <button @click="stepSessionDay(-1)" class="text-zinc-400 hover:text-white px-1">-</button>
            <span class="text-zinc-200">Session <b>{{ goals.currentSessionDay }}</b>/20</span>
            <button @click="stepSessionDay(1)" class="text-zinc-400 hover:text-white px-1">+</button>
          </div>
        </div>

        <!-- Daily Compound Progress (% Capital + USD, Real Live ROI) -->
        <div class="flex-1 min-w-[200px] max-w-md space-y-1 font-mono tabular-nums">
          <div class="flex items-center justify-between text-[11px]">
            <span class="text-zinc-400 font-sans">Today's ROI</span>
            <span>
              <b :class="todayNetPnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'">
                {{ todayRoiPct >= 0 ? '+' : '' }}{{ todayRoiPct.toFixed(2) }}% ({{ todayNetPnlUsd >= 0 ? '+' : '-' }}${{ Math.abs(todayNetPnlUsd).toFixed(2) }})
              </b>
              <span class="text-zinc-400"> / +{{ activeDailyGoalPct.toFixed(2) }}% (${{ activeDailyGoalUsd.toFixed(2) }})</span>
            </span>
          </div>
          <div class="h-1.5 rounded-full bg-white/[0.07] overflow-hidden">
            <div
              class="h-full transition-all duration-300"
              :class="todayNetPnlUsd >= 0 ? 'bg-gradient-to-r from-emerald-500 to-cyan-400' : 'bg-rose-500'"
              :style="{
                width: `${todayNetPnlUsd >= 0
                  ? goalPct(todayNetPnlUsd, activeDailyGoalUsd)
                  : Math.min(100, (Math.abs(todayNetPnlUsd) / Math.max(0.01, maxDailyLossUsd || 1)) * 100)}%`
              }"
            ></div>
          </div>
        </div>

        <!-- Max Daily Loss Lock (%) + Lock Toggle + Load Quota -->
        <div class="flex flex-wrap items-center gap-2.5 text-[11px]">
          <div class="inline-flex items-center gap-1.5 font-mono">
            <span class="text-zinc-500 font-sans">Max Daily Loss</span>
            <input
              v-model.number="goals.maxDailyLossPct"
              @change="persistGoals"
              type="number"
              min="0.2"
              max="20"
              step="0.1"
              class="w-14 h-7 px-1.5 rounded bg-[#090B0F] border border-rose-500/30 text-rose-300 font-bold text-xs text-right"
            />
            <span class="text-rose-400">%</span>
          </div>

          <label class="inline-flex items-center gap-1.5 text-zinc-400 cursor-pointer select-none">
            <input v-model="goals.lockOnDailyGoal" @change="persistGoals" type="checkbox" class="rounded border-white/20 bg-[#090B0F]" />
            <span>Goal Lock</span>
          </label>

          <span v-if="dailyDrawdownLocked" class="px-1.5 py-0.5 rounded bg-rose-500/25 text-rose-200 text-[10px] font-mono font-bold">LOCK</span>
          <span v-else-if="dailyGoalHit" class="px-1.5 py-0.5 rounded bg-emerald-500/25 text-emerald-200 text-[10px] font-mono font-bold">HIT</span>

          <button
            @click="applyCompoundDailyQuota(1.0)"
            class="h-7 px-2.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#090B0F] text-[11px] font-bold font-mono transition-colors"
          >
            Load Quota (+{{ remainingDailyGoalPct.toFixed(2) }}%)
          </button>
        </div>
      </div>

      <!-- Main Phoenix Terminal: [Chart + OrderBook / Full-Width Bottom Panel] Left | 272px Sticky Ticket Right -->
      <div class="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_272px] gap-2 items-start">

        <!-- LEFT WORKSPACE: Top Row (Chart + Height-Locked Order Book) + Bottom Row (Full-Width Positions/Orders/Roadmap) -->
        <div class="min-w-0 space-y-2">
          <div class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_212px] gap-2 items-stretch">
            <PhoenixOrderflowChart
              :symbol="selectedSymbol"
              :markets="markets"
              :market="activeMarket"
              :bids="streamState.bids"
              :asks="streamState.asks"
              :recent-fills="streamState.recentFills"
              :l2-history="streamState.l2History"
              :live-mid="liveMid"
              :equity-usd="effectiveEquityUsd"
              :dom-limit-price="domLimitPrice"
              :order-plan="orderPlan"
              :open-positions="activeMarketPositions"
              :open-orders="activeMarketOpenOrders"
              @change-symbol="selectedSymbol = $event"
              @drag-order-level="onDragOrderLevel"
              @apply-rr-box="onApplyRrBox"
              @dom-price-click="onDomPriceClick"
              @close-position="closeSinglePosition"
              @cancel-order="cancelSingleOpenOrder"
              @edit-order-level="onChartEditLiveOrder"
            />

            <!-- Order Book / Trade List (Height-Locked to Chart — Never Overflows Below) -->
            <aside class="rounded-2xl bg-[#10131A] border border-white/[0.08] overflow-hidden flex flex-col lg:max-h-[452px]">
              <div class="grid grid-cols-2 border-b border-white/[0.07] bg-[#0C0F16] text-[11px] font-semibold shrink-0">
                <button
                  @click="bookTab = 'book'"
                  class="py-2 text-center transition-colors border-b-2"
                  :class="bookTab === 'book' ? 'text-white border-emerald-400 bg-white/[0.03]' : 'text-zinc-500 border-transparent hover:text-zinc-300'"
                >
                  Order Book
                </button>
                <button
                  @click="bookTab = 'trades'"
                  class="py-2 text-center transition-colors border-b-2"
                  :class="bookTab === 'trades' ? 'text-white border-emerald-400 bg-white/[0.03]' : 'text-zinc-500 border-transparent hover:text-zinc-300'"
                >
                  Trade List
                </button>
              </div>

              <!-- Order Book Tab -->
              <div v-if="bookTab === 'book'" class="p-1.5 flex-1 min-h-0 flex flex-col gap-1 font-mono tabular-nums text-[10.5px] overflow-hidden">
                <div class="grid grid-cols-[1fr_1fr_1fr] px-1 pb-0.5 text-[9.5px] font-sans text-zinc-500 shrink-0">
                  <span>Price</span>
                  <span class="text-right">Size</span>
                  <span class="text-right">Total</span>
                </div>

                <!-- Asks (Reversed High -> Low) -->
                <div class="space-y-0.5">
                  <button
                    v-for="(row, idx) in bookPanelAsks"
                    :key="`ask-${idx}-${row.price}`"
                    @click="onDomPriceClick({ price: row.price, side: 'sell' })"
                    class="relative w-full grid grid-cols-[1fr_1fr_1fr] items-center px-1 py-0.5 rounded hover:bg-white/[0.05] text-left overflow-hidden transition-colors"
                    title="Click to set Post-Only Short Limit price"
                  >
                    <span
                      class="absolute inset-y-0 right-0 bg-rose-500/15 pointer-events-none"
                      :style="{ width: `${row.depthPct}%` }"
                    ></span>
                    <span class="relative text-rose-400 font-semibold">{{ formatPrice(row.price) }}</span>
                    <span class="relative text-right text-zinc-300">{{ formatCompactUsd(row.sizeUsd) }}</span>
                    <span class="relative text-right text-zinc-400">{{ formatCompactUsd(row.cumUsd) }}</span>
                  </button>
                  <div v-if="!bookPanelAsks.length" class="py-3 text-center text-[10px] font-sans text-zinc-500">
                    Syncing asks...
                  </div>
                </div>

                <!-- Spread Strip -->
                <div class="my-0.5 px-1.5 py-1 rounded bg-[#090B0F] border border-white/[0.06] flex items-center justify-between text-[10px] text-zinc-400 shrink-0">
                  <span>{{ bookSpreadInfo.tickLabel }}</span>
                  <span class="font-sans text-zinc-500">Spread</span>
                  <span class="text-zinc-200">{{ (spreadBps / 100).toFixed(3) }}%</span>
                </div>

                <!-- Bids (High -> Low) -->
                <div class="space-y-0.5">
                  <button
                    v-for="(row, idx) in bookPanelBids"
                    :key="`bid-${idx}-${row.price}`"
                    @click="onDomPriceClick({ price: row.price, side: 'buy' })"
                    class="relative w-full grid grid-cols-[1fr_1fr_1fr] items-center px-1 py-0.5 rounded hover:bg-white/[0.05] text-left overflow-hidden transition-colors"
                    title="Click to set Post-Only Long Limit price"
                  >
                    <span
                      class="absolute inset-y-0 right-0 bg-emerald-500/15 pointer-events-none"
                      :style="{ width: `${row.depthPct}%` }"
                    ></span>
                    <span class="relative text-emerald-400 font-semibold">{{ formatPrice(row.price) }}</span>
                    <span class="relative text-right text-zinc-300">{{ formatCompactUsd(row.sizeUsd) }}</span>
                    <span class="relative text-right text-zinc-400">{{ formatCompactUsd(row.cumUsd) }}</span>
                  </button>
                  <div v-if="!bookPanelBids.length" class="py-3 text-center text-[10px] font-sans text-zinc-500">
                    Syncing bids...
                  </div>
                </div>
              </div>

              <!-- Trade List Tab (Live Fills + CVD) -->
              <div v-else class="p-2 flex-1 min-h-0 flex flex-col gap-2 font-mono tabular-nums text-[10.5px] overflow-hidden">
                <div class="grid grid-cols-3 gap-1 text-[9.5px] shrink-0">
                  <div class="p-1 rounded-lg bg-[#090B0F] border border-white/[0.06]">
                    <div class="text-[8.5px] text-zinc-500 font-sans">CVD 1m</div>
                    <div class="font-bold mt-0.5 truncate" :class="streamState.cvd1mUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'">
                      {{ streamState.cvd1mUsd >= 0 ? '+' : '-' }}${{ formatCompactUsd(streamState.cvd1mUsd) }}
                    </div>
                  </div>
                  <div class="p-1 rounded-lg bg-[#090B0F] border border-white/[0.06]">
                    <div class="text-[8.5px] text-zinc-500 font-sans">CVD 5m</div>
                    <div class="font-bold mt-0.5 truncate" :class="streamState.cvd5mUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'">
                      {{ streamState.cvd5mUsd >= 0 ? '+' : '-' }}${{ formatCompactUsd(streamState.cvd5mUsd) }}
                    </div>
                  </div>
                  <div class="p-1 rounded-lg bg-[#090B0F] border border-white/[0.06]">
                    <div class="text-[8.5px] text-zinc-500 font-sans">Session</div>
                    <div class="font-bold mt-0.5 truncate" :class="streamState.cvdSessionUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'">
                      {{ streamState.cvdSessionUsd >= 0 ? '+' : '-' }}${{ formatCompactUsd(streamState.cvdSessionUsd) }}
                    </div>
                  </div>
                </div>

                <div class="flex-1 min-h-0 overflow-y-auto space-y-0.5 pr-0.5">
                  <div class="flex justify-between px-1 pb-0.5 text-[9.5px] font-sans text-zinc-500">
                    <span>Price</span>
                    <span>Notional</span>
                  </div>
                  <div v-if="streamState.recentFills.length === 0" class="py-6 text-center text-zinc-500 font-sans">
                    Connecting fill tape...
                  </div>
                  <div
                    v-for="(f, i) in streamState.recentFills.slice(0, 16)"
                    :key="`tl-${i}`"
                    class="flex justify-between px-1 py-0.5 rounded bg-[#090B0F]/80"
                  >
                    <span :class="f.isBuy ? 'text-emerald-400' : 'text-rose-400'">
                      {{ f.isBuy ? 'BUY ' : 'SELL' }} ${{ formatPrice(f.px) }}
                    </span>
                    <span class="text-zinc-300">${{ Math.round(f.usd).toLocaleString() }}</span>
                  </div>
                </div>
              </div>
            </aside>
          </div>

          <!-- Clean Full-Width 3-Tab Bottom Panel (Spans Chart + Order Book) -->
          <div class="rounded-2xl bg-[#10131A] border border-white/[0.08] overflow-hidden">
            <div class="px-3.5 py-2 border-b border-white/[0.07] bg-[#0C0F16] flex flex-wrap items-center justify-between gap-2">
              <div class="inline-flex flex-wrap items-center gap-1">
                <button
                  @click="bottomTab = 'positions'"
                  class="px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors"
                  :class="bottomTab === 'positions'
                    ? 'bg-white/[0.1] text-white'
                    : 'text-zinc-400 hover:text-zinc-200'"
                >
                  Positions ({{ traderState?.openPositions?.length || 0 }})
                </button>
                <button
                  @click="bottomTab = 'orders'"
                  class="px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors"
                  :class="bottomTab === 'orders'
                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35'
                    : 'text-zinc-400 hover:text-zinc-200'"
                >
                  Open Orders ({{ traderState?.openOrders?.length || 0 }})
                </button>
                <button
                  @click="bottomTab = 'history'"
                  class="px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors"
                  :class="bottomTab === 'history'
                    ? 'bg-white/[0.1] text-white'
                    : 'text-zinc-400 hover:text-zinc-200'"
                >
                  History ({{ traderState?.tradeHistory?.length || 0 }})
                </button>
                <button
                  @click="bottomTab = 'compound'"
                  class="px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors"
                  :class="bottomTab === 'compound'
                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35'
                    : 'text-zinc-400 hover:text-zinc-200'"
                >
                  20-Session Plan
                </button>
              </div>

              <div class="flex items-center gap-2 text-[11px] font-mono">
                <span class="px-2 py-0.5 rounded bg-[#090B0F] border border-white/[0.07]" :class="deltaBiasClass">
                  {{ deltaBiasLabel }}
                </span>
                <button
                  v-if="(bottomTab === 'positions' || bottomTab === 'orders') && activeMarketOpenOrders.length"
                  @click="cancelAllMarketOrders"
                  :disabled="busy"
                  class="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 font-sans text-[11px] font-semibold transition-colors disabled:opacity-45"
                >
                  Cancel All ({{ activeMarketOpenOrders.length }})
                </button>
                <button
                  v-if="bottomTab === 'positions' || bottomTab === 'orders'"
                  @click="refreshTrader"
                  class="px-2 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-zinc-400 hover:text-white font-sans text-[11px] transition-colors"
                >
                  Refresh
                </button>
              </div>
            </div>

            <!-- Orphan ReduceOnly / Conditional Guard Banner -->
            <div
              v-if="hasOrphanReduceOnlyOrders"
              class="px-3.5 py-2 bg-amber-500/10 border-b border-amber-500/30 flex flex-wrap items-center justify-between gap-2 text-[11px]"
            >
              <span class="text-amber-200 font-medium">
                Orphan ReduceOnly/Conditional orders detected on {{ selectedSymbol }} (0 open position). Clean up before next entry.
              </span>
              <button
                @click="cancelAllMarketOrders"
                :disabled="busy"
                class="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#090B0F] font-bold text-[10.5px] transition-colors disabled:opacity-45"
              >
                Cancel Orphan Orders
              </button>
            </div>

            <!-- TAB 1: Active Phoenix Positions (Institutional Table) -->
            <div v-if="bottomTab === 'positions'" class="overflow-x-auto">
              <div v-if="!traderState?.openPositions?.length" class="py-8 text-center text-xs text-zinc-500">
                {{ protocolStore.walletAddress ? 'No open positions on Phoenix subaccount #0.' : 'Connect your wallet to view live positions and PnL.' }}
              </div>
              <table v-else class="w-full text-left border-collapse font-mono tabular-nums text-[11.5px]">
                <thead>
                  <tr class="border-b border-white/[0.06] text-[10px] font-sans uppercase tracking-wider text-zinc-500 bg-[#0B0E14]">
                    <th class="py-2.5 pl-4 pr-3 font-medium">Market</th>
                    <th class="py-2.5 px-3 font-medium text-right">Size</th>
                    <th class="py-2.5 px-3 font-medium text-right">Entry</th>
                    <th class="py-2.5 px-3 font-medium text-right">Mark / Liq</th>
                    <th class="py-2.5 px-3 font-medium text-right">TP / SL</th>
                    <th class="py-2.5 px-3 font-medium text-right">uPnL</th>
                    <th class="py-2.5 pl-3 pr-4 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-white/[0.05]">
                  <tr
                    v-for="(pos, idx) in traderState.openPositions"
                    :key="idx"
                    class="hover:bg-white/[0.02] transition-colors"
                  >
                    <td class="py-3 pl-4 pr-3">
                      <div class="flex items-center gap-2">
                        <span class="w-1 h-7 rounded-full" :class="pos.side === 'LONG' ? 'bg-emerald-400' : 'bg-rose-400'"></span>
                        <div>
                          <div class="flex items-center gap-1.5">
                            <button
                              type="button"
                              @click="selectSymbol(pos.symbol)"
                              :title="`Open chart for ${pos.symbol}`"
                              class="font-bold text-white hover:text-blue-400 transition-colors cursor-pointer text-left"
                            >
                              {{ pos.symbol }}-PERP
                            </button>
                            <span class="px-1.5 py-0.5 rounded text-[9.5px] font-bold" :class="pos.side === 'LONG' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'">
                              {{ pos.side }}
                            </span>
                          </div>
                          <div class="text-[10px] text-zinc-500">${{ pos.notionalUsd.toFixed(2) }} notional</div>
                        </div>
                      </div>
                    </td>
                    <td class="py-3 px-3 text-right text-zinc-200 font-semibold">
                      {{ formatPosSize(pos.size, pos.symbol) }} <span class="text-zinc-500 text-[10px]">{{ pos.symbol }}</span>
                    </td>
                    <td class="py-3 px-3 text-right text-zinc-300">${{ formatPrice(pos.entryPrice) }}</td>
                    <td class="py-3 px-3 text-right">
                      <div class="text-zinc-200">${{ formatPrice(pos.markPrice || pos.entryPrice) }}</div>
                      <div class="text-[10px] text-amber-400/80">{{ pos.liqPx > 0 ? `Liq $${formatPrice(pos.liqPx)}` : '—' }}</div>
                    </td>
                    <td class="py-3 px-3 text-right">
                      <div v-if="editingSlSymbol === pos.symbol" class="inline-flex items-center gap-1 justify-end">
                        <input
                          v-model.number="quickSlDraft[pos.symbol]"
                          type="number"
                          step="any"
                          placeholder="SL $"
                          class="w-20 h-6 px-1.5 rounded bg-[#090B0F] border border-amber-400/50 text-[11px] text-white outline-none"
                        />
                        <button
                          @click="updatePositionSl(pos)"
                          :disabled="busy || !(quickSlDraft[pos.symbol] > 0)"
                          class="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-sans font-bold disabled:opacity-40"
                        >
                          Save
                        </button>
                        <button
                          @click="editingSlSymbol = null"
                          class="px-1 py-0.5 text-zinc-500 hover:text-white text-[10px]"
                        >
                          ✕
                        </button>
                      </div>
                      <div v-else class="inline-flex flex-col items-end gap-0.5">
                        <div class="text-[10.5px]">
                          <span class="text-emerald-400">{{ getLinkedTpPrice(pos.symbol) ? `$${formatPrice(getLinkedTpPrice(pos.symbol))}` : '—' }}</span>
                          <span class="text-zinc-600 mx-1">/</span>
                          <span class="text-rose-400">{{ getLinkedSlPrice(pos.symbol) ? `$${formatPrice(getLinkedSlPrice(pos.symbol))}` : '—' }}</span>
                        </div>
                        <button
                          @click="openInlineSlEdit(pos)"
                          class="text-[9.5px] font-sans text-zinc-500 hover:text-zinc-200 underline underline-offset-2"
                        >
                          Edit SL
                        </button>
                      </div>
                    </td>
                    <td class="py-3 px-3 text-right">
                      <div class="inline-flex items-center justify-end gap-1.5">
                        <span class="font-bold" :class="pos.unrealizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'">
                          {{ pos.unrealizedPnl >= 0 ? '+' : '' }}${{ pos.unrealizedPnl.toFixed(2) }}
                        </span>
                        <button
                          @click="sharingPosition = pos"
                          title="Share Position PnL Card"
                          class="w-6 h-6 rounded-md bg-white/[0.05] hover:bg-white/[0.12] border border-white/[0.08] text-zinc-400 hover:text-white flex items-center justify-center transition-colors"
                        >
                          <svg class="w-3 h-3" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8">
                            <path d="M13 3h4v4M10 10l7-7M17 11v5a1 1 0 01-1 1H4a1 1 0 01-1-1V4a1 1 0 011-1h5" stroke-linecap="round" stroke-linejoin="round" />
                          </svg>
                        </button>
                      </div>
                    </td>
                    <td class="py-3 pl-3 pr-4 text-right">
                      <button
                        @click="closeSinglePosition(pos)"
                        :disabled="busy"
                        class="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-200 font-sans text-[11px] font-semibold transition-colors disabled:opacity-45"
                      >
                        Market Close
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- TAB 2: Open Orders (TP ReduceOnly & Conditional SL Table) -->
            <div v-else-if="bottomTab === 'orders'" class="overflow-x-auto">
              <div v-if="!traderState?.openOrders?.length" class="py-8 text-center text-xs text-zinc-500">
                No active limit or conditional orders on Phoenix subaccount #0.
              </div>
              <table v-else class="w-full text-left border-collapse font-mono tabular-nums text-[11.5px]">
                <thead>
                  <tr class="border-b border-white/[0.06] text-[10px] font-sans uppercase tracking-wider text-zinc-500 bg-[#0B0E14]">
                    <th class="py-2.5 pl-4 pr-3 font-medium">Market</th>
                    <th class="py-2.5 px-3 font-medium">Type</th>
                    <th class="py-2.5 px-3 font-medium">Side</th>
                    <th class="py-2.5 px-3 font-medium text-right">Price / Trigger</th>
                    <th class="py-2.5 px-3 font-medium text-right">Size</th>
                    <th class="py-2.5 pl-3 pr-4 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-white/[0.05]">
                  <tr
                    v-for="(ord, oIdx) in traderState.openOrders"
                    :key="ord.id || ord.orderSequenceNumber || oIdx"
                    class="hover:bg-white/[0.02] transition-colors"
                  >
                    <td class="py-2.5 pl-4 pr-3">
                      <button
                        type="button"
                        @click="selectSymbol(ord.symbol || selectedSymbol)"
                        :title="`Open chart for ${ord.symbol || selectedSymbol}`"
                        class="font-bold text-white hover:text-blue-400 transition-colors cursor-pointer"
                      >
                        {{ ord.symbol || selectedSymbol }}-PERP
                      </button>
                    </td>
                    <td class="py-2.5 px-3">
                      <span
                        class="px-2 py-0.5 rounded-md text-[10px] font-sans font-bold border"
                        :class="String(ord.label || '').startsWith('TP')
                          ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25'
                          : ord.isConditional || String(ord.label || '').startsWith('SL')
                            ? 'bg-rose-500/10 text-rose-300 border-rose-500/25'
                            : 'bg-white/[0.06] text-zinc-200 border-white/[0.1]'"
                      >
                        {{ ord.label || 'LIMIT' }}
                      </span>
                    </td>
                    <td class="py-2.5 px-3 text-[10.5px] font-bold" :class="String(ord.side || '').toLowerCase().includes('bid') || String(ord.side || '').toLowerCase().includes('buy') ? 'text-emerald-400' : 'text-rose-400'">
                      {{ String(ord.side || '').toLowerCase().includes('bid') || String(ord.side || '').toLowerCase().includes('buy') ? 'BUY' : 'SELL' }}
                    </td>
                    <td class="py-2.5 px-3 text-right text-zinc-100 font-semibold">
                      ${{ formatPrice(Number(ord.priceUsd ?? ord.price ?? 0) || (Number(ord.priceInTicks ?? 0) * activeMarket.usd_tick_size)) }}
                    </td>
                    <td class="py-2.5 px-3 text-right text-zinc-400">
                      {{ ord.sizeLabel || `${ord.baseLots ?? ord.size ?? ''} lots` }}
                    </td>
                    <td class="py-2.5 pl-3 pr-4 text-right">
                      <div v-if="editingOrderKey === String(ord.id || ord.orderSequenceNumber || oIdx)" class="inline-flex items-center gap-1 justify-end">
                        <input
                          v-model.number="orderEditDraft[editingOrderKey]"
                          type="number"
                          step="any"
                          placeholder="Price $"
                          class="w-20 h-6 px-1.5 rounded bg-[#090B0F] border border-indigo-400/50 text-[11px] text-white outline-none"
                        />
                        <button
                          @click="editSingleOrderPrice(ord, editingOrderKey)"
                          :disabled="busy || !(orderEditDraft[editingOrderKey] > 0)"
                          class="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-sans font-bold disabled:opacity-40"
                        >
                          Save
                        </button>
                        <button
                          @click="editingOrderKey = null"
                          class="px-1 py-0.5 text-zinc-500 hover:text-white text-[10px]"
                        >
                          ✕
                        </button>
                      </div>
                      <div v-else class="inline-flex items-center gap-1.5 justify-end">
                        <button
                          @click="openInlineOrderEdit(ord, String(ord.id || ord.orderSequenceNumber || oIdx))"
                          :disabled="busy"
                          class="px-2 py-1 rounded-md bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-zinc-300 hover:text-white font-sans text-[10.5px] font-semibold transition-colors disabled:opacity-40"
                        >
                          Edit
                        </button>
                        <button
                          @click="cancelSingleOpenOrder(ord)"
                          :disabled="busy"
                          class="px-2 py-1 rounded-md bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-300 font-sans text-[10.5px] font-semibold transition-colors disabled:opacity-40"
                        >
                          Cancel
                        </button>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- TAB 3: Trade History (Real On-Chain Phoenix Fills) -->
            <div v-else-if="bottomTab === 'history'" class="overflow-x-auto max-h-64 overflow-y-auto">
              <div v-if="!traderState?.tradeHistory?.length" class="py-8 text-center text-xs text-zinc-500">
                {{ protocolStore.walletAddress ? 'No trade fills recorded yet on Phoenix subaccount #0.' : 'Connect your wallet to view your on-chain trade history.' }}
              </div>
              <table v-else class="w-full text-left border-collapse font-mono tabular-nums text-[11.5px]">
                <thead>
                  <tr class="border-b border-white/[0.06] text-[10px] font-sans uppercase tracking-wider text-zinc-500 bg-[#0B0E14] sticky top-0">
                    <th class="py-2 pl-4 pr-3 font-medium">Time</th>
                    <th class="py-2 px-3 font-medium">Market</th>
                    <th class="py-2 px-3 font-medium">Side</th>
                    <th class="py-2 px-3 font-medium text-right">Price</th>
                    <th class="py-2 px-3 font-medium text-right">Size</th>
                    <th class="py-2 px-3 font-medium text-right">Fee</th>
                    <th class="py-2 px-3 font-medium text-right">Realized PnL</th>
                    <th class="py-2 pl-3 pr-4 font-medium text-right">Tx</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-white/[0.05]">
                  <tr
                    v-for="tr in traderState.tradeHistory"
                    :key="tr.id"
                    class="hover:bg-white/[0.02] transition-colors"
                  >
                    <td class="py-2 pl-4 pr-3 text-zinc-400 text-[10.5px]">
                      {{ tr.tsMs ? new Date(tr.tsMs).toLocaleString([], { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—' }}
                    </td>
                    <td class="py-2 px-3 font-bold text-white">{{ tr.symbol }}-PERP</td>
                    <td class="py-2 px-3 font-bold text-[10.5px]" :class="tr.side === 'BUY' ? 'text-emerald-400' : 'text-rose-400'">
                      {{ tr.side }}
                    </td>
                    <td class="py-2 px-3 text-right text-zinc-200">${{ formatPrice(tr.price) }}</td>
                    <td class="py-2 px-3 text-right text-zinc-300">
                      {{ formatPosSize(tr.size, tr.symbol) }} <span class="text-zinc-500 text-[10px]">{{ tr.symbol }}</span>
                    </td>
                    <td class="py-2 px-3 text-right text-zinc-400">${{ tr.feeUsd.toFixed(4) }}</td>
                    <td class="py-2 px-3 text-right font-bold" :class="tr.realizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'">
                      {{ tr.realizedPnl === 0 ? '—' : `${tr.realizedPnl > 0 ? '+' : '-'}$${Math.abs(tr.realizedPnl).toFixed(2)}` }}
                    </td>
                    <td class="py-2 pl-3 pr-4 text-right">
                      <a
                        v-if="tr.signature"
                        :href="`https://solscan.io/tx/${tr.signature}`"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="text-sky-400 hover:text-sky-300 underline text-[10.5px]"
                      >
                        {{ tr.signature.slice(0, 6) }}…
                      </a>
                      <span v-else class="text-zinc-600">—</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- TAB 2: Real Mon-Fri Monthly Trading Calendar Roadmap (Actual Past PnL + Today Live + Future Targets) -->
            <div v-else class="p-4 space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div class="flex items-center gap-2">
                  <span class="font-bold text-white">
                    {{ compoundingPlan?.month_label || 'Monthly' }} Calendar · +{{ goals.monthlyGoalPct }}% ({{ compoundingPlan?.sessions || 20 }} Trading Days)
                  </span>
                </div>
                <span v-if="compoundingPlan" class="text-zinc-400 font-mono text-[11px]">
                  Base ${{ formatRoadEq(compoundingPlan.initial_capital_usd) }} → Target ${{ formatRoadEq(compoundingPlan.final_equity_usd) }} (+{{ compoundingPlan.daily_rate_pct.toFixed(2) }}%/day)
                </span>
              </div>

              <div v-if="!compoundingPlan?.rows?.length" class="py-6 text-center text-xs text-zinc-500">
                Deposit USDC to Phoenix subaccount #0 to unlock your live monthly trading calendar.
              </div>

              <div v-else class="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2 font-mono tabular-nums text-[11px]">
                <button
                  v-for="row in compoundingPlan.rows"
                  :key="row.dateKey"
                  @click="selectSessionDay(row.day)"
                  class="p-2.5 rounded-xl border text-left transition-colors space-y-0.5"
                  :class="row.status === 'today'
                    ? (todayNetPnlUsd >= 0
                        ? 'bg-emerald-500/15 border-emerald-400/50 text-white'
                        : 'bg-rose-500/15 border-rose-400/50 text-white')
                    : row.status === 'past'
                      ? (row.tradesCount > 0
                          ? (row.actualPnlUsd >= 0
                              ? 'bg-emerald-500/[0.07] border-emerald-500/25 text-zinc-200'
                              : 'bg-rose-500/[0.07] border-rose-500/25 text-zinc-200')
                          : 'bg-[#090B0F]/60 border-white/[0.05] text-zinc-500')
                      : 'bg-[#090B0F] border-white/[0.06] text-zinc-300 hover:border-white/20'"
                >
                  <div class="flex items-center justify-between text-[10px]">
                    <span
                      class="font-bold"
                      :class="row.status === 'today'
                        ? (todayNetPnlUsd >= 0 ? 'text-emerald-300' : 'text-rose-300')
                        : 'text-zinc-400'"
                    >
                      {{ row.weekday }} {{ row.shortDate }}
                    </span>
                    <span
                      v-if="row.status === 'today'"
                      class="px-1 rounded font-bold text-[9px]"
                      :class="todayNetPnlUsd >= 0 ? 'bg-emerald-400 text-[#090B0F]' : 'bg-rose-400 text-[#090B0F]'"
                    >
                      TODAY
                    </span>
                    <span
                      v-else-if="row.status === 'past' && row.tradesCount > 0 && row.actualPnlUsd >= row.target_usd"
                      class="px-1 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-bold"
                    >
                      HIT
                    </span>
                    <span
                      v-else-if="row.status === 'past' && row.tradesCount > 0 && row.actualPnlUsd < 0"
                      class="px-1 rounded bg-rose-500/20 text-rose-300 text-[9px] font-bold"
                    >
                      LOSS
                    </span>
                    <span
                      v-else-if="row.status === 'past' && row.tradesCount === 0"
                      class="text-zinc-600 text-[9px]"
                    >
                      IDLE
                    </span>
                    <span v-else class="text-zinc-500 text-[9px]">S{{ row.day }}</span>
                  </div>

                  <!-- Today: Live PnL + ROI -->
                  <div v-if="row.status === 'today'" class="text-xs font-bold" :class="todayNetPnlUsd >= 0 ? 'text-emerald-300' : 'text-rose-300'">
                    {{ todayRoiPct >= 0 ? '+' : '' }}{{ todayRoiPct.toFixed(2) }}%
                    <span class="text-[10px]">({{ todayNetPnlUsd >= 0 ? '+' : '-' }}${{ Math.abs(todayNetPnlUsd).toFixed(2) }})</span>
                  </div>

                  <!-- Past Day: Actual On-Chain Phoenix PnL & ROI -->
                  <div v-else-if="row.status === 'past'" class="text-xs font-bold" :class="row.tradesCount === 0 ? 'text-zinc-500' : (row.actualPnlUsd >= 0 ? 'text-emerald-300' : 'text-rose-300')">
                    <template v-if="row.tradesCount > 0">
                      {{ row.actualRoiPct >= 0 ? '+' : '' }}{{ row.actualRoiPct.toFixed(2) }}%
                      <span class="text-[10px]">({{ row.actualPnlUsd >= 0 ? '+' : '-' }}${{ Math.abs(row.actualPnlUsd).toFixed(2) }})</span>
                    </template>
                    <template v-else>
                      $0.00 <span class="text-[9.5px] font-normal text-zinc-600">(no trades)</span>
                    </template>
                  </div>

                  <!-- Future Day: Projected Compounded Target -->
                  <div v-else class="text-xs font-bold text-emerald-300/90">
                    +{{ compoundingPlan.daily_rate_pct.toFixed(2) }}%
                    <span class="text-[10px] text-emerald-400/75">(+${{ row.target_usd.toFixed(2) }})</span>
                  </div>

                  <div class="text-[10px] text-zinc-500 truncate">
                    <template v-if="row.status === 'past'">
                      Goal +${{ row.target_usd.toFixed(2) }}{{ row.tradesCount > 0 ? ` · ${row.tradesCount} fills` : '' }}
                    </template>
                    <template v-else-if="row.status === 'today'">
                      Goal +{{ compoundingPlan.daily_rate_pct.toFixed(2) }}% (+${{ row.target_usd.toFixed(2) }})
                    </template>
                    <template v-else>
                      Proj Eq ${{ formatRoadEq(row.end_equity) }}
                    </template>
                  </div>
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- RIGHT: Compact % of Deposited Capital Order Ticket (272px Sticky) -->
        <aside class="rounded-2xl bg-[#10131A] border border-white/[0.08] p-3 space-y-2.5 xl:sticky xl:top-3">
          <div class="flex items-center justify-between">
            <h2 class="text-xs font-bold uppercase tracking-wider text-white">Execution · {{ selectedSymbol }}</h2>
            <span class="text-[10.5px] font-mono text-zinc-400">Phoenix CLOB</span>
          </div>

          <!-- Long / Short Selector -->
          <div class="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#090B0F] border border-white/[0.08]">
            <button
              @click="tradeSide = 'buy'"
              class="h-9 rounded-lg text-xs font-bold transition-colors"
              :class="tradeSide === 'buy' ? 'bg-emerald-400 text-[#090B0F]' : 'text-zinc-400 hover:text-white'"
            >
              LONG {{ selectedSymbol }}
            </button>
            <button
              @click="tradeSide = 'sell'"
              class="h-9 rounded-lg text-xs font-bold transition-colors"
              :class="tradeSide === 'sell' ? 'bg-rose-500 text-white' : 'text-zinc-400 hover:text-white'"
            >
              SHORT {{ selectedSymbol }}
            </button>
          </div>

          <!-- TP & SL in % of Deposited Capital -->
          <div class="grid grid-cols-2 gap-2.5">
            <div class="space-y-1">
              <div class="flex items-center justify-between text-[10.5px]">
                <span class="text-zinc-400">Target (% Cap)</span>
                <span class="font-mono text-emerald-400">+${{ tradeTargetUsd.toFixed(2) }}</span>
              </div>
              <div class="relative">
                <input
                  v-model.number="tpCapitalPct"
                  type="number"
                  min="0.05"
                  max="100"
                  step="0.05"
                  class="w-full h-9 pl-2.5 pr-6 rounded-lg bg-[#090B0F] border border-emerald-500/30 text-sm font-bold font-mono text-emerald-300"
                />
                <span class="absolute right-2.5 top-2.5 text-xs font-mono text-zinc-500">%</span>
              </div>
              <div class="grid grid-cols-4 gap-1 font-mono text-[10px]">
                <button v-for="p in [0.24, 0.48, 1.0, 2.0]" :key="`tp-${p}`" @click="tpCapitalPct = p" class="py-0.5 rounded bg-[#090B0F] border border-white/[0.08] text-zinc-300 hover:border-emerald-400/40">
                  {{ p }}%
                </button>
              </div>
            </div>

            <div class="space-y-1">
              <div class="flex items-center justify-between text-[10.5px]">
                <span class="text-zinc-400">Stop-Loss (% Cap)</span>
                <span class="font-mono text-rose-400">-${{ tradeRiskUsd.toFixed(2) }}</span>
              </div>
              <div class="relative">
                <input
                  v-model.number="slCapitalPct"
                  type="number"
                  min="0.05"
                  max="50"
                  step="0.05"
                  class="w-full h-9 pl-2.5 pr-6 rounded-lg bg-[#090B0F] border border-rose-500/30 text-sm font-bold font-mono text-rose-300"
                />
                <span class="absolute right-2.5 top-2.5 text-xs font-mono text-zinc-500">%</span>
              </div>
              <div class="grid grid-cols-3 gap-1 font-mono text-[10px]">
                <button v-for="s in [0.32, 0.5, 1.0]" :key="`sl-${s}`" @click="slCapitalPct = s" class="py-0.5 rounded bg-[#090B0F] border border-white/[0.08] text-zinc-300 hover:border-rose-400/40">
                  {{ s }}%
                </button>
              </div>
            </div>
          </div>

          <!-- Dynamic Leverage Control (1x .. Market Max Leverage) -->
          <div class="space-y-1.5">
            <div class="flex items-center justify-between text-[10.5px]">
              <span class="text-zinc-400">Leverage</span>
              <span class="font-mono font-bold text-indigo-300">
                {{ leverageCap }}x <span class="text-zinc-500 font-normal">/ Max {{ maxMarketLeverage }}x</span>
              </span>
            </div>
            <input
              v-model.number="leverageCap"
              type="range"
              min="1"
              :max="maxMarketLeverage"
              step="1"
              class="w-full h-1.5 accent-indigo-400 cursor-pointer"
            />
            <div class="grid gap-1" :style="{ gridTemplateColumns: `repeat(${leveragePresets.length}, minmax(0, 1fr))` }">
              <button
                v-for="lv in leveragePresets"
                :key="lv"
                @click="leverageCap = lv"
                class="h-6 rounded border text-[10px] font-mono font-bold transition-colors"
                :class="leverageCap === lv ? 'bg-indigo-500/25 border-indigo-400 text-indigo-200' : 'bg-[#090B0F] border-white/[0.08] text-zinc-400 hover:text-zinc-200'"
              >
                {{ lv }}x
              </button>
            </div>
          </div>

          <!-- TP Mode & Execution Style -->
          <div class="grid grid-cols-2 gap-2">
            <button @click="tpMode = 'single'" class="py-1.5 px-2.5 rounded-lg border text-[11px] font-semibold" :class="tpMode === 'single' ? 'bg-indigo-500/20 border-indigo-400 text-indigo-200' : 'bg-[#090B0F] border-white/[0.08] text-zinc-400'">
              1 Target (100%)
            </button>
            <button @click="tpMode = 'ladder'" class="py-1.5 px-2.5 rounded-lg border text-[11px] font-semibold" :class="tpMode === 'ladder' ? 'bg-indigo-500/20 border-indigo-400 text-indigo-200' : 'bg-[#090B0F] border-white/[0.08] text-zinc-400'">
              Ladder 40/40/20
            </button>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <button @click="execStyle = 'fok'; domLimitPrice = null" class="py-1.5 px-2.5 rounded-lg border text-[11px] font-semibold" :class="execStyle === 'fok' ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300' : 'bg-[#090B0F] border-white/[0.08] text-zinc-400'">
              Instant FOK
            </button>
            <button @click="execStyle = 'maker'" class="py-1.5 px-2.5 rounded-lg border text-[11px] font-semibold" :class="execStyle === 'maker' ? 'bg-white/[0.1] border-white/30 text-white' : 'bg-[#090B0F] border-white/[0.08] text-zinc-400'">
              Post-Only Maker
            </button>
          </div>

          <!-- Conditional SL Mode Toggle (Native OCO in 1-Target FOK) -->
          <div v-if="execStyle === 'fok'" class="space-y-1.5">
            <label class="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#090B0F] border border-white/[0.08] text-[11px] cursor-pointer select-none">
              <span class="text-zinc-300 flex items-center gap-1.5">
                <span>Attach Conditional Stop-Loss (on-chain)</span>
                <span v-if="tpMode === 'single' && includeConditionalSl" class="px-1 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono text-[9px] font-bold">OCO</span>
              </span>
              <input v-model="includeConditionalSl" type="checkbox" class="accent-emerald-400 rounded" />
            </label>
            <div v-if="!includeConditionalSl" class="px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/35 text-[10.5px] text-amber-200">
              Warning: Entry + TP only (no on-chain SL). Saves ~0.004 SOL ConditionalOrders rent; manage stop-loss manually.
            </div>
          </div>

          <div v-if="domLimitPrice && execStyle === 'maker'" class="px-2.5 py-1.5 rounded-lg bg-sky-500/10 border border-sky-400/30 flex items-center justify-between text-[11px] font-mono">
            <span class="text-sky-200">Limit DOM: ${{ formatPrice(domLimitPrice) }}</span>
            <button @click="domLimitPrice = null" class="text-zinc-400 hover:text-white underline text-[10px]">Auto</button>
          </div>

          <div v-if="routerRecommendation" class="px-2.5 py-1.5 rounded-lg bg-[#090B0F] border border-white/[0.08] flex items-center justify-between gap-2 text-[10.5px]">
            <span class="text-zinc-300">
              Router: <b class="text-emerald-300">{{ routerRecommendation.style === 'maker' ? 'Post-Only Maker' : 'Instant FOK' }}</b>
              <span class="text-zinc-500 ml-1">({{ routerRecommendation.reason }})</span>
            </span>
            <span class="font-mono text-zinc-400 shrink-0">
              {{ costBreakdownLabel }}
            </span>
          </div>

          <!-- Deterministic Plan Preview (% Capital + USD) -->
          <div v-if="orderPlan" class="rounded-xl bg-[#090B0F] border border-white/[0.07] p-3 space-y-1.5 text-[11px] font-mono tabular-nums">
            <div class="flex justify-between">
              <span class="text-zinc-400 font-sans">Size ({{ orderPlan.total_base_lots }} lots)</span>
              <span class="text-white font-bold">{{ formatPosSize(orderPlan.total_units, selectedSymbol) }} {{ selectedSymbol }} (${{ Math.round(orderPlan.notional_usd).toLocaleString() }})</span>
            </div>
            <div class="flex justify-between">
              <span class="text-zinc-400 font-sans">SL (-{{ ((orderPlan.max_risk_usd / Math.max(1, effectiveEquityUsd)) * 100).toFixed(2) }}%)</span>
              <span class="text-rose-400">${{ formatPrice(orderPlan.sl_px) }} (-${{ orderPlan.max_risk_usd.toFixed(2) }})</span>
            </div>
            <div v-for="tp in orderPlan.tp_levels" :key="tp.label" class="flex justify-between">
              <span class="text-zinc-400 font-sans">{{ tp.label }} (+{{ ((tp.gross_pnl_usd / Math.max(1, effectiveEquityUsd)) * 100).toFixed(2) }}%)</span>
              <span class="text-emerald-400">${{ formatPrice(tp.price_usd) }} (+${{ tp.gross_pnl_usd.toFixed(2) }})</span>
            </div>
            <div class="flex justify-between pt-1.5 border-t border-white/[0.06]">
              <span class="text-zinc-400 font-sans">RR · Liq · Fees</span>
              <span class="text-zinc-200">{{ orderPlan.rr_ratio.toFixed(2) }}x · ${{ formatPrice(orderPlan.est_liq_px) }} · ${{ orderPlan.est_fees_usd.toFixed(2) }}</span>
            </div>
          </div>

          <div v-if="dailyDrawdownLocked" class="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-[11px] text-rose-200 space-y-1">
            <div class="font-bold">Max Daily Loss Reached — Locked</div>
            <div class="text-rose-300/90">Protection active: you hit today's loss limit (-{{ goals.maxDailyLossPct }}%). End session to preserve capital.</div>
          </div>

          <div v-else-if="dailyGoalHit && goals.lockOnDailyGoal" class="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/45 text-[11px] text-emerald-200 space-y-1.5">
            <div class="font-bold">Daily Goal Achieved (+{{ realizedTodayPct.toFixed(2) }}%)</div>
            <div class="text-emerald-300/90">Trading automatically locked to protect today's profit and your monthly plan.</div>
            <button
              @click="goals.lockOnDailyGoal = false; persistGoals()"
              class="text-[10px] underline text-zinc-300 hover:text-white"
            >
              Unlock manually
            </button>
          </div>

          <div v-else-if="executionGateReason" class="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-300">
            {{ executionGateReason }}
          </div>

          <div v-else-if="orderPlan && !orderPlan.valid" class="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-300">
            {{ orderPlan.gate_reason || orderPlan.error }}
          </div>

          <div
            v-if="statusMsg"
            class="p-2.5 rounded-xl border text-[11px] flex items-center justify-between gap-2"
            :class="statusMsg.kind === 'error' ? 'bg-rose-500/10 border-rose-500/30 text-rose-300' : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'"
          >
            <span class="break-words min-w-0">{{ statusMsg.text }}</span>
            <a v-if="statusMsg.url" :href="statusMsg.url" target="_blank" rel="noopener noreferrer" class="underline font-bold shrink-0 text-white">Solscan</a>
          </div>

          <button
            v-if="effectiveEquityUsd <= 0"
            @click="openFundsModal('deposit')"
            class="w-full h-10 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/50 text-amber-200 text-xs font-bold transition-colors"
          >
            Deposit Funds (Mainnet USDC)
          </button>
          <button
            v-else
            @click="executeOrder"
            :disabled="busy || !orderPlan?.valid || Boolean(executionGateReason)"
            class="w-full h-10 rounded-xl bg-emerald-400 hover:bg-emerald-300 disabled:opacity-45 text-[#090B0F] text-xs font-bold transition-colors"
          >
            {{ busy ? 'Compiling & Signing...' : (executionGateReason || !orderPlan?.valid) ? 'RiskGate Blocked' : `Execute (+${((orderPlan.net_target_pnl_usd / Math.max(1e-6, effectiveEquityUsd)) * 100).toFixed(2)}% | +$${orderPlan.net_target_pnl_usd.toFixed(2)})` }}
          </button>
          <button
            v-if="effectiveEquityUsd > 0"
            @click="simulateRpc"
            :disabled="busy || !orderPlan?.valid"
            class="w-full h-8 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[11px] font-semibold text-zinc-300"
          >
            Pre-Flight Simulation (Solana RPC)
          </button>
        </aside>
      </div>

    </div>

    <SharePositionModal
      :position="sharingPosition"
      :equity-usd="effectiveEquityUsd"
      :live-mid="sharingPosition && normalizeSymKey(sharingPosition.symbol) === normalizeSymKey(selectedSymbol) ? liveMid : 0"
      @close="sharingPosition = null"
    />
  </section>
</template>

<script setup>
import { computed, onActivated, onDeactivated, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Connection } from '@solana/web3.js'
import CoinIcon from './CoinIcon.vue'
import PhoenixOrderflowChart from './PhoenixOrderflowChart.vue'
import SharePositionModal from './SharePositionModal.vue'
import { useProtocolStore } from '../stores/protocol.js'
import { ensureWasmLoaded, getWasmSync } from '../core/rust/targetsfiBridge.js'
import { signAndSendMainnetTransaction } from '../core/domain/SolanaWalletService.js'
import { sanitizePerpQuery } from '../core/domain/deepLinkSanitizer.js'
import { FALLBACK_MARKETS } from '../core/phoenix/PhoenixPairEngine.js'
import {
  MAINNET_RPC_URL,
  PHOENIX_FLIGHT_FEE_BPS,
  buildCancelAllOrdersTx,
  buildCancelSingleOrderTx,
  buildEditTpSlOrderTx,
  buildSingleReduceOnlyCloseTx,
  buildTargetPerpAtomicTx,
  createLiveMarketDeltaStream,
  fetchAllPhoenixPerpMarketsWithStats,
  isFlightBuilderConfigured,
  simulatePhoenixTx,
} from '../core/phoenix/PhoenixNativeService.js'

const GOALS_STORAGE_KEY = 'tfx_targets_perp_goals_v1'
const FAVORITES_STORAGE_KEY = 'tfx_perp_favorites_v1'
const DEFAULT_FAVORITES = ['BTC', 'SOL', 'ETH', 'GOLD', 'SPY', 'TSLA', 'NVDA']
const MARKET_CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'favorites', label: '★ Favorites' },
  { id: 'crypto', label: 'Crypto' },
  { id: 'equity', label: 'Stocks' },
  { id: 'fx', label: 'FX / Metals' },
]

const route = useRoute()
const protocolStore = useProtocolStore()
const mainnetConn = new Connection(MAINNET_RPC_URL, 'confirmed')
const flightEnabled = isFlightBuilderConfigured()

const markets = ref(FALLBACK_MARKETS.map((m) => ({ ...m })))
const favorites = ref([])
const selectedSymbol = ref('BTC')
const showMarketPicker = ref(false)
const marketPickerWrap = ref(null)
const marketSearch = ref('')
const marketCategory = ref('all')

const tradeSide = ref('buy')
const tpCapitalPct = ref(0.48)
const slCapitalPct = ref(0.32)
const leverageCap = ref(5)
const includeConditionalSl = ref(true)
const orderEditDraft = ref({})
const quickSlDraft = ref({})
const editingOrderKey = ref(null)
const editingSlSymbol = ref(null)

function formatPosSize(units, sym) {
  const n = Number(units) || 0
  const m = markets.value.find((x) => normalizeSymKey(x.symbol) === normalizeSymKey(sym))
  const dec = Math.min(6, Math.max(2, Number(m?.baseLotsDecimals ?? 4)))
  return n.toFixed(dec)
}

function getLinkedTpPrice(sym) {
  const key = normalizeSymKey(sym)
  const found = (traderState.value?.openOrders || []).find(
    (o) => normalizeSymKey(o.symbol) === key && !o.isConditional && o.reduceOnly && o.priceUsd > 0,
  )
  return found ? found.priceUsd : 0
}

function getLinkedSlPrice(sym) {
  const key = normalizeSymKey(sym)
  const found = (traderState.value?.openOrders || []).find(
    (o) => normalizeSymKey(o.symbol) === key && o.isConditional && o.priceUsd > 0,
  )
  return found ? found.priceUsd : 0
}

function openInlineSlEdit(pos) {
  const cur = getLinkedSlPrice(pos.symbol)
  quickSlDraft.value[pos.symbol] = cur > 0 ? cur : Number((pos.entryPrice * (pos.side === 'LONG' ? 0.99 : 1.01)).toFixed(2))
  editingSlSymbol.value = pos.symbol
}

function openInlineOrderEdit(ord, key) {
  const cur = Number(ord.priceUsd ?? ord.price ?? 0) || (Number(ord.priceInTicks ?? 0) * activeMarket.value.usd_tick_size)
  orderEditDraft.value[key] = cur > 0 ? Number(cur.toFixed(2)) : null
  editingOrderKey.value = key
}
const tpMode = ref('single')
const execStyle = ref('fok')
const domLimitPrice = ref(null)

const wasmReady = ref(false)
const traderState = computed(() => protocolStore.phoenixTraderState)
const fundingCountdown = ref('00:00')
const nowMs = ref(Date.now())
const maxSlippageBps = ref(35)
const bottomTab = ref('positions')
const bookTab = ref('book')
const sharingPosition = ref(null)
const busy = ref(false)
const statusMsg = ref(null)

const goals = ref({
  compoundMode: true,
  monthlyGoalPct: 10,
  currentSessionDay: 1,
  maxDailyLossPct: 1.5,
  lockOnDailyGoal: true,
})

const streamState = shallowRef({
  symbol: '',
  bids: [],
  asks: [],
  l2History: [],
  bestBid: 0,
  bestAsk: 0,
  mid: 0,
  obiPct: 0,
  cvd1mUsd: 0,
  cvd5mUsd: 0,
  cvdSessionUsd: 0,
  fundingAprPct: 0,
  recentFills: [],
  wsConnected: false,
})

let stopStream = null
let traderPoll = null
let statsPoll = null
let clockTimer = null

function normalizeSymKey(sym) {
  return String(sym || '').trim().toUpperCase()
}

function favoritesStorageKey(wallet = protocolStore.walletAddress) {
  const w = String(wallet || '').trim()
  return w ? `${FAVORITES_STORAGE_KEY}:${w}` : ''
}

function loadFavorites(wallet = protocolStore.walletAddress) {
  const key = favoritesStorageKey(wallet)
  if (!key) {
    favorites.value = []
    return
  }
  try {
    const raw = localStorage.getItem(key)
    if (raw === null) {
      favorites.value = []
      return
    }
    const parsed = JSON.parse(raw)
    favorites.value = Array.isArray(parsed)
      ? parsed.map((s) => String(s).trim()).filter(Boolean)
      : []
  } catch {
    favorites.value = []
  }
}

function persistFavorites(wallet = protocolStore.walletAddress) {
  const key = favoritesStorageKey(wallet)
  if (!key) return
  try {
    localStorage.setItem(key, JSON.stringify(favorites.value))
  } catch {}
}

watch(
  () => protocolStore.walletAddress,
  (w) => {
    loadFavorites(w)
  },
  { immediate: true },
)

function isFavorite(sym) {
  const key = normalizeSymKey(sym)
  return favorites.value.some((s) => normalizeSymKey(s) === key)
}

function toggleFavorite(sym) {
  if (!protocolStore.walletAddress) {
    protocolStore.openWalletModal()
    return
  }
  const clean = String(sym || '').trim()
  const key = normalizeSymKey(clean)
  if (!key) return
  if (isFavorite(clean)) {
    favorites.value = favorites.value.filter((s) => normalizeSymKey(s) !== key)
  } else {
    favorites.value = [...favorites.value, clean]
  }
  persistFavorites()
}

function selectSymbol(sym) {
  const clean = String(sym || '').trim()
  if (!clean) return
  const key = normalizeSymKey(clean)
  const matched = markets.value.find((m) => normalizeSymKey(m.symbol) === key)
  selectedSymbol.value = matched ? matched.symbol : clean
  showMarketPicker.value = false
}

function categoryCount(catId) {
  return markets.value.filter((m) => matchCategory(m, catId)).length
}

function openMarketPicker(cat = 'all') {
  marketCategory.value = cat
  showMarketPicker.value = true
}

function openFundsModal(tab = 'deposit') {
  protocolStore.openFundsModal(tab)
}

function updateFundingCountdown() {
  const now = new Date()
  nowMs.value = now.getTime()
  const minsLeft = 59 - now.getMinutes()
  const secsLeft = 59 - now.getSeconds()
  fundingCountdown.value = `${String(minsLeft).padStart(2, '0')}:${String(secsLeft).padStart(2, '0')}`
}

const favoriteMarketRows = computed(() => {
  const byKey = new Map(markets.value.map((m) => [normalizeSymKey(m.symbol), m]))
  const rows = []
  for (const sym of favorites.value) {
    const m = byKey.get(normalizeSymKey(sym))
    if (m) rows.push(m)
  }
  return rows
})

function matchCategory(m, cat) {
  if (cat === 'all') return true
  if (cat === 'favorites') return isFavorite(m.symbol)
  const ac = String(m.assetClass || 'crypto').toLowerCase()
  if (cat === 'crypto') return ac.includes('crypto')
  if (cat === 'equity') return ac.includes('equit') || ac.includes('stock') || ac.includes('rwa') || ac.includes('etf')
  if (cat === 'fx') return ac.includes('fx') || ac.includes('forex') || ac.includes('commod') || ac.includes('metal')
  return true
}

const filteredPickerMarkets = computed(() => {
  const q = marketSearch.value.trim().toLowerCase()
  return markets.value
    .filter((m) => matchCategory(m, marketCategory.value))
    .filter((m) => !q || m.symbol.toLowerCase().includes(q) || String(m.name || '').toLowerCase().includes(q))
    .sort((a, b) => (b.volume24hUsd || 0) - (a.volume24hUsd || 0))
})

const activeMarket = computed(() => {
  const key = normalizeSymKey(selectedSymbol.value)
  const m = markets.value.find((x) => normalizeSymKey(x.symbol) === key) || markets.value[0] || FALLBACK_MARKETS[0]
  const numOr = (v, fb) => (v !== null && v !== undefined && Number.isFinite(Number(v)) ? Number(v) : fb)
  return {
    symbol: m.symbol,
    usd_tick_size: numOr(m.usdTickSize, 0.01),
    base_lots_decimals: numOr(m.baseLotsDecimals, 2),
    taker_fee_bps: numOr(m.takerFeeBps, 3.5),
    maker_fee_bps: numOr(m.makerFeeBps, 0.5),
    max_leverage: numOr(m.maxLeverage, 20),
    priceUsd: Number(m.priceUsd) || 0,
    indexPrice: Number(m.indexPrice) || 0,
    change24hUsd: Number(m.change24hUsd) || 0,
    change24hPct: Number(m.change24hPct) || 0,
    volume24hUsd: Number(m.volume24hUsd) || 0,
    openInterestUsd: Number(m.openInterestUsd) || 0,
    fundingRate1h: Number(m.fundingRate1h) || 0,
    marketCapUsd: Number(m.marketCapUsd) || 0,
  }
})

const activeMarketPositions = computed(() => {
  const key = normalizeSymKey(selectedSymbol.value)
  return (traderState.value?.openPositions || []).filter((p) => normalizeSymKey(p.symbol) === key)
})

const activeMarketOpenOrders = computed(() => {
  const key = normalizeSymKey(selectedSymbol.value)
  return (traderState.value?.openOrders || []).filter((o) => normalizeSymKey(o.symbol) === key)
})

const hasOrphanReduceOnlyOrders = computed(() =>
  activeMarketPositions.value.length === 0 &&
  activeMarketOpenOrders.value.some((o) => o.reduceOnly || o.isConditional),
)

const bookPanelAsks = computed(() => {
  const rows = (streamState.value.asks || []).slice(0, 8)
  let cumUsd = 0
  const built = rows.map(([p, q]) => {
    const price = Number(p) || 0
    const sizeUsd = price * (Number(q) || 0)
    cumUsd += sizeUsd
    return { price, sizeUsd, cumUsd }
  })
  const maxCum = Math.max(1, cumUsd)
  return built.map((r) => ({ ...r, depthPct: Math.min(100, (r.cumUsd / maxCum) * 100) })).reverse()
})

const bookPanelBids = computed(() => {
  const rows = (streamState.value.bids || []).slice(0, 8)
  let cumUsd = 0
  const built = rows.map(([p, q]) => {
    const price = Number(p) || 0
    const sizeUsd = price * (Number(q) || 0)
    cumUsd += sizeUsd
    return { price, sizeUsd, cumUsd }
  })
  const maxCum = Math.max(1, cumUsd)
  return built.map((r) => ({ ...r, depthPct: Math.min(100, (r.cumUsd / maxCum) * 100) }))
})

const bookSpreadInfo = computed(() => {
  const tick = Number(activeMarket.value.usd_tick_size) || 0.01
  return { tickLabel: tick >= 1 ? `${tick}` : `${tick}` }
})

const maxMarketLeverage = computed(() => Math.max(1, Math.floor(Number(activeMarket.value.max_leverage) || 20)))

const leveragePresets = computed(() => {
  const maxL = maxMarketLeverage.value
  const base = [1, 2, 5, 10, 20, 40, 50].filter((x) => x < maxL)
  const picked = base.length > 4 ? [1, base[Math.floor(base.length * 0.35)], base[Math.floor(base.length * 0.7)], maxL] : [...base, maxL]
  return [...new Set(picked)].sort((a, b) => a - b)
})

watch(maxMarketLeverage, (maxL) => {
  if (leverageCap.value > maxL) leverageCap.value = maxL
  if (leverageCap.value < 1) leverageCap.value = 1
})

const liveMid = computed(() => {
  const sameSym = normalizeSymKey(streamState.value.symbol) === normalizeSymKey(selectedSymbol.value)
  if (sameSym && streamState.value.mid > 0) return streamState.value.mid
  return activeMarket.value.priceUsd || 0
})
const realizedToday = computed(() => traderState.value?.realizedPnlToday ?? 0)
const effectiveEquityUsd = computed(() => (traderState.value?.initialized ? Math.max(0, Number(traderState.value.equityUsd) || 0) : 0))

const tradeTargetUsd = computed(() =>
  effectiveEquityUsd.value > 0
    ? (effectiveEquityUsd.value * Math.max(0.05, Number(tpCapitalPct.value) || 0.48)) / 100
    : 0,
)
const tradeRiskUsd = computed(() =>
  effectiveEquityUsd.value > 0
    ? (effectiveEquityUsd.value * Math.max(0.05, Number(slCapitalPct.value) || 0.32)) / 100
    : 0,
)
const maxDailyLossUsd = computed(() =>
  effectiveEquityUsd.value > 0
    ? (effectiveEquityUsd.value * Math.max(0.1, Number(goals.value.maxDailyLossPct) || 1.5)) / 100
    : 0,
)

const compoundingPlan = computed(() => {
  const currentEq = effectiveEquityUsd.value
  if (!(currentEq > 0)) return null
  const monthly = Math.max(1, Number(goals.value.monthlyGoalPct) || 10)
  const now = new Date()
  const year = now.getFullYear()
  const month = now.getMonth()
  const todayKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const monthLabel = now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const dailyMap = traderState.value?.dailyPnlByDate || {}

  // Collect all Mon-Fri trading days of the current calendar month
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const bizDates = []
  for (let d = 1; d <= daysInMonth; d++) {
    const dt = new Date(year, month, d)
    const dow = dt.getDay()
    if (dow === 0 || dow === 6) continue
    const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    bizDates.push({
      dateKey,
      weekday: weekdays[dow],
      shortDate: dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      status: dateKey < todayKey ? 'past' : dateKey === todayKey ? 'today' : 'future',
    })
  }

  const sessions = Math.max(1, bizDates.length)
  const dailyRate = Math.pow(1 + monthly / 100, 1 / sessions) - 1
  const pastMtdPnl = bizDates
    .filter((b) => b.status === 'past')
    .reduce((sum, b) => sum + Number(dailyMap[b.dateKey]?.pnlUsd || 0), 0)
  const initial = Math.max(1, currentEq - pastMtdPnl - (realizedToday.value || 0))

  const rows = []
  let eq = initial
  bizDates.forEach((b, idx) => {
    const target_usd = eq * dailyRate
    const rec = dailyMap[b.dateKey] || { pnlUsd: 0, tradesCount: 0 }
    const actualPnlUsd = Number(rec.pnlUsd || 0)
    const tradesCount = Number(rec.tradesCount || 0)
    const actualRoiPct = eq > 0 ? (actualPnlUsd / eq) * 100 : 0
    const end_equity = b.status === 'past' && tradesCount > 0 ? Math.max(1, eq + actualPnlUsd) : eq + target_usd
    rows.push({
      day: idx + 1,
      dateKey: b.dateKey,
      weekday: b.weekday,
      shortDate: b.shortDate,
      status: b.status,
      start_equity: eq,
      target_usd,
      end_equity,
      actualPnlUsd,
      actualRoiPct,
      tradesCount,
    })
    eq = end_equity
  })

  return {
    month_label: monthLabel,
    initial_capital_usd: initial,
    monthly_goal_pct: monthly,
    sessions,
    daily_rate_pct: dailyRate * 100,
    final_equity_usd: eq,
    rows,
  }
})

const activeCompoundRow = computed(() => {
  const rows = compoundingPlan.value?.rows
  if (!Array.isArray(rows) || !rows.length) return null
  const idx = Math.max(0, Math.min(rows.length - 1, (Number(goals.value.currentSessionDay) || 1) - 1))
  return rows[idx]
})

const activeDailyGoalUsd = computed(() => {
  if (effectiveEquityUsd.value <= 0) return 0
  if (activeCompoundRow.value?.target_usd > 0) {
    return activeCompoundRow.value.target_usd
  }
  const rate = Number(compoundingPlan.value?.daily_rate_pct) || 0.48
  return (effectiveEquityUsd.value * rate) / 100
})

const activeDailyGoalPct = computed(() =>
  effectiveEquityUsd.value > 0 ? (activeDailyGoalUsd.value / effectiveEquityUsd.value) * 100 : (Number(goals.value.monthlyGoalPct) || 10) / 20,
)
const realizedTodayPct = computed(() =>
  effectiveEquityUsd.value > 0 ? (realizedToday.value / effectiveEquityUsd.value) * 100 : 0,
)
const totalUnrealizedPnlUsd = computed(() => Number(traderState.value?.unrealizedPnlUsd || 0))
const todayNetPnlUsd = computed(() => realizedToday.value + totalUnrealizedPnlUsd.value)
const todayRoiPct = computed(() => (effectiveEquityUsd.value > 0 ? (todayNetPnlUsd.value / effectiveEquityUsd.value) * 100 : 0))

const dailyGoalHit = computed(() => activeDailyGoalUsd.value > 0 && realizedToday.value >= activeDailyGoalUsd.value)
const dailyDrawdownLocked = computed(() => maxDailyLossUsd.value > 0 && realizedToday.value <= -maxDailyLossUsd.value)
const remainingDailyGoalUsd = computed(() => Math.max(0, activeDailyGoalUsd.value - Math.max(0, realizedToday.value)))
const remainingDailyGoalPct = computed(() =>
  effectiveEquityUsd.value > 0
    ? Math.max(0.05, (remainingDailyGoalUsd.value / effectiveEquityUsd.value) * 100)
    : activeDailyGoalPct.value,
)

const bidSharePct = computed(() => Math.min(95, Math.max(5, 50 + streamState.value.obiPct * 0.5)))
const deltaBiasLabel = computed(() => {
  if (streamState.value.cvd5mUsd > 5000 && streamState.value.obiPct > 8) return 'Strong Buy Flow'
  if (streamState.value.cvd5mUsd < -5000 && streamState.value.obiPct < -8) return 'Strong Sell Pressure'
  return 'Balanced Flow'
})
const deltaBiasClass = computed(() => {
  if (streamState.value.cvd5mUsd > 5000 && streamState.value.obiPct > 8) return 'text-emerald-400 border-emerald-500/30'
  if (streamState.value.cvd5mUsd < -5000 && streamState.value.obiPct < -8) return 'text-rose-400 border-rose-500/30'
  return 'text-zinc-300 border-white/[0.08]'
})

const isFeedStale = computed(() => {
  const sameSym = normalizeSymKey(streamState.value.symbol) === normalizeSymKey(selectedSymbol.value)
  if (!sameSym || !streamState.value.wsConnected) return true
  const upd = Number(streamState.value.updatedMs || 0)
  return upd > 0 && nowMs.value - upd > 5_000
})

const vwapImpactBps = computed(() => {
  const units = Number(orderPlan.value?.total_units || 0)
  if (!(units > 0)) return null
  const levels = tradeSide.value === 'buy' ? streamState.value.asks : streamState.value.bids
  if (!Array.isArray(levels) || !levels.length) return null
  const best = Number(levels[0]?.[0] || 0)
  if (!(best > 0)) return null
  let rem = units
  let notional = 0
  for (const [px, qty] of levels) {
    if (rem <= 0) break
    const take = Math.min(rem, Number(qty) || 0)
    notional += take * Number(px)
    rem -= take
  }
  if (rem > 1e-9) return Infinity
  const vwap = notional / units
  return tradeSide.value === 'buy'
    ? Math.max(0, ((vwap - best) / best) * 10_000)
    : Math.max(0, ((best - vwap) / best) * 10_000)
})

const executionGateReason = computed(() => {
  if (dailyDrawdownLocked.value) {
    return `Daily loss limit reached ($${Math.abs(realizedToday.value).toFixed(2)} / $${maxDailyLossUsd.value.toFixed(2)}) — trading locked.`
  }
  if (dailyGoalHit.value && goals.value.lockOnDailyGoal) {
    return `Daily profit goal reached ($${realizedToday.value.toFixed(2)}) — session locked.`
  }
  if (!orderPlan.value) return ''
  if (Number(orderPlan.value.total_base_lots || 0) <= 0) {
    return 'Order size is below Phoenix minimum lot size for this market.'
  }
  if (traderState.value?.initialized) {
    const reqMargin = Number(orderPlan.value.notional_usd || 0) / Math.max(1, Number(leverageCap.value) || 1)
    const freeCol = Number(traderState.value.freeCollateralUsd || 0)
    if (reqMargin > freeCol * 1.001) {
      return `Insufficient free collateral ($${freeCol.toFixed(2)}) for required margin ($${reqMargin.toFixed(2)}).`
    }
  }
  if (execStyle.value === 'fok' && isFeedStale.value) {
    return 'L2 feed STALE (>5s) — FOK execution blocked (fail-closed).'
  }
  if (execStyle.value === 'fok' && vwapImpactBps.value !== null && vwapImpactBps.value > maxSlippageBps.value) {
    const label = Number.isFinite(vwapImpactBps.value) ? `${vwapImpactBps.value.toFixed(1)} bps` : '>500 bps'
    return `L2 VWAP slippage (${label}) exceeds ${maxSlippageBps.value} bps ceiling.`
  }
  return ''
})

const spreadBps = computed(() => {
  const b = Number(streamState.value.bestBid || 0)
  const a = Number(streamState.value.bestAsk || 0)
  if (!(b > 0 && a > b)) return 0
  return ((a - b) / ((a + b) / 2)) * 10_000
})

const routerRecommendation = computed(() => {
  const taker = Number(activeMarket.value.taker_fee_bps || 3.5)
  const maker = Number(activeMarket.value.maker_fee_bps || 0.5)
  if (spreadBps.value >= 6) {
    const saveBps = Math.max(0, taker - maker + spreadBps.value * 0.5)
    return { style: 'maker', reason: `saves ~${saveBps.toFixed(1)}bps` }
  }
  return { style: 'fok', reason: `tight ${spreadBps.value.toFixed(1)}bps spread` }
})

const costBreakdownLabel = computed(() => {
  const phx = execStyle.value === 'maker' ? Number(activeMarket.value.maker_fee_bps || 0.5) : Number(activeMarket.value.taker_fee_bps || 3.5)
  const flt = flightEnabled ? PHOENIX_FLIGHT_FEE_BPS : 0
  return `${spreadBps.value.toFixed(1)}sp+${phx.toFixed(1)}+${flt}bps`
})

const orderPlan = computed(() => {
  if (!wasmReady.value || effectiveEquityUsd.value <= 0) return null
  const wasm = getWasmSync()
  if (!wasm?.wasm_compute_target_perp_order_plan) return null

  const sameSym = normalizeSymKey(streamState.value.symbol) === normalizeSymKey(selectedSymbol.value)
  const bids = sameSym && streamState.value.bids.length > 0
    ? streamState.value.bids.map(([price, qty]) => ({ price, qty }))
    : []
  const asks = sameSym && streamState.value.asks.length > 0
    ? streamState.value.asks.map(([price, qty]) => ({ price, qty }))
    : []

  try {
    return wasm.wasm_compute_target_perp_order_plan(
      {
        symbol: activeMarket.value.symbol,
        usd_tick_size: activeMarket.value.usd_tick_size,
        base_lots_decimals: activeMarket.value.base_lots_decimals,
        taker_fee_bps: activeMarket.value.taker_fee_bps,
        maker_fee_bps: activeMarket.value.maker_fee_bps,
        max_leverage: activeMarket.value.max_leverage,
      },
      tradeSide.value,
      bids,
      asks,
      execStyle.value,
      effectiveEquityUsd.value,
      activeDailyGoalUsd.value,
      realizedToday.value,
      maxDailyLossUsd.value,
      tradeTargetUsd.value,
      tradeRiskUsd.value,
      leverageCap.value,
      tpMode.value === 'ladder' ? [40, 40, 20] : [100, 0, 0],
      flightEnabled ? PHOENIX_FLIGHT_FEE_BPS : 0,
      45,
      Boolean(goals.value.lockOnDailyGoal),
      execStyle.value === 'maker' && domLimitPrice.value > 0 ? domLimitPrice.value : null,
    )
  } catch {
    return null
  }
})

function formatPrice(px) {
  const n = Number(px) || 0
  if (n >= 1000) return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  if (n >= 10) return n.toFixed(2)
  return n.toFixed(4)
}

function formatRoadEq(eq) {
  const n = Number(eq) || 0
  if (n < 100) return n.toFixed(2)
  return n.toFixed(0)
}

function formatCompactUsd(v) {
  const abs = Math.abs(Number(v) || 0)
  if (abs >= 1_000_000_000_000) return `${(abs / 1_000_000_000_000).toFixed(2)}T`
  if (abs >= 1_000_000_000) return `${(abs / 1_000_000_000).toFixed(2)}B`
  if (abs >= 1_000_000) return `${(abs / 1_000_000).toFixed(2)}M`
  if (abs >= 1000) return `${(abs / 1000).toFixed(1)}k`
  return Math.round(abs).toString()
}

function goalPct(val, target) {
  if (!target || target <= 0) return 0
  return Math.min(100, Math.max(0, (val / target) * 100))
}

function applyCompoundDailyQuota(fraction = 1.0) {
  const tpPct = Math.max(0.05, Number((remainingDailyGoalPct.value * fraction).toFixed(2)))
  const slPct = Math.max(0.05, Number((tpPct * 0.67).toFixed(2)))
  tpCapitalPct.value = tpPct
  slCapitalPct.value = slPct
  statusMsg.value = {
    kind: 'ok',
    text: `Quota loaded: Target +${tpPct.toFixed(2)}% (+$${tradeTargetUsd.value.toFixed(2)}) · SL -${slPct.toFixed(2)}% (1.50x R:R)`,
  }
}

function setMonthlyCompoundPct(pct) {
  goals.value.compoundMode = true
  goals.value.monthlyGoalPct = pct
  persistGoals()
  applyCompoundDailyQuota(1.0)
}

function stepSessionDay(delta) {
  const next = Math.max(1, Math.min(20, (Number(goals.value.currentSessionDay) || 1) + delta))
  goals.value.currentSessionDay = next
  persistGoals()
}

function selectSessionDay(day) {
  goals.value.compoundMode = true
  goals.value.currentSessionDay = day
  persistGoals()
  applyCompoundDailyQuota(1.0)
}

function loadGoals() {
  try {
    const raw = localStorage.getItem(GOALS_STORAGE_KEY)
    if (!raw) return
    const p = JSON.parse(raw)
    if (p && typeof p === 'object') {
      goals.value = { ...goals.value, ...p }
    }
  } catch {}
}

function persistGoals() {
  try {
    localStorage.setItem(GOALS_STORAGE_KEY, JSON.stringify(goals.value))
  } catch {}
}

function startSymbolStream(sym) {
  if (stopStream) {
    stopStream()
    stopStream = null
  }
  streamState.value = {
    symbol: sym,
    bids: [],
    asks: [],
    l2History: [],
    bestBid: 0,
    bestAsk: 0,
    mid: 0,
    obiPct: 0,
    cvd1mUsd: 0,
    cvd5mUsd: 0,
    cvdSessionUsd: 0,
    fundingAprPct: 0,
    recentFills: [],
    wsConnected: false,
  }
  stopStream = createLiveMarketDeltaStream(sym, (upd) => {
    if (isUnmounted || normalizeSymKey(sym) !== normalizeSymKey(selectedSymbol.value)) return
    streamState.value = upd
  })
}

async function refreshTrader() {
  await protocolStore.refreshPhoenixFunds()
}

async function simulateRpc() {
  if (!orderPlan.value?.valid) return
  if (executionGateReason.value) {
    statusMsg.value = { kind: 'error', text: executionGateReason.value }
    return
  }
  busy.value = true
  statusMsg.value = null
  try {
    const auth = protocolStore.walletAddress || '11111111111111111111111111111111'
    const built = await buildTargetPerpAtomicTx({
      authority: auth,
      market: activeMarket.value,
      plan: orderPlan.value,
      subaccountIndex: 0,
      style: execStyle.value,
      includeConditionalSl: includeConditionalSl.value,
    })
    const sim = built.simulation || (await simulatePhoenixTx(built.transaction, MAINNET_RPC_URL))
    if (sim.ok) {
      statusMsg.value = {
        kind: 'ok',
        text: `Simulation OK (${built.ixCount} Ixs · ${sim.unitsConsumed || 0} CU · limit ${built.computeUnits} · fee ${built.priorityFeeMicroLamports} µL)`,
      }
    } else {
      statusMsg.value = { kind: 'error', text: sim.reason || 'RPC simulation failed' }
    }
  } catch (err) {
    statusMsg.value = { kind: 'error', text: err?.message || 'Failed to simulate on RPC' }
  } finally {
    busy.value = false
  }
}

async function sendProtectedPerpTx(built) {
  const sendConn = built.activeRpcUrl && built.activeRpcUrl !== MAINNET_RPC_URL
    ? new Connection(built.activeRpcUrl, 'confirmed')
    : mainnetConn
  return signAndSendMainnetTransaction(built.transaction, sendConn, protocolStore.walletProvider || 'auto', {
    ...built,
    securityPolicy: {
      expectedFeePayer: protocolStore.walletAddress,
      phoenixProgramId: built.phoenixProgramId,
      flightProgramId: built.flightProgramId,
      allowSplToken: false,
    },
  })
}

async function executeOrder() {
  if (!orderPlan.value?.valid) return
  statusMsg.value = null
  if (dailyDrawdownLocked.value || (dailyGoalHit.value && goals.value.lockOnDailyGoal) || executionGateReason.value) {
    statusMsg.value = { kind: 'error', text: executionGateReason.value || 'Risk gate locked.' }
    return
  }
  if (!(await protocolStore.ensureWalletSigner())) {
    protocolStore.openWalletModal()
    return
  }

  busy.value = true
  try {
    const built = await buildTargetPerpAtomicTx({
      authority: protocolStore.walletAddress,
      market: activeMarket.value,
      plan: orderPlan.value,
      subaccountIndex: 0,
      style: execStyle.value,
      includeConditionalSl: includeConditionalSl.value,
    })
    if (built.simulation && !built.simulation.ok) {
      statusMsg.value = { kind: 'error', text: built.simulation.reason || 'Pre-flight simulation failed' }
      return
    }
    const sig = await sendProtectedPerpTx(built)
    statusMsg.value = {
      kind: 'ok',
      text: `Atomic Order executed on Phoenix Mainnet (${built.ixCount} Ixs · ${sig.slice(0, 8)}…)`,
      url: `https://solscan.io/tx/${sig}`,
    }
    await refreshTrader()
  } catch (err) {
    statusMsg.value = { kind: 'error', text: err?.message || 'Error executing Target Perp' }
  } finally {
    busy.value = false
  }
}

async function cancelAllMarketOrders() {
  if (!(await protocolStore.ensureWalletSigner())) {
    protocolStore.openWalletModal()
    return
  }
  busy.value = true
  statusMsg.value = null
  try {
    const hasLimits = activeMarketOpenOrders.value.some((o) => !o.isConditional)
    const built = await buildCancelAllOrdersTx({
      authority: protocolStore.walletAddress,
      symbol: selectedSymbol.value,
      hasLimitOrders: hasLimits,
      includeConditional: true,
      subaccountIndex: 0,
      rpcUrl: MAINNET_RPC_URL,
    })
    if (built.simulation && !built.simulation.ok) {
      statusMsg.value = { kind: 'error', text: built.simulation.reason || 'Cancel All simulation failed' }
      return
    }
    const sig = await sendProtectedPerpTx(built)
    const extraCond = built.conditionalCancelledCount > 0 ? ` (+${built.conditionalCancelledCount} conditional)` : ''
    statusMsg.value = {
      kind: 'ok',
      text: `All open orders on ${selectedSymbol.value} cancelled${extraCond}`,
      url: `https://solscan.io/tx/${sig}`,
    }
    await refreshTrader()
  } catch (err) {
    statusMsg.value = { kind: 'error', text: err?.message || 'Error cancelling open orders' }
  } finally {
    busy.value = false
  }
}

async function closeSinglePosition(pos) {
  if (!(await protocolStore.ensureWalletSigner())) {
    protocolStore.openWalletModal()
    return
  }
  busy.value = true
  statusMsg.value = null
  try {
    const built = await buildSingleReduceOnlyCloseTx({
      authority: protocolStore.walletAddress,
      symbol: pos.symbol,
      side: pos.side,
      sizeUnits: pos.size,
      markPriceUsd: Number(pos.markPrice || (normalizeSymKey(pos.symbol) === normalizeSymKey(selectedSymbol.value) ? liveMid.value : 0) || activeMarket.value.priceUsd || 0),
      subaccountIndex: pos.subaccountIndex ?? 0,
    })
    if (built.simulation && !built.simulation.ok) {
      statusMsg.value = { kind: 'error', text: built.simulation.reason || 'Close position simulation failed' }
      return
    }
    const sig = await sendProtectedPerpTx(built)
    const condTxt = built.conditionalCancelledCount > 0 ? ` (+${built.conditionalCancelledCount} cond cancelled)` : ''
    statusMsg.value = { kind: 'ok', text: `Position ${pos.symbol} closed${condTxt}`, url: `https://solscan.io/tx/${sig}` }
    await refreshTrader()
  } catch (err) {
    statusMsg.value = { kind: 'error', text: err?.message || 'Error closing position' }
  } finally {
    busy.value = false
  }
}

async function cancelSingleOpenOrder(ord) {
  if (!(await protocolStore.ensureWalletSigner())) {
    protocolStore.openWalletModal()
    return
  }
  busy.value = true
  statusMsg.value = null
  try {
    const built = await buildCancelSingleOrderTx({
      authority: protocolStore.walletAddress,
      symbol: ord.symbol || selectedSymbol.value,
      priceInTicks: ord.priceInTicks ?? ord.orderId?.priceInTicks ?? null,
      orderSequenceNumber: ord.orderSequenceNumber ?? ord.orderId?.orderSequenceNumber ?? null,
      nodePointer: ord.nodePointer ?? 0,
      isConditional: Boolean(ord.isConditional || ord.triggerPrice != null),
      conditionalOrderId: ord.conditionalOrderId ?? ord.id ?? null,
      conditionalOrderIndex: ord.conditionalOrderIndex ?? null,
      subaccountIndex: 0,
      rpcUrl: MAINNET_RPC_URL,
    })
    if (built.simulation && !built.simulation.ok) {
      statusMsg.value = { kind: 'error', text: built.simulation.reason || 'Cancel simulation failed' }
      return
    }
    const sig = await sendProtectedPerpTx(built)
    statusMsg.value = { kind: 'ok', text: `Order cancelled on ${selectedSymbol.value}`, url: `https://solscan.io/tx/${sig}` }
    await refreshTrader()
  } catch (err) {
    statusMsg.value = { kind: 'error', text: err?.message || 'Error cancelling order' }
  } finally {
    busy.value = false
  }
}

async function editSingleOrderPrice(ord, draftKey) {
  const newPx = Number(orderEditDraft.value[draftKey])
  if (!(newPx > 0)) return
  if (!(await protocolStore.ensureWalletSigner())) {
    protocolStore.openWalletModal()
    return
  }
  busy.value = true
  statusMsg.value = null
  try {
    const activePos = activeMarketPositions.value.find((p) => normalizeSymKey(p.symbol) === normalizeSymKey(ord.symbol || selectedSymbol.value))
    const isAsk = String(ord.side || '').toLowerCase().includes('ask') || String(ord.side || '').toLowerCase().includes('sell')
    const inferredPosSide = activePos?.side || (isAsk ? 'LONG' : 'SHORT')
    const orderKind = ord.triggerRole === 'sl' || String(ord.label || '').toUpperCase().startsWith('SL') ? 'sl' : 'tp'
    const built = await buildEditTpSlOrderTx({
      authority: protocolStore.walletAddress,
      symbol: ord.symbol || selectedSymbol.value,
      kind: orderKind,
      positionSide: inferredPosSide,
      newPriceUsd: newPx,
      baseLots: Number(ord.baseLots ?? ord.sizeInBaseLots ?? 1),
      isConditional: Boolean(ord.isConditional),
      cancelOrder: ord.isConditional
        ? { priceInTicks: ord.priceInTicks ?? null, isConditional: true }
        : {
            priceInTicks: ord.priceInTicks ?? ord.orderId?.priceInTicks ?? null,
            orderSequenceNumber: ord.orderSequenceNumber ?? ord.orderId?.orderSequenceNumber ?? null,
            nodePointer: ord.nodePointer ?? 0,
          },
      subaccountIndex: 0,
      rpcUrl: MAINNET_RPC_URL,
    })
    if (built.simulation && !built.simulation.ok) {
      statusMsg.value = { kind: 'error', text: built.simulation.reason || 'Order edit simulation failed' }
      return
    }
    const sig = await sendProtectedPerpTx(built)
    orderEditDraft.value[draftKey] = null
    editingOrderKey.value = null
    statusMsg.value = { kind: 'ok', text: `Order updated @ $${formatPrice(newPx)}`, url: `https://solscan.io/tx/${sig}` }
    await refreshTrader()
  } catch (err) {
    statusMsg.value = { kind: 'error', text: err?.message || 'Error editing order' }
  } finally {
    busy.value = false
  }
}

async function onChartEditLiveOrder({ order, newPriceUsd }) {
  if (!order || !(newPriceUsd > 0)) return
  const key = String(order.id || order.orderSequenceNumber || 'chart')
  orderEditDraft.value[key] = newPriceUsd
  await editSingleOrderPrice(order, key)
}

async function updatePositionSl(pos) {
  const newPx = Number(quickSlDraft.value[pos.symbol])
  if (!(newPx > 0)) return
  if (!(await protocolStore.ensureWalletSigner())) {
    protocolStore.openWalletModal()
    return
  }
  busy.value = true
  statusMsg.value = null
  try {
    const built = await buildEditTpSlOrderTx({
      authority: protocolStore.walletAddress,
      symbol: pos.symbol,
      kind: 'sl',
      positionSide: pos.side,
      newPriceUsd: newPx,
      subaccountIndex: 0,
      rpcUrl: MAINNET_RPC_URL,
    })
    const sig = await sendProtectedPerpTx(built)
    quickSlDraft.value[pos.symbol] = null
    editingSlSymbol.value = null
    statusMsg.value = { kind: 'ok', text: `SL updated for ${pos.symbol} @ $${formatPrice(newPx)}`, url: `https://solscan.io/tx/${sig}` }
    await refreshTrader()
  } catch (err) {
    statusMsg.value = { kind: 'error', text: err?.message || 'Error updating Stop-Loss' }
  } finally {
    busy.value = false
  }
}

function onDragOrderLevel({ kind, price }) {
  const plan = orderPlan.value
  const entry = plan?.entry_px || liveMid.value
  const units = plan?.total_units || 0
  if (!(entry > 0) || !(units > 0) || !(price > 0) || !(effectiveEquityUsd.value > 0)) return
  const isLong = tradeSide.value === 'buy'
  if (kind === 'sl' && (isLong ? price >= entry : price <= entry)) return
  if (kind === 'tp' && (isLong ? price <= entry : price >= entry)) return
  const rawUsd = Math.abs(price - entry) * units
  const netUsd = kind === 'tp' ? Math.max(0.0001, rawUsd - Number(plan?.est_fees_usd || 0)) : Math.max(0.0001, rawUsd)
  const maxPct = kind === 'sl' ? 50 : 100
  const pct = Math.min(maxPct, Math.max(0.05, Number(((netUsd / effectiveEquityUsd.value) * 100).toFixed(2))))
  if (kind === 'sl') {
    slCapitalPct.value = pct
  } else if (kind === 'tp') {
    tpCapitalPct.value = pct
  }
}

function onApplyRrBox({ side, entryPx, slPx, tpPx }) {
  tradeSide.value = side === 'sell' ? 'sell' : 'buy'
  const riskDist = Math.abs(entryPx - slPx)
  const rewardDist = Math.abs(tpPx - entryPx)
  if (riskDist > 0 && rewardDist > 0) {
    const rr = rewardDist / riskDist
    tpCapitalPct.value = Math.min(100, Math.max(0.05, Number((slCapitalPct.value * rr).toFixed(2))))
  }
  statusMsg.value = {
    kind: 'ok',
    text: `${side === 'sell' ? 'SHORT' : 'LONG'} R:R Box applied to ticket (R:R ${(rewardDist / Math.max(1e-9, riskDist)).toFixed(2)}x)`,
  }
}

function onDomPriceClick({ price, side }) {
  execStyle.value = 'maker'
  tradeSide.value = side === 'sell' ? 'sell' : 'buy'
  domLimitPrice.value = price
  statusMsg.value = {
    kind: 'ok',
    text: `Limit DOM: ${side === 'sell' ? 'SHORT' : 'LONG'} Post-Only Maker @ $${formatPrice(price)}`,
  }
}

function applyRouteQuery() {
  const clean = sanitizePerpQuery(route.query, markets.value)
  if (clean.sym) selectedSymbol.value = clean.sym
  if (clean.side) tradeSide.value = clean.side
  if (clean.lev !== null) leverageCap.value = clean.lev
  if (effectiveEquityUsd.value > 0) {
    if (clean.risk !== null) {
      slCapitalPct.value = Math.min(25, Math.max(0.05, Number(((clean.risk / effectiveEquityUsd.value) * 100).toFixed(2))))
    }
    if (clean.tpUsd !== null) {
      tpCapitalPct.value = Math.min(50, Math.max(0.05, Number(((clean.tpUsd / effectiveEquityUsd.value) * 100).toFixed(2))))
    }
  }
}

watch(selectedSymbol, (sym) => {
  domLimitPrice.value = null
  startSymbolStream(sym)
})

watch(
  () => route.query,
  () => { applyRouteQuery() },
)

watch(
  () => protocolStore.walletAddress,
  () => { refreshTrader() },
)

async function loadMarketsWithStats() {
  try {
    const res = await fetchAllPhoenixPerpMarketsWithStats()
    if (res?.live && Array.isArray(res.markets) && res.markets.length > 0) {
      markets.value = res.markets
    }
  } catch {}
}

function onDocPointerDown(ev) {
  if (showMarketPicker.value && marketPickerWrap.value && !marketPickerWrap.value.contains(ev.target)) {
    showMarketPicker.value = false
  }
}

let isUnmounted = false

onMounted(async () => {
  isUnmounted = false
  loadGoals()
  loadFavorites()
  updateFundingCountdown()
  clockTimer = setInterval(updateFundingCountdown, 1000)
  document.addEventListener('pointerdown', onDocPointerDown)

  applyRouteQuery()
  startSymbolStream(selectedSymbol.value)

  await ensureWasmLoaded()
  if (isUnmounted) return
  wasmReady.value = true
  await Promise.all([loadMarketsWithStats(), refreshTrader()])
  if (isUnmounted) return
  if (!(Number(route.query?.tpUsd) > 0)) {
    const rate = Number(compoundingPlan.value?.daily_rate_pct) || 0.48
    tpCapitalPct.value = Number(rate.toFixed(2))
    slCapitalPct.value = Number((rate * 0.67).toFixed(2))
  }
  applyRouteQuery()
  if (!stopStream || normalizeSymKey(streamState.value.symbol) !== normalizeSymKey(selectedSymbol.value)) {
    startSymbolStream(selectedSymbol.value)
  }
  traderPoll = setInterval(refreshTrader, 15_000)
  statsPoll = setInterval(loadMarketsWithStats, 30_000)
})

onActivated(() => {
  if (!stopStream) startSymbolStream(selectedSymbol.value)
  if (!clockTimer) clockTimer = setInterval(updateFundingCountdown, 1000)
  if (!traderPoll) traderPoll = setInterval(refreshTrader, 15_000)
  if (!statsPoll) statsPoll = setInterval(loadMarketsWithStats, 30_000)
})

onDeactivated(() => {
  if (stopStream) { stopStream(); stopStream = null }
  if (traderPoll) { clearInterval(traderPoll); traderPoll = null }
  if (statsPoll) { clearInterval(statsPoll); statsPoll = null }
  if (clockTimer) { clearInterval(clockTimer); clockTimer = null }
})

onUnmounted(() => {
  isUnmounted = true
  document.removeEventListener('pointerdown', onDocPointerDown)
  if (stopStream) { stopStream(); stopStream = null }
  if (traderPoll) { clearInterval(traderPoll); traderPoll = null }
  if (statsPoll) { clearInterval(statsPoll); statsPoll = null }
  if (clockTimer) { clearInterval(clockTimer); clockTimer = null }
})
</script>
