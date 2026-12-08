<template>
  <section id="target-perp-terminal" class="min-h-screen w-full bg-[#090B0F] text-white pb-24 md:pb-12">
    <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 space-y-4">

      <!-- Top Market & Account Header Bar (Aevo Style) -->
      <header class="rounded-2xl bg-[#10131A] border border-white/[0.08] px-4 py-3 flex flex-wrap items-center justify-between gap-4">
        <div class="flex items-center gap-3">
          <div class="flex items-center -space-x-2">
            <CoinIcon :symbol="longSymbol" size-class="w-8 h-8 ring-2 ring-[#10131A]" />
            <CoinIcon :symbol="shortSymbol" size-class="w-8 h-8 ring-2 ring-[#10131A]" />
          </div>
          <div>
            <div class="flex items-center gap-2">
              <span class="text-sm font-bold text-white">{{ basePreset.longSym }} / {{ basePreset.shortSym }}</span>
              <span class="px-1.5 py-0.5 rounded bg-emerald-500/15 text-[10px] font-mono text-emerald-300 font-semibold">
                Delta-Neutral ≈ $0
              </span>
            </div>
            <div class="text-[11px] text-zinc-400">Market Delta · Statistical Pairs on Phoenix CLOB</div>
          </div>
        </div>

        <!-- Live Telemetry Strip -->
        <div class="flex flex-wrap items-center gap-5 text-xs font-mono tabular-nums">
          <div>
            <span class="text-[10px] text-zinc-500 font-sans block">Spread Dev</span>
            <span :class="liveResidualPct >= 0 ? 'text-emerald-400' : 'text-rose-400'" class="font-bold">
              {{ liveResidualPct >= 0 ? '+' : '' }}{{ liveResidualPct.toFixed(2) }}%
            </span>
          </div>
          <div>
            <span class="text-[10px] text-zinc-500 font-sans block">Z-Score</span>
            <span class="font-bold text-amber-300">{{ zScore >= 0 ? '+' : '' }}{{ zScore.toFixed(2) }}σ</span>
          </div>
          <div>
            <span class="text-[10px] text-zinc-500 font-sans block">OU τ₁/₂</span>
            <span class="text-zinc-200">{{ (telemetry?.stats?.halfLifeHours ?? 12).toFixed(1) }}h</span>
          </div>
          <div>
            <span class="text-[10px] text-zinc-500 font-sans block">Net Account Delta</span>
            <div class="flex items-center gap-1.5">
              <span class="text-zinc-200">{{ accountNetDeltaUsd !== null ? `${accountNetDeltaUsd >= 0 ? '+' : ''}$${Math.round(accountNetDeltaUsd).toLocaleString()}` : '—' }}</span>
              <button
                v-if="accountNetDeltaUsd !== null && Math.abs(accountNetDeltaUsd) >= 10 && accountState?.openPositions?.length"
                @click="rebalanceAccountDelta"
                :disabled="busy"
                class="px-1.5 py-0.5 rounded bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/40 text-[10px] font-sans font-bold text-indigo-200 disabled:opacity-40"
              >
                Rebalance ≈ $0
              </button>
            </div>
          </div>
          <div>
            <span class="text-[10px] text-zinc-500 font-sans block">Phoenix Equity</span>
            <span class="text-zinc-200">{{ accountState?.initialized ? `$${accountState.equityUsd.toFixed(2)}` : '—' }}</span>
          </div>
          <div>
            <span class="text-[10px] text-zinc-500 font-sans block">Free</span>
            <span class="text-emerald-400">{{ accountState?.initialized ? `$${accountState.freeCollateralUsd.toFixed(2)}` : '—' }}</span>
          </div>
        </div>

        <!-- Share Action -->
        <div class="flex items-center gap-2 ml-auto flex-wrap">
          <button
            @click="shareActiveSetup"
            class="h-8 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-[11px] font-semibold text-zinc-200 transition-colors"
          >
            {{ copiedShare ? 'Copied' : 'Share' }}
          </button>
        </div>
      </header>

      <!-- Direct Non-Custodial Deposit Notice (if connected & $0 balance) -->
      <div
        v-if="protocolStore.walletAddress && effectiveEquityUsd <= 0"
        class="rounded-xl bg-[#10131A] border border-amber-500/25 px-4 py-2.5 flex items-center justify-between gap-3 flex-wrap text-xs"
      >
        <span class="text-zinc-300">
          No collateral detected in your Phoenix Mainnet PDA. Deposit USDC directly from your wallet to trade delta-neutral pairs.
        </span>
        <div class="flex items-center gap-2 shrink-0">
          <button
            v-if="referralState !== 'active'"
            @click="activateMyReferral"
            :disabled="referralBusy"
            class="px-3 py-1 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-white font-semibold text-[11px] transition-colors"
          >
            {{ referralBusy ? 'Linking...' : 'Link 0 Gas' }}
          </button>
          <button
            @click="protocolStore.openFundsModal('deposit')"
            class="px-3 py-1 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#090B0F] font-bold text-[11px] transition-colors"
          >
            Deposit USDC
          </button>
        </div>
      </div>

      <!-- PRO TERMINAL (Top 5 Market Row + 2-Col Split) -->
      <div class="space-y-4">
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          <button
            v-for="preset in CURATED_PAIR_PRESETS"
            :key="preset.id"
            @click="selectPreset(preset)"
            class="p-3.5 rounded-2xl border text-left transition-all"
            :class="activePresetId === preset.id
              ? 'bg-[#151A26] border-sky-400/70 text-white'
              : 'bg-[#10131A] border-white/[0.07] text-zinc-400 hover:border-white/[0.18]'"
          >
            <div class="flex items-center justify-between gap-1">
              <div class="flex items-center gap-2 min-w-0">
                <div class="flex items-center -space-x-1.5 shrink-0">
                  <CoinIcon :symbol="preset.longSym" size-class="w-5 h-5 ring-1 ring-[#10131A]" />
                  <CoinIcon :symbol="preset.shortSym" size-class="w-5 h-5 ring-1 ring-[#10131A]" />
                </div>
                <span class="text-sm font-bold text-white truncate">{{ preset.longSym }} / {{ preset.shortSym }}</span>
              </div>
              <span v-if="bestSetupId === preset.id" class="px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300 text-[9.5px] font-bold">EDGE</span>
            </div>
            <div class="flex items-center justify-between mt-1.5 gap-1">
              <span class="text-[11px] text-zinc-500 truncate">{{ preset.tag }}</span>
              <span v-if="pairScanMap[preset.id]" class="text-[11px] font-mono tabular-nums" :class="pairScanMap[preset.id].actionable ? 'text-emerald-400' : 'text-zinc-400'">
                {{ pairScanMap[preset.id].signalLabel }}
              </span>
            </div>
          </button>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <!-- Left Column: Chart + Microstructure + Diagnostics -->
          <div class="lg:col-span-7 space-y-5">
            <div class="rounded-2xl bg-[#10131A] border border-white/[0.08] p-5 space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="inline-flex p-0.5 rounded-lg bg-[#090B0F] border border-white/[0.08]">
                  <button
                    @click="chartTab = 'spread'"
                    class="px-3 py-1 rounded-md text-xs font-semibold transition-colors"
                    :class="chartTab === 'spread' ? 'bg-indigo-500 text-white' : 'text-zinc-400 hover:text-white'"
                  >
                    Spread Z-Score
                  </button>
                  <button
                    @click="chartTab = 'orderflow'"
                    class="px-3 py-1 rounded-md text-xs font-semibold transition-colors"
                    :class="chartTab === 'orderflow' ? 'bg-indigo-500 text-white' : 'text-zinc-400 hover:text-white'"
                  >
                    DOM L2 · HVN · Absorption
                  </button>
                </div>
                <button @click="refreshPairData" :disabled="loadingPair" class="h-8 px-3 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-xs text-zinc-300">
                  {{ loadingPair ? 'Sync...' : 'Sync L2' }}
                </button>
              </div>

              <div v-if="chartTab === 'spread'" class="h-44 w-full rounded-xl bg-[#090B0F] border border-white/[0.06] p-3 flex items-center justify-center relative">
                <svg v-if="chartGeometry" viewBox="0 0 600 150" class="w-full h-full overflow-visible">
                  <line x1="0" :y1="chartGeometry.upper2Y" x2="600" :y2="chartGeometry.upper2Y" stroke="rgba(244,63,94,0.28)" stroke-dasharray="4 4" stroke-width="1" />
                  <line x1="0" :y1="chartGeometry.zeroY" x2="600" :y2="chartGeometry.zeroY" stroke="rgba(255,255,255,0.28)" stroke-dasharray="3 3" stroke-width="1.2" />
                  <line x1="0" :y1="chartGeometry.lower2Y" x2="600" :y2="chartGeometry.lower2Y" stroke="rgba(16,185,129,0.28)" stroke-dasharray="4 4" stroke-width="1" />
                  <path :d="chartGeometry.linePath" fill="none" stroke="#34d399" stroke-width="2.2" stroke-linecap="round" />
                  <circle :cx="chartGeometry.lastX" :cy="chartGeometry.lastY" r="4" fill="#34d399" />
                </svg>
                <div v-else class="w-full h-full flex flex-col justify-between p-4 animate-pulse">
                  <div class="h-2.5 w-32 rounded bg-white/[0.06]" />
                  <div class="flex items-end gap-2 h-24">
                    <div class="flex-1 h-1/3 rounded-t bg-white/[0.05]" />
                    <div class="flex-1 h-2/3 rounded-t bg-white/[0.06]" />
                    <div class="flex-1 h-1/2 rounded-t bg-white/[0.05]" />
                    <div class="flex-1 h-5/6 rounded-t bg-white/[0.07]" />
                    <div class="flex-1 h-2/5 rounded-t bg-white/[0.05]" />
                    <div class="flex-1 h-3/4 rounded-t bg-white/[0.06]" />
                  </div>
                  <div class="flex items-center justify-between">
                    <div class="h-2 w-20 rounded bg-white/[0.05]" />
                    <div class="h-2 w-16 rounded bg-white/[0.05]" />
                  </div>
                </div>
              </div>

              <div v-else class="rounded-xl bg-[#090B0F] border border-white/[0.06] p-3.5 space-y-3">
                <div class="flex items-center justify-between">
                  <div class="inline-flex p-0.5 rounded-lg bg-[#10131A] border border-white/[0.08]">
                    <button @click="activeMicroLeg = 'A'" class="px-2.5 py-1 rounded-md text-[11px] font-bold" :class="activeMicroLeg === 'A' ? 'bg-emerald-500/20 text-emerald-300' : 'text-zinc-400'">LONG {{ longSymbol }}</button>
                    <button @click="activeMicroLeg = 'B'" class="px-2.5 py-1 rounded-md text-[11px] font-bold" :class="activeMicroLeg === 'B' ? 'bg-rose-500/20 text-rose-300' : 'text-zinc-400'">SHORT {{ shortSymbol }}</button>
                  </div>
                  <span v-if="activeMicro" class="text-[11px] font-mono text-zinc-400">
                    OBI <strong class="text-white">{{ activeMicro.obiPct }}%</strong> · POC <strong class="text-amber-300">${{ formatPrice(activeMicro.pocPrice) }}</strong>
                  </span>
                </div>
                <div v-if="activeMicro" class="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px] font-mono tabular-nums">
                  <div class="space-y-0.5">
                    <div v-for="(ask, i) in activeMicro.asks.slice(0, 5).slice().reverse()" :key="`pa-${i}`" class="flex justify-between px-2 py-0.5 rounded bg-rose-500/10">
                      <span class="text-rose-400">${{ formatPrice(ask.price) }}</span>
                      <span class="text-zinc-200">{{ ask.qty.toFixed(2) }}</span>
                    </div>
                    <div class="flex justify-between px-2 py-0.5 bg-white/[0.04] rounded text-[10px]">
                      <span class="text-zinc-400">MID</span>
                      <span class="font-bold text-white">${{ formatPrice(activeMicro.mid) }}</span>
                    </div>
                    <div v-for="(bid, i) in activeMicro.bids.slice(0, 5)" :key="`pb-${i}`" class="flex justify-between px-2 py-0.5 rounded bg-emerald-500/10">
                      <span class="text-emerald-400">${{ formatPrice(bid.price) }}</span>
                      <span class="text-zinc-200">{{ bid.qty.toFixed(2) }}</span>
                    </div>
                  </div>
                  <div class="space-y-1">
                    <div v-for="(bin, i) in activeMicro.hvnBins" :key="`ph-${i}`" class="relative flex justify-between px-2 py-0.5 rounded bg-white/[0.02] overflow-hidden">
                      <div class="absolute inset-y-0 left-0" :class="bin.isPoc ? 'bg-amber-400/25' : 'bg-emerald-400/20'" :style="{ width: bin.pctOfMax + '%' }"></div>
                      <span class="relative text-zinc-300">${{ formatPrice(bin.mid) }}</span>
                      <span class="relative text-zinc-200">${{ Math.round(bin.totalUsd).toLocaleString() }}</span>
                    </div>
                  </div>
                </div>
              </div>

              <!-- 4 Diagnostics -->
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
                <div class="p-3 rounded-xl bg-[#090B0F] border border-white/[0.06]">
                  <span class="text-[11px] font-sans text-zinc-500 block">OU Half-Life</span>
                  <span class="text-sm font-bold text-white">{{ (telemetry?.stats?.halfLifeHours ?? 12).toFixed(1) }}h</span>
                </div>
                <div class="p-3 rounded-xl bg-[#090B0F] border border-white/[0.06]">
                  <span class="text-[11px] font-sans text-zinc-500 block">TP Reversion</span>
                  <span class="text-sm font-bold text-emerald-400">+{{ p.requiredSpreadReversionPct.toFixed(2) }}%</span>
                </div>
                <div class="p-3 rounded-xl bg-[#090B0F] border border-white/[0.06]">
                  <span class="text-[11px] font-sans text-zinc-500 block">VWAP Impact</span>
                  <span class="text-sm font-bold text-white">{{ p.vwapImpactBps.toFixed(1) }} bps</span>
                </div>
                <div class="p-3 rounded-xl bg-[#090B0F] border border-white/[0.06]">
                  <span class="text-[11px] font-sans text-zinc-500 block">Net Funding Carry</span>
                  <span class="text-sm font-bold block" :class="p.netCarryAprOnMarginPct >= 0 ? 'text-emerald-400' : 'text-rose-400'">
                    {{ p.netCarryAprOnMarginPct >= 0 ? '+' : '' }}{{ p.netCarryAprOnMarginPct.toFixed(1) }}% APR
                  </span>
                  <span class="text-[10px] text-zinc-500 block">
                    {{ p.netFundingHourlyBps >= 0 ? '+' : '' }}{{ p.netFundingHourlyBps.toFixed(3) }} bps/h
                  </span>
                </div>
              </div>
            </div>

            <!-- Tabbed Account Panel (On-Chain Positions | TP/SL Orders | Executions) -->
            <div class="rounded-2xl bg-[#10131A] border border-white/[0.08] overflow-hidden">
              <div class="flex flex-wrap items-center justify-between gap-3 px-5 border-b border-white/[0.07]">
                <div class="flex items-center gap-6 text-xs font-semibold overflow-x-auto">
                  <button
                    @click="bottomTab = 'positions'"
                    class="py-3.5 border-b-2 transition-colors whitespace-nowrap"
                    :class="bottomTab === 'positions' ? 'border-white text-white' : 'border-transparent text-zinc-500 hover:text-zinc-300'"
                  >
                    On-Chain Positions ({{ accountState?.openPositions?.length || 0 }})
                  </button>
                  <button
                    @click="bottomTab = 'orders'"
                    class="py-3.5 border-b-2 transition-colors whitespace-nowrap"
                    :class="bottomTab === 'orders' ? 'border-white text-white' : 'border-transparent text-zinc-500 hover:text-zinc-300'"
                  >
                    TP/SL Orders ({{ accountState?.openOrders?.length || 0 }})
                  </button>
                  <button
                    @click="bottomTab = 'executions'"
                    class="py-3.5 border-b-2 transition-colors whitespace-nowrap"
                    :class="bottomTab === 'executions' ? 'border-white text-white' : 'border-transparent text-zinc-500 hover:text-zinc-300'"
                  >
                    Executions ({{ executions.length }})
                  </button>
                </div>

                <button
                  v-if="bottomTab === 'positions' && accountState?.openPositions?.length"
                  @click="closeAllPositionsAtomically"
                  :disabled="busy || closingAll"
                  class="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-[11px] font-bold transition-colors disabled:opacity-50"
                >
                  {{ closingAll ? 'Closing All...' : 'Close All Atomically' }}
                </button>
              </div>

              <div class="p-5">
                <!-- Tab 1: On-Chain Positions -->
                <div v-if="bottomTab === 'positions'">
                  <div v-if="!accountState?.openPositions?.length" class="py-6 text-center text-xs text-zinc-500">
                    {{ protocolStore.walletAddress ? 'No open positions in Phoenix.' : 'Connect your wallet in the top header to view your Phoenix positions.' }}
                  </div>
                  <div v-else class="space-y-2.5">
                    <div class="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-[#090B0F] border border-white/[0.05] text-[11px] font-mono tabular-nums">
                      <div>
                        <span class="text-zinc-500 block font-sans text-[10px]">Total uPnL</span>
                        <span :class="(accountState?.unrealizedPnlUsd ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'" class="font-bold">
                          {{ (accountState?.unrealizedPnlUsd ?? 0) >= 0 ? '+' : '' }}${{ (accountState?.unrealizedPnlUsd ?? 0).toFixed(2) }}
                        </span>
                      </div>
                      <div>
                        <span class="text-zinc-500 block font-sans text-[10px]">Funding Accrued</span>
                        <span :class="(accountState?.accumulatedFundingUsd ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'" class="font-bold">
                          {{ (accountState?.accumulatedFundingUsd ?? 0) >= 0 ? '+' : '' }}${{ (accountState?.accumulatedFundingUsd ?? 0).toFixed(2) }}
                        </span>
                      </div>
                      <div>
                        <span class="text-zinc-500 block font-sans text-[10px]">Net PnL (uPnL + Funding)</span>
                        <span :class="((accountState?.unrealizedPnlUsd ?? 0) + (accountState?.accumulatedFundingUsd ?? 0)) >= 0 ? 'text-emerald-400' : 'text-rose-400'" class="font-bold">
                          {{ ((accountState?.unrealizedPnlUsd ?? 0) + (accountState?.accumulatedFundingUsd ?? 0)) >= 0 ? '+' : '' }}${{ ((accountState?.unrealizedPnlUsd ?? 0) + (accountState?.accumulatedFundingUsd ?? 0)).toFixed(2) }}
                        </span>
                      </div>
                    </div>

                    <div
                      v-for="(pos, idx) in accountState.openPositions"
                      :key="idx"
                      class="p-3 rounded-xl bg-[#090B0F] border border-white/[0.06] flex flex-wrap items-center justify-between gap-3 text-xs font-mono tabular-nums"
                    >
                      <div class="flex flex-wrap items-center gap-3">
                        <span class="px-2 py-0.5 rounded font-bold" :class="pos.side === 'LONG' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'">
                          {{ pos.side }} {{ pos.symbol }}
                        </span>
                        <span class="text-zinc-300">Size {{ pos.size.toFixed(3) }}</span>
                        <span class="text-zinc-400">Entry ${{ formatPrice(pos.entryPrice) }}</span>
                        <span class="text-zinc-400">Mark ${{ formatPrice(pos.markPrice) }}</span>
                      </div>
                      <div class="flex items-center gap-3 text-[11px]">
                        <span :class="pos.unrealizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'">
                          uPnL {{ pos.unrealizedPnl >= 0 ? '+' : '' }}${{ pos.unrealizedPnl.toFixed(2) }}
                        </span>
                        <span :class="(pos.fundingUsd ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'">
                          Fund {{ (pos.fundingUsd ?? 0) >= 0 ? '+' : '' }}${{ (pos.fundingUsd ?? 0).toFixed(2) }}
                        </span>
                        <span
                          :class="(pos.netPnlUsd ?? (pos.unrealizedPnl + (pos.fundingUsd ?? 0))) >= 0 ? 'text-emerald-300' : 'text-rose-300'"
                          class="font-bold"
                        >
                          Net {{ (pos.netPnlUsd ?? (pos.unrealizedPnl + (pos.fundingUsd ?? 0))) >= 0 ? '+' : '' }}${{ (pos.netPnlUsd ?? (pos.unrealizedPnl + (pos.fundingUsd ?? 0))).toFixed(2) }}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- Tab 2: Open Orders -->
                <div v-else-if="bottomTab === 'orders'">
                  <div v-if="!accountState?.openOrders?.length" class="py-6 text-center text-xs text-zinc-500">
                    No open orders in Phoenix.
                  </div>
                  <div v-else class="space-y-2">
                    <div
                      v-for="(ord, idx) in accountState.openOrders"
                      :key="idx"
                      class="p-3 rounded-xl bg-[#090B0F] border border-white/[0.06] flex items-center justify-between gap-3 text-xs font-mono tabular-nums"
                    >
                      <div class="flex items-center gap-3">
                        <span class="font-bold text-white">{{ ord.symbol }}</span>
                        <span :class="ord.side === 'BID' ? 'text-emerald-400' : 'text-rose-400'">{{ ord.side }}</span>
                        <span>${{ formatPrice(ord.price) }} · {{ ord.size }}</span>
                      </div>
                      <button
                        @click="cancelOrdersForSymbol(ord.symbol)"
                        :disabled="busy"
                        class="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 font-sans font-semibold"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>

                <!-- Tab 3: Session Executions -->
                <div v-else>
                  <div v-if="executions.length === 0" class="py-6 text-center text-xs text-zinc-500">
                    No executions in this session yet.
                  </div>
                  <div v-else class="space-y-2">
                    <div
                      v-for="ex in executions"
                      :key="ex.id"
                      class="p-3 rounded-xl bg-[#090B0F] border border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span class="font-bold text-white">Day {{ ex.day }} · {{ ex.longSym }}/{{ ex.shortSym }}</span>
                        <span class="text-zinc-400 ml-2 font-mono text-[11px]">{{ ex.ixCount }} ixs · {{ ex.wireBytes }}B/1232B</span>
                        <span
                          v-if="!ex.closed && Math.abs(zScore) <= 0.35 && ex.longSym === longSymbol && ex.shortSym === shortSymbol"
                          class="ml-2 px-2 py-0.5 rounded bg-emerald-400/20 text-emerald-300 font-bold text-[10px]"
                        >
                          CONVERGENCE READY (Z={{ zScore.toFixed(2) }}σ)
                        </span>
                      </div>
                      <div class="flex items-center gap-2">
                        <button
                          v-if="!ex.closed"
                          @click="closeAtomicPair(ex)"
                          :disabled="busy"
                          class="px-2.5 py-1 rounded-lg font-semibold transition-colors"
                          :class="Math.abs(zScore) <= 0.35 && ex.longSym === longSymbol && ex.shortSym === shortSymbol
                            ? 'bg-emerald-400 text-[#090B0F] hover:bg-emerald-300'
                            : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300'"
                        >
                          Close Atomic Pair
                        </button>
                        <span v-else class="text-emerald-400 font-bold">Closed · Day {{ ex.day }}</span>
                        <a v-if="ex.solscanUrl" :href="ex.solscanUrl" target="_blank" rel="noopener noreferrer" class="underline text-zinc-300">Solscan ↗</a>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Right Column: Sticky Execution Panel -->
          <aside class="lg:col-span-5 rounded-2xl bg-[#10131A] border border-white/[0.08] p-5 space-y-4 lg:sticky lg:top-6">
            <div class="flex items-center justify-between">
              <h2 class="text-sm font-bold text-white">{{ basePreset.longSym }} / {{ basePreset.shortSym }}</h2>
              <span class="text-xs font-mono text-emerald-400">+${{ currentDayTargetUsd.toFixed(2) }} Today</span>
            </div>

            <!-- Quant Direction Recommendation Card (Always-On Z-Score + Carry Bias) -->
            <div
              v-if="directionRecommendation"
              class="p-2.5 rounded-xl border text-[11px] flex items-center justify-between gap-2"
              :class="directionRecommendation.aligned
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                : 'bg-indigo-500/10 border-indigo-400/35 text-indigo-200'"
            >
              <div class="min-w-0">
                <div class="font-bold flex items-center gap-1.5">
                  <span>{{ directionRecommendation.strong ? 'Recommended:' : 'Quant Bias:' }}</span>
                  <span class="text-white">{{ directionRecommendation.label }}</span>
                </div>
                <div class="text-[10px] text-zinc-400 truncate mt-0.5">{{ directionRecommendation.reason }}</div>
              </div>
              <button
                v-if="!directionRecommendation.aligned"
                @click="setInverted(directionRecommendation.invert)"
                class="shrink-0 px-2.5 py-1 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#090B0F] text-[10.5px] font-bold transition-colors"
              >
                Apply
              </button>
              <span v-else class="shrink-0 px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9.5px] font-mono font-bold">
                ALIGNED
              </span>
            </div>

            <div class="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#090B0F] border border-white/[0.08]">
              <button @click="setInverted(false)" class="h-10 rounded-lg text-xs font-bold transition-colors relative flex items-center justify-center gap-1" :class="!isInverted ? 'bg-emerald-400 text-[#090B0F]' : 'text-zinc-400 hover:text-white'">
                <span>Long {{ basePreset.longSym }} / Short {{ basePreset.shortSym }}</span>
                <span v-if="directionRecommendation && !directionRecommendation.invert" class="w-1.5 h-1.5 rounded-full" :class="!isInverted ? 'bg-[#090B0F]' : 'bg-emerald-400'"></span>
              </button>
              <button @click="setInverted(true)" class="h-10 rounded-lg text-xs font-bold transition-colors relative flex items-center justify-center gap-1" :class="isInverted ? 'bg-rose-500 text-white' : 'text-zinc-400 hover:text-white'">
                <span>Long {{ basePreset.shortSym }} / Short {{ basePreset.longSym }}</span>
                <span v-if="directionRecommendation && directionRecommendation.invert" class="w-1.5 h-1.5 rounded-full" :class="isInverted ? 'bg-white' : 'bg-emerald-400'"></span>
              </button>
            </div>

            <div>
              <label class="text-xs text-zinc-400 block mb-1.5">Allocated Collateral (Mainnet)</label>
              <div class="h-10 px-3 rounded-xl bg-[#090B0F] border border-white/[0.1] flex items-center justify-between text-sm font-bold font-mono text-white tabular-nums">
                <span>${{ allocatedCapitalUsd.toFixed(2) }} USDC</span>
                <span class="text-[11px] text-zinc-500 font-normal">{{ Math.round(allocationPct * 100) }}%</span>
              </div>
              <div class="grid grid-cols-4 gap-1.5 mt-2">
                <button
                  v-for="pct in [0.25, 0.5, 0.75, 1.0]"
                  :key="pct"
                  @click="setCapitalPct(pct)"
                  class="py-1 rounded-lg border text-[11px] font-mono transition-colors"
                  :class="allocationPct === pct ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200' : 'bg-[#090B0F] border-white/[0.08] text-zinc-300'"
                >
                  {{ (pct * 100).toFixed(0) }}%
                </button>
              </div>
            </div>

            <div class="grid grid-cols-4 gap-1.5">
              <button v-for="lv in pairLeverageOptions" :key="lv" @click="leverage = lv" class="py-2 rounded-xl border text-xs font-bold font-mono" :class="leverage === lv ? 'bg-indigo-500/20 border-indigo-400 text-indigo-300' : 'bg-[#090B0F] border-white/[0.08] text-zinc-400'">
                {{ lv }}x
              </button>
            </div>

            <div class="grid grid-cols-2 gap-2">
              <button @click="executionStyle = 'fok'" class="py-2 px-3 rounded-xl border text-xs font-semibold" :class="executionStyle === 'fok' ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300' : 'bg-[#090B0F] border-white/[0.08] text-zinc-400'">Atomic FOK</button>
              <button @click="executionStyle = 'maker'" class="py-2 px-3 rounded-xl border text-xs font-semibold" :class="executionStyle === 'maker' ? 'bg-white/[0.1] border-white/30 text-white' : 'bg-[#090B0F] border-white/[0.08] text-zinc-400'">Post-Only</button>
            </div>

            <div v-if="p.requiredMarginUsd > 0" class="space-y-0.5 px-1">
              <div class="flex items-center justify-between text-[10.5px] font-mono text-zinc-400">
                <span>Min 1-Lot IM: <strong class="text-zinc-200">${{ p.requiredMarginUsd.toFixed(2) }}</strong></span>
                <span>Eff. Lev: <strong class="text-zinc-200">{{ p.effectiveLeverage.toFixed(1) }}x</strong></span>
              </div>
              <p class="text-[10px] text-zinc-500">Legs sized by OLS β (variance-neutral), not 50/50 USD.</p>
            </div>

            <div class="p-3 rounded-xl border text-[11px] font-mono tabular-nums space-y-1.5" :class="p.edgeGate.passed ? 'bg-emerald-500/5 border-emerald-500/25' : 'bg-rose-500/10 border-rose-500/30'">
              <div class="flex items-center justify-between font-sans">
                <span class="font-bold" :class="p.edgeGate.passed ? 'text-emerald-300' : 'text-rose-300'">Net-of-Cost Edge Gate</span>
                <span class="px-1.5 py-0.5 rounded text-[10px] font-bold" :class="p.edgeGate.passed ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'">
                  {{ p.edgeGate.passed ? 'PASS' : 'BLOCKED' }}
                </span>
              </div>
              <div class="flex justify-between text-zinc-400">
                <span>Expected Reversion</span>
                <span class="text-white">+{{ p.edgeGate.expectedReversionBps.toFixed(2) }} bps</span>
              </div>
              <div class="flex justify-between text-zinc-400">
                <span>Net Funding Carry (τ₁/₂)</span>
                <span :class="(p.edgeGate.netFundingCarryBps || 0) >= 0 ? 'text-emerald-300' : 'text-rose-300'">
                  {{ (p.edgeGate.netFundingCarryBps || 0) >= 0 ? '+' : '' }}{{ (p.edgeGate.netFundingCarryBps || 0).toFixed(2) }} bps
                </span>
              </div>
              <div class="flex justify-between text-zinc-500">
                <span>Spread (A+B)</span>
                <span>-{{ (p.edgeGate.spreadABps + p.edgeGate.spreadBBps).toFixed(2) }} bps</span>
              </div>
              <div class="flex justify-between text-zinc-500">
                <span>2×(Phoenix+Flight) + Slip</span>
                <span>-{{ (2 * (p.edgeGate.phoenixFeeBps + p.edgeGate.flightFeeBps) + p.edgeGate.slippageBps).toFixed(2) }} bps</span>
              </div>
              <div class="flex justify-between pt-1 border-t border-white/[0.08] font-bold">
                <span class="text-zinc-300">Net Edge (Rev − Cost {{ p.edgeGate.totalCostBps.toFixed(2) }})</span>
                <span :class="p.edgeGate.passed ? 'text-emerald-400' : 'text-rose-400'">
                  {{ p.edgeGate.netEdgeBps >= 0 ? '+' : '' }}{{ p.edgeGate.netEdgeBps.toFixed(2) }} bps
                </span>
              </div>
            </div>

            <div v-if="!p.tradeableSignal" class="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 space-y-2">
              <div class="flex items-center justify-between gap-2">
                <span>{{ p.signalGateReason || 'No active statistical signal (|Z| < 1.5σ).' }}</span>
                <button
                  v-if="String(p.signalGateReason || '').startsWith('Min 1-lot')"
                  @click="setCapitalPct(1.0); leverage = Math.max(...pairLeverageOptions.filter((x) => x <= 10), pairLeverageOptions[0])"
                  class="shrink-0 px-2 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#090B0F] text-[10px] font-bold"
                >
                  Use 100% · 10x
                </button>
              </div>
              <label v-if="!String(p.signalGateReason || '').startsWith('Min 1-lot')" class="flex items-center gap-2 text-[11px] text-zinc-300 cursor-pointer select-none">
                <input v-model="proOverride" type="checkbox" class="rounded border-white/20 bg-[#090B0F]" />
                <span>Force discretionary execution (Override RiskGate)</span>
              </label>
            </div>

            <div v-if="statusMessage" class="p-3 rounded-xl border text-xs flex items-center justify-between gap-2" :class="statusMessage.kind === 'error' ? 'bg-rose-500/10 border-rose-500/30 text-rose-300' : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'">
              <span class="truncate">{{ statusMessage.text }}</span>
              <a v-if="statusMessage.url" :href="statusMessage.url" target="_blank" rel="noopener noreferrer" class="underline font-bold shrink-0 text-white">View ↗</a>
            </div>

            <button
              v-if="!protocolStore.walletAddress"
              @click="protocolStore.openWalletModal()"
              class="w-full h-11 rounded-xl bg-white hover:bg-zinc-200 text-[#090B0F] text-sm font-bold transition-colors"
            >
              Connect Solana Wallet
            </button>
            <button
              v-else-if="effectiveEquityUsd <= 0"
              @click="protocolStore.openFundsModal('deposit')"
              class="w-full h-11 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/50 text-amber-200 text-sm font-bold transition-colors"
            >
              Deposit Funds (Mainnet USDC)
            </button>
            <button
              v-else
              @click="executeAtomicPair"
              :disabled="busy || !p.valid || (!p.edgeGate.passed && !proOverride)"
              class="w-full h-11 rounded-xl bg-emerald-400 hover:bg-emerald-300 disabled:opacity-45 text-[#090B0F] text-sm font-bold"
            >
              {{ busy ? 'Processing...' : (!p.edgeGate.passed && !proOverride) ? 'Blocked: Net Edge ≤ 0 bps' : !p.valid ? 'Check Margin / Signal' : `Execute (${p.netTpPnlUsd >= 0 ? '+' : ''}$${p.netTpPnlUsd.toFixed(2)} est.)` }}
            </button>
            <button
              v-if="effectiveEquityUsd > 0"
              @click="simulateAtomicPairRpc"
              :disabled="busy || !p.valid || (!p.edgeGate.passed && !proOverride)"
              class="w-full h-9 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-semibold text-zinc-300 disabled:opacity-45"
            >
              Pre-Flight Simulation (Solana Mainnet)
            </button>
          </aside>
        </div>
      </div>

    </div>
  </section>
</template>

<script setup>
import { computed, onActivated, onDeactivated, onMounted, onUnmounted, ref, watch } from 'vue'
import { Connection } from '@solana/web3.js'
import CoinIcon from './CoinIcon.vue'
import { useProtocolStore } from '../stores/protocol.js'
import {
  signAndSendMainnetTransaction,
} from '../core/domain/SolanaWalletService.js'
import { sanitizeDeltaQuery } from '../core/domain/deepLinkSanitizer.js'
import { ensureWasmLoaded } from '../core/rust/targetsfiBridge.js'
import {
  fetchAllPhoenixPerpMarketsWithStats,
} from '../core/phoenix/PhoenixNativeService.js'
import {
  CURATED_PAIR_PRESETS,
  FALLBACK_MARKETS,
  MAINNET_RPC_URL,
  PHOENIX_REFERRAL_CODE,
  PHOENIX_REFERRAL_URL,
  activatePhoenixReferral,
  buildAtomicCloseAllTx,
  buildAtomicPairMainnetTx,
  buildCancelAllOrdersTx,
  buildDeltaRebalanceTx,
  checkPhoenixWalletReferral,
  computeSyntheticPairPlan,
  computeTargetPerpCompounding,
  fetchLivePairTelemetry,
  fetchLivePhoenixAccountState,
  fetchMarketMicrostructure,
  scanTop5PairsSnapshot,
  simulateMainnetTransaction,
} from '../core/phoenix/PhoenixPairEngine.js'

const STORAGE_STATE_KEY = 'tfx_target_perp_v2_progress'

const protocolStore = useProtocolStore()
const mainnetConn = new Connection(MAINNET_RPC_URL, 'confirmed')
const wasmReady = ref(false)
let accountPoll = null
let accountFetchSeq = 0

// â”€â”€ State â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const bottomTab = ref('positions')
const phoenixLive = ref(false)
const loadingPair = ref(false)
const allMarkets = ref(FALLBACK_MARKETS.map((m) => ({ ...m })))

const activePresetId = ref(CURATED_PAIR_PRESETS[0].id)
const isInverted = ref(false)
const longSymbol = ref('SOL')
const shortSymbol = ref('ETH')
const telemetry = ref(null)
const microA = ref(null)
const microB = ref(null)
const chartTab = ref('spread')
const activeMicroLeg = ref('A')
const pairScanMap = ref({})
const bestSetupId = ref('')

const allocationPct = ref(1.0)
const currentDay = ref(1)
const completedDays = ref([])
const leverage = ref(3)
const weighting = ref('beta')
const executionStyle = ref('fok')
const proOverride = ref(false)

const accountState = ref(null)
const accountNetDeltaUsd = ref(null)
const referralState = ref('unknown')
const linkedTraderPda = ref('')
const onchainMarginReady = ref(false)
const referralBusy = ref(false)
const busy = ref(false)
const closingAll = ref(false)
const copiedShare = ref(false)
const statusMessage = ref(null)
const executions = ref([])

const effectiveEquityUsd = computed(() =>
  Math.max(0, Number(accountState.value?.equityUsd ?? protocolStore.phoenixEquityUsd ?? 0)),
)
const freeCollateralUsd = computed(() =>
  Math.max(0, Number(accountState.value?.freeCollateralUsd ?? protocolStore.phoenixFreeCollateralUsd ?? 0)),
)
const allocatedCapitalUsd = computed(() => {
  const base = accountState.value?.initialized ? freeCollateralUsd.value : effectiveEquityUsd.value
  return Number((base * allocationPct.value).toFixed(2))
})

// â”€â”€ Persistence â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function loadSavedProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_STATE_KEY)
    if (!raw) return
    const parsed = JSON.parse(raw)
    if (Number.isFinite(parsed.allocationPct) && parsed.allocationPct >= 0.1 && parsed.allocationPct <= 1) {
      allocationPct.value = parsed.allocationPct
    }
    if (Number.isInteger(parsed.currentDay) && parsed.currentDay >= 1 && parsed.currentDay <= 20) {
      currentDay.value = parsed.currentDay
    }
    if (Array.isArray(parsed.completedDays)) {
      completedDays.value = parsed.completedDays.filter((d) => Number.isInteger(d) && d >= 1 && d <= 20)
    }
  } catch {}
}

