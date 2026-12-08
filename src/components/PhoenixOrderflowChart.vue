<template>
  <div
    ref="chartRoot"
    class="rounded-2xl bg-[#0E1219] border border-white/[0.08] overflow-hidden flex flex-col select-none"
    :class="isFullscreen ? 'fixed inset-2 z-50 shadow-2xl' : 'relative'"
  >
    <!-- Top Chart Toolbar: 8 Standard Timeframes + Orderflow Toggles + Unlimited Indicators -->
    <div class="px-2.5 py-1.5 border-b border-white/[0.07] bg-[#0B0E14] flex flex-wrap items-center justify-between gap-2 text-xs">
      <!-- Left: 8 Standard Timeframes -->
      <div class="flex flex-wrap items-center gap-1.5">
        <div class="inline-flex p-0.5 rounded-lg bg-[#090B0F] border border-white/[0.07]">
          <button
            v-for="tf in PHOENIX_TIMEFRAMES"
            :key="tf"
            @click="timeframe = tf"
            class="px-1.5 sm:px-2 py-1 rounded text-[11px] font-mono font-semibold transition-colors"
            :class="timeframe === tf ? 'bg-white/[0.12] text-white' : 'text-zinc-500 hover:text-zinc-200'"
          >
            {{ tf === '1d' ? '1D' : tf === '1w' ? '1W' : tf }}
          </button>
        </div>
      </div>

      <!-- Center/Right: Minimal Coordinated Orderflow + Technical Controls -->
      <div class="flex flex-wrap items-center gap-1.5 relative">
        <div class="inline-flex flex-wrap items-center gap-1">
          <button
            @click="showHvnWalls = !showHvnWalls"
            class="px-2 py-1 rounded-lg border text-[11px] font-semibold transition-colors"
            :class="showHvnWalls ? 'bg-amber-500/15 border-amber-400/45 text-amber-200' : 'bg-[#090B0F] border-white/[0.08] text-zinc-400 hover:text-white'"
            title="HVN structural walls + Composite Volume/Delta Profile (POC, VAH, VAL)"
          >
            HVN
          </button>
          <button
            @click="showHeavyAbsorption = !showHeavyAbsorption"
            class="px-2 py-1 rounded-lg border text-[11px] font-semibold transition-colors"
            :class="showHeavyAbsorption ? 'bg-cyan-500/15 border-cyan-400/45 text-cyan-200' : 'bg-[#090B0F] border-white/[0.08] text-zinc-400 hover:text-white'"
            title="Unified Heavy Absorption (Institutional Big Trades + Passive MBO Absorption)"
          >
            Heavy Absorption
          </button>
          <button
            @click="showDom = !showDom"
            class="px-2 py-1 rounded-lg border text-[11px] font-semibold transition-colors"
            :class="showDom ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200' : 'bg-[#090B0F] border-white/[0.08] text-zinc-400 hover:text-white'"
            title="Horizontal liquidity DOM integrated on the price axis"
          >
            MBO DOM
          </button>
          <button
            @click="showDraftPreview = !showDraftPreview"
            class="px-2 py-1 rounded-lg border text-[11px] font-semibold transition-colors"
            :class="showDraftPreview ? 'bg-indigo-500/20 border-indigo-400/45 text-indigo-200' : 'bg-[#090B0F] border-white/[0.08] text-zinc-400 hover:text-white'"
            title="Toggle pre-execution SL/TP draft preview lines on chart"
          >
            Preview
          </button>
        </div>

        <div class="hidden sm:block w-px h-4 bg-white/[0.1] mx-0.5"></div>

        <!-- Unlimited Rust Indicators Popover Trigger -->
        <div class="relative" ref="indMenuWrap">
          <button
            @click="showIndMenu = !showIndMenu"
            class="px-2 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition-colors"
            :class="showIndMenu ? 'bg-indigo-500/25 border-indigo-400 text-white' : 'bg-[#090B0F] border-white/[0.1] text-zinc-200 hover:border-white/25'"
          >
            <span>Indicators ({{ indicatorSpecs.length }})</span>
          </button>

          <div
            v-if="showIndMenu"
            class="absolute right-0 top-8 w-80 rounded-2xl bg-[#111622] border border-white/[0.12] shadow-2xl p-3.5 z-50 space-y-3 text-xs"
          >
            <div class="flex items-center justify-between">
              <span class="font-bold text-white">Unlimited Indicators</span>
              <button @click="showIndMenu = false" class="text-zinc-400 hover:text-white p-0.5" title="Close">
                <svg class="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8">
                  <path d="M4 4l8 8M12 4l-8 8" stroke-linecap="round" />
                </svg>
              </button>
            </div>

            <div class="flex flex-wrap gap-1.5">
              <button
                @click="togglePreset({ kind: 'vwap', id: 'vwap_session', show_bands: false, color: '#C084FC' })"
                class="px-2 py-1 rounded border text-[11px]"
                :class="hasSpec('vwap_session') ? 'bg-purple-500/20 border-purple-400/50 text-purple-200' : 'bg-[#090B0F] border-white/[0.08] text-zinc-400'"
              >
                Session VWAP
              </button>
              <button
                @click="togglePreset({ kind: 'vwap', id: 'vwap_bands', show_bands: true, color: '#C084FC' })"
                class="px-2 py-1 rounded border text-[11px]"
                :class="hasSpec('vwap_bands') ? 'bg-purple-500/20 border-purple-400/50 text-purple-200' : 'bg-[#090B0F] border-white/[0.08] text-zinc-400'"
              >
                VWAP ±σ
              </button>
              <button
                @click="togglePreset({ kind: 'bollinger', id: 'bb_20', period: 20, mult: 2.0, color: '#60A5FA' })"
                class="px-2 py-1 rounded border text-[11px]"
                :class="hasSpec('bb_20') ? 'bg-blue-500/20 border-blue-400/50 text-blue-200' : 'bg-[#090B0F] border-white/[0.08] text-zinc-400'"
              >
                Bollinger(20,2)
              </button>
              <button
                @click="togglePreset({ kind: 'atr_bands', id: 'atr_14', period: 14, mult: 2.0, color: '#2DD4BF' })"
                class="px-2 py-1 rounded border text-[11px]"
                :class="hasSpec('atr_14') ? 'bg-teal-500/20 border-teal-400/50 text-teal-200' : 'bg-[#090B0F] border-white/[0.08] text-zinc-400'"
              >
                ATR Bands(14)
              </button>
              <button
                @click="togglePreset({ kind: 'ema', id: 'ema_8', period: 8, color: '#38BDF8' })"
                class="px-2 py-1 rounded border text-[11px]"
                :class="hasSpec('ema_8') ? 'bg-sky-500/20 border-sky-400/50 text-sky-200' : 'bg-[#090B0F] border-white/[0.08] text-zinc-400'"
              >
                EMA(8)
              </button>
              <button
                @click="togglePreset({ kind: 'ema', id: 'ema_21', period: 21, color: '#F59E0B' })"
                class="px-2 py-1 rounded border text-[11px]"
                :class="hasSpec('ema_21') ? 'bg-amber-500/20 border-amber-400/50 text-amber-200' : 'bg-[#090B0F] border-white/[0.08] text-zinc-400'"
              >
                EMA(21)
              </button>
              <button
                @click="togglePreset({ kind: 'ema', id: 'ema_50', period: 50, color: '#A855F7' })"
                class="px-2 py-1 rounded border text-[11px]"
                :class="hasSpec('ema_50') ? 'bg-purple-500/20 border-purple-400/50 text-purple-200' : 'bg-[#090B0F] border-white/[0.08] text-zinc-400'"
              >
                EMA(50)
              </button>
              <button
                @click="togglePreset({ kind: 'ema', id: 'ema_200', period: 200, color: '#EC4899' })"
                class="px-2 py-1 rounded border text-[11px]"
                :class="hasSpec('ema_200') ? 'bg-pink-500/20 border-pink-400/50 text-pink-200' : 'bg-[#090B0F] border-white/[0.08] text-zinc-400'"
              >
                EMA(200)
              </button>
              <button
                @click="togglePreset({ kind: 'candle_cvd', id: 'cvd_real' })"
                class="px-2 py-1 rounded border text-[11px]"
                :class="hasSpec('cvd_real') ? 'bg-sky-500/20 border-sky-400/50 text-sky-200' : 'bg-[#090B0F] border-white/[0.08] text-zinc-400'"
              >
                Sub: True CVD
              </button>
              <button
                @click="togglePreset({ kind: 'rsi', id: 'rsi_14', period: 14, color: '#C084FC' })"
                class="px-2 py-1 rounded border text-[11px]"
                :class="hasSpec('rsi_14') ? 'bg-purple-500/20 border-purple-400/50 text-purple-200' : 'bg-[#090B0F] border-white/[0.08] text-zinc-400'"
              >
                Sub: RSI(14)
              </button>
              <button
                @click="togglePreset({ kind: 'macd', id: 'macd_std', fast: 12, slow: 26, signal: 9 })"
                class="px-2 py-1 rounded border text-[11px]"
                :class="hasSpec('macd_std') ? 'bg-indigo-500/20 border-indigo-400/50 text-indigo-200' : 'bg-[#090B0F] border-white/[0.08] text-zinc-400'"
              >
                Sub: MACD
              </button>
            </div>

            <div class="pt-2 border-t border-white/[0.08] space-y-1.5">
              <div class="text-[10px] text-zinc-400 font-semibold uppercase tracking-wider">Add custom EMA / SMA</div>
              <div class="flex items-center gap-1.5">
                <select v-model="customInd.kind" class="h-8 px-2 rounded bg-[#090B0F] border border-white/[0.1] text-white text-xs">
                  <option value="ema">EMA</option>
                  <option value="sma">SMA</option>
                </select>
                <input v-model.number="customInd.period" type="number" min="2" max="500" class="w-16 h-8 px-2 rounded bg-[#090B0F] border border-white/[0.1] text-white font-mono text-xs" />
                <input v-model="customInd.color" type="color" class="w-8 h-8 rounded bg-transparent border-0 cursor-pointer" />
                <button @click="addCustomMa" class="flex-1 h-8 rounded bg-emerald-400 hover:bg-emerald-300 text-[#090B0F] font-bold text-xs">
                  + Add
                </button>
              </div>
            </div>

            <div class="max-h-36 overflow-y-auto space-y-1 pt-1 border-t border-white/[0.08]">
              <div
                v-for="s in indicatorSpecs"
                :key="s.id"
                class="flex items-center justify-between px-2 py-1 rounded bg-[#090B0F] text-[11px] font-mono"
              >
                <span class="flex items-center gap-1.5">
                  <span class="w-2 h-2 rounded-full" :style="{ backgroundColor: s.color || '#38BDF8' }"></span>
                  <span class="text-zinc-200">{{ s.id }}</span>
                </span>
                <button @click="removeIndicator(s.id)" class="text-zinc-500 hover:text-rose-400">Remove</button>
              </div>
            </div>
          </div>
        </div>

        <button
          @click="resetView"
          class="px-2 py-1 rounded-lg bg-[#090B0F] border border-white/[0.08] text-[11px] text-zinc-400 hover:text-white"
          title="Reset zoom & auto-scale"
        >
          Auto
        </button>
        <button
          @click="toggleFullscreen"
          class="px-2 py-1 rounded-lg bg-[#090B0F] border border-white/[0.08] text-[11px] text-zinc-400 hover:text-white flex items-center gap-1"
          title="Fullscreen"
        >
          <svg v-if="!isFullscreen" class="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6">
            <path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          <span v-else>Exit</span>
        </button>
      </div>
    </div>

    <!-- Main Body: Left SVG Drawing Rail | 3-Layer HiDPI Canvas (Candles + Integrated Sierra MBO DOM) -->
    <div class="flex flex-1 min-h-0 relative">
      <!-- Left TradingView-Grade Grouped Drawing Toolbar (Pure Vector SVG Icons + Flyouts) -->
      <aside class="w-10 shrink-0 border-r border-white/[0.07] bg-[#0B0E14] py-2 flex flex-col items-center gap-1 z-30 relative" ref="drawRailWrap">
        <div
          v-for="group in DRAWING_TOOL_GROUPS"
          :key="group.id"
          class="relative flex items-center"
        >
          <button
            @click="activateGroupTool(group)"
            :title="getActiveToolLabelForGroup(group)"
            class="w-7 h-7 rounded-lg flex items-center justify-center text-[11px] font-mono transition-colors relative"
            :class="isGroupActive(group)
              ? 'bg-sky-500/25 border border-sky-400/60 text-sky-200'
              : 'text-zinc-400 hover:text-white hover:bg-white/[0.06]'"
          >
            <!-- Cursor Group Icon -->
            <svg v-if="group.id === 'cursor_group'" class="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
              <path d="M8 2v12M2 8h12" stroke-linecap="round" />
              <circle cx="8" cy="8" r="1.4" fill="currentColor" />
            </svg>
            <!-- Trend Lines Group Icon -->
            <svg v-else-if="group.id === 'lines_group'" class="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6">
              <path d="M3 13L13 3" stroke-linecap="round" />
              <circle cx="3" cy="13" r="1.4" fill="currentColor" />
              <circle cx="13" cy="3" r="1.4" fill="currentColor" />
            </svg>
            <!-- Fib & Pitchfork Group Icon -->
            <svg v-else-if="group.id === 'fib_group'" class="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
              <path d="M2.5 3.5h11M2.5 7h11M2.5 10.5h11M2.5 13.5h11" stroke-linecap="round" />
            </svg>
            <!-- Shapes & Brush Group Icon -->
            <svg v-else-if="group.id === 'shapes_group'" class="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
              <path d="M11.5 2.5l2 2-7.5 7.5-3 1 1-3 7.5-7.5z" stroke-linejoin="round" />
            </svg>
            <!-- Text & Annotations Group Icon -->
            <svg v-else-if="group.id === 'text_group'" class="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6">
              <path d="M3 3.5h10M8 3.5V13M5.5 13h5" stroke-linecap="round" />
            </svg>
            <!-- Position & Range Group Icon -->
            <svg v-else-if="group.id === 'position_group'" class="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4">
              <rect x="2.5" y="2.5" width="11" height="5" rx="0.8" stroke="#2EE89C" />
              <rect x="2.5" y="8.5" width="11" height="5" rx="0.8" stroke="#FF3232" />
            </svg>
            <!-- Measure / Ruler Group Icon -->
            <svg v-else-if="group.id === 'measure_group'" class="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
              <path d="M2.5 11.5l9-9 2 2-9 9-2-2zM6 8l1.2 1.2M8.5 5.5l1.2 1.2" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>

          <!-- Small flyout chevron for multi-tool groups -->
          <button
            v-if="group.tools.length > 1"
            @click.stop="openFlyoutGroup = openFlyoutGroup === group.id ? null : group.id"
            class="w-2.5 h-7 flex items-center justify-center text-[8px] text-zinc-500 hover:text-white"
            :title="`More tools: ${group.label}`"
          >
            ▸
          </button>

          <!-- Flyout Submenu -->
          <div
            v-if="openFlyoutGroup === group.id"
            class="absolute left-10 top-0 w-52 rounded-xl bg-[#111622] border border-white/[0.14] shadow-2xl p-1.5 z-50 space-y-0.5"
          >
            <div class="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500">{{ group.label }}</div>
            <button
              v-for="t in group.tools"
              :key="t.id"
              @click="selectDrawingTool(group.id, t.id)"
              class="w-full px-2.5 py-1.5 rounded-lg text-left text-xs flex items-center justify-between transition-colors"
              :class="activeTool === t.id ? 'bg-sky-500/20 text-sky-200 font-semibold' : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'"
            >
              <span>{{ t.label }}</span>
              <span v-if="activeTool === t.id" class="w-1.5 h-1.5 rounded-full bg-sky-400"></span>
            </button>
          </div>
        </div>

        <div class="w-5 h-px bg-white/[0.08] my-1"></div>

        <button
          @click="magnetOn = !magnetOn"
          title="Magnet Mode (OHLC + HVN Nodes)"
          class="w-7 h-7 rounded-lg flex items-center justify-center transition-colors"
          :class="magnetOn ? 'bg-sky-500/25 text-sky-300 border border-sky-400/50' : 'text-zinc-500 hover:text-white'"
        >
          <svg class="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6">
            <path d="M4 3v5a4 4 0 008 0V3M3 3h2.5M10.5 3H13" stroke-linecap="round" />
          </svg>
        </button>
        <button
          @click="stayInDrawingMode = !stayInDrawingMode"
          title="Keep in drawing mode"
          class="w-7 h-7 rounded-lg flex items-center justify-center transition-colors"
          :class="stayInDrawingMode ? 'bg-sky-500/25 text-sky-300 border border-sky-400/50' : 'text-zinc-500 hover:text-white'"
        >
          <svg class="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M11 2.5l2.5 2.5-6.5 6.5H4.5V9L11 2.5z" stroke-linejoin="round" />
            <circle cx="12.5" cy="12.5" r="1.5" fill="currentColor" />
          </svg>
        </button>
        <button
          @click="drawingsLocked = !drawingsLocked"
          title="Lock all drawings"
          class="w-7 h-7 rounded-lg flex items-center justify-center transition-colors"
          :class="drawingsLocked ? 'bg-amber-500/25 text-amber-300' : 'text-zinc-500 hover:text-white'"
        >
          <svg class="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
            <rect x="3.5" y="7" width="9" height="6.5" rx="1.2" />
            <path d="M5.5 7V5a2.5 2.5 0 015 0v2" stroke-linecap="round" />
          </svg>
        </button>
        <button
          @click="hideDrawings = !hideDrawings; scheduleDraw()"
          :title="hideDrawings ? 'Show drawings' : 'Hide drawings'"
          class="w-7 h-7 rounded-lg flex items-center justify-center transition-colors"
          :class="hideDrawings ? 'bg-indigo-500/25 text-indigo-300' : 'text-zinc-500 hover:text-white'"
        >
          <svg class="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M1.5 8s2.5-4.5 6.5-4.5S14.5 8 14.5 8s-2.5 4.5-6.5 4.5S1.5 8 1.5 8z" />
            <circle cx="8" cy="8" r="1.8" />
            <path v-if="hideDrawings" d="M2.5 13.5l11-11" stroke-linecap="round" />
          </svg>
        </button>
        <button
          @click="undoDrawing"
          :disabled="undoStack.length === 0"
          title="Deshacer (Ctrl+Z)"
          class="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white disabled:opacity-30"
        >
          <svg class="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6">
            <path d="M5 4L2 7l3 3M2.5 7H10a3.5 3.5 0 110 7H8" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
        <button
          @click="clearDrawings"
          :disabled="drawings.length === 0"
          title="Clear all drawings"
          class="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-500 hover:text-rose-400 disabled:opacity-30 mt-auto"
        >
          <svg class="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M3 4.5h10M6 4.5V3h4v1.5M5 4.5l.6 8.5h4.8l.6-8.5" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
      </aside>

      <!-- Chart + Subpanes Column -->
      <div class="flex-1 min-w-0 flex flex-col">
        <div
          ref="plotWrap"
          class="relative w-full"
          :style="{ height: isFullscreen ? 'calc(100vh - 165px)' : '405px' }"
        >
          <canvas ref="canvas0" class="absolute inset-0 w-full h-full pointer-events-none"></canvas>
          <canvas ref="canvas1" class="absolute inset-0 w-full h-full pointer-events-none"></canvas>
          <canvas
            ref="canvas2"
            class="absolute inset-0 w-full h-full"
            :style="{ cursor: canvasCursor }"
            @mousedown="onMouseDown"
            @mousemove="onMouseMove"
            @mouseup="onMouseUp"
            @mouseleave="onMouseLeave"
            @wheel.prevent="onWheel"
            @dblclick="resetView"
          ></canvas>

          <!-- Top-Left Live OHLCV + Orderflow HUD -->
          <div class="pointer-events-none absolute top-1.5 left-2.5 right-36 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-mono tabular-nums z-10">
            <span class="font-bold text-white">{{ symbol }}-PERP · {{ timeframe.toUpperCase() }}</span>
            <template v-if="hudBar">
              <span class="text-zinc-400">O <b class="text-zinc-200">{{ formatChartPrice(hudBar.o) }}</b></span>
              <span class="text-zinc-400">H <b class="text-emerald-300">{{ formatChartPrice(hudBar.h) }}</b></span>
              <span class="text-zinc-400">L <b class="text-rose-300">{{ formatChartPrice(hudBar.l) }}</b></span>
              <span class="text-zinc-400">C <b :class="hudBar.c >= hudBar.o ? 'text-emerald-400' : 'text-rose-400'">{{ formatChartPrice(hudBar.c) }}</b></span>
            </template>
            <span v-if="orderflowBundle" class="text-zinc-500 hidden 2xl:inline">
              Whale &ge; <b class="text-sky-300">${{ formatCompactUsd(orderflowBundle.whale_threshold_usd) }}</b>
            </span>
          </div>

          <!-- TradingView Floating Drawing Properties Toolbar -->
          <div
            v-if="selectedDrawing"
            class="absolute top-8 left-2.5 z-30 flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#10131A]/95 border border-white/[0.15] shadow-2xl text-[11px]"
          >
            <span class="text-zinc-300 font-mono font-semibold mr-0.5">
              {{ getToolLabel(selectedDrawing.type) }}
            </span>
            <div class="w-px h-3.5 bg-white/[0.1]"></div>
            <!-- Color Swatches -->
            <div class="flex items-center gap-1">
              <button
                v-for="col in DRAWING_COLORS"
                :key="col"
                @click="updateSelectedDrawingProp('color', col)"
                class="w-3.5 h-3.5 rounded-full border transition-transform hover:scale-110"
                :style="{ backgroundColor: col, borderColor: (selectedDrawing.color || '#38BDF8') === col ? '#FFFFFF' : 'transparent' }"
                :title="col"
              ></button>
            </div>
            <div class="w-px h-3.5 bg-white/[0.1]"></div>
            <!-- Line Width -->
            <div class="inline-flex items-center gap-0.5 font-mono">
              <button
                v-for="w in [1, 2, 3]"
                :key="w"
                @click="updateSelectedDrawingProp('lineWidth', w)"
                class="px-1.5 py-0.5 rounded text-[10px]"
                :class="(selectedDrawing.lineWidth || 1.5) === w ? 'bg-sky-500/25 text-sky-200' : 'text-zinc-400 hover:text-white'"
              >
                {{ w }}px
              </button>
            </div>
            <!-- Line Style -->
            <div class="inline-flex items-center gap-0.5 font-mono">
              <button
                v-for="st in [{ id: 'solid', lbl: '—' }, { id: 'dashed', lbl: '--' }, { id: 'dotted', lbl: '··' }]"
                :key="st.id"
                @click="updateSelectedDrawingProp('lineStyle', st.id)"
                class="px-1.5 py-0.5 rounded text-[10px]"
                :class="(selectedDrawing.lineStyle || 'solid') === st.id ? 'bg-sky-500/25 text-sky-200' : 'text-zinc-400 hover:text-white'"
              >
                {{ st.lbl }}
              </button>
            </div>
            <button
              v-if="selectedDrawing.type === 'text' || selectedDrawing.type === 'callout' || selectedDrawing.type === 'price_note'"
              @click="editSelectedDrawingText"
              class="px-2 py-0.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-zinc-200 font-semibold"
            >
              Edit text
            </button>
            <button
              v-if="selectedDrawing.type === 'long_rr' || selectedDrawing.type === 'short_rr'"
              @click="sendSelectedRrToTicket"
              class="px-2 py-0.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#090B0F] font-bold"
            >
              Aplicar al Ticket
            </button>
            <button @click="deleteSelectedDrawing" class="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 font-semibold">
              Delete
            </button>
          </div>

          <!-- Hover Tooltip -->
          <div
            v-if="hoverInfo"
            class="pointer-events-none absolute z-30 px-2.5 py-1.5 rounded-xl bg-[#0C1018]/95 border border-white/[0.15] text-[11px] font-mono shadow-xl"
            :style="{ left: `${Math.min(plotSize.width - 210, Math.max(12, hoverInfo.x + 12))}px`, top: `${Math.max(28, hoverInfo.y - 36)}px` }"
          >
            <div class="font-bold" :class="hoverInfo.tone">{{ hoverInfo.title }}</div>
            <div class="text-zinc-300">{{ hoverInfo.detail }}</div>
          </div>

          <!-- TradingView-Style Floating Zoom (- / +) & Reset View Controls -->
          <div class="absolute bottom-7 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[#0D1119]/85 backdrop-blur-md border border-white/[0.1] shadow-lg">
            <button
              @click.stop="zoomChart(1.25)"
              title="Zoom Out (-)"
              class="w-7 h-6 rounded-md hover:bg-white/[0.1] text-zinc-300 hover:text-white font-mono text-sm font-bold flex items-center justify-center transition-colors"
            >
              −
            </button>
            <button
              @click.stop="zoomChart(0.78)"
              title="Zoom In (+)"
              class="w-7 h-6 rounded-md hover:bg-white/[0.1] text-zinc-300 hover:text-white font-mono text-sm font-bold flex items-center justify-center transition-colors"
            >
              +
            </button>
            <div class="w-px h-3.5 bg-white/[0.1] mx-0.5"></div>
            <button
              @click.stop="resetView"
              title="Reset Chart View"
              class="w-7 h-6 rounded-md hover:bg-white/[0.1] text-zinc-300 hover:text-white flex items-center justify-center transition-colors"
            >
              <svg class="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6">
                <path d="M2.5 8a5.5 5.5 0 1 0 1.4-3.7L2.5 5.5M2.5 2.5v3h3" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>
          </div>

          <!-- Loading Overlay -->
          <div v-if="loadingCandles && candles.length === 0" class="absolute inset-0 flex items-center justify-center bg-[#0B0E14]/85 text-xs text-zinc-400 font-mono">
            Loading live {{ symbol }} candles from Phoenix CLOB...
          </div>
        </div>

        <!-- Synchronized Sub-Panes -->
        <div
          v-for="pane in activeSubPanes"
          :key="pane.id"
          class="relative w-full h-[78px] border-t border-white/[0.07]"
        >
          <canvas
            :ref="(el) => setSubCanvasRef(pane.id, el)"
            class="w-full h-full block"
          ></canvas>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onActivated, onDeactivated, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import CoinIcon from './CoinIcon.vue'
