<template>
  <section class="p-4 lg:p-6 h-full flex flex-col overflow-y-auto">

    <!-- ── TOP BAR ── -->
    <div class="flex flex-col gap-3 mb-4">

      <!-- Row 1: título + acciones -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 class="text-xl lg:text-2xl font-bold text-white leading-none">Quantitative Journal</h2>

        <div class="flex items-center gap-2 flex-wrap">
          <!-- Formats Popover on Hover -->
          <div class="group relative py-1">
            <div class="cursor-pointer flex items-center gap-1.5 text-white/50 hover:text-white transition-all font-bold tracking-[0.12em] text-[10px] uppercase">
              <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              Formats
              <svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3 text-white/30 group-hover:rotate-180 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" /></svg>
            </div>
            <div class="absolute right-0 mt-2 p-4 bg-[#060606] border border-white/10 rounded-2xl text-[10px] leading-relaxed backdrop-blur-3xl shadow-[0_20px_50px_rgba(0,0,0,0.9)] min-w-[260px] z-[100] pointer-events-none opacity-0 translate-y-2 group-hover:pointer-events-auto group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200">
              <div class="space-y-3">
                <div class="flex flex-col gap-1 border-b border-white/5 pb-2">
                  <span class="text-[#00C0FF] font-black uppercase tracking-wider text-[9px]">Supported Formats:</span>
                  <span class="text-white font-medium">JSON, CSV (Binance), XLSX (Excel), HTML</span>
                </div>
                <div class="flex flex-col gap-1">
                  <span class="text-[#00C0FF] font-black uppercase tracking-wider text-[9px]">Platforms:</span>
                  <span class="text-white font-medium">Binance, Hyperliquid, MetaTrader 4/5, cTrader</span>
                </div>
              </div>
            </div>
          </div>

          <!-- Import -->
          <label class="cursor-pointer bg-dark-card border border-white/10 text-white px-3 py-1.5 rounded-xl font-bold hover:bg-white/5 hover:border-white/20 transition-all flex items-center gap-1.5 tracking-wider text-[10px] uppercase whitespace-nowrap">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5 text-blue-400" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM6.293 6.707a1 1 0 010-1.414l3-3a1 1 0 011.414 0l3 3a1 1 0 01-1.414 1.414L11 5.414V13a1 1 0 11-2 0V5.414L7.707 6.707a1 1 0 01-1.414 0z" clip-rule="evenodd" /></svg>
            Import
            <input type="file" accept=".json,.csv,.xlsx,.xls,.html,.htm" class="hidden" @change="importData" />
          </label>

          <!-- Export JSON (local backup) -->
          <button
            @click="onExportJournal"
            :disabled="!trades.length"
            class="bg-dark-card border border-emerald-500/30 text-emerald-300 px-3 py-1.5 rounded-xl font-bold hover:bg-emerald-950/40 hover:border-emerald-500/50 transition-all flex items-center gap-1.5 tracking-wider text-[10px] uppercase whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
            title="Local backup — your account-free cloud"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
            JSON
          </button>

          <!-- Export PDF -->
          <button @click="exportToPDF" class="bg-dark-card border border-white/10 text-white px-3 py-1.5 rounded-xl font-bold hover:bg-white/5 hover:border-white/20 transition-all flex items-center gap-1.5 tracking-wider text-[10px] uppercase whitespace-nowrap">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
            PDF
          </button>

          <!-- Add Trade -->
          <button @click="openNewTradeModal" class="bg-accent text-white px-4 py-1.5 rounded-xl font-black shadow-[0_4px_15px_rgba(var(--accent-rgb),0.3)] hover:bg-accent/90 hover:-translate-y-0.5 transition-all flex items-center gap-1.5 tracking-widest text-[10px] uppercase whitespace-nowrap">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" /></svg>
            New Trade
          </button>
        </div>
      </div>

      <!-- Backup reminder banner -->
      <div v-if="showBackupReminder" class="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-amber-200 text-xs animate-fade-in">
        <div class="flex items-center gap-2">
          <span class="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono text-[10px] font-bold uppercase">Local</span>
          <span>You have <strong>{{ trades.length }} trades</strong> stored locally. Remember to export your JSON backup to protect your history.</span>
        </div>
        <div class="flex items-center gap-2 shrink-0 self-end sm:self-auto">
          <button @click="onExportJournal" class="px-3 py-1 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 rounded-lg text-amber-300 font-bold text-[10px] uppercase">
            Export JSON
          </button>
          <button @click="hideBackupBanner = true" class="text-amber-400 hover:text-white text-xs px-1">✕</button>
        </div>
      </div>

      <!-- Phoenix Trade Wallet On-Chain Scanner (Read-Only) -->
      <div class="rounded-xl bg-[#0E1116] border border-blue-500/25 p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div class="min-w-0">
          <div class="text-[10px] font-mono uppercase tracking-widest text-blue-400 font-bold">Phoenix Trade · On-Chain Wallet Sync</div>
          <div class="text-xs text-zinc-400 truncate">Scan your Solana wallet (read-only) to import Phoenix CLOB activity and compute your TFX Score.</div>
        </div>
        <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
          <input
            v-model="phoenixWalletInput"
            @keyup.enter="scanPhoenixWallet"
            type="text"
            placeholder="Phoenix Trade Solana Pubkey..."
            aria-label="Solana address to scan Phoenix Trade"
            class="sm:w-64 h-[36px] px-3 rounded-lg bg-[#07080A] border border-white/[0.1] text-xs font-mono text-white focus:border-blue-500 outline-none"
          />
          <button
            @click="scanPhoenixWallet"
            :disabled="scanningPhoenix"
            class="h-[36px] px-3.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-[11px] font-bold uppercase tracking-wider transition-colors whitespace-nowrap"
          >
            {{ scanningPhoenix ? 'Scanning...' : 'Scan Phoenix' }}
          </button>
        </div>
      </div>
      <div v-if="phoenixScanStatus" class="text-[11px] font-mono px-3 py-2 rounded-lg border" :class="phoenixScanError ? 'bg-rose-950/40 border-rose-500/40 text-rose-200' : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'">
        {{ phoenixScanStatus }}
      </div>

      <!-- Empty state global -->
      <div v-if="!trades.length" class="rounded-2xl border border-dashed border-white/15 bg-dark-card/60 p-6 sm:p-8 text-center space-y-3">
        <h3 class="text-sm font-black text-white uppercase tracking-widest">Your edge starts here</h3>
        <p class="text-[11px] text-white/50 max-w-md mx-auto leading-relaxed">
          No wallet · No account. Everything stays on this device. Export JSON regularly — clearing browser cache deletes history.
        </p>
        <div class="flex flex-wrap items-center justify-center gap-2 pt-1">
          <button @click="openNewTradeModal" class="px-4 py-2 rounded-xl bg-accent text-white text-[10px] font-black uppercase tracking-widest">+ First trade</button>
          <label class="cursor-pointer px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-white/70 text-[10px] font-bold uppercase tracking-widest hover:bg-white/10">
            Import backup
            <input type="file" accept=".json,.csv,.xlsx,.xls,.html,.htm" class="hidden" @change="importData" />
          </label>
        </div>
      </div>

      <!-- Row 2: tab nav -->
      <div class="flex items-center gap-1 bg-black/40 border border-white/5 rounded-2xl p-1 self-start">
        <button v-for="tab in [
          { id: 'resumen',    label: 'Summary'    },
          { id: 'calendario', label: 'Calendar' },
          { id: 'trades',     label: 'Trades'     }
        ]" :key="tab.id"
          @click="activeView = tab.id"
          class="flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-[11px] font-bold uppercase tracking-widest transition-all duration-200"
          :class="activeView === tab.id
            ? 'bg-white/10 text-white shadow-inner border border-white/10'
            : 'text-white/40 hover:text-white/70'"
        >
          {{ tab.label }}
        </button>
      </div>
    </div>

    <!-- WRAPPER PARA EXPORTACION PDF -->
    <div id="journal-export-area" class="flex flex-col gap-4 p-2 rounded-2xl transition-all duration-300">
      
      <!-- HEADER EXPORTACION (Solo visible en PDF) -->
      <div class="hidden export-header items-center justify-between mb-6 border-b border-white/10 pb-6 px-2">
        <div class="flex items-center gap-4">
          <img src="/logos/targetsfi-blanco.png" class="w-12 h-12">
          <div>
            <h1 class="text-2xl font-black text-white tracking-tighter leading-none">TargetsFi</h1>
            <p class="text-[10px] uppercase tracking-[0.3em] text-[#00C0FF] font-bold mt-1">Institutional Quantitative Report</p>
          </div>
        </div>
        <div class="text-right">
          <p class="text-[10px] uppercase tracking-widest text-white/20 font-bold mb-1">Quant Journaling System v2.0</p>
          <p class="text-xs font-mono text-white/50 tracking-wider">{{ new Date().toLocaleDateString() }} - {{ new Date().toLocaleTimeString() }}</p>
        </div>
      </div>

    <!-- Top KPI Cards -->
    <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 lg:gap-3">
      <div class="bg-dark-card border border-white/5 p-3 rounded-xl shadow-lg relative overflow-hidden group">
        <p class="text-white/50 text-[10px] tracking-widest uppercase font-bold mb-1">Total Trades</p>
        <div class="text-lg lg:text-2xl font-mono font-bold">{{ trades.length }}</div>
      </div>
      <div class="bg-dark-card border border-white/5 p-3 rounded-xl shadow-lg relative overflow-hidden group">
        <p class="text-white/50 text-[10px] tracking-widest uppercase font-bold mb-1">Win Rate</p>
        <div class="text-lg lg:text-2xl font-mono font-bold" :class="winRate > 50 ? 'text-c-green' : 'text-c-red'">{{ winRate.toFixed(1) }}%</div>
      </div>
      <div class="bg-dark-card border border-white/5 p-3 rounded-xl shadow-lg relative overflow-hidden group">
        <p class="text-white/50 text-[10px] tracking-widest uppercase font-bold mb-1">Profit Factor</p>
        <div class="text-lg lg:text-2xl font-mono font-bold" :class="profitFactor >= 1.5 ? 'text-accent' : (profitFactor > 1 ? 'text-c-green' : 'text-c-red')">{{ profitFactor.toFixed(2) }}</div>
      </div>
      <div class="bg-dark-card border border-white/5 p-3 rounded-xl shadow-lg relative overflow-hidden group">
        <p class="text-white/50 text-[10px] tracking-widest uppercase font-bold mb-1">Return / PnL</p>
        <div class="text-lg lg:text-2xl font-mono font-bold" :class="netPnl >= 0 ? 'text-c-green' : 'text-c-red'">{{ netPnl >= 0 ? '+' : '-' }}${{ Math.abs(netPnl).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }}</div>
      </div>
      <div class="bg-dark-card border border-white/5 p-3 rounded-xl shadow-lg relative overflow-hidden group col-span-2 sm:col-span-1">
        <p class="text-white/50 text-[10px] tracking-widest uppercase font-bold mb-1">Max Drawdown</p>
        <div class="text-lg lg:text-2xl font-mono font-bold text-c-red">{{ maxDrawdown.toFixed(2) }}%</div>
      </div>
    </div>

    <!-- ═══════════════════ CALENDARIO MENSUAL ═══════════════════ -->
    <template v-if="activeView === 'calendario'">
    <div class="bg-dark-card border border-white/5 rounded-2xl shadow-2xl overflow-hidden">
      <!-- Header calendario -->
      <div class="flex items-center justify-between px-5 py-4 border-b border-white/5">
        <h3 class="font-bold text-sm text-white/80 uppercase tracking-widest">Trading Calendar</h3>
        <div class="flex items-center gap-3">
          <button @click="prevMonth" class="w-7 h-7 flex items-center justify-center rounded-lg bg-white/[0.04] hover:bg-white/10 border border-white/5 transition-all text-white/60 hover:text-white">
            <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M15 19l-7-7 7-7" /></svg>
          </button>
          <span class="text-sm font-bold text-white min-w-[120px] text-center">{{ calendarTitle }}</span>
          <button @click="nextMonth" class="w-7 h-7 flex items-center justify-center rounded-lg bg-white/[0.04] hover:bg-white/10 border border-white/5 transition-all text-white/60 hover:text-white">
            <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7" /></svg>
          </button>
        </div>
      </div>

      <!-- Grid -->
      <div class="overflow-x-auto">
        <div class="min-w-[720px]">
          <!-- Días de semana header -->
          <div class="grid grid-cols-8 border-b border-white/5">
            <div v-for="d in ['Sun','Mon','Tue','Wed','Thu','Fri','Sat','Weekly']" :key="d"
                 class="py-2 text-center text-[10px] font-bold uppercase tracking-widest"
                 :class="d === 'Weekly' ? 'text-[#00C0FF]/70' : 'text-white/30'">
              {{ d }}
            </div>
          </div>

          <!-- Filas de semanas -->
          <div v-for="(week, wi) in calendarWeeks" :key="wi" class="grid grid-cols-8 border-b border-white/[0.04]">
            <!-- 7 días -->
            <div v-for="cell in week" :key="cell.key"
                 class="min-h-[80px] border-r border-white/[0.04] p-1.5 relative"
                 :class="[
                   !cell.currentMonth ? 'opacity-30' : '',
                   cell.data && cell.data.pnl > 0 ? 'cal-cell-profit' : '',
                   cell.data && cell.data.pnl < 0 ? 'cal-cell-loss' : '',
                 ]">
              <!-- Número del día -->
              <span class="text-[10px] font-mono absolute top-1.5 right-2"
                    :class="cell.isToday ? 'text-[#00C0FF] font-bold' : 'text-white/30'">
                {{ cell.day }}
              </span>
              <!-- PnL badge -->
              <div v-if="cell.data" class="mt-4 flex flex-col items-center justify-center gap-1">
                <span class="text-xs font-black tracking-tight"
                      :class="cell.data.pnl >= 0 ? 'text-[#00EB9D]' : 'text-[#EB3434]'">
                  {{ cell.data.pnl >= 0 ? '+' : '' }}{{ formatK(cell.data.pnl) }}
                </span>
                <span class="text-[9px] font-mono text-white/40">
                  {{ cell.data.wins }}W · {{ cell.data.losses }}L
                </span>
              </div>
            </div>

            <!-- Celda Weekly (Resumen Semanal Diferenciado) -->
            <div class="min-h-[80px] flex flex-col items-center justify-center p-2 border-l-2 border-dashed border-white/10 bg-black/40 relative group/week"
                 :class="[
                   calendarWeeklySummary(wi).pnl > 0 ? 'bg-[#00C0FF]/[0.04]' : '',
                   calendarWeeklySummary(wi).pnl < 0 ? 'bg-[#EB3434]/[0.04]' : '',
                 ]">
              <!-- Badge Semanal -->
              <span class="text-[8px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded bg-white/5 border border-white/10 text-white/50 mb-1">
                SEMANA {{ wi + 1 }}
              </span>
              <span v-if="calendarWeeklySummary(wi).trades > 0" class="text-xs font-mono font-black tracking-tight"
                    :class="calendarWeeklySummary(wi).pnl >= 0 ? 'text-[#00C0FF]' : 'text-[#EB3434]'">
                {{ calendarWeeklySummary(wi).pnl >= 0 ? '+' : '' }}{{ formatK(calendarWeeklySummary(wi).pnl) }}
              </span>
              <span v-if="calendarWeeklySummary(wi).trades > 0" class="text-[9px] font-mono text-white/50 mt-0.5">
                {{ calendarWeeklySummary(wi).trades }} ops
              </span>
              <span v-else class="text-[10px] font-mono text-white/20">+$0.00</span>
              <span v-if="calendarWeeklySummary(wi).trades === 0" class="text-[9px] text-white/20">0 ops</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Footer totales -->
      <div class="flex items-center justify-between px-5 py-3 bg-white/[0.02] border-t border-white/5">
        <div class="flex items-center gap-2">
          <span class="text-[10px] text-white/40 uppercase tracking-widest font-bold">Total:</span>
          <span class="text-sm font-black font-mono" :class="calendarMonthTotal >= 0 ? 'text-[#00EB9D]' : 'text-[#EB3434]'">
            {{ calendarMonthTotal >= 0 ? '+' : '' }}{{ formatK(calendarMonthTotal) }}
          </span>
        </div>
        <div class="flex items-center gap-4">
          <div class="flex flex-col items-center">
            <span class="text-sm font-black text-white">{{ calendarMonthStats.trades }}</span>
            <span class="text-[9px] uppercase tracking-widest text-white/30">Trades</span>
          </div>
          <div class="flex flex-col items-center">
            <span class="text-sm font-black text-[#00EB9D]">{{ calendarMonthStats.wins }}</span>
            <span class="text-[9px] uppercase tracking-widest text-white/30">Wins</span>
          </div>
          <div class="flex flex-col items-center">
            <span class="text-sm font-black text-[#EB3434]">{{ calendarMonthStats.losses }}</span>
            <span class="text-[9px] uppercase tracking-widest text-white/30">Losses</span>
          </div>
          <div class="flex flex-col items-center">
            <span class="text-sm font-black text-white/50">{{ calendarMonthStats.breakevens }}</span>
            <span class="text-[9px] uppercase tracking-widest text-white/30">Breakevens</span>
          </div>
        </div>
      </div>
    </div>
    </template><!-- END calendario -->

    <!-- ═══════════════════ ANÁLISIS GRÁFICO + MÉTRICAS ═══════════════════ -->
    <template v-if="activeView === 'resumen'">
    <div class="bg-dark-card border border-white/5 rounded-2xl shadow-2xl overflow-hidden">

      <!-- Header con selector de período -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-white/5">
        <div class="flex items-center gap-3">
          <div class="w-2 h-2 rounded-full bg-[#00C0FF] shadow-[0_0_6px_#00C0FF] animate-pulse"></div>
          <h3 class="font-black text-sm text-white uppercase tracking-[0.15em]">Performance Analytics</h3>
          <span class="hidden sm:inline text-[10px] text-white/30 font-mono uppercase tracking-widest border border-white/10 px-2 py-0.5 rounded-full">Quant Charts</span>
        </div>
        <!-- Selector período -->
        <div class="flex items-center gap-1 bg-black/30 border border-white/5 rounded-xl p-1">
          <button v-for="p in chartPeriods" :key="p.value"
            @click="chartPeriod = p.value; renderCharts()"
            class="px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all duration-200"
            :class="chartPeriod === p.value
              ? 'bg-[#2563eb] text-white shadow-[0_0_12px_rgba(37,99,235,0.4)]'
              : 'text-white/40 hover:text-white/70'">
            {{ p.label }}
          </button>
        </div>
      </div>

      <!-- Grid 2x2 -->
      <div class="grid grid-cols-1 lg:grid-cols-2">

        <!-- EQUITY CURVE -->
        <div class="p-5 border-b border-r-0 lg:border-r border-white/[0.04]">
          <div class="flex items-start justify-between mb-4">
            <div>
              <p class="text-[9px] font-black uppercase tracking-[0.2em] text-white/70 mb-1">Equity Curve</p>
              <p class="text-xl font-black font-mono" :class="netPnl >= 0 ? 'text-[#00EB9D]' : 'text-[#EB3434]'">
                {{ netPnl >= 0 ? '+' : '-' }}${{ Math.abs(netPnl).toLocaleString('en-US', { maximumFractionDigits: 0 }) }}
              </p>
            </div>
            <span class="text-[10px] font-bold px-2 py-1 rounded-lg"
              :class="netPnl >= 0 ? 'text-[#00EB9D] bg-[#00EB9D]/10 border border-[#00EB9D]/20' : 'text-[#EB3434] bg-[#EB3434]/10 border border-[#EB3434]/20'">
              Total PnL
            </span>
          </div>
          <div class="relative h-[220px]">
            <canvas id="equityChart"></canvas>
          </div>
        </div>

        <!-- DRAWDOWN -->
        <div class="p-5 border-b border-white/[0.04]">
          <div class="flex items-start justify-between mb-4">
            <div>
              <p class="text-[9px] font-black uppercase tracking-[0.2em] text-white/70 mb-1">Max Drawdown</p>
              <p class="text-xl font-black font-mono text-[#EB3434]">-{{ maxDrawdown.toFixed(2) }}%</p>
            </div>
            <span class="text-[10px] font-bold px-2 py-1 rounded-lg text-[#EB3434] bg-[#EB3434]/10 border border-[#EB3434]/20">
              Peak-to-Valley
            </span>
          </div>
          <div class="relative h-[220px]">
            <canvas id="drawdownChart"></canvas>
          </div>
        </div>

        <!-- PnL ACUMULADO DIARIO -->
        <div class="p-5 border-r-0 lg:border-r border-white/[0.04]">
          <div class="flex items-start justify-between mb-4">
            <div>
              <p class="text-[9px] font-black uppercase tracking-[0.2em] text-white/70 mb-1">Cumulative Daily PnL</p>
              <p class="text-xl font-black font-mono" :class="netPnl >= 0 ? 'text-[#00C0FF]' : 'text-[#EB3434]'">
                {{ trades.length }} trades
              </p>
            </div>
            <span class="text-[10px] font-bold px-2 py-1 rounded-lg text-[#00C0FF] bg-[#00C0FF]/10 border border-[#00C0FF]/20">
              Cum. Daily
            </span>
          </div>
          <div class="relative h-[220px]">
            <canvas id="cumulativeDailyChart"></canvas>
          </div>
        </div>

        <!-- PnL BARRAS -->
        <div class="p-5">
          <div class="flex items-start justify-between mb-4">
            <div>
              <p class="text-[9px] font-black uppercase tracking-[0.2em] text-white/70 mb-1">P&amp;L by Period</p>
              <p class="text-xl font-black font-mono"
                :class="winRate >= 50 ? 'text-[#00EB9D]' : 'text-[#EB3434]'">
                {{ winRate.toFixed(1) }}% WR
              </p>
            </div>
            <span class="text-[10px] font-bold px-2 py-1 rounded-lg"
              :class="winRate >= 50 ? 'text-[#00EB9D] bg-[#00EB9D]/10 border border-[#00EB9D]/20' : 'text-[#EB3434] bg-[#EB3434]/10 border border-[#EB3434]/20'">
              P&amp;L
            </span>
          </div>
          <div class="relative h-[220px]">
            <canvas id="dailyPnlChart"></canvas>
          </div>
        </div>

      </div>
    </div>

    <!-- Advanced Metrics & Radar Chart -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      
      <!-- Metrics Column -->
      <div class="lg:col-span-2 bg-dark-card border border-white/5 rounded-2xl flex flex-col shadow-2xl p-5">
         <h3 class="font-bold text-sm text-white/80 uppercase tracking-widest border-b border-white/5 pb-3 mb-4">Advanced Quantitative Metrics</h3>
         
         <div class="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3">
            <div class="flex justify-between items-center py-2 border-b border-white/[0.02]">
              <span class="text-xs text-white/60">EV per Trade (USD)</span>
              <span class="font-mono text-sm font-bold" :class="evPerTrade >= 0 ? 'text-c-green' : 'text-c-red'">{{ evPerTrade >= 0 ? '+' : '' }}${{ evPerTrade.toFixed(2) }}</span>
            </div>
            <div class="flex justify-between items-center py-2 border-b border-white/[0.02]">
              <span class="text-xs text-white/60">Reward / Risk Ratio (R)</span>
              <span class="font-mono text-sm font-bold text-white">{{ avgRR.toFixed(2) }}</span>
            </div>
            <div class="flex justify-between items-center py-2 border-b border-white/[0.02]">
              <span class="text-xs text-white/60">Avg Win / Loss</span>
              <span class="font-mono text-xs font-bold text-white"><span class="text-c-green">${{ avgWin.toFixed(2) }}</span> | <span class="text-c-red">-${{ Math.abs(avgLoss).toFixed(2) }}</span></span>
            </div>
            <div class="flex justify-between items-center py-2 border-b border-white/[0.02]">
              <span class="text-xs text-white/60">Expectancy (R)</span>
              <span class="font-mono text-sm font-bold" :class="expectancyR > 0 ? 'text-accent' : 'text-c-red'">{{ expectancyR.toFixed(3) }} R</span>
            </div>
            <div class="flex justify-between items-center py-2 border-b border-white/[0.02]">
              <span class="text-xs text-white/60">Sharpe Ratio (Trade based)</span>
              <span class="font-mono text-sm font-bold text-white">{{ sharpeRatio.toFixed(2) }}</span>
            </div>
            <div class="flex justify-between items-center py-2 border-b border-white/[0.02]">
              <span class="text-xs text-white/60">Kelly % (Optimal / Half)</span>
              <span class="font-mono text-sm font-bold text-white">{{ kellyPercent.toFixed(1) }}% | {{ (kellyPercent/2).toFixed(1) }}%</span>
            </div>
            <div class="flex justify-between items-center py-2 border-b border-white/[0.02]">
              <span class="text-xs text-white/60">Z-Score (Randomness)</span>
              <span class="font-mono text-sm font-bold" :class="Math.abs(zScore) > 1.96 ? 'text-c-green' : 'text-white/60'">{{ zScore.toFixed(2) }}</span>
            </div>
            <div class="flex justify-between items-center py-2 border-b border-white/[0.02]">
              <span class="text-xs text-white/60">Total Quant Score</span>
              <span class="font-mono text-sm font-bold text-c-yellow tracking-wider">{{ quantScore.toFixed(2) }} / 100</span>
            </div>
         </div>
      </div>

      <!-- Radar Chart -->
      <div class="bg-dark-card border border-white/5 rounded-2xl flex flex-col shadow-2xl p-5 items-center justify-center relative">
         <h3 class="font-bold text-sm text-white/80 uppercase tracking-widest border-b border-white/5 pb-3 mb-2 w-full">Trader Profile</h3>
         <div class="relative w-full aspect-square flex items-center justify-center max-h-[220px]">
           <canvas id="quantRadarChart"></canvas>
         </div>
      </div>
    </div>

    <!-- PERFORMANCE BY SETUP / STRATEGY -->
    <div class="bg-dark-card border border-white/5 rounded-2xl shadow-2xl p-5 mt-6">
      <div class="flex items-center justify-between border-b border-white/5 pb-3 mb-4">
        <h3 class="font-bold text-sm text-white/80 uppercase tracking-widest">Quantitative Performance by Setup</h3>
        <span class="text-[10px] text-white/40 uppercase font-mono">{{ setupPerformance.length }} Setups Detected</span>
      </div>

      <div v-if="setupPerformance.length" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <div v-for="s in setupPerformance" :key="s.name" class="p-3 bg-black/30 border border-white/5 rounded-xl flex flex-col justify-between hover:border-white/20 transition-all">
          <div class="flex items-center justify-between mb-2">
            <span class="text-xs font-bold text-white truncate max-w-[150px]">{{ s.name }}</span>
            <span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded"
                  :class="s.winRate >= 50 ? 'bg-[#00EB9D]/10 text-[#00EB9D] border border-[#00EB9D]/20' : 'bg-[#EB3434]/10 text-[#EB3434] border border-[#EB3434]/20'">
              {{ s.winRate.toFixed(0) }}% WR
            </span>
          </div>
          <div class="flex items-center justify-between text-xs font-mono">
            <span class="text-white/40">{{ s.trades }} ops</span>
            <span class="font-bold" :class="s.pnl >= 0 ? 'text-[#00EB9D]' : 'text-[#EB3434]'">
              {{ s.pnl >= 0 ? '+' : '' }}${{ Math.abs(s.pnl).toFixed(2) }}
            </span>
          </div>
        </div>
      </div>
      <div v-else class="text-center py-6 text-white/30 text-xs font-mono">
        Not enough trades categorized by setup.
      </div>
    </div>
    </template><!-- END resumen -->

    <!-- ═══════════════════ HISTORIAL DE TRADES ═══════════════════ -->
    <template v-if="activeView === 'trades'">
    <!-- Trades Table -->
    <div class="bg-dark-card border border-white/5 rounded-2xl flex-1 shadow-2xl overflow-hidden flex flex-col">
      <div class="p-4 border-b border-white/5 bg-white/[0.02] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3" data-html2canvas-ignore>
         <div class="flex items-center gap-3 w-full sm:w-auto">
            <h3 class="font-bold text-sm text-white/80 uppercase tracking-widest whitespace-nowrap">Trade History</h3>
            <!-- Buscador instantáneo -->
            <input v-model="searchQuery" type="text" placeholder="Search by asset/setup..."
                   class="bg-black/40 border border-white/10 text-white text-xs px-3 py-1.5 rounded-xl font-mono focus:border-accent outline-none w-full sm:w-48">
         </div>

         <div class="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
            <!-- Filtro WIN/LOSS/ALL -->
            <div class="flex items-center gap-1 bg-black/40 border border-white/5 rounded-xl p-1">
              <button v-for="f in [{id:'ALL',label:'All'}, {id:'WIN',label:'Wins'}, {id:'LOSS',label:'Losses'}]" :key="f.id"
                      @click="tradeFilter = f.id"
                      class="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all"
                      :class="tradeFilter === f.id ? 'bg-white/10 text-white border border-white/10' : 'text-white/40 hover:text-white'">
                {{ f.label }}
              </button>
            </div>
            <button v-if="trades.length" @click="clearTrades" class="text-[10px] text-red-400 bg-red-500/10 hover:bg-red-500/20 px-3 py-1.5 rounded-xl transition-colors uppercase tracking-widest font-bold border border-red-500/20">Borrar Data</button>
         </div>
      </div>
      
      <div class="flex-1 overflow-x-auto custom-scrollbar">
         <table class="w-full text-left min-w-[600px] lg:min-w-[800px]">
           <thead class="bg-dark-bg/50 border-b border-white/5">
             <tr class="text-[9px] uppercase tracking-widest text-white/40">
               <th class="p-3 lg:p-4">Activo</th>
               <th class="p-3 lg:p-4">Side</th>
               <th class="p-3 lg:p-4 text-right">In/Out</th>
               <th class="p-3 lg:p-4 text-center hidden md:table-cell">Setup</th>
               <th class="p-3 lg:p-4 text-center hidden sm:table-cell">R:R</th>
               <th class="p-3 lg:p-4 text-right">PnL (USD)</th>
               <th class="p-3 lg:p-4 text-center">Acciones</th>
             </tr>
           </thead>
           <tbody>
              <tr v-for="trade in filteredTrades" :key="trade.id" class="border-b border-white/[0.02] hover:bg-white/5 transition-colors text-xs font-mono">
                 <td class="p-4 font-bold text-white/90 cursor-pointer" @click="editTrade(trade)">
                   <div class="flex flex-wrap items-center gap-1.5">
                     <span>{{ trade.asset }}</span>
                     <a
                       v-if="trade.txSignature && !String(trade.txSignature).startsWith('fill_')"
                       :href="`https://solscan.io/tx/${trade.txSignature}`"
                       target="_blank"
                       rel="noopener noreferrer"
                       @click.stop
                       class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-[9.5px] font-mono text-emerald-300 hover:bg-emerald-500/25"
                       title="Verify on-chain transaction on Solscan"
                     >
                       Phoenix On-Chain Verified ↗
                     </a>
                   </div>
                 </td>
                 <td class="p-4 font-bold cursor-pointer" @click="editTrade(trade)">
                   <span :class="trade.direction === 'LONG' ? 'text-c-green bg-c-green-sub' : 'text-c-red bg-c-red-sub'" class="px-2 py-1 rounded">
                     {{ trade.direction }}
                   </span>
                 </td>
                 <td class="p-4 text-right opacity-80 cursor-pointer" @click="editTrade(trade)">${{ trade.entryPrice.toFixed(2) }} ➔ ${{ trade.exitPrice.toFixed(2) }}</td>
                 <td class="p-4 text-center cursor-pointer" @click="editTrade(trade)">
                   <span class="text-[10px] text-white/60 bg-white/5 px-2 py-0.5 rounded">{{ trade.setup || 'Ninguno' }}</span>
                 </td>
                 <td class="p-4 text-center opacity-70 cursor-pointer" @click="editTrade(trade)">1:{{ trade.rr.toFixed(1) }}</td>
                 <td class="p-4 text-right font-bold text-sm cursor-pointer" :class="trade.pnl >= 0 ? 'text-c-green' : 'text-c-red'" @click="editTrade(trade)">
                   {{ trade.pnl >= 0 ? '+' : '' }}${{ Math.abs(trade.pnl).toFixed(2) }}
                 </td>
                 <td class="p-4 text-center">
                   <div class="flex items-center justify-center gap-1.5">
                     <button @click="editTrade(trade)" title="Edit Trade" class="p-1.5 rounded-lg bg-white/[0.03] hover:bg-white/10 border border-white/5 text-white/50 hover:text-white transition-all">
                       <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                         <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                       </svg>
                     </button>
                     <button @click="deleteTrade(trade.id)" title="Borrar Trade" class="p-1.5 rounded-lg bg-red-500/5 hover:bg-red-500/20 border border-red-500/10 text-red-400/60 hover:text-red-400 transition-all">
                       <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                         <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                       </svg>
                     </button>
                   </div>
                 </td>
              </tr>
              <tr v-if="filteredTrades.length === 0">
                 <td colspan="7" class="text-center p-12 text-white/30 text-sans">
                    No se encontraron operaciones con el filtro actual.
                 </td>
              </tr>
           </tbody>
         </table>
      </div>
    </div>
    </template><!-- END trades -->

    </div> <!-- END WRAPPER PDF -->

    <!-- Add Trade Modal -->
    <transition name="fade">
      <div v-if="showModal" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm" @click.self="showModal = false">
        <div class="bg-dark-card border border-white/10 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden animate-fade-in-up">
           <div class="p-5 border-b border-white/5 flex justify-between items-center bg-white/[0.02]">
             <h3 class="font-bold text-lg uppercase tracking-widest">{{ editingId !== null ? 'Edit Trade' : 'Log Trade' }}</h3>
             <button @click="showModal = false" class="text-white/50 hover:text-white">✕</button>
           </div>
           
           <div class="p-6 space-y-4">
              <div v-if="journalDraft" class="rounded-lg bg-violet-950/40 border border-violet-500/40 px-3 py-2 text-[11px] text-violet-100">
                <button @click="journalDraft = null" class="float-right text-violet-300 hover:text-white">✕</button>
                <div class="font-black text-violet-200 uppercase tracking-widest text-[9px] mb-0.5">
                  {{ journalDraft.source === 'phoenix-clob' ? 'Desde Phoenix Trade (CLOB)' : (journalDraft.source === 'liquidity-heatmap' ? 'Desde Heatmap' : 'Desde Memes Hunter') }}
                </div>
                <template v-if="journalDraft.source === 'phoenix-clob'">
                  Orden <strong>{{ journalDraft.direction }} {{ journalDraft.asset }}</strong> @ <strong>${{ Number(journalDraft.entryPrice || 0).toFixed(2) }}</strong>
                  · Tamaño <strong>${{ Number(journalDraft.sizeUsd || 0).toFixed(2) }}</strong> ({{ journalDraft.leverage }}x). Confirma salida para actualizar tu TFX Score.
                </template>
                <template v-else-if="journalDraft.source === 'liquidity-heatmap'">
                  Precio <strong>{{ journalDraft.asset }}</strong> @ <strong>${{ Number(journalDraft.entryPrice || 0).toFixed(2) }}</strong>
                  <span v-if="journalDraft.tf"> · TF {{ journalDraft.tf }}</span>. Completa salida y guarda.
                </template>
                <template v-else>
                  Simulación <strong>{{ journalDraft.tokenSymbol }}</strong> — múltiplo neto <strong>{{ (journalDraft.multiple || 0).toFixed(2) }}x</strong>, PnL proyectado <strong>{{ formatK(journalDraft.profit || 0) }}</strong>. Ajusta la salida real y guarda.
                </template>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                   <label class="block text-[10px] uppercase tracking-widest text-white/50 mb-1">Activo</label>
                   <input v-model="form.asset" type="text" placeholder="Ej: BTC" class="w-full bg-dark-bg border border-white/10 rounded-lg px-4 py-2 text-white font-mono focus:border-accent outline-none text-sm">
                </div>
                <div>
                   <label class="block text-[10px] uppercase tracking-widest text-white/50 mb-1">Side</label>
                   <select v-model="form.direction" class="w-full bg-dark-bg border border-white/10 rounded-lg px-4 py-2 text-white font-mono focus:border-accent outline-none text-sm">
                      <option value="LONG">LONG</option>
                      <option value="SHORT">SHORT</option>
                   </select>
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                   <label class="block text-[10px] uppercase tracking-widest text-white/50 mb-1">Entrada ($)</label>
                   <input v-model.number="form.entryPrice" type="number" step="any" placeholder="0.00" class="w-full bg-dark-bg border border-white/10 rounded-lg px-4 py-2 text-white font-mono focus:border-accent outline-none text-sm">
                </div>
                <div>
                   <label class="block text-[10px] uppercase tracking-widest text-white/50 mb-1">Salida ($)</label>
                   <input v-model.number="form.exitPrice" type="number" step="any" placeholder="0.00" class="w-full bg-dark-bg border border-white/10 rounded-lg px-4 py-2 text-white font-mono focus:border-accent outline-none text-sm">
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                   <label class="block text-[10px] uppercase tracking-widest text-white/50 mb-1">Risk / Size ($)</label>
                   <input v-model.number="form.sizeUsd" type="number" step="any" placeholder="100.00" class="w-full bg-dark-bg border border-white/10 rounded-lg px-4 py-2 text-white font-mono focus:border-accent outline-none text-sm">
                </div>
                <div>
                   <label class="block text-[10px] uppercase tracking-widest text-white/50 mb-1">Setup / Tag</label>
                   <input v-model="form.setup" type="text" placeholder="Ej: 2.05x" class="w-full bg-dark-bg border border-white/10 rounded-lg px-4 py-2 text-white focus:border-accent outline-none text-sm">
                   <div class="flex flex-wrap gap-1 mt-1.5">
                     <button
                       v-for="tag in setupTags"
                       :key="tag"
                       type="button"
                       @click="form.setup = tag"
                       class="px-1.5 py-0.5 rounded text-[9px] font-bold border transition-colors"
                       :class="form.setup === tag ? 'bg-accent/30 border-accent text-white' : 'bg-white/5 border-white/10 text-white/50 hover:text-white hover:border-white/25'"
                     >
                       {{ tag }}
                     </button>
                   </div>
                </div>
              </div>

              <!-- Fecha del trade -->
              <div>
                 <label class="block text-[10px] uppercase tracking-widest text-white/50 mb-1">Trade Date</label>
                 <input v-model="form.date" type="date" class="w-full bg-dark-bg border border-white/10 rounded-lg px-4 py-2 text-white font-mono focus:border-accent outline-none text-sm [color-scheme:dark]">
              </div>

              <button @click="saveTrade" class="w-full bg-accent text-white py-3 rounded-xl font-bold uppercase tracking-widest hover:bg-accent/80 transition-colors mt-2 text-sm shadow-[0_0_15px_rgba(var(--accent-rgb),0.3)]">
                 {{ editingId !== null ? 'GUARDAR CAMBIOS' : 'AGREGAR TRADE' }}
              </button>
           </div>
        </div>
      </div>
    </transition>
  </section>