function persistProgress() {
  try {
    localStorage.setItem(
      STORAGE_STATE_KEY,
      JSON.stringify({
        allocationPct: allocationPct.value,
        currentDay: currentDay.value,
        completedDays: completedDays.value,
      }),
    )
  } catch {}
}

function selectSessionDay(day) {
  currentDay.value = day
  persistProgress()
}

function resetCompoundingProgress() {
  currentDay.value = 1
  completedDays.value = []
  persistProgress()
}

function setCapitalPct(pct) {
  allocationPct.value = Math.max(0.1, Math.min(1, Number(pct) || 1))
  persistProgress()
}

// â”€â”€ Computed â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const compounding = computed(() =>
  computeTargetPerpCompounding({
    initialCapitalUsd: allocatedCapitalUsd.value,
    monthlyGoalPct: 10,
    sessions: 20,
  }),
)

const currentDayRow = computed(
  () => compounding.value.rows[currentDay.value - 1] || compounding.value.rows[0],
)
const currentDayTargetUsd = computed(() => currentDayRow.value.targetUsd)

const basePreset = computed(
  () =>
    CURATED_PAIR_PRESETS.find((p) => p.id === activePresetId.value) || {
      id: 'custom',
      longSym: isInverted.value ? shortSymbol.value : longSymbol.value,
      shortSym: isInverted.value ? longSymbol.value : shortSymbol.value,
    },
)