import { ensureWasmLoaded, getWasmSync } from '../core/rust/targetsfiBridge.js'
import {
  PHOENIX_TIMEFRAMES,
  createLiveMboOrderbookStream,
  createPhoenixCandleStream,
  fetchPhoenixCandles,
  getCachedPhoenixCandles,
} from '../core/phoenix/PhoenixNativeService.js'
import {
  DRAWING_COLORS,
  DRAWING_TOOLS,
  DRAWING_TOOL_GROUPS,
  INDICATOR_PALETTE,
  formatChartPrice,
  formatCompactUsd,
  hitTestDrawing,
  loadSavedDrawings,
  loadSavedIndicators,
  saveDrawings,
  saveIndicators,
  snapMagnetPrice,
} from '../core/chart/OrderflowChartPrimitives.js'
import {
  createViewMapper,
  drawLayer0,
  drawLayer1,
  drawLayer2,
  drawSubPaneCanvas,
} from '../core/chart/OrderflowCanvasRenderer.js'

const props = defineProps({
  symbol: { type: String, required: true },
  markets: { type: Array, default: () => [] },
  market: { type: Object, default: () => ({ usd_tick_size: 0.01, priceUsd: 100 }) },
  bids: { type: Array, default: () => [] },
  asks: { type: Array, default: () => [] },
  recentFills: { type: Array, default: () => [] },
  l2History: { type: Array, default: () => [] },
  liveMid: { type: Number, default: 0 },
  equityUsd: { type: Number, default: 0 },
  domLimitPrice: { type: Number, default: null },
  orderPlan: { type: Object, default: null },
  openPositions: { type: Array, default: () => [] },
  openOrders: { type: Array, default: () => [] },
})