</template>

<script setup>
import { ref, computed, onMounted, nextTick, watch } from 'vue'
import { useRoute } from 'vue-router'
import Chart from 'chart.js/auto'
import { fetchPhoenixWalletJournalSync } from '../core/phoenix/PhoenixPairEngine.js'
import { rustApi } from '../core/rust/targetsfiBridge.js'
import { useProtocolStore } from '../stores/protocol.js'

const protocolStore = useProtocolStore()
const route = useRoute()

const trades = ref([])
const showModal = ref(false)
const activeView = ref('resumen') // 'resumen' | 'calendario' | 'trades'

// Phoenix Trade Wallet On-Chain Scanner
const PHOENIX_ADDR_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
const phoenixWalletInput = ref('')
const scanningPhoenix = ref(false)
const phoenixScanStatus = ref('')
const phoenixScanError = ref(false)
const BASE_EQUITY_KEY = 'tfx_journal_base_equity_usd'
const syncedBaseEquity = ref(
  (() => {
    try {
      const saved = Number(localStorage.getItem(BASE_EQUITY_KEY))
      return Number.isFinite(saved) && saved > 0 ? saved : null
    } catch {
      return null
    }
  })(),
)

async function scanPhoenixWallet() {
  phoenixScanStatus.value = ''
  phoenixScanError.value = false
  const addr = phoenixWalletInput.value.trim()
  if (!PHOENIX_ADDR_RE.test(addr)) {
    phoenixScanError.value = true
    phoenixScanStatus.value = 'Invalid Solana address (32–44 Base58 characters).'
    return
  }

  scanningPhoenix.value = true
  try {
    // 1. Native Read-Only Phoenix Perps CLOB Sync (`@ellipsis-labs/rise`, auth: false)
    const phxSync = await fetchPhoenixWalletJournalSync(addr)
    let importedCount = 0

    // Derive starting equity for drawdown/equity charts from live Phoenix equity
    const impliedStartEquity = phxSync.equityUsd > 0
      ? Math.max(phxSync.equityUsd - phxSync.netPnlUsd, phxSync.equityUsd * 0.25, 100)
      : null
    syncedBaseEquity.value = impliedStartEquity
    try {
      if (impliedStartEquity) localStorage.setItem(BASE_EQUITY_KEY, String(impliedStartEquity))
      else localStorage.removeItem(BASE_EQUITY_KEY)
    } catch {}

    // Replace previous on-chain synced trades so switching wallets shows only the scanned wallet's real data
    const manualTrades = trades.value.filter((t) => t.source !== 'phoenix-clob')
    if (Array.isArray(phxSync.trades) && phxSync.trades.length > 0) {
      trades.value = [...phxSync.trades, ...manualTrades]
      importedCount = phxSync.trades.length
      const latestTs = Math.max(...phxSync.trades.map((t) => tradeDate(t) || 0))
      if (latestTs > 0) {
        const latestDate = new Date(latestTs)
        calendarMonth.value = latestDate.getMonth()
        calendarYear.value = latestDate.getFullYear()
      }
      await saveToStorage()
      nextTick(() => { renderRadar(); renderCharts() })
    } else if (trades.value.some((t) => t.source === 'phoenix-clob')) {
      trades.value = manualTrades
      await saveToStorage()
      nextTick(() => { renderRadar(); renderCharts() })
    }

    // 2. Compute exact journal metrics via Rust WASM (<1ms)
    const rustMetrics = await rustApi
      .computeJournalMetrics(
        trades.value.map((t) => ({
          id: String(t.id),
          pnl_usd: Number(t.pnl || 0),
          risk_usd: Math.max(0, Number(t.sizeUsd || 0) * 0.02),
          fees_usd: Number(t.feesUsd || 0),
        })),
        Math.max(1, phxSync.equityUsd || 100),
      )
      .catch(() => null)

    const pfTxt = rustMetrics ? ` · PF ${rustMetrics.profit_factor.toFixed(2)}` : ''
    const fmtUsd = (n) => `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    const fillsSuffix = phxSync.truncated ? `${phxSync.rawFillsCount}+ fills` : `${phxSync.rawFillsCount || 0} fills`
    if (phxSync.phoenixTradesCount > 0 || phxSync.rawFillsCount > 0 || phxSync.initialized) {
      phoenixScanStatus.value =
        `Phoenix Perps (${addr.slice(0, 4)}…${addr.slice(-4)}) · PDA ${phxSync.traderAccount.slice(0, 4)}…${phxSync.traderAccount.slice(-4)} · ` +
        `${importedCount} closed trades (${fillsSuffix}) · Equity ${fmtUsd(phxSync.equityUsd)} · ` +
        `Realized ${fmtUsd(phxSync.netPnlUsd)} · uPnL ${fmtUsd(phxSync.unrealizedPnlUsd || 0)} · Funding ${fmtUsd(phxSync.accumulatedFundingUsd || 0)}${pfTxt}`
      return
    }

    phoenixScanStatus.value =
      `Wallet ${addr.slice(0, 4)}…${addr.slice(-4)} verificada en Phoenix Perps (PDA ${phxSync.traderAccount.slice(0, 4)}…${phxSync.traderAccount.slice(-4)}) · ` +
      `No perpetual fills recorded yet on this subaccount.`
  } catch (err) {
    phoenixScanError.value = true
    phoenixScanStatus.value = `Error consultando Phoenix Perps API: ${err?.message || 'servicio temporalmente no disponible'}.`
  } finally {
    scanningPhoenix.value = false
  }
}
let radarChartInstance = null
let equityChartInstance = null
let dailyPnlChartInstance = null
let drawdownChartInstance = null
let cumulativeDailyChartInstance = null

/**
 * Convierte cualquier valor de timestamp a milisegundos.
 * Soporta: Unix ms, Unix s, strings ISO, Binance ("2026-01-01 10:30:00"),
 * MT4 ("2026.01.01 10:30:00"), números como string, Txhash (devuelve null).
 */
/**
 * parseTsMs — convierte CUALQUIER representación de fecha/tiempo a ms Unix.
 * Soporta:
 *   - JS Date object
 *   - Unix ms  (>= 1e12)
 *   - Unix s   (1e8 — 1e10, rango 1973-2286)
 *   - Excel serial (n < 100000 y n > 20000, rango 1954-2173)
 *   - ISO 8601: "2026-06-01T10:30:00Z", "2026-06-01 10:30:00"
 *   - MT4/MT5: "2026.06.01 10:30:00"
 *   - Slash: "2026/06/01", "06/01/2026", "01/06/2026"
 *   - Europeo: "01-06-2026", "01.06.2026"
 *   - Solo fecha: "2026-06-01"
 *   - String numérica de cualquier tipo anterior
 * Devuelve null si no puede parsear.
 */
function parseTsMs(val) {
  if (val == null) return null

  // JS Date object (desde cellDates:true en XLSX)
  if (val instanceof Date) {
    const t = val.getTime()
    return isNaN(t) ? null : t
  }

  if (typeof val === 'number') {
    if (isNaN(val) || !isFinite(val)) return null
    // Excel serial
    if (val > 20000 && val < 100000) {
      const EXCEL_EPOCH = new Date(1899, 11, 30).getTime()
      return EXCEL_EPOCH + val * 86400000
    }
    // Unix ms
    if (val >= 1e12) return val
    // Unix s
    if (val >= 1e8) return val * 1000
    return null
  }

  let str = String(val).trim()
  if (!str || str === '0' || str === 'null' || str === 'undefined') return null

  // String numérica pura
  if (/^\d+(\.\d+)?$/.test(str)) {
    return parseTsMs(Number(str))
  }

  // ISO-8601 direct parse before connector normalization
  if (/^\d{4}-\d{2}-\d{2}(T|\s|$)/.test(str)) {
    const iso = Date.parse(str)
    if (!isNaN(iso)) return iso
  }

  // Normalizar conectores de fecha como guiones largos o múltiples espacios
  str = str
    .replace(/\s+[-—–]\s+/g, ' ')
    .replace(/\s*(gmt|utc|est|pst|cet|ist)\s*[\+\-\d]*/i, '')
    .replace(/\s+/g, ' ')
    .trim()

  // Normalizar separador de puntos MT4/MT5/cTrader (ej: 2026.06.01 -> 2026-06-01)
  let norm = str
    .replace(/^(\d{4})\.(\d{2})\.(\d{2})/, '$1-$2-$3')
    .replace(/^(\d{2})\.(\d{2})\.(\d{4})/, '$3-$2-$1') // Soporte DD.MM.YYYY
    .replace(/^(\d{4})\/(\d{2})\/(\d{2})/, '$1-$2-$3')
    .replace(/^(\d{2})\/(\d{2})\/(\d{4})/, '$3-$2-$1') // Soporte DD/MM/YYYY o MM/DD/YYYY
    .replace(/^(\d{4}-\d{2}-\d{2}) /, '$1T')

  let t = Date.parse(norm)
  if (!isNaN(t)) return t

  // Europeo/Latino: DD-MM-YYYY con hora
  const euroMatch = str.match(/^(\d{1,2})[.\-\/](\d{1,2})[.\-\/](\d{4})(.*)/)
  if (euroMatch) {
    const d = euroMatch[1].padStart(2,'0'), m = euroMatch[2].padStart(2,'0'), y = euroMatch[3]
    const rest = euroMatch[4].trim().replace(' ', 'T')
    t = Date.parse(`${y}-${m}-${d}${rest ? 'T' + rest : ''}`)
    if (!isNaN(t)) return t
    // Invertir día y mes para el formato de EE.UU (MM-DD-YYYY)
    t = Date.parse(`${y}-${d}-${m}${rest ? 'T' + rest : ''}`)
    if (!isNaN(t)) return t
  }

  t = Date.parse(str)
  return isNaN(t) ? null : t
}

// ── Calendario ──────────────────────────────────────────────
const now = new Date()
const calendarMonth = ref(now.getMonth())   // 0-based
const calendarYear  = ref(now.getFullYear())

const MONTH_NAMES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']

const calendarTitle = computed(() => `${MONTH_NAMES[calendarMonth.value]} ${calendarYear.value}`)

function prevMonth() {
  if (calendarMonth.value === 0) { calendarMonth.value = 11; calendarYear.value-- }
  else calendarMonth.value--
}
function nextMonth() {
  if (calendarMonth.value === 11) { calendarMonth.value = 0; calendarYear.value++ }
  else calendarMonth.value++
}

/** Obtiene el timestamp en ms del trade para el calendario — soporta timestamp, date (ms o string) e id */
function tradeDate(t) {
  if (!t) return null
  if (typeof t.timestamp === 'number' && Number.isFinite(t.timestamp) && t.timestamp > 0) return t.timestamp
  if (typeof t.date === 'number' && Number.isFinite(t.date) && t.date > 0) return t.date
  if (t.date) {
    const parsed = parseTsMs(t.date)
    if (parsed !== null) return parsed
  }
  return parseTsMs(t.id) ?? null
}

/** Agrupa trades por fecha ISO YYYY-MM-DD */
const tradesByDate = computed(() => {
  const map = {}
  for (const t of trades.value) {
    const tsMs = tradeDate(t)
    if (tsMs === null) continue
    const d = new Date(tsMs)
    if (isNaN(d.getTime())) continue
    const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
    if (!map[key]) map[key] = { pnl: 0, wins: 0, losses: 0, count: 0 }
    map[key].pnl += Number(t.pnl || 0)
    map[key].count++
    if (t.pnl > 0.01) map[key].wins++
    else if (t.pnl < -0.01) map[key].losses++
  }
  return map
})

/** Genera semanas para el mes actual */
const calendarWeeks = computed(() => {
  const y = calendarYear.value
  const m = calendarMonth.value
  const firstDay = new Date(y, m, 1).getDay() // 0=Dom
  const daysInMonth = new Date(y, m + 1, 0).getDate()
  const daysInPrev  = new Date(y, m, 0).getDate()
  const todayStr = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`

  const cells = []
  // Días del mes anterior
  for (let i = firstDay - 1; i >= 0; i--) {
    const day = daysInPrev - i
    const dm = m === 0 ? 11 : m - 1
    const dy = m === 0 ? y - 1 : y
    const key = `${dy}-${String(dm+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`
    cells.push({ day, key, currentMonth: false, isToday: false, data: tradesByDate.value[key] || null })
  }
  // Días del mes actual
  for (let d = 1; d <= daysInMonth; d++) {
    const key = `${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`
    cells.push({ day: d, key, currentMonth: true, isToday: key === todayStr, data: tradesByDate.value[key] || null })
  }
  // Días del mes siguiente
  const remaining = (7 - (cells.length % 7)) % 7
  for (let d = 1; d <= remaining; d++) {
    const nm = m === 11 ? 0 : m + 1
    const ny = m === 11 ? y + 1 : y
    const key = `${ny}-${String(nm+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`
    cells.push({ day: d, key, currentMonth: false, isToday: false, data: tradesByDate.value[key] || null })
  }

  // Agrupar en semanas de 7
  const weeks = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
})