const marketA = computed(() => {
  const m = allMarkets.value.find((x) => x.symbol === longSymbol.value)
  if (!m) return FALLBACK_MARKETS[0]
  return { ...m, priceUsd: telemetry.value?.pxA || m.priceUsd || 100 }
})

const marketB = computed(() => {
  const m = allMarkets.value.find((x) => x.symbol === shortSymbol.value)
  if (!m) return FALLBACK_MARKETS[1]
  return { ...m, priceUsd: telemetry.value?.pxB || m.priceUsd || 100 }
})

const zScore = computed(() => telemetry.value?.stats?.zScore ?? 0)
const liveResidualPct = computed(() => telemetry.value?.stats?.liveResidualPct ?? 0)
const activeMicro = computed(() => (activeMicroLeg.value === 'A' ? microA.value : microB.value))

const activeScan = computed(() => pairScanMap.value[activePresetId.value] || null)
const bestActionablePreset = computed(() =>
  CURATED_PAIR_PRESETS.find((pr) => pairScanMap.value[pr.id]?.actionable) || null,
)
const pairLeverageOptions = computed(() => {
  const maxL = Math.max(2, Math.min(20, Number(marketA.value?.maxLeverage || 20), Number(marketB.value?.maxLeverage || 20)))
  const opts = [2, 5, 10, 20].filter((x) => x <= maxL)
  return opts.length ? opts : [2, 3, 4, 5]
})