const emit = defineEmits(['change-symbol', 'drag-order-level', 'apply-rr-box', 'dom-price-click', 'close-position', 'cancel-order', 'edit-order-level'])

const chartRoot = ref(null)
const plotWrap = ref(null)
const indMenuWrap = ref(null)
const canvas0 = ref(null)
const canvas1 = ref(null)
const canvas2 = ref(null)
const subCanvasMap = new Map()
function setSubCanvasRef(id, el) {
  if (el) subCanvasMap.set(id, el)
  else subCanvasMap.delete(id)
}

const timeframe = ref('30m')
const candles = ref([])
const loadingCandles = ref(false)
const wasmReady = ref(false)

const showDom = ref(true)
const showDraftPreview = ref(true)
const showHvnWalls = ref(false)
const showHeavyAbsorption = ref(false)
const showIndMenu = ref(false)
const isFullscreen = ref(false)
const draggingLiveOrder = ref(null)
const hoverCursor = ref('')
let lastLayer2Hitboxes = []

const mboState = ref({
  symbol: 'SOL',
  totalBids: 0,
  totalAsks: 0,
  mboOrders: [],
  liveOnChain: false,
})

const indicatorSpecs = ref(loadSavedIndicators())
const customInd = reactive({ kind: 'ema', period: 100, color: '#2DD4BF' })