function calendarWeeklySummary(weekIndex) {
  const week = calendarWeeks.value[weekIndex] || []
  let pnl = 0, trades_ = 0
  for (const cell of week) {
    if (cell.data && cell.currentMonth) {
      pnl += cell.data.pnl
      trades_ += (cell.data.count || (cell.data.wins + cell.data.losses))
    }
  }
  return { pnl, trades: trades_ }
}

const calendarMonthTotal = computed(() => {
  const y = calendarYear.value
  const m = calendarMonth.value
  let total = 0
  for (const [key, v] of Object.entries(tradesByDate.value)) {
    const [ky, km] = key.split('-').map(Number)
    if (ky === y && km - 1 === m) total += v.pnl
  }
  return total
})

const calendarMonthStats = computed(() => {
  const y = calendarYear.value
  const m = calendarMonth.value
  let wins = 0, losses = 0, breakevens = 0
  for (const t of trades.value) {
    const tsMs = tradeDate(t)
    if (tsMs === null) continue
    const d = new Date(tsMs)
    if (isNaN(d.getTime())) continue
    if (d.getFullYear() === y && d.getMonth() === m) {
      if (t.pnl > 0.01) wins++
      else if (t.pnl < -0.01) losses++
      else breakevens++
    }
  }
  return { trades: wins + losses + breakevens, wins, losses, breakevens }
})