const directionRecommendation = computed(() => {
  const aSym = basePreset.value.longSym
  const bSym = basePreset.value.shortSym
  const st = telemetry.value?.stats
  const baseZ = activeScan.value?.zScore ?? (isInverted.value ? -(st?.zScore ?? 0) : (st?.zScore ?? 0))
  const carryBps = Number(telemetry.value?.netFundingHourlyBps ?? 0)
  const baseCarryBps = isInverted.value ? -carryBps : carryBps
  const isMR = st ? st.isMeanReverting : Boolean(activeScan.value?.isMeanReverting)

  let recInvert = false
  if (Math.abs(baseZ) >= 0.15) {
    recInvert = baseZ > 0
  } else {
    recInvert = baseCarryBps < 0
  }
  const longRec = recInvert ? bSym : aSym
  const shortRec = recInvert ? aSym : bSym
  const strong = isMR && Math.abs(baseZ) >= 1.5
  const reason = Math.abs(baseZ) >= 0.15
    ? `Z = ${baseZ >= 0 ? '+' : ''}${baseZ.toFixed(2)}σ (${longRec} undervalued vs ${shortRec})`
    : `Spread near equilibrium · favored by net funding carry`
  return {
    invert: recInvert,
    aligned: isInverted.value === recInvert,
    strong,
    label: `Long ${longRec} / Short ${shortRec}`,
    reason,
  }
})