const activeTool = ref('cursor')
const openFlyoutGroup = ref(null)
const drawRailWrap = ref(null)
const groupLastTool = reactive(
  Object.fromEntries(DRAWING_TOOL_GROUPS.map((g) => [g.id, g.defaultTool])),
)
const magnetOn = ref(true)
const stayInDrawingMode = ref(false)
const drawingsLocked = ref(false)
const hideDrawings = ref(false)
const drawings = ref([])
const undoStack = ref([])
const redoStack = ref([])
const draftDrawing = ref(null)
const selectedDrawingId = ref(null)

function isGroupActive(group) {
  return group.tools.some((t) => t.id === activeTool.value)
}

function getToolLabel(toolId) {
  return DRAWING_TOOLS.find((t) => t.id === toolId)?.label || toolId
}

function getActiveToolLabelForGroup(group) {
  const id = groupLastTool[group.id] || group.defaultTool
  return getToolLabel(id)
}

function activateGroupTool(group) {
  const target = groupLastTool[group.id] || group.defaultTool
  activeTool.value = target
  openFlyoutGroup.value = null
}

function selectDrawingTool(groupId, toolId) {
  groupLastTool[groupId] = toolId
  activeTool.value = toolId
  openFlyoutGroup.value = null
}

function updateSelectedDrawingProp(key, val) {
  if (!selectedDrawingId.value) return
  pushUndoSnapshot()
  drawings.value = drawings.value.map((d) => (d.id === selectedDrawingId.value ? { ...d, [key]: val } : d))
  saveDrawings(props.symbol, drawings.value)
  scheduleDraw()
}

function editSelectedDrawingText() {
  const cur = selectedDrawing.value
  if (!cur) return
  const next = window.prompt('Annotation text:', cur.text || '')
  if (next === null) return
  updateSelectedDrawingProp('text', next.trim())
}

const viewStart = ref(0)
const viewCount = ref(65)
const yScaleFactor = ref(1.0)
const yPanOffsetPct = ref(0)
const plotSize = reactive({ width: 820, height: 480 })

const crosshair = ref(null)
const magnetPoint = ref(null)
const hoverInfo = ref(null)
const dragState = ref(null)

let stopCandleWs = null
let stopMboStream = null
let resizeObs = null
let rafId = 0
let inertiaRafId = 0
let panVelocity = 0

const selectedDrawing = computed(() =>
  drawings.value.find((d) => d.id === selectedDrawingId.value) || null,
)

const hudBar = computed(() => {
  if (crosshair.value && candles.value[crosshair.value.candleIdx]) {
    return candles.value[crosshair.value.candleIdx]
  }
  return candles.value[candles.value.length - 1] || null
})

// Decoupled full candle range so Rust WASM NEVER re-runs during pan/zoom!
const fullCandleRange = computed(() => {
  const arr = candles.value
  if (!arr.length) {
    const px = props.liveMid || props.market?.priceUsd || 100
    return { minPx: px * 0.9, maxPx: px * 1.1 }
  }
  let lo = Infinity
  let hi = -Infinity
  for (const c of arr) {
    if (c.l < lo) lo = c.l
    if (c.h > hi) hi = c.h
  }
  return { minPx: Math.max(1e-6, lo * 0.995), maxPx: hi * 1.005 }
})

const visibleRange = computed(() => {
  const arr = candles.value
  if (!arr.length) {
    const px = props.liveMid || props.market?.priceUsd || 100
    return { minPx: px * 0.98, maxPx: px * 1.02 }
  }
  const s = Math.max(0, Math.floor(viewStart.value))
  const e = Math.min(arr.length - 1, Math.ceil(viewStart.value + viewCount.value))
  let lo = Infinity
  let hi = -Infinity
  for (let i = s; i <= e; i += 1) {
    if (arr[i].l < lo) lo = arr[i].l
    if (arr[i].h > hi) hi = arr[i].h
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
    const px = props.liveMid || 100
    lo = px * 0.98
    hi = px * 1.02
  }
  const span = Math.max(lo * 0.0025, hi - lo)
  const center = (lo + hi) * 0.5 + span * yPanOffsetPct.value
  const half = (span * 0.58) / Math.max(0.3, Math.min(3.5, yScaleFactor.value))
  return { minPx: Math.max(1e-6, center - half), maxPx: center + half }
})

const timedFills = computed(() =>
  (props.recentFills || [])
    .filter((f) => f && Number(f.px) > 0 && Number(f.size) > 0)
    .map((f) => ({
      ts_ms: Number(f.tsMs) || Date.now(),
      price: Number(f.px),
      size: Number(f.size),
      is_buy: Boolean(f.isBuy),
      sig: String(f.sig || ''),
    })),
)

const l2SnapshotsForWasm = computed(() => {
  const hist = Array.isArray(props.l2History) ? props.l2History : []
  const liveBids = (props.bids || []).slice(0, 250).map(([price, qty]) => ({ price, qty }))
  const liveAsks = (props.asks || []).slice(0, 250).map(([price, qty]) => ({ price, qty }))
  if (hist.length > 0) {
    const mapped = hist.slice(0, -1).map((s) => ({
      ts_ms: Number(s.tsMs) || Date.now(),
      bids: (s.bids || []).slice(0, 40),
      asks: (s.asks || []).slice(0, 40),
    }))
    mapped.push({
      ts_ms: Date.now(),
      bids: liveBids.length ? liveBids : (hist[hist.length - 1].bids || []).slice(0, 250),
      asks: liveAsks.length ? liveAsks : (hist[hist.length - 1].asks || []).slice(0, 250),
    })
    return mapped
  }
  if (!liveBids.length && !liveAsks.length) return []
  return [{ ts_ms: Date.now(), bids: liveBids, asks: liveAsks }]
})

const indicatorBundle = computed(() => {
  if (!wasmReady.value || !candles.value.length) return { overlays: [], subpanes: [] }
  const wasm = getWasmSync()
  if (!wasm?.wasm_compute_indicator_bundle) return { overlays: [], subpanes: [] }
  try {
    return wasm.wasm_compute_indicator_bundle(candles.value, timedFills.value, indicatorSpecs.value)
  } catch {
    return { overlays: [], subpanes: [] }
  }
})

const orderflowBundle = computed(() => {
  if (!wasmReady.value || !candles.value.length) return null
  const wasm = getWasmSync()
  if (!wasm?.wasm_compute_orderflow_chart) return null
  try {
    const tick = Number(props.market?.usd_tick_size) || 0.01
    const { minPx, maxPx } = fullCandleRange.value
    const minWhale = props.symbol === 'BTC' ? 25_000 : props.symbol === 'ETH' ? 12_000 : 5_000
    return wasm.wasm_compute_orderflow_chart(
      candles.value,
      timedFills.value,
      l2SnapshotsForWasm.value,
      mboState.value.mboOrders || [],
      tick,
      minPx,
      maxPx,
      minWhale,
      2,
    )
  } catch {
    return null
  }
})

const activeSubPanes = computed(() => indicatorBundle.value?.subpanes || [])