function formatK(val) {
  const abs = Math.abs(val)
  if (abs >= 1000) return (val >= 0 ? '+' : '-') + '$' + (abs / 1000).toFixed(1) + 'K'
  return (val >= 0 ? '+' : '') + '$' + val.toFixed(2)
}

const form = ref({
  asset: 'BTC',
  direction: 'LONG',
  entryPrice: null,
  exitPrice: null,
  sizeUsd: 100,
  setup: '',
  date: new Date().toISOString().split('T')[0]  // YYYY-MM-DD hoy por defecto
})

const journalDraft = ref(null)

const setupTags = [
  '2.05x', 'ladder', 'moonbag', 'rug-filtered',
  'breakout', 'scalp', 'swing', 'news', 'range',
]

const hideBackupBanner = ref(true)
const showBackupReminder = computed(() => false)

function onExportJournal() {
  exportJournalJSON()
}

function exportJournalJSON() {
  if (!trades.value.length) return
  const blob = new Blob([JSON.stringify(trades.value, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `targetsfi-journal-${new Date().toISOString().slice(0, 10)}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

function applyJournalDraft() {
  // 1. Primary: Verified Phoenix Trade CLOB execution draft (for TFX Score)
  try {
    const phxRaw = sessionStorage.getItem('phoenix_journal_draft')
    if (phxRaw) {
      const d = JSON.parse(phxRaw)
      if (d && d.asset) {
        journalDraft.value = d
        form.value.asset = d.asset
        form.value.entryPrice = d.entryPrice || null
        form.value.exitPrice = d.exitPrice || null
        form.value.sizeUsd = d.sizeUsd || 100
        form.value.direction = d.direction === 'SHORT' ? 'SHORT' : 'LONG'
        form.value.setup = d.setup || 'Phoenix CLOB'
        showModal.value = true
        sessionStorage.removeItem('phoenix_journal_draft')
        return
      }
    }
  } catch (e) { /* ignore */ }

  // 2. Fallback: Memes Hunter draft, then Heatmap
  try {
    const memeRaw = sessionStorage.getItem('memes_hunter_journal_draft')
    if (memeRaw) {
      const d = JSON.parse(memeRaw)
      if (d && d.tokenSymbol) {
        journalDraft.value = d
        form.value.asset = d.tokenSymbol
        form.value.entryPrice = d.entryPrice || null
        form.value.sizeUsd = d.investment || 100
        form.value.direction = 'LONG'
        form.value.setup = d.targetMultiple >= 2 ? '2.05x' : (d.strategyType === 'dca' ? 'ladder' : 'moonbag')
        form.value.exitPrice = null
        showModal.value = true
        sessionStorage.removeItem('memes_hunter_journal_draft')
        return
      }
    }
  } catch (e) { /* ignore */ }

  try {
    const heatRaw = sessionStorage.getItem('heatmap_journal_draft')
    if (heatRaw) {
      const d = JSON.parse(heatRaw)
      if (d && d.asset) {
        journalDraft.value = d
        form.value.asset = d.asset
        form.value.entryPrice = d.entryPrice || null
        form.value.sizeUsd = 100
        form.value.direction = 'LONG'
        form.value.setup = 'break'
        form.value.exitPrice = null
        showModal.value = true
        sessionStorage.removeItem('heatmap_journal_draft')
      }
    }
  } catch (e) { /* ignore */ }
}

onMounted(() => {
   trades.value = []
   applyJournalDraft()

   const queryWallet = String(route.query.wallet || '').trim()
   if (PHOENIX_ADDR_RE.test(queryWallet)) {
     phoenixWalletInput.value = queryWallet
     scanPhoenixWallet()
   }

   nextTick(() => { renderRadar(); renderCharts() })
})

async function saveToStorage() {
  // Stateless in-memory journal: no localStorage/IndexedDB persistence
}

function clearTrades() {
  if(confirm("Purge all journal data?")) {
    trades.value = []
    saveToStorage()
    renderRadar()
    renderCharts()
  }
}

function deleteTrade(id) {
  trades.value = trades.value.filter(t => t.id !== id)
  saveToStorage()
  renderRadar()
  renderCharts()
}

const sortedTrades = computed(() =>
  [...trades.value].sort((a, b) => (tradeDate(b) || Number(b.id) || 0) - (tradeDate(a) || Number(a.id) || 0)),
)

// Basic
const totalTrades = computed(() => trades.value.length)
const winningTrades = computed(() => trades.value.filter(t => t.pnl > 0).length)
const losingTrades = computed(() => trades.value.filter(t => t.pnl <= 0).length)
const winRate = computed(() => totalTrades.value ? (winningTrades.value / totalTrades.value) * 100 : 0)
const lossRate = computed(() => 100 - winRate.value)

const grossProfit = computed(() => trades.value.filter(t=>t.pnl>0).reduce((s,t) => s + t.pnl, 0))
const grossLoss = computed(() => Math.abs(trades.value.filter(t=>t.pnl<=0).reduce((s,t) => s + t.pnl, 0)))
const netPnl = computed(() => grossProfit.value - grossLoss.value)
const profitFactor = computed(() => grossLoss.value === 0 ? (grossProfit.value > 0 ? 99.9 : 0) : grossProfit.value / grossLoss.value)

// Advanced Quant
const avgWin = computed(() => winningTrades.value ? grossProfit.value / winningTrades.value : 0)
const avgLoss = computed(() => losingTrades.value ? grossLoss.value / losingTrades.value : 0)
const avgRR = computed(() => avgLoss.value === 0 ? (avgWin.value > 0 ? 5 : 0) : avgWin.value / avgLoss.value)

const evPerTrade = computed(() => ((winRate.value/100) * avgWin.value) - ((lossRate.value/100) * avgLoss.value))
const expectancyR = computed(() => ((winRate.value/100) * avgRR.value) - (lossRate.value/100))

const kellyPercent = computed(() => {
   if(avgRR.value === 0) return 0
   const w = winRate.value / 100
   const l = lossRate.value / 100
   const k = w - (l / avgRR.value)
   return Math.max(0, k * 100)
})

const sharpeRatio = computed(() => {
   if(totalTrades.value < 2) return 0
   const pnls = trades.value.map(t => t.pnl)
   const mean = pnls.reduce((a,b)=>a+b,0) / totalTrades.value
   const variance = pnls.reduce((a,b)=>a + Math.pow(b - mean, 2), 0) / (totalTrades.value - 1)
   const stdDev = Math.sqrt(variance)
   // Approximating annualized sharpe replacing time with trades frequency (standard scale 252 for daily)
   return stdDev === 0 ? 0 : (mean / stdDev) * Math.sqrt(252)
})

const maxDrawdown = computed(() => {
   const BASE_EQUITY = syncedBaseEquity.value && syncedBaseEquity.value > 0 ? syncedBaseEquity.value : 10000
   let peak = BASE_EQUITY
   let maxDD = 0
   
   const chronological = [...trades.value].sort((a,b) => {
     const tA = tradeDate(a) || Number(a.id) || 0
     const tB = tradeDate(b) || Number(b.id) || 0
     return tA - tB
   })
   
   let currentEquity = BASE_EQUITY
   for(const t of chronological) {
      currentEquity += t.pnl
      if (currentEquity > peak) {
         peak = currentEquity
      }
      if (peak > 0) {
         const ddPercent = Math.min(100, Math.max(0, ((peak - currentEquity) / peak) * 100))
         if (ddPercent > maxDD) maxDD = ddPercent
      }
   }
   return maxDD
})

const zScore = computed(() => {
   // Z-score measures streaks and randomness. 
   // Simply: Z = (N*Win% - N/2) / sqrt(N/4). If > 1.96, strategy is highly non-random positive drift.
   const n = totalTrades.value
   if(n === 0) return 0
   const p = winRate.value / 100
   return (n * p - (n/2)) / Math.sqrt(n * 0.25)
})

const quantScore = computed(() => {
   if (totalTrades.value === 0) return 0
   // Aggregate score 0-100 based on institutional factors
   let score = 0
   if(profitFactor.value > 1.5) score += 20
   if(profitFactor.value > 2.0) score += 10
   if(sharpeRatio.value > 1.5) score += 20
   if(expectancyR.value > 0.2) score += 20
   if(maxDrawdown.value < 5) score += 20
   if(winRate.value > 40 && avgRR.value > 1.5) score += 10
   return Math.min(100, score)
})

// ── Filtros y Búsqueda en la tabla de trades ──────────────
const searchQuery = ref('')
const tradeFilter = ref('ALL') // 'ALL' | 'WIN' | 'LOSS'
const editingId = ref(null)

const filteredTrades = computed(() => {
  let list = sortedTrades.value

  // Filtro de estado
  if (tradeFilter.value === 'WIN') list = list.filter(t => t.pnl > 0)
  else if (tradeFilter.value === 'LOSS') list = list.filter(t => t.pnl <= 0)

  // Buscador por activo o setup
  const q = searchQuery.value.trim().toLowerCase()
  if (q) {
    list = list.filter(t =>
      t.asset.toLowerCase().includes(q) ||
      (t.setup || '').toLowerCase().includes(q)
    )
  }

  return list
})

// ── Rendimiento por Setup ─────────────────────────────
const setupPerformance = computed(() => {
  const map = new Map()

  for (const t of trades.value) {
    const name = (t.setup && t.setup.trim()) ? t.setup.trim() : 'Uncategorized'
    if (!map.has(name)) {
      map.set(name, { name, trades: 0, wins: 0, losses: 0, pnl: 0 })
    }
    const item = map.get(name)
    item.trades++
    if (t.pnl > 0) item.wins++
    else item.losses++
    item.pnl += t.pnl
  }

  const result = Array.from(map.values()).map(item => ({
    ...item,
    winRate: item.trades > 0 ? (item.wins / item.trades) * 100 : 0
  }))

  return result.sort((a, b) => b.trades - a.trades)
})

function editTrade(trade) {
  editingId.value = trade.id
  form.value = {
    asset: trade.asset,
    direction: trade.direction,
    entryPrice: trade.entryPrice,
    exitPrice: trade.exitPrice,
    sizeUsd: trade.sizeUsd ?? ((trade.roi && trade.roi !== 0) ? Math.round(Math.abs(trade.pnl / (trade.roi / 100))) : 100),
    setup: trade.setup || '',
    date: tradeDate(trade) ? new Date(tradeDate(trade)).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]
  }
  showModal.value = true
}

function openNewTradeModal() {
  editingId.value = null
  form.value = {
    asset: 'BTC',
    direction: 'LONG',
    entryPrice: null,
    exitPrice: null,
    sizeUsd: 100,
    setup: '',
    date: new Date().toISOString().split('T')[0]
  }
  showModal.value = true
}

function saveTrade() {
  const f = form.value
  if(!f.asset || !(f.entryPrice > 0) || !(f.exitPrice > 0) || !(f.sizeUsd > 0)) return
  const isLong = f.direction === 'LONG'
  const priceDiff = isLong ? (f.exitPrice - f.entryPrice) : (f.entryPrice - f.exitPrice)
  const percentMove = priceDiff / f.entryPrice
  
  const pnl = f.sizeUsd * percentMove
  let dateMs = Date.now()
  if (f.date && /^\d{4}-\d{2}-\d{2}$/.test(f.date)) {
    const [y, m, d] = f.date.split('-').map(Number)
    dateMs = new Date(y, m - 1, d, 12, 0, 0).getTime()
  }

  if (editingId.value !== null) {
    // Editar trade existente
    const idx = trades.value.findIndex(t => t.id === editingId.value)
    if (idx !== -1) {
      trades.value[idx] = {
        ...trades.value[idx],
        date: dateMs,
        asset: f.asset.toUpperCase(),
        direction: f.direction,
        entryPrice: f.entryPrice,
        exitPrice: f.exitPrice,
        sizeUsd: Number(f.sizeUsd),
        pnl: parseFloat(pnl.toFixed(2)),
        roi: parseFloat((percentMove * 100).toFixed(2)),
        rr: parseFloat((pnl > 0 ? (pnl / (f.sizeUsd * 0.01)) : (pnl === 0 ? 0 : -1)).toFixed(2)),
        setup: f.setup || 'Algorithmic'
      }
    }
  } else {
    // Crear nuevo trade
    trades.value.unshift({
       id: Date.now(),
       date: dateMs,
       asset: f.asset.toUpperCase(),
       direction: f.direction,
       entryPrice: f.entryPrice,
       exitPrice: f.exitPrice,
       sizeUsd: Number(f.sizeUsd),
       pnl: parseFloat(pnl.toFixed(2)),
       roi: parseFloat((percentMove * 100).toFixed(2)),
       rr: parseFloat((pnl > 0 ? (pnl / (f.sizeUsd * 0.01)) : (pnl === 0 ? 0 : -1)).toFixed(2)),
       setup: f.setup || 'Algorithmic'
    })
  }
  
  saveToStorage()
  
  showModal.value = false
  editingId.value = null
  form.value.entryPrice = null
  form.value.exitPrice = null
  form.value.date = new Date().toISOString().split('T')[0]
  
  renderRadar()
  renderCharts()
}

function renderRadar() {
  const ctx = document.getElementById('quantRadarChart')
  if(!ctx) return
  
  if(radarChartInstance) radarChartInstance.destroy()
  
  // Normalize metrics 0 to 10 for the radar
  const normWinRate = Math.min(10, (winRate.value / 100) * 10)
  const normPF = Math.min(10, profitFactor.value * 2) 
  const normSharpe = Math.min(10, sharpeRatio.value / 3)
  const normKelly = Math.min(10, (kellyPercent.value / 100) * 10)
  const normDD = Math.max(0, 10 - maxDrawdown.value) // Inverted: less DD is better 10
  
  radarChartInstance = new Chart(ctx, {
    type: 'radar',
    data: {
      labels: ['Win Rate', 'Profit Factor', 'Sharpe Ratio', 'Kelly Crit.', 'Low Risk (DD)'],
      datasets: [{
        label: 'Trader Quant Profile',
        data: [normWinRate, normPF, normSharpe, normKelly, normDD],
        backgroundColor: 'rgba(0, 192, 255, 0.25)',
        borderColor: '#00C0FF',
        pointBackgroundColor: '#00C0FF',
        pointBorderColor: '#ffffff',
        pointHoverBackgroundColor: '#ffffff',
        pointHoverBorderColor: '#00C0FF',
        pointRadius: 4,
        pointBorderWidth: 2,
        borderWidth: 2.5,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        r: {
          angleLines: { color: 'rgba(255,255,255,0.12)' },
          grid: { color: 'rgba(255,255,255,0.08)' },
          pointLabels: {
            color: '#ffffff',
            font: { size: 11, family: 'sans-serif', weight: 'bold' }
          },
          ticks: { display: false, min: 0, max: 10 }
        }
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#0a0d14',
          borderColor: 'rgba(255,255,255,0.15)',
          borderWidth: 1,
          bodyFont: { family: 'monospace', size: 12, weight: 'bold' },
          callbacks: {
            label: (context) => ` ${context.label}: ${context.raw.toFixed(1)}/10`
          }
        }
      }
    }
  })
}

// ── Período de filtrado ──────────────────────────────────
const chartPeriod = ref('ALL')
const chartPeriods = [
  { value: 'DAY',   label: 'Day' },
  { value: 'WEEK',  label: 'Week' },
  { value: 'MONTH', label: 'Month' },
  { value: 'ALL',   label: 'ALL' },
]

// Paleta centralizada de la app
const C = {
  green:      '#00EB9D',
  greenGlow:  'rgba(0,235,157,0.18)',
  greenFill:  'rgba(0,235,157,0.08)',
  red:        '#EB3434',
  redGlow:    'rgba(235,52,52,0.18)',
  redFill:    'rgba(235,52,52,0.08)',
  cyan:       '#00C0FF',
  cyanFill:   'rgba(0,192,255,0.10)',
  blue:       '#2563eb',
  blueFill:   'rgba(37,99,235,0.10)',
  grid:       'rgba(255,255,255,0.04)',
  tick:       'rgba(255,255,255,0.25)',
  tooltipBg:  '#0d0d0d',
  tooltipBorder: 'rgba(255,255,255,0.08)',
}

/** Filtra trades según el período seleccionado */
function filterByPeriod(list) {
  if (chartPeriod.value === 'ALL') return list
  const now = Date.now()
  const ms = { DAY: 86400000, WEEK: 604800000, MONTH: 2592000000 }[chartPeriod.value] ?? Infinity
  return list.filter(t => {
    const ts = tradeDate(t) ?? 0
    return now - ts <= ms
  })
}

/** Agrupa lista de trades por clave de período (día o semana) */
function groupByPeriodKey(sorted) {
  const map = new Map()
  for (const t of sorted) {
    const ts = tradeDate(t)
    if (!ts) continue
    const d = new Date(ts)
    if (isNaN(d.getTime())) continue
    let key
    if (chartPeriod.value === 'WEEK') {
      // ISO week: lunes como inicio
      const dow = (d.getDay() + 6) % 7
      const mon = new Date(d); mon.setDate(d.getDate() - dow)
      key = `${mon.getDate()}/${mon.getMonth()+1}`
    } else {
      key = `${d.getDate()}/${d.getMonth()+1}`
    }
    if (!map.has(key)) map.set(key, 0)
    map.set(key, map.get(key) + t.pnl)
  }
  return map
}

/** Opciones base compartidas por todos los charts.
 *  @param {(n: number) => string} fmt   — formateador que recibe un número puro
 *  @param {object} extraY               — sobreescrituras para scales.y (NO ticks, usar fmtY)
 *  @param {(n: number) => string} fmtY  — formateador alternativo para ticks del eje Y
 */
function baseChartOptions(fmt, extraY = {}, fmtY = null) {
  const tickFmt = fmtY ?? fmt
  const tickCallback = (value) => {
    const n = typeof value === 'number' ? value : parseFloat(value)
    return isNaN(n) ? value : tickFmt(n)
  }
  const tooltipLabel = (ctx) => {
    const n = ctx?.parsed?.y ?? ctx?.raw
    return typeof n === 'number' ? ` ${fmt(n)}` : ''
  }
  const tooltipTitle = (items) => {
    return items[0]?.label ?? ''
  }

  return {
    responsive: true,
    maintainAspectRatio: false,
    layout: {
      padding: { top: 10, right: 15, bottom: 5, left: 10 }
    },
    interaction: { mode: 'index', intersect: false },
    animation: { duration: 600, easing: 'easeOutQuart' },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#0a0d14',
        borderColor: 'rgba(255,255,255,0.15)',
        borderWidth: 1,
        titleColor: 'rgba(255,255,255,0.6)',
        bodyColor: '#ffffff',
        padding: { x: 12, y: 10 },
        cornerRadius: 10,
        titleFont: { size: 10, family: 'sans-serif', weight: 'bold' },
        bodyFont: { size: 12, family: 'monospace', weight: 'bold' },
        callbacks: { label: tooltipLabel, title: tooltipTitle }
      }
    },
    scales: {
      x: {
        grid: { color: 'rgba(255,255,255,0.03)', drawBorder: false },
        border: { display: false },
        ticks: { color: 'rgba(255,255,255,0.6)', font: { size: 10, family: 'sans-serif', weight: '500' }, maxTicksLimit: 8, maxRotation: 0 }
      },
      y: {
        grid: { color: 'rgba(255,255,255,0.04)', drawBorder: false },
        border: { display: false },
        ticks: { color: 'rgba(255,255,255,0.65)', font: { size: 10, family: 'monospace', weight: '600' }, callback: tickCallback },
        ...extraY
      }
    }
  }
}

// ── Gráficos ───────────────────────────────────────────
function renderCharts() {
  nextTick(() => {
    _renderEquity()
    _renderDrawdown()
    _renderCumulativeDaily()
    _renderDailyPnl()
  })
}

function _renderEquity() {
  const ctx = document.getElementById('equityChart')
  if (!ctx) return
  if (equityChartInstance) equityChartInstance.destroy()

  const sorted = filterByPeriod([...trades.value])
    .sort((a, b) => (tradeDate(a) ?? 0) - (tradeDate(b) ?? 0))

  let cum = 0
  const labels = [], data = []
  sorted.forEach((t, i) => {
    cum = parseFloat((cum + t.pnl).toFixed(2))
    const ts = tradeDate(t)
    const d = ts ? new Date(ts) : null
    labels.push(d && !isNaN(d.getTime()) ? `${d.getDate()}/${d.getMonth()+1}` : `#${i+1}`)
    data.push(cum)
  })

  const last = data[data.length - 1] ?? 0
  const positive = last >= 0
  const col = positive ? C.green : C.red

  const zeroline = {
    id: 'zeroline',
    beforeDraw(chart) {
      const { ctx: c, scales: { y } } = chart
      const z = y.getPixelForValue(0)
      c.save()
      c.beginPath()
      c.moveTo(chart.chartArea.left, z)
      c.lineTo(chart.chartArea.right, z)
      c.strokeStyle = 'rgba(255,255,255,0.12)'
      c.lineWidth = 1
      c.setLineDash([4, 4])
      c.stroke()
      c.restore()
    }
  }

  equityChartInstance = new Chart(ctx, {
    type: 'line',
    plugins: [zeroline],
    data: {
      labels: labels.length ? labels : ['—'],
      datasets: [{
        data: data.length ? data : [0],
        borderColor: col,
        backgroundColor: (ctx2) => {
          const chart = ctx2.chart
          const { ctx: c, chartArea } = chart
          if (!chartArea) return positive ? 'rgba(0,235,157,0.1)' : 'rgba(235,52,52,0.1)'
          const g = c.createLinearGradient(0, chartArea.top, 0, chartArea.bottom)
          g.addColorStop(0, positive ? 'rgba(0,235,157,0.35)' : 'rgba(235,52,52,0.35)')
          g.addColorStop(0.5, positive ? 'rgba(0,235,157,0.10)' : 'rgba(235,52,52,0.10)')
          g.addColorStop(1, 'rgba(0,0,0,0)')
          return g
        },
        fill: true,
        tension: 0.35,
        pointRadius: data.length > 60 ? 0 : 4,
        pointHoverRadius: 7,
        pointBackgroundColor: col,
        pointBorderColor: '#060606',
        pointBorderWidth: 2,
        borderWidth: 2.5,
      }]
    },
    options: {
      ...baseChartOptions(
        v => `$${v >= 0 ? '+' : ''}${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        { min: Math.min(0, ...data) * 1.08, max: Math.max(0, ...data) * 1.08 || 1 }
      )
    }
  })
}

function _renderDrawdown() {
  const ctx = document.getElementById('drawdownChart')
  if (!ctx) return
  if (drawdownChartInstance) drawdownChartInstance.destroy()

  const sorted = filterByPeriod([...trades.value])
    .sort((a, b) => (tradeDate(a) ?? 0) - (tradeDate(b) ?? 0))

  const BASE = syncedBaseEquity.value && syncedBaseEquity.value > 0 ? syncedBaseEquity.value : 10000
  let peak = BASE, balance = BASE
  const labels = [], data = []

  sorted.forEach((t, i) => {
    balance = parseFloat((balance + t.pnl).toFixed(2))
    if (balance > peak) peak = balance
    const dd = peak > 0 ? -((peak - balance) / peak) * 100 : 0
    const ts = tradeDate(t)
    const d = ts ? new Date(ts) : null
    labels.push(d && !isNaN(d.getTime()) ? `${d.getDate()}/${d.getMonth()+1}` : `#${i+1}`)
    data.push(parseFloat(dd.toFixed(2)))
  })

  const minDD = data.length ? Math.min(...data) : -1

  drawdownChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels.length ? labels : ['—'],
      datasets: [{
        data: data.length ? data : [0],
        borderColor: C.red,
        backgroundColor: (ctx2) => {
          const g = ctx2.chart.ctx.createLinearGradient(0, 0, 0, ctx2.chart.height)
          g.addColorStop(0, 'rgba(235,52,52,0.04)')
          g.addColorStop(0.5, 'rgba(235,52,52,0.18)')
          g.addColorStop(1, 'rgba(235,52,52,0.35)')
          return g
        },
        fill: true, tension: 0.35,
        pointRadius: data.length > 60 ? 0 : 2,
        pointHoverRadius: 5,
        pointBackgroundColor: C.red,
        pointBorderColor: '#0a0a0a',
        pointBorderWidth: 2,
        borderWidth: 2,
      }]
    },
    options: {
      ...baseChartOptions(
        v => `${v.toFixed(2)}%`,
        {
          max: 0,
          min: Math.min(minDD * 1.15, -0.5),
          reverse: false
        },
        v => `${v.toFixed(1)}%`
      )
    }
  })
}
function _renderCumulativeDaily() {
  const ctx = document.getElementById('cumulativeDailyChart')
  if (!ctx) return
  if (cumulativeDailyChartInstance) cumulativeDailyChartInstance.destroy()

  const sorted = filterByPeriod([...trades.value])
    .sort((a, b) => (tradeDate(a) ?? 0) - (tradeDate(b) ?? 0))

  const dayMap = new Map()
  for (const t of sorted) {
    const ts = tradeDate(t)
    if (!ts) continue
    const d = new Date(ts)
    if (isNaN(d.getTime())) continue
    const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
    dayMap.set(dayStart, (dayMap.get(dayStart) || 0) + t.pnl)
  }

  const sortedDays = Array.from(dayMap.keys()).sort((a, b) => a - b)
  const labels = [], data = []
  let cum = 0
  for (const dayTs of sortedDays) {
    cum = parseFloat((cum + dayMap.get(dayTs)).toFixed(2))
    const d = new Date(dayTs)
    labels.push(`${d.getDate()}/${d.getMonth()+1}`)
    data.push(cum)
  }

  const last = data[data.length - 1] ?? 0
  const positive = last >= 0
  const col = positive ? C.cyan : C.red

  const zeroline = {
    id: 'zeroline-cum',
    beforeDraw(chart) {
      const { ctx: c, scales: { y } } = chart
      if (!y) return
      const z = y.getPixelForValue(0)
      c.save()
      c.beginPath()
      c.moveTo(chart.chartArea.left, z)
      c.lineTo(chart.chartArea.right, z)
      c.strokeStyle = 'rgba(255,255,255,0.10)'
      c.lineWidth = 1
      c.setLineDash([4, 4])
      c.stroke()
      c.restore()
    }
  }

  cumulativeDailyChartInstance = new Chart(ctx, {
    type: 'line',
    plugins: [zeroline],
    data: {
      labels: labels.length ? labels : ['—'],
      datasets: [{
        data: data.length ? data : [0],
        borderColor: col,
        backgroundColor: (ctx2) => {
          const g = ctx2.chart.ctx.createLinearGradient(0, 0, 0, ctx2.chart.height)
          g.addColorStop(0, positive ? 'rgba(0,192,255,0.28)' : 'rgba(235,52,52,0.28)')
          g.addColorStop(0.7, positive ? 'rgba(0,192,255,0.05)' : 'rgba(235,52,52,0.05)')
          g.addColorStop(1, 'rgba(0,0,0,0)')
          return g
        },
        fill: true, tension: 0.42,
        pointRadius: data.length > 60 ? 0 : 3,
        pointHoverRadius: 6,
        pointBackgroundColor: col,
        pointBorderColor: '#0a0a0a',
        pointBorderWidth: 2,
        borderWidth: 2.5,
      }]
    },
    options: {
      ...baseChartOptions(
        v => `$${v >= 0 ? '+' : ''}${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        { min: Math.min(0, ...data) * 1.08, max: Math.max(0, ...data) * 1.08 || 1 }
      )
    }
  })
}


function _renderDailyPnl() {
  const ctx = document.getElementById('dailyPnlChart')
  if (!ctx) return
  if (dailyPnlChartInstance) dailyPnlChartInstance.destroy()

  const sorted = filterByPeriod([...trades.value])
    .sort((a, b) => (tradeDate(a) ?? 0) - (tradeDate(b) ?? 0))
  const map = groupByPeriodKey(sorted)

  const labels = [], data = [], bgColors = [], borderColors = []
  for (const [key, pnl] of map.entries()) {
    const v = parseFloat(pnl.toFixed(2))
    labels.push(key)
    data.push(v)
    bgColors.push(v >= 0 ? 'rgba(0,235,157,0.65)' : 'rgba(235,52,52,0.65)')
    borderColors.push(v >= 0 ? C.green : C.red)
  }

  const zeroline = {
    id: 'zeroline-bar',
    afterDraw(chart) {
      const { ctx: c, scales: { y }, chartArea } = chart
      if (!y) return
      const z = y.getPixelForValue(0)
      c.save()
      c.beginPath()
      c.moveTo(chartArea.left, z)
      c.lineTo(chartArea.right, z)
      c.strokeStyle = 'rgba(255,255,255,0.20)'
      c.lineWidth = 1.5
      c.stroke()
      c.restore()
    }
  }

  dailyPnlChartInstance = new Chart(ctx, {
    type: 'bar',
    plugins: [zeroline],
    data: {
      labels: labels.length ? labels : ['—'],
      datasets: [{
        data: data.length ? data : [0],
        backgroundColor: bgColors.length ? bgColors : ['rgba(107,114,128,0.4)'],
        borderColor: borderColors.length ? borderColors : ['#6b7280'],
        borderWidth: 1.5,
        borderRadius: 6,
        borderSkipped: false,
        hoverBackgroundColor: bgColors.map(c => c.replace('0.65', '0.95')),
      }]
    },
    options: {
      ...baseChartOptions(
        v => `$${v >= 0 ? '+' : ''}${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        {
          min: Math.min(0, ...(data.length ? data : [0])) * 1.1,
          max: Math.max(0, ...(data.length ? data : [0])) * 1.1 || 1,
        }
      )
    }
  })
}

async function exportToPDF() {
  let pdfFn = null
  try {
    const mod = await import('html2pdf.js')
    pdfFn = typeof mod === 'function' ? mod : (typeof mod?.default === 'function' ? mod.default : null)
  } catch {
    pdfFn = null
  }
  if (typeof pdfFn !== 'function') {
    alert('PDF export library is still loading or failed to initialize. Please try again.')
    return
  }
  const element = document.getElementById('journal-export-area')
  if (!element) return
  
  // Activar estado de exportación para mostrar branding y ajustar estilos
  element.classList.add('is-exporting')
  
  const opt = {
    margin:       [10, 10],
    filename:     `TargetsFi_Journal_${new Date().toISOString().split('T')[0]}.pdf`,
    image:        { type: 'jpeg', quality: 0.98 },
    html2canvas:  { 
        scale: 3, // Mayor calidad
        useCORS: true, 
        backgroundColor: '#121212', // Fondo solicitado por el usuario
        letterRendering: true,
        windowWidth: 1200
    },
    jsPDF:        { unit: 'mm', format: 'a4', orientation: 'landscape' }
  };
  
  pdfFn().set(opt).from(element).save().then(() => {
    // Revertir estado después de generar
    element.classList.remove('is-exporting')
  }).catch((err) => {
    console.error('Error generando PDF:', err)
    element.classList.remove('is-exporting')
  });
}


function normalizeTrade(raw) {
  // Ignorar transacciones de balance o cancelaciones
  const rawType = String(raw.Type || raw.Status || '').toUpperCase();
  if (rawType.includes('BALANCE') || rawType === 'CANCELLED' || (raw.ErrCode && raw.ErrCode !== '')) return null;

  // Soporte Multi-Plataforma (Etherscan, Binance, MT4/5, cT, NT8, TV, HL)
  const asset = raw.asset || raw.coin || raw.Symbol || raw.symbol || raw.Símbolo || raw.Instrument || raw.Product || raw.Contract || raw.Item || (raw.Txhash ? 'EVM/DEX' : 'UNK');
  
  // Dirección
  const rawDir = String(raw.direction || raw.dir || raw.Type || raw.Side || raw.side || raw.Dirección || raw['Market position'] || raw.Action || '').toUpperCase();
  let dir = 'LONG';
  if (rawDir.includes('SHORT') || rawDir.includes('SELL') || rawDir.includes('VENDER') || rawDir === 'S' || raw.Type === 1 || (parseFloat(raw['Value_OUT(ETH)'] || 0) > 0)) {
    dir = 'SHORT';
  }

  // Precios
  const keys = Object.keys(raw);
  const priceKeys = keys.filter(k => k.toLowerCase().startsWith('precio de') || k.toLowerCase() === 'px' || k.toLowerCase().includes('price') || k.includes('@ $'));
  
  const entryPrice = parseFloat(raw.entryPrice || raw.OpenPrice || raw['Open Price'] || raw.Price || raw.price || raw['Opening Price'] || raw['CurrentValue @ $ / ETH'] || raw.px || raw[priceKeys[0]] || 0);
  const exitPrice = parseFloat(raw.exitPrice || raw.ClosePrice || raw['Close Price'] || raw['Closing Price'] || raw[priceKeys[1]] || raw[priceKeys[0]] || 0);

  // Beneficio (PnL) - Búsqueda Insensible a Mayúsculas
  const rawProfit = parseFloat(raw.Profit || raw['Realized Profit'] || raw.closedPnl || raw.NetProfit || raw.Amount || raw['Value_IN(ETH)'] || raw['Value_OUT(ETH)'] || 0);
  
  // Extraer valor numérico de Fee
  let extractedFee = 0;
  if (raw.Fee || raw.fee || raw['TxnFee(USD)']) {
    const feeStr = String(raw.Fee || raw.fee || raw['TxnFee(USD)']);
    const match = feeStr.match(/[-+]?[0-9]*\.?[0-9]+/);
    if (match) extractedFee = parseFloat(match[0]);
  }

  const commission = parseFloat(raw.Commission || raw.commission || 0) + extractedFee;
  const swap = parseFloat(raw.Swap || 0);
  const fees = parseFloat(raw.Fees || 0);
  
  // Buscar cualquier llave que contenga pnl, profit, beneficio o neto (case insensitive)
  const pnlKey = keys.find(k => {
    const lowK = k.toLowerCase();
    return lowK.includes('pnl') || lowK.includes('profit') || lowK.includes('beneficio') || lowK.includes('neto') || lowK.includes('amount');
  });

  let pnl = 0;
  if (raw.Profit !== undefined || raw['Realized Profit'] !== undefined || raw.closedPnl !== undefined || raw['Value_IN(ETH)'] !== undefined) {
    pnl = rawProfit + commission + swap + fees;
  } else if (pnlKey) {
    pnl = parseFloat(raw[pnlKey] || 0);
  } else {
    pnl = parseFloat(raw.pnl || 0);
  }

  // Volumen / Tamaño
  const sizeUsd = parseFloat(raw.sizeUsd || raw.Amount || raw.Volume || raw.Volumen || raw.ntl || raw.sz || raw.Quantity || raw.Cantidad || raw.Qty || 100);
  
  const setup = raw.setup || raw.Strategy || raw.StrategyName || raw.Comment || raw.Tag || (raw.Txhash ? 'On-Chain' : 'Imported');

  // ── Fecha real de la operación ────────────────────────────────────────
  // Estrategia: buscar el primer campo que sea una fecha válida.
  // 1º Campos explícitos de cierre/entrada por plataforma
  // 2º Búsqueda dinámica case-insensitive en todas las columnas
  const DATE_KEYS_EXACT = [
    'UnixTimestamp', 'Date(UTC)', 'Update Time', 'Close time', 'Close Time',
    'Exit time', 'Exit Time', 'Entry time', 'Entry Time',
    'CloseTime', 'OpenTime', 'Time', 'time', 'Timestamp', 'timestamp',
    'DateTime', 'date_time', 'created_at', 'updated_at', 'closed_at',
    'close_date', 'open_date', 'Order Time', 'Fill Time', 'Execution Time',
    'Trade Time', 'PositionDate', 'date', 'Date',
  ]

  let dateRaw = null
  // Intentar campos exactos primero
  for (const k of DATE_KEYS_EXACT) {
    const v = raw[k]
    if (v !== undefined && v !== '' && v !== null) {
      const ms = parseTsMs(v)
      if (ms !== null) {
        dateRaw = ms
        break
      }
    }
  }

  // Si no encontró por nombre exacto, buscar dinámicamente cualquier columna
  // cuyo nombre contenga palabras clave de fecha
  if (dateRaw === null) {
    const dateKeywords = ['date', 'time', 'fecha', 'hora', 'timestamp', 'dt', 'when', 'at']
    const dateKey = keys.find(k => {
      const lk = k.toLowerCase()
      return dateKeywords.some(kw => lk.includes(kw))
        && !lk.includes('price') && !lk.includes('rate') && !lk.includes('update')
    })
    if (dateKey) {
      const ms = parseTsMs(raw[dateKey])
      if (ms !== null) dateRaw = ms
    }
  }

  // Fallback estructural: escanear todas las celdas buscando la primera fecha válida
  if (dateRaw === null) {
    for (const k of keys) {
      const v = raw[k]
      if (v !== undefined && v !== '' && v !== null && typeof v !== 'boolean') {
        const ms = parseTsMs(v)
        // Evitar números pequeños de precio/ID confundiéndolos con fechas (año > 2000)
        if (ms !== null && ms > 946684800000) { 
          dateRaw = ms
          break
        }
      }
    }
  }

  const date = dateRaw ?? Date.now()

  // ID único del registro (puede ser Txhash, ticket numérico, etc.)
  const idRaw = raw.Txhash || raw['Trade#'] || raw['Order ID'] || raw.Ticket || raw.id || Date.now()
  const id = typeof idRaw === 'number' ? idRaw : (String(idRaw).match(/^\d+$/) ? Number(idRaw) : date + Math.random())

  // Calcular ROI estimado si falta
  const roi = raw.roi || (entryPrice > 0 ? (pnl / (sizeUsd || 1)) * 100 : 0);

  return {
    id,
    date,   // <-- fecha real de la operación en ms
    asset: String(asset).toUpperCase(),
    direction: dir,
    entryPrice,
    exitPrice,
    pnl: parseFloat(pnl.toFixed(2)),
    roi: parseFloat(roi.toFixed(2)),
    rr: parseFloat(raw.rr || (pnl > 0 ? (pnl / (Math.abs(pnl) * 0.5 || 1)) : -1).toFixed(2)),
    setup
  };
}

function stripProtoKeys(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return row;
  const clean = Object.create(null);
  for (const [k, v] of Object.entries(row)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    clean[k] = v;
  }
  return clean;
}

function importData(event) {
  const file = event.target.files[0];
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) {
    alert('File too large (max 5 MB).');
    return;
  }
  const name = file.name.toLowerCase();
  const reader = new FileReader();

  reader.onload = async (e) => {
    try {
      let rawData = [];

      if (name.endsWith('.json')) {
        const imported = JSON.parse(e.target.result);
        if (Array.isArray(imported)) {
          rawData = imported;
        } else if (imported.trades && Array.isArray(imported.trades)) {
          rawData = imported.trades;
        } else if (imported.positions && Array.isArray(imported.positions)) {
          rawData = imported.positions;
        }
      } 
      else if (name.endsWith('.html') || name.endsWith('.htm')) {
        const XLSX = await import('xlsx');
        // Parser especializado para reportes HTML de MT4, MT5 y cTrader
        const htmlText = new TextDecoder().decode(e.target.result);
        const parser = new DOMParser();
        const doc = parser.parseFromString(htmlText, 'text/html');
        const tables = Array.from(doc.querySelectorAll('table'));
        
        // Buscar la tabla que contenga registros de operaciones (Closed Transactions / History)
        let targetTable = null;
        for (const tbl of tables) {
          const text = tbl.textContent || '';
          if (text.includes('Profit') || text.includes('Closed Transactions') || text.includes('Order') || text.includes('Ticket') || text.includes('Gross')) {
            targetTable = tbl;
            break;
          }
        }

        if (targetTable) {
          const wb = XLSX.utils.table_to_book(targetTable, { sheet: "HTML_Report" });
          const sheetName = wb.SheetNames[0];
          rawData = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: "" });
        } else {
          // Fallback con lectura estándar SheetJS
          const data = new Uint8Array(e.target.result);
          const workbook = XLSX.read(data, { type: 'array', cellDates: true, cellNF: false });
          const sheetName = workbook.SheetNames[0];
          rawData = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: "" });
        }
      }
      else {
        // Excel (.xlsx, .xls) o CSV
        const XLSX = await import('xlsx');
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array', cellDates: true, cellNF: false });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        rawData = XLSX.utils.sheet_to_json(worksheet, { defval: "" });
      }

      if (!rawData || rawData.length === 0) throw new Error('Empty file or no readable data');

      const safeRows = rawData.slice(0, 10000).map(stripProtoKeys);
      const normalized = safeRows.map(normalizeTrade);
      const valid = normalized.filter(t => t && t.asset !== 'UNK' && Number.isFinite(t.pnl) && Number.isFinite(t.entryPrice) && (t.entryPrice > 0 || t.pnl !== 0));

      if (valid.length === 0) {
        throw new Error('No valid trades detected. Ensure columns use standard names (Symbol, Profit, etc.).');
      }

      if (confirm(`Import ${valid.length} detected trades?`)) {
        trades.value = valid;
        saveToStorage();
        renderRadar();
        renderCharts();
        // Navigate to the month with most imported trades
        const tsList = valid.map(tradeDate).filter(n => Number.isFinite(n) && n > 0)
        if (tsList.length > 0) {
          const latestTs = Math.max(...tsList)
          const latestDate = new Date(latestTs)
          calendarMonth.value = latestDate.getMonth()
          calendarYear.value = latestDate.getFullYear()
        }
        alert('Journal updated successfully.');
      }
    } catch (err) {
      alert('Error: ' + err.message);
      console.error(err);
    }
    event.target.value = ''; 
  };

  if (name.endsWith('.json')) {
    reader.readAsText(file);
  } else {
    reader.readAsArrayBuffer(file);
  }
}

