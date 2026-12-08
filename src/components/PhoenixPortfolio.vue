<template>
  <section class="min-h-full px-4 sm:px-6 py-4 space-y-4 text-zinc-100">
    <!-- Top Header & Ghost Mode Bar -->
    <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[#0D1017] border border-white/[0.07] rounded-xl px-4 py-3">
      <div class="flex items-center gap-3 min-w-0">
        <div class="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center shrink-0">
          <svg class="w-4 h-4 text-blue-400" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
            <rect x="2.5" y="4.5" width="15" height="11" rx="2" />
            <path d="M13 10h4.5M14.2 10a.6.6 0 100 .01" />
          </svg>
        </div>
        <div class="min-w-0">
          <div class="flex items-center gap-2 flex-wrap">
            <h1 class="text-sm sm:text-base font-bold text-white tracking-tight">Perp Portfolio</h1>
            <span class="px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded bg-white/[0.05] border border-white/[0.08] text-zinc-300">
              Phoenix CLOB
            </span>
            <span
              v-if="isGhostMode"
              class="px-2 py-0.5 text-[10px] font-mono font-semibold rounded bg-amber-500/15 border border-amber-500/30 text-amber-300"
            >
              Ghost Mode · Read-Only · {{ shortAddr(activeWallet) }}
            </span>
            <span
              v-else-if="activeWallet"
              class="px-2 py-0.5 text-[10px] font-mono rounded bg-emerald-500/10 border border-emerald-500/25 text-emerald-300"
            >
              {{ shortAddr(activeWallet) }}
            </span>
          </div>
          <p class="text-[11px] text-zinc-400 truncate">
            Live multi-subaccount equity, margin health, exposure breakdown, and on-chain fills.
          </p>
        </div>
      </div>

      <!-- Ghost Mode Inspector + Actions -->
      <div class="flex flex-wrap items-center gap-2">
        <form @submit.prevent="applyGhostMode" class="flex items-center gap-1.5">
          <input
            v-model="ghostInput"
            type="text"
            placeholder="Ghost wallet (Solana addr)…"
            class="h-8 w-44 sm:w-60 px-2.5 rounded-lg bg-[#090B0F] border border-white/[0.09] focus:border-blue-500/50 outline-none text-xs font-mono text-white placeholder-zinc-500"
          />
          <button
            type="submit"
            class="h-8 px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-semibold text-zinc-200 transition-colors"
          >
            View
          </button>
          <button
            v-if="isGhostMode"
            type="button"
            @click="clearGhostMode"
            class="h-8 px-2.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-xs font-semibold text-amber-300 transition-colors"
          >
            Exit Ghost
          </button>
        </form>

        <button
          v-if="activeWallet"
          @click="loadDashboard()"
          :disabled="loading"
          class="h-8 px-2.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-xs font-semibold text-zinc-300 transition-colors disabled:opacity-50"
        >
          {{ loading ? 'Syncing…' : 'Refresh' }}
        </button>

        <button
          v-if="activeWallet"
          @click="openInJournal"
          class="h-8 px-3 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/30 text-xs font-semibold text-blue-300 transition-colors"
        >
          Analyze in Journal →
        </button>
      </div>
    </div>

    <!-- Action Status Banner -->
    <div
      v-if="statusMsg"
      class="px-3.5 py-2.5 rounded-xl border text-xs font-mono flex items-center justify-between gap-3"
      :class="statusMsg.kind === 'error'
        ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
        : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'"
    >
      <span>{{ statusMsg.text }}</span>
      <div class="flex items-center gap-3 shrink-0">
        <a
          v-if="statusMsg.url"
          :href="statusMsg.url"
          target="_blank"
          rel="noopener noreferrer"
          class="underline hover:text-white"
        >
          Solscan ↗
        </a>
        <button @click="statusMsg = null" class="text-white/60 hover:text-white">✕</button>
      </div>
    </div>

    <!-- Empty Wallet Prompt -->
    <div
      v-if="!activeWallet"
      class="bg-[#0D1017] border border-white/[0.07] rounded-2xl p-8 text-center space-y-4"
    >
      <p class="text-sm font-semibold text-white">Connect your Solana wallet or enter a Ghost address</p>
      <p class="text-xs text-zinc-400 max-w-md mx-auto">
        Inspect live Phoenix Perps equity, cross/isolated collateral, open positions, TP/SL orders, and historical PnL.
      </p>
      <div class="flex items-center justify-center gap-3">
        <button
          @click="protocolStore.openWalletModal()"
          class="h-9 px-4 rounded-lg bg-white text-[#090B0F] text-xs font-bold hover:bg-zinc-200 transition-colors"
        >
          Connect Wallet
        </button>
        <button
          @click="navigateToPerp"
          class="h-9 px-4 rounded-lg bg-white/[0.06] border border-white/[0.1] text-xs font-semibold text-zinc-200 hover:bg-white/[0.1] transition-colors"
        >
          Open Perp Terminal
        </button>
      </div>
    </div>

    <!-- Main Portfolio Grid -->
    <template v-else>
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <!-- Left: Equity / PnL Chart (8 cols) -->
        <div class="lg:col-span-8 bg-[#0D1017] border border-white/[0.07] rounded-xl p-4 flex flex-col justify-between">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
            <!-- Chart Mode Tabs -->
            <div class="flex items-center gap-1 bg-[#090B0F] p-1 rounded-lg border border-white/[0.06] w-fit">
              <button
                v-for="m in CHART_MODES"
                :key="m.id"
                @click="chartMode = m.id"
                class="px-2.5 py-1 rounded-md text-xs font-semibold transition-colors"
                :class="chartMode === m.id ? 'bg-white/[0.1] text-white' : 'text-zinc-400 hover:text-zinc-200'"
              >
                {{ m.label }}
              </button>
            </div>

            <!-- Timeframe Selector -->
            <div class="flex items-center gap-1 flex-wrap">
              <button
                v-for="tf in TIMEFRAMES"
                :key="tf"
                @click="selectRange(tf)"
                class="px-2 py-1 rounded-md text-[11px] font-mono font-semibold transition-colors border"
                :class="selectedRange === tf
                  ? 'bg-sky-500/15 border-sky-400/40 text-sky-300'
                  : 'bg-transparent border-transparent text-zinc-400 hover:text-white hover:bg-white/[0.04]'"
              >
                {{ tf }}
              </button>
            </div>
          </div>

          <!-- Chart Readout -->
          <div class="flex items-baseline justify-between mb-3">
            <div class="flex items-baseline gap-2.5">
              <span class="text-2xl sm:text-3xl font-mono font-bold tabular-nums text-white">
                {{ fmtUsd(heroValue) }}
              </span>
              <span
                class="text-xs sm:text-sm font-mono font-semibold tabular-nums"
                :class="heroDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'"
              >
                {{ fmtSignedUsd(heroDelta) }}
              </span>
            </div>
            <span class="text-[11px] font-mono text-zinc-500">
              {{ chartMode === 'value' ? 'Portfolio Value' : chartMode === 'cumPnl' ? 'Cumulative Net PnL' : 'Daily Net PnL' }}
            </span>
          </div>

          <!-- Chart Canvas -->
          <div class="relative h-[265px] w-full">
            <canvas ref="chartCanvasRef"></canvas>
            <div
              v-if="!loading && activeSeries.length === 0"
              class="absolute inset-0 flex items-center justify-center text-xs text-zinc-500 font-mono"
            >
              No historical points available for this timeframe.
            </div>
          </div>
        </div>

        <!-- Right: Account Summary / Health / Breakdown (4 cols) -->
        <div class="lg:col-span-4 bg-[#0D1017] border border-white/[0.07] rounded-xl p-4 flex flex-col gap-3">
          <div class="flex items-center gap-1 border-b border-white/[0.06] pb-2">
            <button
              v-for="tab in SUMMARY_TABS"
              :key="tab.id"
              @click="summaryTab = tab.id"
              class="px-2.5 py-1 rounded-md text-xs font-semibold transition-colors"
              :class="summaryTab === tab.id ? 'bg-white/[0.08] text-white' : 'text-zinc-400 hover:text-zinc-200'"
            >
              {{ tab.label }}
            </button>
          </div>

          <!-- Summary Tab -->
          <div v-if="summaryTab === 'summary'" class="space-y-2.5">
            <div class="grid grid-cols-2 gap-2">
              <div class="bg-[#090B0F] border border-white/[0.05] rounded-lg p-2.5">
                <p class="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">Total Exposure</p>
                <p class="text-sm font-mono font-bold tabular-nums text-white mt-0.5">{{ fmtUsd(account.totalExposureUsd) }}</p>
              </div>
              <div class="bg-[#090B0F] border border-white/[0.05] rounded-lg p-2.5">
                <p class="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">Available Cash</p>
                <p class="text-sm font-mono font-bold tabular-nums text-white mt-0.5">{{ fmtUsd(account.freeCollateralUsd) }}</p>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-2">
              <div class="bg-[#090B0F] border border-white/[0.05] rounded-lg p-2.5">
                <p class="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">Collateral Balance</p>
                <p class="text-sm font-mono font-bold tabular-nums text-white mt-0.5">{{ fmtUsd(account.collateralBalanceUsd) }}</p>
              </div>
              <div class="bg-[#090B0F] border border-white/[0.05] rounded-lg p-2.5">
                <p class="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">Isolated Collateral</p>
                <p class="text-sm font-mono font-bold tabular-nums text-white mt-0.5">{{ fmtUsd(account.isolatedCollateralUsd) }}</p>
              </div>
            </div>

            <div class="grid grid-cols-3 gap-2">
              <div class="bg-[#090B0F] border border-white/[0.05] rounded-lg p-2">
                <p class="text-[10px] text-zinc-500 font-semibold truncate">Unrealized PnL</p>
                <p
                  class="text-xs font-mono font-bold tabular-nums mt-0.5"
                  :class="account.unrealizedPnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'"
                >
                  {{ fmtSignedUsd(account.unrealizedPnlUsd) }}
                </p>
              </div>
              <div class="bg-[#090B0F] border border-white/[0.05] rounded-lg p-2">
                <p class="text-[10px] text-zinc-500 font-semibold truncate">Initial Margin</p>
                <p class="text-xs font-mono font-bold tabular-nums text-zinc-200 mt-0.5">{{ fmtUsd(account.marginUsedUsd) }}</p>
              </div>
              <div class="bg-[#090B0F] border border-white/[0.05] rounded-lg p-2">
                <p class="text-[10px] text-zinc-500 font-semibold truncate">Maint. Margin</p>
                <p class="text-xs font-mono font-bold tabular-nums text-zinc-200 mt-0.5">{{ fmtUsd(account.maintenanceMarginUsd) }}</p>
              </div>
            </div>

            <div class="pt-1">
              <p class="text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-1.5">Trading Totals</p>
              <div class="grid grid-cols-3 gap-2">
                <div class="bg-[#090B0F] border border-white/[0.05] rounded-lg p-2">
                  <p class="text-[10px] text-zinc-500">Realized PnL</p>
                  <p
                    class="text-xs font-mono font-bold tabular-nums mt-0.5"
                    :class="totals.realizedPnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'"
                  >
                    {{ fmtSignedUsd(totals.realizedPnlUsd) }}
                  </p>
                </div>
                <div class="bg-[#090B0F] border border-white/[0.05] rounded-lg p-2">
                  <p class="text-[10px] text-zinc-500">Total Funding</p>
                  <p
                    class="text-xs font-mono font-bold tabular-nums mt-0.5"
                    :class="totals.totalFundingUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'"
                  >
                    {{ fmtSignedUsd(totals.totalFundingUsd) }}
                  </p>
                </div>
                <div class="bg-[#090B0F] border border-white/[0.05] rounded-lg p-2">
                  <p class="text-[10px] text-zinc-500">Trading Fees</p>
                  <p class="text-xs font-mono font-bold tabular-nums text-rose-400 mt-0.5">
                    {{ fmtSignedUsd(totals.tradingFeesUsd) }}
                  </p>
                </div>
                <div class="bg-[#090B0F] border border-white/[0.05] rounded-lg p-2">
                  <p class="text-[10px] text-zinc-500">Deposited</p>
                  <p class="text-xs font-mono font-bold tabular-nums text-zinc-200 mt-0.5">{{ fmtUsd(totals.totalDepositedUsd) }}</p>
                </div>
                <div class="bg-[#090B0F] border border-white/[0.05] rounded-lg p-2">
                  <p class="text-[10px] text-zinc-500">Withdrawn</p>
                  <p class="text-xs font-mono font-bold tabular-nums text-zinc-200 mt-0.5">{{ fmtUsd(totals.totalWithdrawnUsd) }}</p>
                </div>
                <div class="bg-[#090B0F] border border-white/[0.05] rounded-lg p-2">
                  <p class="text-[10px] text-zinc-500">Total Traded</p>
                  <p class="text-xs font-mono font-bold tabular-nums text-zinc-200 mt-0.5">{{ fmtUsd(totals.totalTradedUsd) }}</p>
                </div>
              </div>
            </div>
          </div>

          <!-- Account Health Tab -->
          <div v-else-if="summaryTab === 'health'" class="space-y-3 py-1">
            <div class="flex items-center justify-between">
              <span class="text-xs text-zinc-400">Account Health</span>
              <div class="flex items-center gap-2">
                <span class="text-sm font-mono font-bold text-emerald-400">{{ account.accountHealthPct.toFixed(1) }}%</span>
                <span class="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                  {{ account.riskState }} · {{ account.riskTier }}
                </span>
              </div>
            </div>
            <div class="w-full h-2.5 rounded-full bg-white/[0.06] overflow-hidden">
              <div
                class="h-full rounded-full transition-all duration-300"
                :class="account.accountHealthPct >= 50 ? 'bg-emerald-400' : account.accountHealthPct >= 25 ? 'bg-amber-400' : 'bg-rose-500'"
                :style="{ width: `${Math.min(100, Math.max(0, account.accountHealthPct))}%` }"
              ></div>
            </div>
            <div class="space-y-2 pt-2 text-xs font-mono">
              <div class="flex justify-between py-1.5 border-b border-white/[0.05]">
                <span class="text-zinc-400">Portfolio Equity</span>
                <span class="text-white font-semibold">{{ fmtUsd(account.equityUsd) }}</span>
              </div>
              <div class="flex justify-between py-1.5 border-b border-white/[0.05]">
                <span class="text-zinc-400">Initial Margin Ratio</span>
                <span class="text-zinc-200">{{ marginRatioPct(account.marginUsedUsd) }}%</span>
              </div>
              <div class="flex justify-between py-1.5 border-b border-white/[0.05]">
                <span class="text-zinc-400">Maintenance Margin Ratio</span>
                <span class="text-zinc-200">{{ marginRatioPct(account.maintenanceMarginUsd) }}%</span>
              </div>
              <div class="flex justify-between py-1.5">
                <span class="text-zinc-400">Account Leverage</span>
                <span class="text-zinc-200">{{ accountLeverage }}x</span>
              </div>
            </div>
          </div>

          <!-- Breakdown Tab -->
          <div v-else class="space-y-2.5 max-h-[270px] overflow-y-auto pr-1">
            <div v-if="account.openPositions.length === 0" class="py-10 text-center text-xs text-zinc-500 font-mono">
              No open positions to break down.
            </div>
            <div
              v-for="p in account.openPositions"
              :key="`bd_${p.symbol}_${p.subaccountIndex}`"
              class="bg-[#090B0F] border border-white/[0.05] rounded-lg p-2.5 space-y-1.5"
            >
              <div class="flex items-center justify-between text-xs font-mono">
                <div class="flex items-center gap-1.5">
                  <span class="font-bold text-white">{{ p.symbol }}</span>
                  <span
                    class="px-1.5 py-0.2 rounded text-[10px] font-bold"
                    :class="p.side === 'LONG' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'"
                  >
                    {{ p.side }}
                  </span>
                </div>
                <span class="text-zinc-300">{{ fmtUsd(p.positionValueUsd) }} ({{ exposureSharePct(p.positionValueUsd) }}%)</span>
              </div>
              <div class="w-full h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                <div
                  class="h-full rounded-full"
                  :class="p.side === 'LONG' ? 'bg-emerald-400' : 'bg-rose-400'"
                  :style="{ width: `${exposureSharePct(p.positionValueUsd)}%` }"
                ></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Lower Panel: Positions | Open Orders | Balances | TWAP | History -->
      <div class="bg-[#0D1017] border border-white/[0.07] rounded-xl overflow-hidden">
        <!-- Table Header Controls -->
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-2.5 border-b border-white/[0.07]">
          <div class="flex items-center gap-1 overflow-x-auto">
            <button
              v-for="tab in TABLE_TABS"
              :key="tab.id"
              @click="activeTableTab = tab.id"
              class="px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors"
              :class="activeTableTab === tab.id ? 'bg-white/[0.09] text-white' : 'text-zinc-400 hover:text-zinc-200'"
            >
              {{ tab.label }}
              <span class="ml-1 text-[10px] font-mono text-zinc-400">({{ tabCount(tab.id) }})</span>
            </button>
          </div>

          <div class="flex items-center gap-2 flex-wrap">
            <select
              v-model="marketFilter"
              class="h-7 px-2 rounded-md bg-[#090B0F] border border-white/[0.08] text-xs font-mono text-zinc-200 outline-none"
            >
              <option value="ALL">Market: All</option>
              <option v-for="m in availableMarkets" :key="m" :value="m">{{ m }}</option>
            </select>

            <select
              v-model="sideFilter"
              class="h-7 px-2 rounded-md bg-[#090B0F] border border-white/[0.08] text-xs font-mono text-zinc-200 outline-none"
            >
              <option value="BOTH">Side: Both</option>
              <option value="LONG">Long</option>
              <option value="SHORT">Short</option>
            </select>

            <button
              v-if="activeTableTab === 'positions' && !isGhostMode && filteredPositions.length > 0"
              @click="closeAllPositions"
              :disabled="busy"
              class="h-7 px-2.5 rounded-md bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-[11px] font-semibold text-rose-300 transition-colors disabled:opacity-50"
            >
              Close All
            </button>
          </div>
        </div>

        <!-- Positions Table -->
        <div v-if="activeTableTab === 'positions'" class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs font-mono tabular-nums">
            <thead>
              <tr class="border-b border-white/[0.06] text-[10px] uppercase tracking-wider text-zinc-500">
                <th class="py-2.5 px-4">Market</th>
                <th class="py-2.5 px-3">Size</th>
                <th class="py-2.5 px-3">Position Value</th>
                <th class="py-2.5 px-3">Entry Price</th>
                <th class="py-2.5 px-3">Mark Price</th>
                <th class="py-2.5 px-3">Liq. Price</th>
                <th class="py-2.5 px-3">uPnL</th>
                <th class="py-2.5 px-3">Margin</th>
                <th class="py-2.5 px-3">Funding</th>
                <th class="py-2.5 px-3">TP / SL</th>
                <th v-if="!isGhostMode" class="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="filteredPositions.length === 0">
                <td :colspan="isGhostMode ? 10 : 11" class="py-10 text-center text-zinc-500">
                  No open positions matching current filters.
                </td>
              </tr>
              <tr
                v-for="pos in filteredPositions"
                :key="`${pos.symbol}_${pos.subaccountIndex}`"
                class="border-b border-white/[0.04] hover:bg-white/[0.02]"
              >
                <td class="py-2.5 px-4">
                  <div class="flex items-center gap-1.5">
                    <button
                      type="button"
                      @click="router.push({ path: '/perp', query: { sym: pos.symbol } })"
                      :title="`Open ${pos.symbol} chart in Perp Terminal`"
                      class="font-bold text-white hover:text-blue-400 transition-colors cursor-pointer"
                    >
                      {{ pos.symbol }}
                    </button>
                    <span
                      class="px-1.5 py-0.5 rounded text-[10px] font-bold"
                      :class="pos.side === 'LONG' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'"
                    >
                      {{ pos.side }}
                    </span>
                    <span class="text-[10px] text-zinc-400">{{ pos.leverage }}x</span>
                  </div>
                </td>
                <td class="py-2.5 px-3 text-zinc-200">{{ fmtQty(pos.size) }} {{ pos.symbol }}</td>
                <td class="py-2.5 px-3 text-white font-semibold">{{ fmtUsd(pos.positionValueUsd) }}</td>
                <td class="py-2.5 px-3 text-zinc-300">{{ fmtPrice(pos.entryPrice) }}</td>
                <td class="py-2.5 px-3 text-zinc-200">{{ fmtPrice(pos.markPrice) }}</td>
                <td class="py-2.5 px-3 text-amber-300">{{ pos.liqPx > 0 ? fmtPrice(pos.liqPx) : 'N/A' }}</td>
                <td
                  class="py-2.5 px-3 font-semibold"
                  :class="pos.unrealizedPnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'"
                >
                  {{ fmtSignedUsd(pos.unrealizedPnlUsd) }}
                </td>
                <td class="py-2.5 px-3 text-zinc-300">{{ fmtUsd(pos.marginUsd) }}</td>
                <td
                  class="py-2.5 px-3"
                  :class="pos.fundingUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'"
                >
                  {{ fmtSignedUsd(pos.fundingUsd) }}
                </td>
                <td class="py-2.5 px-3 text-[11px] text-zinc-300">
                  <div v-if="pos.tpPrice" class="text-emerald-400">TP {{ fmtPrice(pos.tpPrice) }}</div>
                  <div v-if="pos.slPrice" class="text-rose-400">SL {{ fmtPrice(pos.slPrice) }}</div>
                  <span v-if="!pos.tpPrice && !pos.slPrice" class="text-zinc-600">—</span>
                </td>
                <td v-if="!isGhostMode" class="py-2.5 px-4 text-right">
                  <button
                    @click="closeSinglePosition(pos)"
                    :disabled="busy"
                    class="px-2.5 py-1 rounded bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-[11px] font-semibold text-rose-300 transition-colors disabled:opacity-50"
                  >
                    Close
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Open Orders Table -->
        <div v-else-if="activeTableTab === 'orders'" class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs font-mono tabular-nums">
            <thead>
              <tr class="border-b border-white/[0.06] text-[10px] uppercase tracking-wider text-zinc-500">
                <th class="py-2.5 px-4">Market</th>
                <th class="py-2.5 px-3">Type</th>
                <th class="py-2.5 px-3">Side</th>
                <th class="py-2.5 px-3">Price</th>
                <th class="py-2.5 px-3">Size</th>
                <th v-if="!isGhostMode" class="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="filteredOrders.length === 0">
                <td :colspan="isGhostMode ? 5 : 6" class="py-10 text-center text-zinc-500">
                  No active open or conditional orders.
                </td>
              </tr>
              <tr
                v-for="ord in filteredOrders"
                :key="`${ord.symbol}_${ord.orderId}_${ord.orderType}`"
                class="border-b border-white/[0.04] hover:bg-white/[0.02]"
              >
                <td class="py-2.5 px-4 font-bold text-white">{{ ord.symbol }}</td>
                <td class="py-2.5 px-3">
                  <span class="px-1.5 py-0.5 rounded bg-white/[0.06] text-[10px] text-zinc-200">{{ ord.orderType }}</span>
                </td>
                <td
                  class="py-2.5 px-3 font-semibold"
                  :class="ord.side === 'BID' || ord.side === 'BUY' || ord.side === 'LONG' ? 'text-emerald-400' : 'text-rose-400'"
                >
                  {{ ord.side }}
                </td>
                <td class="py-2.5 px-3 text-zinc-200">{{ fmtPrice(ord.price) }}</td>
                <td class="py-2.5 px-3 text-zinc-300">{{ ord.size }}</td>
                <td v-if="!isGhostMode" class="py-2.5 px-4 text-right">
                  <button
                    @click="cancelSingleOrder(ord)"
                    :disabled="busy"
                    class="px-2.5 py-1 rounded bg-white/[0.06] hover:bg-rose-500/20 border border-white/[0.1] text-[11px] font-semibold text-zinc-200 hover:text-rose-300 transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Balances Table -->
        <div v-else-if="activeTableTab === 'balances'" class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs font-mono tabular-nums">
            <thead>
              <tr class="border-b border-white/[0.06] text-[10px] uppercase tracking-wider text-zinc-500">
                <th class="py-2.5 px-4">Asset</th>
                <th class="py-2.5 px-3">Subaccount</th>
                <th class="py-2.5 px-3">Balance</th>
                <th class="py-2.5 px-4 text-right">Value (USD)</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="account.balances.length === 0">
                <td colspan="4" class="py-10 text-center text-zinc-500">No collateral balances recorded.</td>
              </tr>
              <tr
                v-for="bal in account.balances"
                :key="`${bal.asset}_${bal.subaccountIndex}`"
                class="border-b border-white/[0.04] hover:bg-white/[0.02]"
              >
                <td class="py-2.5 px-4 font-bold text-white">{{ bal.asset }}</td>
                <td class="py-2.5 px-3 text-zinc-400">#{{ bal.subaccountIndex }}</td>
                <td class="py-2.5 px-3 text-zinc-200">{{ bal.balance.toLocaleString('en-US', { maximumFractionDigits: 6 }) }}</td>
                <td class="py-2.5 px-4 text-right text-white font-semibold">{{ fmtUsd(bal.valueUsd) }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- TWAP Table -->
        <div v-else-if="activeTableTab === 'twap'" class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs font-mono tabular-nums">
            <thead>
              <tr class="border-b border-white/[0.06] text-[10px] uppercase tracking-wider text-zinc-500">
                <th class="py-2.5 px-4">Market</th>
                <th class="py-2.5 px-3">Side</th>
                <th class="py-2.5 px-3">Status</th>
                <th class="py-2.5 px-4 text-right">Details</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="twaps.length === 0">
                <td colspan="4" class="py-10 text-center text-zinc-500">No active TWAP orders.</td>
              </tr>
              <tr
                v-for="(tw, i) in twaps"
                :key="tw.twapId || i"
                class="border-b border-white/[0.04]"
              >
                <td class="py-2.5 px-4 font-bold text-white">{{ tw.marketSymbol || tw.symbol || '—' }}</td>
                <td class="py-2.5 px-3 text-zinc-300">{{ tw.side || '—' }}</td>
                <td class="py-2.5 px-3 text-zinc-300">{{ tw.status || 'active' }}</td>
                <td class="py-2.5 px-4 text-right text-zinc-400">{{ tw.twapId || '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- History Table -->
        <div v-else class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs font-mono tabular-nums">
            <thead>
              <tr class="border-b border-white/[0.06] text-[10px] uppercase tracking-wider text-zinc-500">
                <th class="py-2.5 px-4">Date</th>
                <th class="py-2.5 px-3">Asset</th>
                <th class="py-2.5 px-3">Side</th>
                <th class="py-2.5 px-3">Entry</th>
                <th class="py-2.5 px-3">Exit</th>
                <th class="py-2.5 px-3">Size USD</th>
                <th class="py-2.5 px-3">Net PnL</th>
                <th class="py-2.5 px-3">Setup</th>
                <th class="py-2.5 px-4 text-right">Tx</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="filteredHistory.length === 0">
                <td colspan="9" class="py-10 text-center text-zinc-500">
                  No closed trades matching current filters.
                </td>
              </tr>
              <tr
                v-for="t in filteredHistory.slice(0, 100)"
                :key="t.id"
                class="border-b border-white/[0.04] hover:bg-white/[0.02]"
              >
                <td class="py-2.5 px-4 text-zinc-400">{{ fmtDate(t.timestamp) }}</td>
                <td class="py-2.5 px-3 font-bold text-white">{{ t.asset }}</td>
                <td
                  class="py-2.5 px-3 font-semibold"
                  :class="t.direction === 'LONG' ? 'text-emerald-400' : 'text-rose-400'"
                >
                  {{ t.direction }}
                </td>
                <td class="py-2.5 px-3 text-zinc-300">{{ fmtPrice(t.entryPrice) }}</td>
                <td class="py-2.5 px-3 text-zinc-300">{{ fmtPrice(t.exitPrice) }}</td>
                <td class="py-2.5 px-3 text-zinc-200">{{ fmtUsd(t.sizeUsd) }}</td>
                <td
                  class="py-2.5 px-3 font-semibold"
                  :class="t.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'"
                >
                  {{ fmtSignedUsd(t.pnl) }}
                </td>
                <td class="py-2.5 px-3 text-zinc-400">{{ t.setup }}</td>
                <td class="py-2.5 px-4 text-right">
                  <a
                    v-if="t.txSignature"
                    :href="`https://solscan.io/tx/${t.txSignature}`"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="text-blue-400 hover:underline"
                  >
                    ↗
                  </a>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Connection } from '@solana/web3.js'
import Chart from 'chart.js/auto'
import { useProtocolStore } from '../stores/protocol.js'
import { isValidSolanaAddress, signAndSendMainnetTransaction } from '../core/domain/SolanaWalletService.js'
import { buildAtomicCloseAllTx, fetchPhoenixPortfolioDashboard, fetchPhoenixPortfolioSeries } from '../core/phoenix/PhoenixPairEngine.js'
import {
  MAINNET_RPC_URL,
  buildCancelSingleOrderTx,
  buildSingleReduceOnlyCloseTx,
} from '../core/phoenix/PhoenixNativeService.js'

const emit = defineEmits(['navigate'])
const route = useRoute()
const router = useRouter()
const protocolStore = useProtocolStore()
const mainnetConn = new Connection(MAINNET_RPC_URL, 'confirmed')

const CHART_MODES = [
  { id: 'value', label: 'Value' },
  { id: 'cumPnl', label: 'Cumulative PnL' },
  { id: 'dailyPnl', label: 'Daily PnL' },
]
const TIMEFRAMES = ['1D', '1W', '1M', '3M', '6M', 'YTD', '1Y', 'All']
const SUMMARY_TABS = [
  { id: 'summary', label: 'Summary' },
  { id: 'health', label: 'Account Health' },
  { id: 'breakdown', label: 'Breakdown' },
]
const TABLE_TABS = [
  { id: 'positions', label: 'Positions' },
  { id: 'orders', label: 'Open Orders' },
  { id: 'balances', label: 'Balances' },
  { id: 'twap', label: 'TWAP' },
  { id: 'history', label: 'History' },
]

const ghostInput = ref('')
const loading = ref(false)
const busy = ref(false)
const statusMsg = ref(null)
const chartMode = ref('value')
const selectedRange = ref('All')
const summaryTab = ref('summary')
const activeTableTab = ref('positions')
const marketFilter = ref('ALL')
const sideFilter = ref('BOTH')

const dashboard = ref(null)
const chartCanvasRef = ref(null)
let chartInstance = null

const ghostQueryAddr = computed(() => {
  const q = String(route.query.ghost || '').trim()
  return isValidSolanaAddress(q) ? q : ''
})
const isGhostMode = computed(() => Boolean(ghostQueryAddr.value))
const activeWallet = computed(() => ghostQueryAddr.value || protocolStore.walletAddress || '')

const account = computed(() => dashboard.value?.account || {
  traderAccount: '',
  initialized: false,
  equityUsd: 0,
  freeCollateralUsd: 0,
  marginUsedUsd: 0,
  maintenanceMarginUsd: 0,
  collateralBalanceUsd: 0,
  isolatedCollateralUsd: 0,
  totalExposureUsd: 0,
  unrealizedPnlUsd: 0,
  accumulatedFundingUsd: 0,
  riskState: 'healthy',
  riskTier: 'safe',
  accountHealthPct: 100,
  balances: [],
  openPositions: [],
  openOrders: [],
})
const totals = computed(() => dashboard.value?.tradingTotals || {
  realizedPnlUsd: 0,
  totalFundingUsd: 0,
  tradingFeesUsd: 0,
  totalDepositedUsd: 0,
  totalWithdrawnUsd: 0,
  totalTradedUsd: 0,
})
const twaps = computed(() => dashboard.value?.twaps || [])
const history = computed(() => dashboard.value?.history || [])

const activeSeries = computed(() => {
  if (!dashboard.value) return []
  if (chartMode.value === 'cumPnl') return dashboard.value.cumPnlSeries || []
  if (chartMode.value === 'dailyPnl') return dashboard.value.dailyPnlSeries || []
  return dashboard.value.valueSeries || []
})

const heroValue = computed(() => {
  if (chartMode.value === 'value') return account.value.equityUsd
  const s = activeSeries.value
  if (s.length > 0) return s[s.length - 1].value
  return totals.value.realizedPnlUsd
})

const heroDelta = computed(() => {
  const s = activeSeries.value
  if (chartMode.value === 'dailyPnl') {
    return s.reduce((sum, pt) => sum + pt.value, 0)
  }
  if (s.length >= 2) return s[s.length - 1].value - s[0].value
  return account.value.unrealizedPnlUsd
})

const accountLeverage = computed(() => {
  const eq = account.value.equityUsd
  if (!(eq > 0)) return '0.0'
  return (account.value.totalExposureUsd / eq).toFixed(2)
})

const availableMarkets = computed(() => {
  const set = new Set()
  for (const p of account.value.openPositions) if (p.symbol) set.add(p.symbol.toUpperCase())
  for (const o of account.value.openOrders) if (o.symbol) set.add(o.symbol.toUpperCase())
  for (const t of history.value) if (t.asset) set.add(String(t.asset).replace('-PERP', '').toUpperCase())
  return [...set].sort()
})

const filteredPositions = computed(() =>
  account.value.openPositions.filter((p) => {
    if (marketFilter.value !== 'ALL' && p.symbol.toUpperCase() !== marketFilter.value) return false
    if (sideFilter.value !== 'BOTH' && p.side !== sideFilter.value) return false
    return true
  }),
)

const filteredOrders = computed(() =>
  account.value.openOrders.filter((o) => {
    if (marketFilter.value !== 'ALL' && String(o.symbol).toUpperCase() !== marketFilter.value) return false
    const normSide = (o.side === 'BID' || o.side === 'BUY' || o.side === 'LONG') ? 'LONG' : 'SHORT'
    if (sideFilter.value !== 'BOTH' && normSide !== sideFilter.value) return false
    return true
  }),
)

const filteredHistory = computed(() =>
  history.value.filter((t) => {
    const sym = String(t.asset || '').replace('-PERP', '').toUpperCase()
    if (marketFilter.value !== 'ALL' && sym !== marketFilter.value) return false
    if (sideFilter.value !== 'BOTH' && t.direction !== sideFilter.value) return false
    return true
  }),
)

function tabCount(id) {
  if (id === 'positions') return filteredPositions.value.length
  if (id === 'orders') return filteredOrders.value.length
  if (id === 'balances') return account.value.balances.length
  if (id === 'twap') return twaps.value.length
  return filteredHistory.value.length
}

function shortAddr(addr) {
  if (!addr || addr.length < 10) return addr || ''
  return `${addr.slice(0, 4)}…${addr.slice(-4)}`
}

function fmtUsd(n) {
  const v = Number(n || 0)
  return `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function fmtSignedUsd(n) {
  const v = Number(n || 0)
  return `${v >= 0 ? '+' : '-'}$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function fmtPrice(n) {
  const v = Number(n || 0)
  const dec = v >= 100 ? 2 : v >= 1 ? 3 : 4
  return `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: dec })}`
}

function fmtQty(n) {
  return Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 4 })
}

function fmtDate(ts) {
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function marginRatioPct(m) {
  const eq = account.value.equityUsd
  if (!(eq > 0)) return '0.0'
  return ((Number(m || 0) / eq) * 100).toFixed(1)
}

function exposureSharePct(val) {
  const tot = account.value.totalExposureUsd
  if (!(tot > 0)) return '0.0'
  return Math.min(100, (Math.abs(Number(val || 0)) / tot) * 100).toFixed(1)
}

let dashboardSeq = 0

async function loadDashboard() {
  const reqId = ++dashboardSeq
  const addr = activeWallet.value
  if (!addr) {
    dashboard.value = null
    loading.value = false
    return
  }
  loading.value = true
  try {
    const res = await fetchPhoenixPortfolioDashboard(addr, { range: selectedRange.value })
    if (reqId !== dashboardSeq) return
    dashboard.value = res
    await nextTick()
    renderChart()
  } catch (err) {
    if (reqId !== dashboardSeq) return
    statusMsg.value = { kind: 'error', text: err?.message || 'Error loading Phoenix portfolio' }
  } finally {
    if (reqId === dashboardSeq) loading.value = false
  }
}

async function selectRange(tf) {
  selectedRange.value = tf
  const addr = activeWallet.value
  if (!addr) return
  if (dashboard.value?.wallet === addr) {
    const reqId = ++dashboardSeq
    loading.value = true
    try {
      const series = await fetchPhoenixPortfolioSeries(addr, tf)
      if (reqId !== dashboardSeq) return
      dashboard.value = { ...dashboard.value, range: tf, ...series }
      await nextTick()
      renderChart()
    } catch (err) {
      if (reqId !== dashboardSeq) return
      statusMsg.value = { kind: 'error', text: err?.message || 'Error loading chart range' }
    } finally {
      if (reqId === dashboardSeq) loading.value = false
    }
    return
  }
  loadDashboard()
}

function applyGhostMode() {
  const addr = ghostInput.value.trim()
  if (!isValidSolanaAddress(addr)) {
    statusMsg.value = { kind: 'error', text: 'Invalid Solana address for Ghost Mode.' }
    return
  }
  statusMsg.value = null
  router.replace({ query: { ...route.query, ghost: addr } })
}

function clearGhostMode() {
  ghostInput.value = ''
  const nextQuery = { ...route.query }
  delete nextQuery.ghost
  router.replace({ query: nextQuery })
}

function openInJournal() {
  if (!activeWallet.value) return
  router.push({ path: '/trading-journal', query: { wallet: activeWallet.value } })
}

function navigateToPerp() {
  emit('navigate', 'targetsperp')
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

async function closeSinglePosition(pos) {
  if (isGhostMode.value) return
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
      markPriceUsd: Number(pos.markPrice || pos.entryPrice || 0),
      subaccountIndex: pos.subaccountIndex ?? 0,
    })
    if (built.simulation && !built.simulation.ok) {
      statusMsg.value = { kind: 'error', text: built.simulation.reason || 'Close position simulation failed' }
      return
    }
    const sig = await sendProtectedPerpTx(built)
    const condTxt = built.conditionalCancelledCount > 0 ? ` (+${built.conditionalCancelledCount} cond cancelled)` : ''
    statusMsg.value = { kind: 'ok', text: `Position ${pos.symbol} closed${condTxt}`, url: `https://solscan.io/tx/${sig}` }
    await Promise.all([loadDashboard(), protocolStore.refreshPhoenixFunds()])
  } catch (err) {
    statusMsg.value = { kind: 'error', text: err?.message || 'Error closing position' }
  } finally {
    busy.value = false
  }
}

async function closeAllPositions() {
  if (isGhostMode.value || filteredPositions.value.length === 0) return
  if (!(await protocolStore.ensureWalletSigner())) {
    protocolStore.openWalletModal()
    return
  }
  busy.value = true
  statusMsg.value = null
  try {
    const built = await buildAtomicCloseAllTx({
      authority: protocolStore.walletAddress,
      positions: filteredPositions.value,
      connection: mainnetConn,
    })
    if (built.simulation && !built.simulation.ok) {
      statusMsg.value = { kind: 'error', text: built.simulation.reason || 'Atomic Close All simulation failed' }
      return
    }
    const sig = await sendProtectedPerpTx(built)
    const condTxt = built.conditionalCancelledCount > 0 ? ` (+${built.conditionalCancelledCount} cond)` : ''
    statusMsg.value = {
      kind: 'ok',
      text: `Closed ${built.closedCount} position(s) atomically${condTxt}`,
      url: `https://solscan.io/tx/${sig}`,
    }
    await Promise.all([loadDashboard(), protocolStore.refreshPhoenixFunds()])
  } catch (err) {
    statusMsg.value = { kind: 'error', text: err?.message || 'Atomic Close All failed' }
  } finally {
    busy.value = false
  }
}

async function cancelSingleOrder(ord) {
  if (isGhostMode.value) return
  if (!(await protocolStore.ensureWalletSigner())) {
    protocolStore.openWalletModal()
    return
  }
  busy.value = true
  statusMsg.value = null
  try {
    const built = await buildCancelSingleOrderTx({
      authority: protocolStore.walletAddress,
      symbol: ord.symbol,
      priceInTicks: ord.priceInTicks ?? null,
      orderSequenceNumber: ord.orderSequenceNumber ?? null,
      nodePointer: ord.nodePointer ?? 0,
      isConditional: Boolean(ord.isConditional),
      conditionalOrderId: ord.conditionalOrderId ?? ord.orderId ?? null,
      subaccountIndex: ord.subaccountIndex ?? 0,
      rpcUrl: MAINNET_RPC_URL,
    })
    const sig = await sendProtectedPerpTx(built)
    statusMsg.value = { kind: 'ok', text: `Order cancelled on ${ord.symbol}`, url: `https://solscan.io/tx/${sig}` }
    await loadDashboard()
  } catch (err) {
    statusMsg.value = { kind: 'error', text: err?.message || 'Error cancelling order' }
  } finally {
    busy.value = false
  }
}

function renderChart() {
  const ctx = chartCanvasRef.value
  if (!ctx) return
  if (chartInstance) {
    chartInstance.destroy()
    chartInstance = null
  }
  const pts = activeSeries.value
  if (!pts.length) return

  const isDaily = chartMode.value === 'dailyPnl'
  const labels = pts.map((p) => {
    const d = new Date(p.ts)
    return selectedRange.value === '1D' || selectedRange.value === '1W'
      ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit' })
      : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  })
  const values = pts.map((p) => p.value)
  const positive = (values[values.length - 1] ?? 0) >= 0
  const lineCol = chartMode.value === 'value' ? '#38bdf8' : (positive ? '#10b981' : '#f43f5e')

  chartInstance = new Chart(ctx, {
    type: isDaily ? 'bar' : 'line',
    data: {
      labels,
      datasets: [{
        data: values,
        borderColor: isDaily ? undefined : lineCol,
        backgroundColor: isDaily
          ? values.map((v) => (v >= 0 ? 'rgba(16,185,129,0.75)' : 'rgba(244,63,94,0.75)'))
          : (c) => {
              const g = c.chart.ctx.createLinearGradient(0, 0, 0, c.chart.height)
              const rgb = chartMode.value === 'value' ? '56,189,248' : (positive ? '16,185,129' : '244,63,94')
              g.addColorStop(0, `rgba(${rgb},0.28)`)
              g.addColorStop(1, `rgba(${rgb},0.0)`)
              return g
            },
        fill: !isDaily,
        tension: 0.3,
        pointRadius: pts.length > 50 ? 0 : 2.5,
        pointHoverRadius: 5,
        borderWidth: isDaily ? 0 : 2,
        borderRadius: isDaily ? 3 : 0,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#0D1017',
          borderColor: 'rgba(255,255,255,0.12)',
          borderWidth: 1,
          callbacks: {
            label: (item) => fmtUsd(item.parsed.y),
          },
        },
      },
      scales: {
        x: {
          grid: { color: 'rgba(255,255,255,0.03)' },
          ticks: { color: '#71717a', maxTicksLimit: 8, font: { size: 10 } },
        },
        y: {
          position: 'right',
          grid: { color: 'rgba(255,255,255,0.04)' },
          ticks: {
            color: '#71717a',
            font: { size: 10 },
            callback: (v) => `$${Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 })}`,
          },
        },
      },
    },
  })
}

watch(chartMode, async () => {
  await nextTick()
  renderChart()
})

watch(activeWallet, () => {
  if (ghostQueryAddr.value) ghostInput.value = ghostQueryAddr.value
  loadDashboard()
})

onMounted(() => {
  if (ghostQueryAddr.value) ghostInput.value = ghostQueryAddr.value
  loadDashboard()
})

onBeforeUnmount(() => {
  if (chartInstance) {
    chartInstance.destroy()
    chartInstance = null
  }
})
</script>