function fallbackL2ToMboRows(levels, isBid) {
  const lvls = (levels || []).slice(0, 250)
  if (!lvls.length) return []
  const usds = lvls.map(([p, q]) => p * q)
  const avg = usds.reduce((s, v) => s + v, 0) / Math.max(1, usds.length)
  const maxU = Math.max(1, ...usds)
  let cum = 0
  return lvls.map(([price, qty]) => {
    const usd = price * qty
    cum += usd
    const isWhale = usd >= avg * 2.2
    return {
      price,
      is_bid: isBid,
      total_usd: usd,
      cum_usd: cum,
      level_pct: Math.min(100, (usd / maxU) * 100),
      order_count: 1,
      max_single_usd: usd,
      absorbed_usd: 0,
      has_whale_order: isWhale,
      blocks: [{ usd, units: qty, absorbed_usd: 0, pct_of_level: 100, trader_id: 0, is_whale_single: isWhale, is_jit: false }],
    }
  })
}

const mboDomAsks = computed(() => {
  const realMbo = orderflowBundle.value?.mbo_asks
  if (Array.isArray(realMbo) && realMbo.length > 0) return realMbo
  return Array.isArray(props.asks) && props.asks.length > 0 ? fallbackL2ToMboRows(props.asks, false) : []
})

const mboDomBids = computed(() => {
  const realMbo = orderflowBundle.value?.mbo_bids
  if (Array.isArray(realMbo) && realMbo.length > 0) return realMbo
  return Array.isArray(props.bids) && props.bids.length > 0 ? fallbackL2ToMboRows(props.bids, true) : []
})

const currentMapper = computed(() =>
  createViewMapper({
    width: plotSize.width,
    height: plotSize.height,
    candles: candles.value,
    viewStart: viewStart.value,
    viewCount: viewCount.value,
    minPx: visibleRange.value.minPx,
    maxPx: visibleRange.value.maxPx,
    showDom: showDom.value,
  }),
)

const canvasCursor = computed(() => {
  if (dragState.value?.kind === 'pan') return 'grabbing'
  if (dragState.value?.kind === 'yscale' || dragState.value?.kind === 'orderline' || dragState.value?.kind === 'liveOrderLine') return 'ns-resize'
  if (hoverCursor.value) return hoverCursor.value
  const ch = crosshair.value
  const m = currentMapper.value
  if (showDom.value && m.domLayout && ch && ch.y >= m.plotTop && ch.y <= m.plotBottom) {
    if (ch.x >= m.domLayout.priceAxisX) return 'ns-resize'
  }
  return 'crosshair'
})

function hasSpec(id) {
  return indicatorSpecs.value.some((s) => s.id === id)
}

function togglePreset(spec) {
  const exists = indicatorSpecs.value.some((s) => s.id === spec.id)
  indicatorSpecs.value = exists
    ? indicatorSpecs.value.filter((s) => s.id !== spec.id)
    : [...indicatorSpecs.value, { ...spec }]
  saveIndicators(indicatorSpecs.value)
}

function addCustomMa() {
  const period = Math.min(500, Math.max(2, Math.round(Number(customInd.period) || 50)))
  const id = `${customInd.kind}_${period}_${Date.now() % 1000}`
  indicatorSpecs.value = [
    ...indicatorSpecs.value,
    { kind: customInd.kind, id, period, color: customInd.color || INDICATOR_PALETTE[0] },
  ]
  saveIndicators(indicatorSpecs.value)
}

function removeIndicator(id) {
  indicatorSpecs.value = indicatorSpecs.value.filter((s) => s.id !== id)
  saveIndicators(indicatorSpecs.value)
}

function pushUndoSnapshot() {
  undoStack.value.push(JSON.stringify(drawings.value))
  if (undoStack.value.length > 40) undoStack.value.shift()
  redoStack.value = []
}

function undoDrawing() {
  if (!undoStack.value.length) return
  redoStack.value.push(JSON.stringify(drawings.value))
  drawings.value = JSON.parse(undoStack.value.pop())
  saveDrawings(props.symbol, drawings.value)
  scheduleDraw()
}

function redoDrawing() {
  if (!redoStack.value.length) return
  undoStack.value.push(JSON.stringify(drawings.value))
  drawings.value = JSON.parse(redoStack.value.pop())
  saveDrawings(props.symbol, drawings.value)
  scheduleDraw()
}

function clearDrawings() {
  if (!drawings.value.length) return
  pushUndoSnapshot()
  drawings.value = []
  selectedDrawingId.value = null
  saveDrawings(props.symbol, [])
  scheduleDraw()
}

function deleteSelectedDrawing() {
  if (!selectedDrawingId.value) return
  pushUndoSnapshot()
  drawings.value = drawings.value.filter((d) => d.id !== selectedDrawingId.value)
  selectedDrawingId.value = null
  saveDrawings(props.symbol, drawings.value)
  scheduleDraw()
}

function sendSelectedRrToTicket() {
  const d = selectedDrawing.value
  if (!d || (d.type !== 'long_rr' && d.type !== 'short_rr')) return
  emit('apply-rr-box', {
    side: d.type === 'long_rr' ? 'buy' : 'sell',
    entryPx: d.p1.price,
    slPx: d.slPrice,
    tpPx: d.tpPrice,
  })
}

function onDomClick(price, side) {
  emit('dom-price-click', { price, side })
}

function resetView() {
  if (inertiaRafId) {
    cancelAnimationFrame(inertiaRafId)
    inertiaRafId = 0
  }
  yScaleFactor.value = 1.0
  yPanOffsetPct.value = 0
  const count = Math.min(72, Math.max(30, candles.value.length || 65))
  viewCount.value = count
  viewStart.value = Math.max(-4, candles.value.length - count + 12)
  scheduleDraw()
}

function toggleFullscreen() {
  isFullscreen.value = !isFullscreen.value
  nextTick(() => {
    measurePlot()
    scheduleDraw()
  })
}

function syncCanvasResolution(el, w, h) {
  if (!el || w <= 0 || h <= 0) return null
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const bw = Math.round(w * dpr)
  const bh = Math.round(h * dpr)
  if (el.width !== bw || el.height !== bh) {
    el.width = bw
    el.height = bh
  }
  const ctx = el.getContext('2d')
  if (!ctx) return null
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  return ctx
}

function renderAllLayers() {
  rafId = 0
  if (plotSize.width <= 0 || plotSize.height <= 0) {
    measurePlot()
  }
  const m = currentMapper.value
  const c0 = syncCanvasResolution(canvas0.value, m.width, m.height)
  const c1 = syncCanvasResolution(canvas1.value, m.width, m.height)
  const c2 = syncCanvasResolution(canvas2.value, m.width, m.height)
  if (!c0 || !c1 || !c2) return

  drawLayer0(c0, m, {
    candles: candles.value,
    viewStart: viewStart.value,
    viewCount: viewCount.value,
    timeframe: timeframe.value,
    liveMid: props.liveMid,
    showHvnWalls: showHvnWalls.value,
    mboAsks: mboDomAsks.value,
    mboBids: mboDomBids.value,
    volumeProfile: orderflowBundle.value?.volume_profile || null,
  })

  drawLayer1(c1, m, {
    candles: candles.value,
    viewStart: viewStart.value,
    viewCount: viewCount.value,
    overlays: indicatorBundle.value?.overlays || [],
    showHeavyAbsorption: showHeavyAbsorption.value,
    bigTrades: orderflowBundle.value?.big_trades || [],
    absorptions: orderflowBundle.value?.absorptions || [],
  })

  lastLayer2Hitboxes = drawLayer2(c2, m, {
    candles: candles.value,
    timeframe: timeframe.value,
    liveMid: props.liveMid,
    orderPlan: props.orderPlan,
    equityUsd: props.equityUsd,
    domLimitPrice: props.domLimitPrice,
    openPositions: props.openPositions,
    openOrders: props.openOrders,
    showDraftPreview: showDraftPreview.value,
    draggingLiveOrder: draggingLiveOrder.value,
    drawings: drawings.value,
    draftDrawing: draftDrawing.value,
    selectedDrawingId: selectedDrawingId.value,
    hideDrawings: hideDrawings.value,
    crosshair: crosshair.value,
    magnetPoint: magnetPoint.value,
  }) || []

  for (const pane of activeSubPanes.value) {
    const el = subCanvasMap.get(pane.id)
    if (!el) continue
    const ctx = syncCanvasResolution(el, m.width, 78)
    if (ctx) {
      drawSubPaneCanvas(ctx, {
        width: m.width,
        height: 78,
        rightReserve: m.rightReserve,
        candles: candles.value,
        viewStart: viewStart.value,
        viewCount: viewCount.value,
        pane,
      })
    }
  }
}

function scheduleDraw() {
  if (rafId) return
  rafId = requestAnimationFrame(renderAllLayers)
}

function pointerLocalPos(ev) {
  const rect = canvas2.value.getBoundingClientRect()
  return { x: ev.clientX - rect.left, y: ev.clientY - rect.top }
}