// Re-render charts and radar when switching to the Resumen tab (v-if remounts canvases)
watch(activeView, async (val) => {
  if (val === 'resumen') {
    await nextTick()
    renderRadar()
    renderCharts()
  }
})

</script>

<style scoped>
.custom-scrollbar::-webkit-scrollbar { width: 4px; height: 4px; }
.custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
.custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.15); border-radius: 4px; }

/* Celdas de calendario */
.cal-cell-profit {
  background: radial-gradient(ellipse at center, rgba(0,235,157,0.06) 0%, rgba(0,0,0,0) 100%);
  border-top: 2px solid #00EB9D;
  box-shadow: inset 0 4px 12px rgba(0,235,157,0.03);
}
.cal-cell-loss {
  background: radial-gradient(ellipse at center, rgba(235,52,52,0.06) 0%, rgba(0,0,0,0) 100%);
  border-top: 2px solid #EB3434;
  box-shadow: inset 0 4px 12px rgba(235,52,52,0.03);
}
.cal-cell-profit, .cal-cell-loss {
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}
.cal-cell-profit:hover {
  background: radial-gradient(ellipse at center, rgba(0,235,157,0.12) 0%, rgba(0,0,0,0) 100%);
}
.cal-cell-loss:hover {
  background: radial-gradient(ellipse at center, rgba(235,52,52,0.12) 0%, rgba(0,0,0,0) 100%);
}

/* Estilos específicos para la exportación PDF */
.export-header { display: none; }

.is-exporting {
  background-color: #121212 !important;
  padding: 30px !important;
}

.is-exporting .export-header {
  display: flex !important;
}

.is-exporting .bg-dark-card {
  background: rgba(255, 255, 255, 0.03) !important;
  border: 1px solid rgba(255, 255, 255, 0.08) !important;
  box-shadow: none !important;
}

.is-exporting .text-white\/50 { color: rgba(255, 255, 255, 0.4) !important; }
.is-exporting .text-white\/40 { color: rgba(255, 255, 255, 0.3) !important; }

/* Ajuste de radar para PDF */
.is-exporting #quantRadarChart {
  filter: saturate(1.2) contrast(1.1);
}
</style>