const recommendedInvert = computed(() => {
  const sc = activeScan.value
  if (sc && sc.actionable && sc.recommendedInvert !== null && sc.recommendedInvert !== undefined) {
    return Boolean(sc.recommendedInvert)
  }
  const st = telemetry.value?.stats
  if (st?.isMeanReverting && Math.abs(st.zScore) >= 1.5) {
    return !isInverted.value ? st.zScore > 0 : st.zScore < 0
  }
  return null
})

const signalBanner = computed(() => {
  const st = telemetry.value?.stats
  const aSym = basePreset.value.longSym
  const bSym = basePreset.value.shortSym
  const baseZ = activeScan.value?.zScore ?? (isInverted.value ? -(st?.zScore ?? 0) : (st?.zScore ?? 0))
  const hurst = st?.hurst ?? activeScan.value?.hurst ?? 0.5
  const hl = st?.halfLifeHours ?? activeScan.value?.halfLifeHours ?? 18
  const isMR = st ? st.isMeanReverting : Boolean(activeScan.value?.isMeanReverting)

  if (!isMR) {
    return {
      tone: 'rose',
      badge: `TRENDING REGIME · HURST ${hurst.toFixed(2)} (BLOCKED)`,
      explanation: `Spread ${aSym}/${bSym} is not mean-reverting right now. Wait until Hurst drops below 0.50.`,
    }
  }
  if (Math.abs(baseZ) >= 1.5) {
    const cheap = baseZ < 0 ? aSym : bSym
    const rich = baseZ < 0 ? bSym : aSym
    return {
      tone: 'emerald',
      badge: `ACTIVE SIGNAL · |Z| = ${Math.abs(baseZ).toFixed(2)}σ · REVERSION ~${Math.round(hl)}H`,
      explanation: `${rich} is ${Math.abs(baseZ).toFixed(2)}σ rich vs ${cheap} → Correct direction: Long ${cheap} / Short ${rich}.`,
    }
  }
  return {
    tone: 'amber',
    badge: `NO SIGNAL · SPREAD IN EQUILIBRIUM (Z = ${baseZ >= 0 ? '+' : ''}${baseZ.toFixed(2)}σ)`,
    explanation: `Requires ≥ 1.5σ deviation to clear fees and slippage. Wait for a signal or check another pair.`,
  }
})