function getSnappedPoint(x, y) {
  const m = currentMapper.value
  const rawIdx = m.xToIdx(x)
  const candleIdx = Math.max(0, Math.min(candles.value.length - 1, Math.round(rawIdx)))
  const rawPrice = m.yToPrice(y)
  const ts = m.xToTs(x)
  if (!magnetOn.value) {
    magnetPoint.value = null
    return { ts, price: rawPrice, candleIdx }
  }
  const hvnSnapWalls = (orderflowBundle.value?.volume_profile?.hvn_zones || []).map((z) => ({ price: z.price_mid }))
  const snapped = snapMagnetPrice({
    candle: candles.value[candleIdx],
    rawPrice,
    yAxisHeight: m.plotH,
    minPx: m.minPx,
    maxPx: m.maxPx,
    walls: [...hvnSnapWalls, ...(orderflowBundle.value?.session_walls || [])],
  })
  magnetPoint.value = snapped !== rawPrice ? { candleIdx, price: snapped } : null
  return { ts, price: snapped, candleIdx }
}

function hitRect(rect, x, y) {
  return Boolean(rect && x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h)
}

function detectOrderLineHit(x, y) {
  if (!showDraftPreview.value || !props.orderPlan?.valid) return null
  const m = currentMapper.value
  if (x > m.plotRight) return null
  const ySl = m.priceToY(props.orderPlan.sl_px)
  if (Math.abs(y - ySl) <= 10) return { kind: 'sl' }
  const tps = props.orderPlan.tp_levels || []
  const lastTp = tps[tps.length - 1]
  if (lastTp) {
    const yTp = m.priceToY(lastTp.price_usd)
    if (Math.abs(y - yTp) <= 10) return { kind: 'tp' }
  }
  return null
}

function detectChartOrderInteraction(x, y) {
  const m = currentMapper.value
  if (x > m.plotRight) return null
  for (let i = lastLayer2Hitboxes.length - 1; i >= 0; i -= 1) {
    const hb = lastLayer2Hitboxes[i]
    if ((hb.kind === 'close-pos' || hb.kind === 'cancel-order') && hitRect(hb.rect, x, y)) {
      return hb
    }
  }
  for (let i = lastLayer2Hitboxes.length - 1; i >= 0; i -= 1) {
    const hb = lastLayer2Hitboxes[i]
    if (hb.kind === 'drag-live-order' && (hitRect(hb.rect, x, y) || Math.abs(y - hb.lineY) <= 8)) {
      return hb
    }
  }
  for (let i = lastLayer2Hitboxes.length - 1; i >= 0; i -= 1) {
    const hb = lastLayer2Hitboxes[i]
    if (hb.kind === 'drag-draft-line' && hitRect(hb.rect, x, y)) {
      return hb
    }
  }
  const lineHit = detectOrderLineHit(x, y)
  if (lineHit) return { kind: 'drag-draft-line', lineKind: lineHit.kind }
  return null
}

function snapTickPrice(rawPrice) {
  const tick = Math.max(1e-6, Number(props.market?.usd_tick_size) || 0.01)
  return Math.max(tick, Math.round(rawPrice / tick) * tick)
}

function onMouseDown(ev) {
  if (inertiaRafId) {
    cancelAnimationFrame(inertiaRafId)
    inertiaRafId = 0
  }
  panVelocity = 0

  const { x, y } = pointerLocalPos(ev)
  const m = currentMapper.value

  if (x >= m.priceTagX && y <= m.plotBottom) {
    dragState.value = { kind: 'yscale', startY: y, startFactor: yScaleFactor.value }
    return
  }

  if (showDom.value && m.domLayout && x >= m.domLayout.barsLeft && x < m.domLayout.priceAxisX && y >= m.plotTop && y <= m.plotBottom) {
    const px = snapTickPrice(m.yToPrice(y))
    const mid = props.liveMid > 0 ? props.liveMid : (m.minPx + m.maxPx) * 0.5
    onDomClick(px, px >= mid ? 'sell' : 'buy')
    return
  }

  if (activeTool.value === 'cursor') {
    const chartHit = detectChartOrderInteraction(x, y)
    if (chartHit) {
      if (chartHit.kind === 'close-pos') {
        emit('close-position', chartHit.payload)
        return
      }
      if (chartHit.kind === 'cancel-order') {
        emit('cancel-order', chartHit.payload)
        return
      }
      if (chartHit.kind === 'drag-live-order') {
        const startPx = Number(chartHit.payload?.priceUsd) || 0
        dragState.value = { kind: 'liveOrderLine', order: chartHit.payload, startPrice: startPx }
        draggingLiveOrder.value = { order: chartHit.payload, priceUsd: startPx }
        scheduleDraw()
        return
      }
      if (chartHit.kind === 'drag-draft-line') {
        dragState.value = { kind: 'orderline', lineKind: chartHit.lineKind }
        return
      }
    }
  }

  if (activeTool.value === 'eraser' && !drawingsLocked.value) {
    for (let i = drawings.value.length - 1; i >= 0; i -= 1) {
      const d = drawings.value[i]
      if (hitTestDrawing(d, x, y, m.tsToX, m.priceToY, m.plotRight)) {
        pushUndoSnapshot()
        drawings.value = drawings.value.filter((item) => item.id !== d.id)
        if (selectedDrawingId.value === d.id) selectedDrawingId.value = null
        saveDrawings(props.symbol, drawings.value)
        scheduleDraw()
        return
      }
    }
    return
  }

  if (ev.shiftKey && activeTool.value === 'cursor') {
    const pt = getSnappedPoint(x, y)
    draftDrawing.value = { id: `msr_${Date.now()}`, type: 'measure', p1: pt, p2: pt, transient: true }
    dragState.value = { kind: 'create' }
    return
  }

  if (activeTool.value !== 'cursor' && !drawingsLocked.value) {
    const pt = getSnappedPoint(x, y)
    const id = `drw_${Date.now()}_${Math.floor(Math.random() * 1000)}`
    if (
      activeTool.value === 'hline' ||
      activeTool.value === 'hray' ||
      activeTool.value === 'vline' ||
      activeTool.value === 'cross_line' ||
      activeTool.value === 'text' ||
      activeTool.value === 'price_note'
    ) {
      let textVal = ''
      if (activeTool.value === 'text') {
        const input = window.prompt('Note text:', 'Key Level')
        if (input === null) return
        textVal = input.trim() || 'Note'
      }
      pushUndoSnapshot()
      drawings.value = [...drawings.value, { id, type: activeTool.value, p1: pt, text: textVal, color: '#38BDF8', lineWidth: 1.5, lineStyle: 'solid' }]
      selectedDrawingId.value = id
      saveDrawings(props.symbol, drawings.value)
      if (!stayInDrawingMode.value) activeTool.value = 'cursor'
      scheduleDraw()
      return
    }

    if (activeTool.value === 'long_rr' || activeTool.value === 'short_rr') {
      const span = m.maxPx - m.minPx
      const step = span * 0.14
      const isLong = activeTool.value === 'long_rr'
      const obj = {
        id,
        type: activeTool.value,
        p1: pt,
        p2: { ts: pt.ts + m.stepMs * 12, price: pt.price },
        tpPrice: isLong ? pt.price + step * 2 : Math.max(1e-6, pt.price - step * 2),
        slPrice: isLong ? Math.max(1e-6, pt.price - step) : pt.price + step,
      }
      pushUndoSnapshot()
      drawings.value = [...drawings.value, obj]
      selectedDrawingId.value = id
      saveDrawings(props.symbol, drawings.value)
      if (!stayInDrawingMode.value) activeTool.value = 'cursor'
      scheduleDraw()
      return
    }

    if (activeTool.value === 'brush' || activeTool.value === 'highlighter') {
      draftDrawing.value = {
        id,
        type: activeTool.value,
        p1: pt,
        p2: pt,
        points: [pt],
        color: activeTool.value === 'highlighter' ? '#FACC15' : '#38BDF8',
        lineWidth: 2,
      }
      dragState.value = { kind: 'create' }
      return
    }

    draftDrawing.value = { id, type: activeTool.value, p1: pt, p2: pt, color: '#38BDF8', lineWidth: 1.5, lineStyle: 'solid' }
    dragState.value = { kind: 'create' }
    return
  }

  if (!drawingsLocked.value) {
    for (let i = drawings.value.length - 1; i >= 0; i -= 1) {
      const d = drawings.value[i]
      const hit = hitTestDrawing(d, x, y, m.tsToX, m.priceToY, m.plotRight)
      if (hit) {
        selectedDrawingId.value = d.id
        dragState.value = {
          kind: 'editDrawing',
          id: d.id,
          handle: hit.handle,
          startTs: m.xToTs(x),
          startPrice: m.yToPrice(y),
          orig: JSON.parse(JSON.stringify(d)),
          undoSaved: false,
        }
        scheduleDraw()
        return
      }
    }
  }

  selectedDrawingId.value = null
  dragState.value = {
    kind: 'pan',
    startX: x,
    lastX: x,
    lastTs: performance.now(),
    startY: y,
    origViewStart: viewStart.value,
    origPanY: yPanOffsetPct.value,
  }
}

function onMouseMove(ev) {
  const { x, y } = pointerLocalPos(ev)
  const m = currentMapper.value
  const candleIdx = Math.max(0, Math.min(candles.value.length - 1, Math.round(m.xToIdx(x))))
  crosshair.value = { x, y, price: m.yToPrice(y), candleIdx }

  if (!dragState.value) {
    const h = activeTool.value === 'cursor' ? detectChartOrderInteraction(x, y) : null
    hoverCursor.value = h ? (h.kind === 'close-pos' || h.kind === 'cancel-order' ? 'pointer' : 'ns-resize') : ''
    updateHoverTooltip(x, y, m)
    if (activeTool.value !== 'cursor') getSnappedPoint(x, y)
    scheduleDraw()
    return
  }
  hoverCursor.value = ''

  if (dragState.value.kind === 'pan') {
    const now = performance.now()
    const dt = Math.max(4, now - dragState.value.lastTs)
    const stepDx = x - dragState.value.lastX
    const dCandlesStep = -(stepDx / Math.max(1, m.plotW)) * viewCount.value
    panVelocity = (dCandlesStep / dt) * 16
    dragState.value.lastX = x
    dragState.value.lastTs = now

    const dxCandles = ((x - dragState.value.startX) / Math.max(1, m.plotW)) * viewCount.value
    const maxStart = Math.max(0, candles.value.length - 6)
    viewStart.value = Math.max(-8, Math.min(maxStart, dragState.value.origViewStart - dxCandles))
    if (yScaleFactor.value !== 1.0) {
      const dyFrac = (y - dragState.value.startY) / Math.max(1, m.plotH)
      yPanOffsetPct.value = dragState.value.origPanY + dyFrac
    }
  } else if (dragState.value.kind === 'yscale') {
    const dy = dragState.value.startY - y
    yScaleFactor.value = Math.max(0.35, Math.min(3.5, dragState.value.startFactor * (1 + dy * 0.004)))
  } else if (dragState.value.kind === 'liveOrderLine') {
    const nextPx = snapTickPrice(Math.max(1e-6, m.yToPrice(y)))
    draggingLiveOrder.value = { order: dragState.value.order, priceUsd: nextPx }
  } else if (dragState.value.kind === 'orderline') {
    emit('drag-order-level', { kind: dragState.value.lineKind, price: snapTickPrice(Math.max(1e-6, m.yToPrice(y))) })
  } else if (dragState.value.kind === 'create' && draftDrawing.value) {
    const nextPt = getSnappedPoint(x, y)
    if (draftDrawing.value.type === 'brush' || draftDrawing.value.type === 'highlighter') {
      draftDrawing.value = {
        ...draftDrawing.value,
        p2: nextPt,
        points: [...(draftDrawing.value.points || []), nextPt],
      }
    } else {
      draftDrawing.value = { ...draftDrawing.value, p2: nextPt }
    }
  } else if (dragState.value.kind === 'editDrawing') {
    if (!dragState.value.undoSaved) {
      pushUndoSnapshot()
      dragState.value.undoSaved = true
    }
    const curTs = m.xToTs(x)
    const curPx = m.yToPrice(y)
    const dTs = curTs - dragState.value.startTs
    const dPx = curPx - dragState.value.startPrice
    const orig = dragState.value.orig
    const updated = JSON.parse(JSON.stringify(orig))
    if (dragState.value.handle === 'p1') {
      updated.p1 = getSnappedPoint(x, y)
    } else if (dragState.value.handle === 'p2') {
      updated.p2 = getSnappedPoint(x, y)
    } else if (dragState.value.handle === 'tp') {
      const nextTp = Math.max(1e-6, curPx)
      if (updated.type === 'long_rr' && nextTp > updated.p1.price) updated.tpPrice = nextTp
      else if (updated.type === 'short_rr' && nextTp < updated.p1.price) updated.tpPrice = nextTp
      else if (updated.type !== 'long_rr' && updated.type !== 'short_rr') updated.tpPrice = nextTp
    } else if (dragState.value.handle === 'sl') {
      const nextSl = Math.max(1e-6, curPx)
      if (updated.type === 'long_rr' && nextSl < updated.p1.price) updated.slPrice = nextSl
      else if (updated.type === 'short_rr' && nextSl > updated.p1.price) updated.slPrice = nextSl
      else if (updated.type !== 'long_rr' && updated.type !== 'short_rr') updated.slPrice = nextSl
    } else {
      updated.p1.ts += dTs
      updated.p1.price += dPx
      if (updated.p2) {
        updated.p2.ts += dTs
        updated.p2.price += dPx
      }
      if (Array.isArray(updated.points)) {
        updated.points = updated.points.map((pt) => ({ ...pt, ts: pt.ts + dTs, price: pt.price + dPx }))
      }
      if (updated.tpPrice) updated.tpPrice += dPx
      if (updated.slPrice) updated.slPrice += dPx
    }
    drawings.value = drawings.value.map((d) => (d.id === updated.id ? updated : d))
  }
  scheduleDraw()
}

function startPanInertia() {
  if (Math.abs(panVelocity) < 0.08) return
  const step = () => {
    panVelocity *= 0.88
    if (Math.abs(panVelocity) < 0.03) {
      inertiaRafId = 0
      return
    }
    const maxStart = Math.max(0, candles.value.length - 6)
    viewStart.value = Math.max(-8, Math.min(maxStart, viewStart.value + panVelocity))
    scheduleDraw()
    inertiaRafId = requestAnimationFrame(step)
  }
  inertiaRafId = requestAnimationFrame(step)
}

function onMouseUp() {
  const wasPan = dragState.value?.kind === 'pan'
  if (dragState.value?.kind === 'create' && draftDrawing.value) {
    if (!draftDrawing.value.transient) {
      pushUndoSnapshot()
      drawings.value = [...drawings.value, draftDrawing.value]
      selectedDrawingId.value = draftDrawing.value.id
      saveDrawings(props.symbol, drawings.value)
    }
    draftDrawing.value = null
    if (!stayInDrawingMode.value) activeTool.value = 'cursor'
  } else if (dragState.value?.kind === 'liveOrderLine' && draggingLiveOrder.value) {
    const tick = Math.max(1e-6, Number(props.market?.usd_tick_size) || 0.01)
    if (Math.abs(draggingLiveOrder.value.priceUsd - dragState.value.startPrice) >= tick * 0.5) {
      emit('edit-order-level', { order: dragState.value.order, newPriceUsd: draggingLiveOrder.value.priceUsd })
    }
    draggingLiveOrder.value = null
  } else if (dragState.value?.kind === 'editDrawing') {
    saveDrawings(props.symbol, drawings.value)
  }
  dragState.value = null
  magnetPoint.value = null
  scheduleDraw()
  if (wasPan) startPanInertia()
}

function zoomChart(factor) {
  const prevCount = viewCount.value
  const nextCount = Math.max(16, Math.min(260, prevCount * factor))
  const rightEdge = viewStart.value + prevCount
  viewCount.value = nextCount
  viewStart.value = Math.max(-8, rightEdge - nextCount)
  scheduleDraw()
}

function onMouseLeave() {
  crosshair.value = null
  hoverInfo.value = null
  magnetPoint.value = null
  if (dragState.value?.kind === 'pan' || dragState.value?.kind === 'yscale') {
    dragState.value = null
  }
  scheduleDraw()
}

function onWheel(ev) {
  if (inertiaRafId) {
    cancelAnimationFrame(inertiaRafId)
    inertiaRafId = 0
  }
  const m = currentMapper.value
  const { x } = pointerLocalPos(ev)
  const anchorFrac = Math.max(0, Math.min(1, x / Math.max(1, m.plotW)))
  const anchorIdx = viewStart.value + anchorFrac * viewCount.value
  const factor = ev.deltaY > 0 ? 1.12 : 0.89
  const nextCount = Math.max(20, Math.min(280, viewCount.value * factor))
  viewCount.value = nextCount
  viewStart.value = Math.max(-8, anchorIdx - anchorFrac * nextCount)
  scheduleDraw()
}

function updateHoverTooltip(x, y, m) {
  // 1. Horizontal Liquidity-Map DOM Hover Tooltip
  if (showDom.value && m.domLayout && x >= m.domLayout.barsLeft && x < m.domLayout.priceAxisX && y >= m.plotTop && y <= m.plotBottom) {
    const px = m.yToPrice(y)
    const mid = props.liveMid > 0 ? props.liveMid : (m.minPx + m.maxPx) * 0.5
    const isAsk = px >= mid
    const rows = isAsk ? mboDomAsks.value : mboDomBids.value
    const bandHalf = Math.max(props.market?.usd_tick_size || 0.01, (m.maxPx - m.minPx) * 0.015)
    let localUsd = 0
    let cumUsd = 0
    for (const r of rows) {
      if (!r || !(r.total_usd > 0)) continue
      if (Math.abs(r.price - px) <= bandHalf) localUsd += r.total_usd
      if ((isAsk && r.price >= mid && r.price <= px) || (!isAsk && r.price <= mid && r.price >= px)) {
        cumUsd += r.total_usd
      }
    }
    const distPct = mid > 0 ? ((px - mid) / mid) * 100 : 0
    hoverInfo.value = {
      x: Math.max(12, m.domLayout.barsLeft - 215),
      y,
      tone: isAsk ? 'text-[#ff3232]' : 'text-[#2ee89c]',
      title: `${isAsk ? 'ASK LIQUIDITY' : 'BID LIQUIDITY'} $${formatChartPrice(px)} (${distPct >= 0 ? '+' : ''}${distPct.toFixed(2)}%)`,
      detail: `Level $${formatCompactUsd(localUsd)} · Cum. $${formatCompactUsd(cumUsd)}`,
    }
    return
  }

  const ob = orderflowBundle.value
  if (!ob || !showHeavyAbsorption.value) {
    hoverInfo.value = null
    return
  }
  for (const ab of ob.absorptions) {
    const ax = m.idxToX(ab.candle_idx)
    const ay = m.priceToY(ab.price)
    if (Math.hypot(x - ax, y - ay) <= 15) {
      const mboNote = ab.absorbed_mbo_usd > 0 ? ` · MBO $${formatCompactUsd(ab.absorbed_mbo_usd)}` : ''
      hoverInfo.value = {
        x,
        y,
        tone: ab.is_buy_absorption ? 'text-cyan-300' : 'text-amber-300',
        title: `${ab.label || (ab.is_buy_absorption ? 'HEAVY BUY ABS' : 'HEAVY SELL ABS')} · Z=${Number(ab.z_score || 0).toFixed(1)}`,
        detail: `Flow $${Math.round(ab.aggressive_usd).toLocaleString()} absorbed${mboNote} · Defense $${formatChartPrice(ab.price)}`,
      }
      return
    }
  }
  for (const bt of ob.big_trades) {
    const bx = m.idxToX(bt.candle_idx)
    const by = m.priceToY(bt.price)
    if (Math.hypot(x - bx, y - by) <= 15) {
      hoverInfo.value = {
        x,
        y,
        tone: bt.is_buy ? 'text-emerald-300' : 'text-rose-300',
        title: `Heavy Cluster ${bt.is_buy ? 'BUY' : 'SELL'} $${Math.round(bt.notional_usd).toLocaleString()}`,
        detail: `${bt.size.toFixed(2)} ${props.symbol} @ $${formatChartPrice(bt.price)}`,
      }
      return
    }
  }
  hoverInfo.value = null
}