const plan = computed(() => {
  void wasmReady.value
  return computeSyntheticPairPlan({
    marketA: marketA.value,
    marketB: marketB.value,
    telemetry: telemetry.value,
    marginUsd: allocatedCapitalUsd.value > 0 ? allocatedCapitalUsd.value : 1000,
    leverage: leverage.value,
    weighting: weighting.value,
    executionStyle: executionStyle.value,
    allowOverride: proOverride.value,
  })
})

const p = computed(() => ({
  valid: plan.value?.valid ?? false,
  tradeableSignal: plan.value?.tradeableSignal ?? false,
  signalGateReason: plan.value?.signalGateReason ?? '',
  error: plan.value?.error ?? '',
  regimeWarning: plan.value?.regimeWarning ?? '',
  netTpPnlUsd: plan.value?.netTpPnlUsd ?? 0,
  netSlPnlUsd: plan.value?.netSlPnlUsd ?? 0,
  rrRatio: plan.value?.rrRatio ?? 0,
  timeStopHours: plan.value?.timeStopHours ?? 24,
  netEdgeBps: plan.value?.netEdgeBps ?? 0,
  netFundingHourlyBps: plan.value?.netFundingHourlyBps ?? telemetry.value?.netFundingHourlyBps ?? 0,
  edgeGate: plan.value?.edgeGate ?? {
    passed: false,
    expectedReversionBps: 0,
    netFundingCarryBps: 0,
    spreadABps: 0,
    spreadBBps: 0,
    phoenixFeeBps: 3.5,
    flightFeeBps: 2,
    slippageBps: 0,
    totalCostBps: 0,
    netEdgeBps: 0,
    reason: '',
  },
  totalFeeUsd: plan.value?.totalFeeUsd ?? 0,
  vwapImpactBps: plan.value?.vwapImpactBps ?? 0,
  requiredSpreadReversionPct: plan.value?.requiredSpreadReversionPct ?? 0,
  netCarryAprOnMarginPct: plan.value?.netCarryAprOnMarginPct ?? 0,
  requiredMarginUsd: plan.value?.requiredMarginUsd ?? 0,
  effectiveLeverage: plan.value?.effectiveLeverage ?? leverage.value,
  exactTotalVolumeUsd: plan.value?.exactTotalVolumeUsd ?? 0,
  legA: plan.value?.legA ?? { symbol: longSymbol.value, units: 0, decimals: 2, notionalUsd: 0, entryPx: 0, tpPx: 0, slPx: 0 },
  legB: plan.value?.legB ?? { symbol: shortSymbol.value, units: 0, decimals: 2, notionalUsd: 0, entryPx: 0, tpPx: 0, slPx: 0 },
}))

const chartGeometry = computed(() => {
  const pts = telemetry.value?.stats?.points
  if (!Array.isArray(pts) || pts.length < 4) return null
  const vals = [...pts.map((pt) => pt.residualPct)]
  if (Number.isFinite(liveResidualPct.value)) {
    vals.push(liveResidualPct.value)
  }
  const stdPct = telemetry.value.stats.stdSpreadPct || 1.2
  const minVal = Math.min(...vals, -2.2 * stdPct)
  const maxVal = Math.max(...vals, 2.2 * stdPct)
  const span = maxVal - minVal || 1e-6
  const toY = (v) => 140 - ((v - minVal) / span) * 128
  const coords = vals.map((v, idx) => ({
    x: (idx / (vals.length - 1)) * 600,
    y: toY(v),
  }))
  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ')
  const last = coords[coords.length - 1]
  return {
    linePath,
    lastX: last.x,
    lastY: last.y,
    zeroY: toY(0),
    upper2Y: toY(2 * stdPct),
    lower2Y: toY(-2 * stdPct),
  }
})

// â”€â”€ Helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function formatPrice(px) {
  const n = Number(px) || 0
  if (n >= 1000) return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  if (n >= 10) return n.toFixed(2)
  return n.toFixed(4)
}

function parseUrlPairParams(marketList = allMarkets.value) {
  if (typeof window === 'undefined') return null
  const hashQueryIdx = window.location.hash.indexOf('?')
  const searchStr = hashQueryIdx !== -1 ? window.location.hash.slice(hashQueryIdx) : window.location.search
  const params = new URLSearchParams(searchStr)
  return sanitizeDeltaQuery(Object.fromEntries(params.entries()), marketList, CURATED_PAIR_PRESETS)
}

function applyUrlPairParams(urlParams) {
  if (!urlParams) return
  activePresetId.value = urlParams.pairId
  isInverted.value = urlParams.inv
  longSymbol.value = urlParams.longSym
  shortSymbol.value = urlParams.shortSym
  if (urlParams.lev !== null) leverage.value = urlParams.lev
  if (urlParams.alloc !== null) allocationPct.value = urlParams.alloc
  if (urlParams.style !== null) executionStyle.value = urlParams.style
}

async function shareActiveSetup() {
  if (typeof window === 'undefined') return
  const qs = new URLSearchParams({
    ...(activePresetId.value ? { pair: activePresetId.value, inv: isInverted.value ? '1' : '0' } : {}),
    long: longSymbol.value,
    short: shortSymbol.value,
    lev: String(leverage.value),
    alloc: String(allocationPct.value),
    style: executionStyle.value,
  })
  const shareUrl = `${window.location.origin}${window.location.pathname}?${qs.toString()}`
  try {
    await navigator.clipboard.writeText(shareUrl)
    copiedShare.value = true
    setTimeout(() => { copiedShare.value = false }, 2000)
  } catch {}
}

let pairFetchSeq = 0

async function refreshPairData() {
  if (longSymbol.value === shortSymbol.value) return
  const reqId = ++pairFetchSeq
  const reqLong = longSymbol.value
  const reqShort = shortSymbol.value
  loadingPair.value = true
  try {
    const telPromise = fetchLivePairTelemetry(reqLong, reqShort).then((tel) => {
      if (reqId === pairFetchSeq && !isUnmounted) telemetry.value = tel
      return tel
    })
    const microAPromise = fetchMarketMicrostructure(reqLong).then((mA) => {
      if (reqId === pairFetchSeq && !isUnmounted) microA.value = mA
      return mA
    })
    const microBPromise = fetchMarketMicrostructure(reqShort).then((mB) => {
      if (reqId === pairFetchSeq && !isUnmounted) microB.value = mB
      return mB
    })
    await Promise.allSettled([telPromise, microAPromise, microBPromise])
  } finally {
    if (reqId === pairFetchSeq) loadingPair.value = false
  }
}

let userSelectedPair = false

async function selectPreset(preset, forceInverted = null, fromUser = true) {
  if (fromUser) userSelectedPair = true
  const changedPair = activePresetId.value !== preset.id
  proOverride.value = false
  activePresetId.value = preset.id
  const scanInfo = pairScanMap.value[preset.id]
  const inv = forceInverted !== null ? forceInverted : Boolean(scanInfo?.suggestInvert)
  isInverted.value = inv
  longSymbol.value = inv ? preset.shortSym : preset.longSym
  shortSymbol.value = inv ? preset.longSym : preset.shortSym
  if (changedPair) {
    telemetry.value = null
    microA.value = null
    microB.value = null
  }
  await refreshPairData()
}

async function setInverted(inv) {
  if (isInverted.value === inv) return
  userSelectedPair = true
  proOverride.value = false
  isInverted.value = inv
  longSymbol.value = inv ? basePreset.value.shortSym : basePreset.value.longSym
  shortSymbol.value = inv ? basePreset.value.longSym : basePreset.value.shortSym
  await refreshPairData()
}

async function refreshAccountState() {
  const targetWallet = protocolStore.walletAddress
  const reqId = ++accountFetchSeq
  if (!targetWallet) {
    accountState.value = null
    accountNetDeltaUsd.value = null
    return
  }
  const st = await fetchLivePhoenixAccountState(targetWallet).catch(() => null)
  if (reqId !== accountFetchSeq || isUnmounted || protocolStore.walletAddress !== targetWallet) return
  if (st !== null) {
    accountState.value = st
    if (st.openPositions) {
      let net = 0
      for (const p of st.openPositions) {
        const not = (Number(p.size) || 0) * (Number(p.markPrice || p.entryPrice) || 0)
        net += p.side === 'LONG' ? not : -not
      }
      accountNetDeltaUsd.value = net
    } else {
      accountNetDeltaUsd.value = 0
    }
  }
}

let walletStatusSeq = 0

async function refreshWalletStatus() {
  const targetWallet = protocolStore.walletAddress
  const reqId = ++walletStatusSeq
  if (!targetWallet) {
    referralState.value = 'unknown'
    onchainMarginReady.value = false
    accountState.value = null
    accountNetDeltaUsd.value = null
    linkedTraderPda.value = ''
    return
  }
  const [refCheck] = await Promise.all([
    checkPhoenixWalletReferral(targetWallet, mainnetConn),
    refreshAccountState(),
  ])
  if (reqId !== walletStatusSeq || isUnmounted || protocolStore.walletAddress !== targetWallet) return
  referralState.value = refCheck.linked ? 'active' : 'pending'
  linkedTraderPda.value = refCheck.traderPda || ''
  onchainMarginReady.value = Boolean(
    refCheck.onchainInitialized ||
      accountState.value?.initialized ||
      Number(accountState.value?.equityUsd || 0) > 0 ||
      Number(protocolStore.phoenixEquityUsd || 0) > 0,
  )
}

async function activateMyReferral() {
  if (!(await protocolStore.ensureWalletSigner())) {
    protocolStore.openWalletModal()
    return
  }
  referralBusy.value = true
  statusMessage.value = null
  try {
    const res = await activatePhoenixReferral(
      protocolStore.walletAddress,
      PHOENIX_REFERRAL_CODE,
      protocolStore.walletProvider || 'auto',
    )
    referralState.value = 'active'
    linkedTraderPda.value = res?.trader_pda || linkedTraderPda.value
    statusMessage.value = {
      kind: 'ok',
      text: `Referral ${PHOENIX_REFERRAL_CODE} activated.`,
      url: PHOENIX_REFERRAL_URL,
    }
  } catch (err) {
    statusMessage.value = {
      kind: 'error',
      text: err?.message || `Open phoenix.trade/?code=${PHOENIX_REFERRAL_CODE}`,
      url: PHOENIX_REFERRAL_URL,
    }
  } finally {
    referralBusy.value = false
  }
}

async function sendProtectedDeltaTx(built) {
  const sendConn = built.activeRpcUrl && built.activeRpcUrl !== MAINNET_RPC_URL
    ? new Connection(built.activeRpcUrl, 'confirmed')
    : mainnetConn
  return signAndSendMainnetTransaction(
    built.transaction,
    sendConn,
    protocolStore.walletProvider || 'auto',
    {
      ...built,
      securityPolicy: {
        expectedFeePayer: protocolStore.walletAddress,
        phoenixProgramId: built.phoenixProgramId,
        flightProgramId: built.flightProgramId,
        allowSplToken: false,
      },
    },
  )
}

async function closeAllPositionsAtomically() {
  if (!(await protocolStore.ensureWalletSigner())) {
    protocolStore.openWalletModal()
    return
  }
  const positions = accountState.value?.openPositions || []
  if (positions.length === 0) return
  closingAll.value = true
  statusMessage.value = null
  try {
    const built = await buildAtomicCloseAllTx({
      account: protocolStore.walletAddress,
      openPositions: positions,
      connection: mainnetConn,
    })
    if (built.simulation && !built.simulation.ok) {
      throw new Error(`Close All simulation failed: ${JSON.stringify(built.simulation.err, (_, v) => (typeof v === 'bigint' ? v.toString() : v))}`)
    }
    const sig = await sendProtectedDeltaTx(built)
    await refreshAccountState()
    await protocolStore.refreshPhoenixFunds().catch(() => {})
    const condSuffix = built.conditionalCancelledCount > 0
      ? ` (+${built.conditionalCancelledCount} SL/OCO trigger(s) cancelled)`
      : built.conditionalCancelDeferred
        ? ' (cancel remaining SL triggers in Orders tab)'
        : ''
    statusMessage.value = {
      kind: 'ok',
      text: `Closed ${built.closedCount} position(s) atomically${condSuffix}.`,
      url: `https://solscan.io/tx/${sig}`,
    }
  } catch (err) {
    statusMessage.value = { kind: 'error', text: err?.message || 'Error closing all positions.', url: '' }
  } finally {
    closingAll.value = false
  }
}

async function cancelOrdersForSymbol(symbol) {
  if (!(await protocolStore.ensureWalletSigner())) {
    protocolStore.openWalletModal()
    return
  }
  busy.value = true
  statusMessage.value = null
  try {
    const built = await buildCancelAllOrdersTx({
      account: protocolStore.walletAddress,
      symbol,
      connection: mainnetConn,
    })
    const sig = await sendProtectedDeltaTx(built)
    await refreshAccountState()
    await protocolStore.refreshPhoenixFunds().catch(() => {})
    statusMessage.value = { kind: 'ok', text: `${symbol} orders cancelled.`, url: `https://solscan.io/tx/${sig}` }
  } catch (err) {
    statusMessage.value = { kind: 'error', text: err?.message || 'Error cancelling orders.', url: '' }
  } finally {
    busy.value = false
  }
}

async function rebalanceAccountDelta() {
  if (!(await protocolStore.ensureWalletSigner())) {
    protocolStore.openWalletModal()
    return
  }
  busy.value = true
  statusMessage.value = null
  try {
    const built = await buildDeltaRebalanceTx({
      account: protocolStore.walletAddress,
      openPositions: accountState.value?.openPositions || [],
      markets: allMarkets.value,
      connection: mainnetConn,
    })
    if (built.simulation && !built.simulation.ok) {
      throw new Error(`Rebalance simulation failed: ${JSON.stringify(built.simulation.err, (_, v) => (typeof v === 'bigint' ? v.toString() : v))}`)
    }
    const sig = await sendProtectedDeltaTx(built)
    await refreshAccountState()
    await protocolStore.refreshPhoenixFunds().catch(() => {})
    statusMessage.value = {
      kind: 'ok',
      text: `Delta rebalanced: trimmed ${built.plan.exactUnits} ${built.plan.symbol} (~$${built.plan.trimNotionalUsd})`,
      url: `https://solscan.io/tx/${sig}`,
    }
  } catch (err) {
    statusMessage.value = { kind: 'error', text: err?.message || 'Error rebalancing delta.', url: '' }
  } finally {
    busy.value = false
  }
}