function startMboForSymbol(sym) {
  if (stopMboStream) {
    stopMboStream()
    stopMboStream = null
  }
  mboState.value = {
    symbol: sym,
    totalBids: 0,
    totalAsks: 0,
    mboOrders: [],
    liveOnChain: false,
  }
  // Only open heavy on-chain MBO account subscription when Heavy Absorption is active (DOM uses instant L2 stream)
  if (!showHeavyAbsorption.value) return
  stopMboStream = createLiveMboOrderbookStream(sym, (upd) => {
    mboState.value = upd
  })
}

watch(showHeavyAbsorption, (abs) => {
  if (abs && !stopMboStream) {
    startMboForSymbol(props.symbol)
  } else if (!abs && stopMboStream) {
    stopMboStream()
    stopMboStream = null
  }
})

let candleLoadSeq = 0

async function loadCandlesAndStream() {
  const seq = ++candleLoadSeq
  if (stopCandleWs) {
    stopCandleWs()
    stopCandleWs = null
  }
  const reqSym = props.symbol
  const reqTf = timeframe.value
  const cached = getCachedPhoenixCandles(reqSym, reqTf)
  if (cached && cached.length > 0) {
    candles.value = cached
    loadingCandles.value = false
    nextTick(() => {
      measurePlot()
      resetView()
      scheduleDraw()
    })
  } else {
    loadingCandles.value = true
  }
  try {
    const bars = await fetchPhoenixCandles(reqSym, reqTf, 300)
    if (isChartUnmounted || seq !== candleLoadSeq) return
    if (bars.length > 0 || !candles.value.length) {
      candles.value = bars
      nextTick(() => {
        measurePlot()
        resetView()
        scheduleDraw()
      })
    }
  } catch {
    if (isChartUnmounted || seq !== candleLoadSeq) return
    if (!candles.value.length) candles.value = []
  } finally {
    if (seq === candleLoadSeq) loadingCandles.value = false
  }

  if (isChartUnmounted || seq !== candleLoadSeq) return
  stopCandleWs = createPhoenixCandleStream(reqSym, reqTf, (bar, isWeekly) => {
    if (isChartUnmounted || seq !== candleLoadSeq) return
    const arr = candles.value
    if (!arr.length) {
      candles.value = [bar]
      resetView()
      return
    }
    const last = arr[arr.length - 1]
    if (bar.t === last.t) {
      if (isWeekly) {
        arr[arr.length - 1] = {
          t: last.t,
          o: last.o,
          h: Math.max(last.h, bar.h),
          l: Math.min(last.l, bar.l),
          c: bar.c,
          v: last.v,
          vq: last.vq,
        }
      } else {
        arr[arr.length - 1] = bar
      }
    } else if (bar.t > last.t) {
      const wasAtRightEdge = viewStart.value + viewCount.value >= arr.length - 1
      arr.push(bar)
      if (arr.length > 500) arr.shift()
      else if (wasAtRightEdge) viewStart.value += 1
    }
    scheduleDraw()
  })
}

function measurePlot() {
  if (!plotWrap.value) return
  const rect = plotWrap.value.getBoundingClientRect()
  if (rect.width > 0 && rect.height > 0) {
    plotSize.width = Math.floor(rect.width)
    plotSize.height = Math.floor(rect.height)
  }
}

function onDocClick(ev) {
  if (showIndMenu.value && indMenuWrap.value && !indMenuWrap.value.contains(ev.target)) {
    showIndMenu.value = false
  }
  if (openFlyoutGroup.value && drawRailWrap.value && !drawRailWrap.value.contains(ev.target)) {
    openFlyoutGroup.value = null
  }
}

function onKeyDown(ev) {
  const tag = ev.target?.tagName
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
    ev.preventDefault()
    undoDrawing()
    return
  }
  if (ev.key === 'Escape') {
    activeTool.value = 'cursor'
    draftDrawing.value = null
    openFlyoutGroup.value = null
    showIndMenu.value = false
    if (isFullscreen.value) toggleFullscreen()
  } else if ((ev.key === 'Delete' || ev.key === 'Backspace') && selectedDrawingId.value && !drawingsLocked.value) {
    ev.preventDefault()
    deleteSelectedDrawing()
  }
}

watch(
  () => props.liveMid,
  (px) => {
    if (!(px > 0) || loadingCandles.value || !candles.value.length) return
    const last = candles.value[candles.value.length - 1]
    if (!last || !(last.c > 0)) return
    // Guard against stale/cross-symbol price spikes corrupting the candle Y-axis
    if (Math.abs(px - last.c) / last.c > 0.2) return
    last.c = px
    if (px > last.h) last.h = px
    if (px < last.l) last.l = px
    scheduleDraw()
  },
)

watch(
  () => props.symbol,
  (sym) => {
    candles.value = []
    drawings.value = loadSavedDrawings(sym)
    undoStack.value = []
    redoStack.value = []
    selectedDrawingId.value = null
    startMboForSymbol(sym)
    loadCandlesAndStream()
  },
)

watch(timeframe, () => {
  loadCandlesAndStream()
})

watch(
  [showDom, showDraftPreview, showHvnWalls, showHeavyAbsorption, draggingLiveOrder, indicatorBundle, orderflowBundle, mboDomAsks, mboDomBids, () => props.orderPlan, () => props.openPositions, () => props.openOrders, () => props.equityUsd, () => props.domLimitPrice],
  () => {
    scheduleDraw()
  },
  { deep: true },
)

let isChartUnmounted = false

onMounted(async () => {
  isChartUnmounted = false
  drawings.value = loadSavedDrawings(props.symbol)
  window.addEventListener('mouseup', onMouseUp)
  window.addEventListener('keydown', onKeyDown)
  document.addEventListener('mousedown', onDocClick)
  measurePlot()
  if (plotWrap.value && typeof ResizeObserver !== 'undefined') {
    resizeObs = new ResizeObserver(() => {
      measurePlot()
      scheduleDraw()
    })
    resizeObs.observe(plotWrap.value)
  }
  startMboForSymbol(props.symbol)
  ensureWasmLoaded().then(() => {
    if (isChartUnmounted) return
    wasmReady.value = true
    scheduleDraw()
  })
  await loadCandlesAndStream()
  if (isChartUnmounted) {
    if (stopCandleWs) { stopCandleWs(); stopCandleWs = null }
    if (stopMboStream) { stopMboStream(); stopMboStream = null }
  }
})

onActivated(() => {
  window.addEventListener('keydown', onKeyDown)
  if (!stopMboStream) startMboForSymbol(props.symbol)
  if (!stopCandleWs) loadCandlesAndStream()
  measurePlot()
  scheduleDraw()
})

onDeactivated(() => {
  window.removeEventListener('keydown', onKeyDown)
  if (stopCandleWs) {
    stopCandleWs()
    stopCandleWs = null
  }
  if (stopMboStream) {
    stopMboStream()
    stopMboStream = null
  }
})

onUnmounted(() => {
  isChartUnmounted = true
  candleLoadSeq += 1
  window.removeEventListener('mouseup', onMouseUp)
  window.removeEventListener('keydown', onKeyDown)
  document.removeEventListener('mousedown', onDocClick)
  if (stopCandleWs) {
    stopCandleWs()
    stopCandleWs = null
  }
  if (stopMboStream) {
    stopMboStream()
    stopMboStream = null
  }
  if (resizeObs) {
    resizeObs.disconnect()
    resizeObs = null
  }
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
  if (inertiaRafId) {
    cancelAnimationFrame(inertiaRafId)
    inertiaRafId = 0
  }
})
</script>