async function executeAtomicPair() {
  statusMessage.value = null
  if (!(await protocolStore.ensureWalletSigner())) {
    protocolStore.openWalletModal()
    return
  }
  if (effectiveEquityUsd.value <= 0) {
    protocolStore.openFundsModal('deposit')
    return
  }
  const spendableUsd = accountState.value?.initialized ? freeCollateralUsd.value : effectiveEquityUsd.value
  if (spendableUsd < 0.50) {
    statusMessage.value = { kind: 'error', text: 'Minimum free collateral is $0.50 USDC.', url: '' }
    return
  }

  const snapPlan = plan.value
  if (String(snapPlan?.signalGateReason || '').startsWith('Min 1-lot')) {
    statusMessage.value = { kind: 'error', text: snapPlan.signalGateReason, url: '' }
    return
  }
  if (!snapPlan?.edgeGate?.passed && !proOverride.value) {
    statusMessage.value = { kind: 'error', text: snapPlan?.edgeGate?.reason || 'Fail-closed: Net edge ≤ 0 bps.', url: '' }
    return
  }

  busy.value = true
  try {
    // Phoenix equity already detected -> trader PDA is live, skip redundant referral/PDA RPC gate
    const hasPhoenixEquity = effectiveEquityUsd.value > 0 || Number(protocolStore.phoenixEquityUsd || 0) > 0
    if (!hasPhoenixEquity && !onchainMarginReady.value) {
      await refreshWalletStatus()
      if (!onchainMarginReady.value) {
        protocolStore.openFundsModal('deposit')
        throw new Error('Deposit USDC into your Phoenix Mainnet PDA first.')
      }
    }
    const built = await buildAtomicPairMainnetTx({
      account: protocolStore.walletAddress,
      marketA: marketA.value,
      marketB: marketB.value,
      plan: snapPlan,
      action: 'open',
      connection: mainnetConn,
    })
    const sim = built.simulation?.err !== undefined ? built.simulation : await simulateMainnetTransaction(built.transaction, mainnetConn)
    if (!sim.ok) {
      throw new Error(`Simulation failed: ${JSON.stringify(sim.err, (_, v) => (typeof v === 'bigint' ? v.toString() : v))}`)
    }
    const sig = await sendProtectedDeltaTx(built)
    const url = `https://solscan.io/tx/${sig}`
    executions.value.unshift({
      id: sig,
      day: currentDay.value,
      longSym: snapPlan.legA.symbol,
      shortSym: snapPlan.legB.symbol,
      tpUsd: snapPlan.netTpPnlUsd,
      ixCount: built.compiled.phoenixIxCount,
      wireBytes: built.compiled.wireBytesLength,
      planSnapshot: snapPlan,
      closed: false,
      solscanUrl: url,
    })
    await refreshAccountState()
    await protocolStore.refreshPhoenixFunds()
    statusMessage.value = { kind: 'ok', text: `Atomic Pair executed on Mainnet (${built.compiled.phoenixIxCount} ixs)`, url }
  } catch (err) {
    statusMessage.value = { kind: 'error', text: err?.message || 'Error signing on Mainnet.', url: '' }
  } finally {
    busy.value = false
  }
}

async function closeAtomicPair(ex) {
  if (!(await protocolStore.ensureWalletSigner())) {
    protocolStore.openWalletModal()
    return
  }
  busy.value = true
  statusMessage.value = null
  try {
    const hasPhoenixEquityClose = effectiveEquityUsd.value > 0 || Number(protocolStore.phoenixEquityUsd || 0) > 0
    if (!hasPhoenixEquityClose && !onchainMarginReady.value) {
      await refreshWalletStatus()
      if (!onchainMarginReady.value) {
        throw new Error('Phoenix Mainnet PDA not detected. Cannot close on-chain.')
      }
    }
    const mA = allMarkets.value.find((m) => m.symbol === ex.longSym) || FALLBACK_MARKETS.find((m) => m.symbol === ex.longSym)
    const mB = allMarkets.value.find((m) => m.symbol === ex.shortSym) || FALLBACK_MARKETS.find((m) => m.symbol === ex.shortSym)
    if (!mA || !mB) throw new Error(`Market specs missing for ${ex.longSym}/${ex.shortSym}`)
    const built = await buildAtomicPairMainnetTx({
      account: protocolStore.walletAddress,
      marketA: mA,
      marketB: mB,
      plan: ex.planSnapshot,
      action: 'close',
      connection: mainnetConn,
    })
    const sig = await sendProtectedDeltaTx(built)
    ex.solscanUrl = `https://solscan.io/tx/${sig}`
    ex.closed = true
    if (!completedDays.value.includes(ex.day)) {
      completedDays.value = [...completedDays.value, ex.day]
    }
    if (currentDay.value === ex.day && currentDay.value < 20) currentDay.value += 1
    persistProgress()
    await refreshAccountState()
    await protocolStore.refreshPhoenixFunds()
    statusMessage.value = { kind: 'ok', text: `Session ${ex.day} closed on Phoenix Mainnet.`, url: ex.solscanUrl || '' }
  } catch (err) {
    statusMessage.value = { kind: 'error', text: err?.message || 'Error closing pair.', url: '' }
  } finally {
    busy.value = false
  }
}

async function simulateAtomicPairRpc() {
  if (!protocolStore.walletAddress) {
    protocolStore.openWalletModal()
    return
  }
  const spendableUsd = accountState.value?.initialized ? freeCollateralUsd.value : effectiveEquityUsd.value
  if (spendableUsd < 0.50) {
    statusMessage.value = { kind: 'error', text: 'Minimum free collateral is $0.50 USDC.', url: '' }
    return
  }
  busy.value = true
  statusMessage.value = null
  try {
    const snapPlan = plan.value
    const built = await buildAtomicPairMainnetTx({
      account: protocolStore.walletAddress,
      marketA: marketA.value,
      marketB: marketB.value,
      plan: snapPlan,
      action: 'open',
      connection: mainnetConn,
    })
    const sim = await simulateMainnetTransaction(built.transaction, mainnetConn)
    if (!sim.ok) throw new Error(`Mainnet Simulation: ${JSON.stringify(sim.err, (_, v) => (typeof v === 'bigint' ? v.toString() : v))}`)
    statusMessage.value = {
      kind: 'ok',
      text: `Pre-Flight Mainnet OK: ${built.compiled.phoenixIxCount} ixs (${built.compiled.wireBytesLength}/1232B · VWAP ${snapPlan.vwapImpactBps.toFixed(1)} bps)`,
      url: '',
    }
  } catch (err) {
    statusMessage.value = { kind: 'error', text: err?.message || 'Mainnet simulation error.', url: '' }
  } finally {
    busy.value = false
  }
}

watch(
  () => protocolStore.walletAddress,
  () => {
    refreshWalletStatus()
  },
)

let isUnmounted = false

onMounted(async () => {
  isUnmounted = false
  loadSavedProgress()

  let urlParams = parseUrlPairParams()
  if (urlParams) {
    applyUrlPairParams(urlParams)
  }

  // Load initial pair chart, markets, and 5-pair scan in parallel
  const [mktRes, , scan] = await Promise.all([
    fetchAllPhoenixPerpMarketsWithStats(),
    refreshPairData(),
    scanTop5PairsSnapshot(),
    ensureWasmLoaded().then(() => {
      if (!isUnmounted) wasmReady.value = true
    }),
  ])
  if (isUnmounted) return
  phoenixLive.value = mktRes.live
  if (mktRes.live && mktRes.markets.length > 0) {
    allMarkets.value = mktRes.markets
    if (!urlParams) {
      urlParams = parseUrlPairParams(mktRes.markets)
      if (urlParams) {
        applyUrlPairParams(urlParams)
        await refreshPairData()
        if (isUnmounted) return
      }
    }
  }

  pairScanMap.value = scan.summaries
  bestSetupId.value = scan.bestPresetId

  if (!urlParams && !userSelectedPair) {
    const bestPreset = CURATED_PAIR_PRESETS.find((pr) => pr.id === scan.bestPresetId) || CURATED_PAIR_PRESETS[0]
    const targetInv = Boolean(scan.summaries?.[bestPreset.id]?.suggestInvert)
    if (bestPreset.id !== activePresetId.value || targetInv !== isInverted.value) {
      await selectPreset(bestPreset, targetInv, false)
    }
  }
  if (isUnmounted) return

  if (protocolStore.walletAddress) {
    await refreshWalletStatus()
  }
  if (isUnmounted) return
  accountPoll = setInterval(() => {
    if (protocolStore.walletAddress) refreshAccountState()
  }, 10_000)
})

onActivated(() => {
  if (!accountPoll) {
    accountPoll = setInterval(() => {
      if (protocolStore.walletAddress) refreshAccountState()
    }, 10_000)
  }
})

onDeactivated(() => {
  if (accountPoll) {
    clearInterval(accountPoll)
    accountPoll = null
  }
})

onUnmounted(() => {
  isUnmounted = true
  if (accountPoll) {
    clearInterval(accountPoll)
    accountPoll = null
  }
})
</script>
