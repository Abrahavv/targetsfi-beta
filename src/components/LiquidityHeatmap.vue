<template>
  <section id="liquidity-heatmap" class="min-h-screen w-full bg-[#090B0F] text-white pb-24 md:pb-12" ref="rootRef">
    <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 space-y-4">

      <!-- Top Market & Telemetry Header Bar (Aevo Style) -->
      <header class="rounded-2xl bg-[#10131A] border border-white/[0.08] px-4 py-3 flex flex-wrap items-center justify-between gap-4">
        <div class="flex items-center gap-3">
          <CoinIcon :symbol="sym" size-class="w-9 h-9" />
          <div>
            <div class="flex items-center gap-2">
              <span class="text-sm font-bold text-white">{{ sym }}-PERP</span>
              <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/[0.06] text-[10px] font-mono text-zinc-300">
                <span class="w-1.5 h-1.5 rounded-full" :class="wsOn ? 'bg-emerald-400' : 'bg-zinc-500'"></span>
                {{ statusLabel }}
              </span>
            </div>
            <div class="text-[11px] text-zinc-400">Live L2 Walls (CLOB) · Liquidity Profile</div>
          </div>
        </div>

        <!-- Live Telemetry Strip -->
        <div class="flex flex-wrap items-center gap-5 text-xs font-mono tabular-nums">
          <div>
            <span class="text-[10px] text-zinc-500 font-sans block">Price</span>
            <span class="font-bold text-white">{{ fmtPrice(price) }}</span>
          </div>
          <div>
            <span class="text-[10px] text-zinc-500 font-sans block">24h</span>
            <span :class="chg24 >= 0 ? 'text-emerald-400' : 'text-rose-400'">
              {{ (chg24 >= 0 ? '+' : '') + chg24.toFixed(2) }}%
            </span>
          </div>
          <div>
            <span class="text-[10px] text-zinc-500 font-sans block">Bid Wall</span>
            <span class="text-emerald-400">{{ fmtPrice(nearestBidWall) }}</span>
          </div>
          <div>
            <span class="text-[10px] text-zinc-500 font-sans block">Ask Wall</span>
            <span class="text-rose-400">{{ fmtPrice(nearestAskWall) }}</span>
          </div>
          <div>
            <span class="text-[10px] text-zinc-500 font-sans block">Hot Zone</span>
            <span class="text-amber-300">{{ hotZone }}</span>
          </div>
          <div>
            <span class="text-[10px] text-zinc-500 font-sans block">Depth</span>
            <span class="text-zinc-200">{{ fmtCompact(depth) }}</span>
          </div>
        </div>

        <!-- Controls: Asset + TF + Bridges -->
        <div class="flex flex-wrap items-center gap-2">
          <div class="flex items-center gap-1 bg-[#090B0F] p-1 rounded-xl border border-white/[0.08]">
            <button
              v-for="s in SYMBOLS"
              :key="s"
              @click="sym = s"
              class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors"
              :class="sym === s ? 'bg-[#1A1F2B] text-white border border-sky-400/50' : 'text-zinc-400 hover:text-white border border-transparent'"
            >
              <CoinIcon :symbol="s" size-class="w-4 h-4" />
              {{ s }}
            </button>
          </div>

          <div class="flex items-center gap-1 bg-[#090B0F] p-1 rounded-xl border border-white/[0.08]">
            <button
              v-for="t in TFS"
              :key="t"
              @click="tf = t"
              class="px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-bold transition-colors"
              :class="tf === t ? 'bg-[#1A1F2B] text-white' : 'text-zinc-400 hover:text-white'"
            >
              {{ t }}
            </button>
          </div>

          <button
            v-if="price > 0"
            @click="sendToTargetsPerp"
            class="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold transition-colors whitespace-nowrap"
          >
            Trade {{ sym.replace(/(-PERP|USDT|USDC)$/i, '') }} on Targets Perp →
          </button>
          <button
            @click="sendToMarketDelta"
            class="px-3 py-1.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/40 text-indigo-200 text-[11px] font-semibold transition-colors whitespace-nowrap"
          >
            Market Delta →
          </button>
          <button
            v-if="price > 0"
            @click="sendPriceToRiskCalc"
            class="px-3 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-200 text-[11px] font-semibold transition-colors whitespace-nowrap"
          >
            Risk Calc ↗
          </button>
          <button
            v-if="price > 0"
            @click="sendPriceToJournal"
            class="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.10] text-zinc-200 text-[11px] font-semibold transition-colors whitespace-nowrap"
          >
            Journal ↗
          </button>
        </div>
      </header>

      <!-- Heatmap Card -->
      <div class="rounded-2xl bg-[#10131A] border border-white/[0.08] p-4 flex flex-col min-h-[480px] lg:min-h-[620px]">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div class="flex flex-wrap items-center gap-2 text-[11px] font-mono">
            <span class="px-2 py-0.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-300">
              ▲ Bid {{ fmtPrice(nearestBidWall) }} <span class="text-emerald-400/70">{{ wallDistLabel(nearestBidWall) }}</span>
            </span>
            <span class="px-2 py-0.5 rounded-lg bg-rose-500/10 border border-rose-500/25 text-rose-300">
              ▼ Ask {{ fmtPrice(nearestAskWall) }} <span class="text-rose-400/70">{{ wallDistLabel(nearestAskWall) }}</span>
            </span>
          </div>
          <span class="text-[11px] font-mono text-zinc-500 tabular-nums">
            Top Wall: {{ fmtPrice(topWall) }} · {{ latency }}ms
          </span>
        </div>

        <!-- Body Container with Legend -->
        <div class="flex flex-1 gap-3 sm:gap-4 overflow-hidden">
          <!-- Legend (Vertical on desktop) -->
          <div class="hidden md:flex flex-col justify-end pb-8 gap-3 shrink-0">
            <div v-for="l in [{v:'40x',c:'#ffec3c'},{v:'25x',c:'#ff8c00'},{v:'15x',c:'#ff0000'},{v:'10x',c:'#2ee89c'},{v:'5x',c:'#007aff'}]" :key="l.v" class="flex items-center gap-2">
              <div class="w-2.5 h-2.5 rounded-[2px]" :style="{backgroundColor: l.c, boxShadow: `0 0 8px ${l.c}`}"></div>
              <span class="text-[9px] font-bold text-zinc-500 uppercase tracking-widest">{{ l.v }}</span>
            </div>
          </div>

          <!-- Canvas Area -->
          <div class="relative flex-1 min-h-[380px] bg-[#0B0D12] cursor-crosshair overflow-hidden rounded-xl border border-white/[0.06] liq-body" @mousemove="onMove" @mouseleave="onLeave" @wheel.prevent="onWheel">
            <!-- Mobile Legend Overlay -->
            <div class="md:hidden absolute left-2 bottom-2 flex flex-row flex-wrap gap-x-3 gap-y-1 z-20 bg-black/60 backdrop-blur-md p-2 rounded-lg border border-white/10 max-w-[140px]">
              <div v-for="l in [{v:'40x',c:'#ffec3c'},{v:'25x',c:'#ff8c00'},{v:'15x',c:'#ff0000'},{v:'10x',c:'#2ee89c'},{v:'5x',c:'#007aff'}]" :key="l.v" class="flex items-center gap-1.5">
                <div class="w-2 h-2 rounded-full" :style="{backgroundColor: l.c, boxShadow: `0 0 4px ${l.c}`}"></div>
                <span class="text-[7px] font-bold text-zinc-300 uppercase">{{ l.v }}</span>
              </div>
            </div>

            <canvas ref="heatRef" class="absolute inset-0 w-full h-full"></canvas>
            <canvas ref="fgRef" class="absolute inset-0 w-full h-full"></canvas>

            <!-- Zoom UI Controls -->
            <div class="absolute right-2 sm:right-4 bottom-2 sm:bottom-4 flex flex-col gap-1 z-20">
              <button @click="zoomIn" class="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center bg-[#10131A] hover:bg-white/10 text-zinc-400 hover:text-white border border-white/[0.1] rounded-lg transition-all">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
              </button>
              <button @click="resetZoom" class="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center bg-[#10131A] hover:bg-white/10 text-zinc-400 hover:text-white border border-white/[0.1] rounded-lg transition-all text-[9px] sm:text-[10px] font-bold">
                MAX
              </button>
              <button @click="zoomOut" class="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center bg-[#10131A] hover:bg-white/10 text-zinc-400 hover:text-white border border-white/[0.1] rounded-lg transition-all">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"></line></svg>
              </button>
            </div>

            <!-- Tooltip -->
            <div v-if="hov.on" class="absolute pointer-events-none z-[1000] bg-[#10131A]/95 border border-white/[0.12] rounded-lg p-2 min-w-[125px] shadow-xl" :style="{ left: hov.x + 18 + 'px', top: hov.y - 36 + 'px' }">
              <div class="flex justify-between gap-3 py-0.5 text-[10px] font-mono">
                <span class="text-zinc-400 uppercase">Price</span>
                <b class="text-white">{{ hov.price }}</b>
              </div>
              <div class="flex justify-between gap-3 py-0.5 text-[10px] font-mono">
                <span class="text-zinc-400 uppercase">Dist</span>
                <b :class="hov.distCls === 'p' ? 'text-emerald-400' : 'text-rose-400'">{{ hov.dist }}</b>
              </div>
              <div class="flex justify-between gap-3 py-0.5 text-[10px] font-mono">
                <span class="text-zinc-400 uppercase">Liq</span>
                <b :style="{ color: hov.color || '#FACC00' }">{{ hov.liq }}</b>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Exchange Liquidation Map Card (Aevo Style) -->
      <div class="rounded-2xl bg-[#10131A] border border-white/[0.08] p-4 flex flex-col">
        <header class="flex flex-wrap justify-between items-center gap-3 mb-3">
          <div>
            <h3 class="text-sm font-bold text-white">Liquidation Map · {{ sym }}</h3>
            <p class="text-[11px] text-zinc-400">Estimated leverage model (Binance + Hyperliquid + Phoenix)</p>
          </div>
          <div class="flex items-center gap-4 text-[11px] font-mono text-zinc-400">
            <div class="flex items-center gap-1.5">
              <div class="w-4 h-0.5 bg-[#ff3232]"></div>
              <span>Cum. Longs</span>
            </div>
            <div class="flex items-center gap-1.5">
              <div class="w-4 h-0.5 bg-[#2ee89c]"></div>
              <span>Cum. Shorts</span>
            </div>
          </div>
        </header>

        <div class="relative h-[220px] lg:h-[320px] bg-[#0B0D12] rounded-xl border border-white/[0.06] overflow-hidden"
             @mousemove="onLiqMove" @mouseleave="onLiqLeave">
          <canvas ref="liqMapRef" class="block w-full h-full cursor-crosshair"></canvas>

          <div v-if="price" class="absolute top-0 bottom-0 w-px bg-white/20 border-l border-dashed border-white/10 z-10" :style="{ left: liqMapPriceX + '%' }">
            <div class="absolute top-2 left-1/2 -translate-x-1/2 px-1.5 py-0.5 bg-[#10131A]/90 rounded text-[10px] font-mono font-bold text-white border border-white/[0.12] whitespace-nowrap">
              {{ fmtPrice(price) }}
            </div>
          </div>

          <Transition name="fade">
            <div v-if="liqHov.on"
                 class="absolute pointer-events-none z-30 bg-[#10131A]/95 border border-white/[0.12] rounded-lg p-2 min-w-[140px] shadow-xl"
                 :style="{ left: (liqHov.x > 260 ? liqHov.x - 154 : liqHov.x + 14) + 'px', top: Math.max(4, liqHov.y - 70) + 'px' }">
              <div class="text-[9px] font-bold tracking-wider uppercase mb-1"
                   :style="{ color: liqHov.isLong ? '#ff3232' : '#2ee89c' }">
                {{ liqHov.isLong ? '▲ LONGS LIQ.' : '▼ SHORTS LIQ.' }}
              </div>
              <div class="flex justify-between gap-4 py-0.5 text-[10px] font-mono">
                <span class="text-zinc-400">Price</span>
                <b class="text-white">{{ liqHov.price }}</b>
              </div>
              <div class="flex justify-between gap-4 py-0.5 text-[10px] font-mono">
                <span class="text-zinc-400">Liquidity</span>
                <b :style="{ color: liqHov.isLong ? '#ff3232' : '#2ee89c' }">{{ liqHov.liq }}</b>
              </div>
              <div class="flex justify-between gap-4 py-0.5 text-[10px] font-mono">
                <span class="text-zinc-400">Dist.</span>
                <b :class="liqHov.distCls === 'p' ? 'text-emerald-400' : 'text-rose-400'">{{ liqHov.dist }}</b>
              </div>
            </div>
          </Transition>
        </div>

        <div class="mt-2 flex justify-between items-center text-[10px] font-mono text-zinc-400 px-1">
          <span>{{ fmtPrice(price * (1 - liqRangePct)) }}</span>
          <span class="hidden sm:inline">Leverage Liquidity Map</span>
          <span>{{ fmtPrice(price * (1 + liqRangePct)) }}</span>
        </div>
      </div>

    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount, shallowRef } from 'vue'
import { useRouter } from 'vue-router'
import CoinIcon from './CoinIcon.vue'
import { useI18n } from '../i18n'
import { useTraderStore } from '../stores/trader'
import { rustApi } from '../core/rust/targetsfiBridge.js'
import { createPhoenixClient } from '@ellipsis-labs/rise'
import { fetchPhoenixCandles } from '../core/phoenix/PhoenixNativeService.js'

const phoenixHeatmapClient = createPhoenixClient({ auth: false })

/* =============================================================================
 * SOLID CONTRACTS (ISP + DIP) — cada interfaz expone solo lo necesario
 * ============================================================================= */
type TfKey = '1H' | '4H' | '1D'

interface Candle { t:number; o:number; h:number; l:number; c:number; v:number }
interface BookLvl { p:number; usd:number; side:'bid'|'ask'; t:number }
interface Tick    { price:number; change24h:number }

interface IMarketDataSource {                           // ISP: solo lectura de mercado
  fetchCandles(sym:string, tf:TfCfg, sig:AbortSignal):Promise<Candle[]>
  fetchBook(sym:string, sig:AbortSignal):Promise<BookLvl[]>
  openStream(sym:string, tf:TfCfg, h:StreamHandlers):IStreamHandle
}
interface StreamHandlers { onTick(t:Tick):void; onCandle(c:Candle):void; onStatus(s:WsStatus):void }
interface IStreamHandle { close():void }
type WsStatus = 'open'|'closed'|'error'|'stale'

interface IHeatmapModel {                                // ISP: solo el modelo
  ingestBook(book:BookLvl[], now:number, price:number):void
  syncCandles(candles:Candle[]):void
  cells():HeatCell[]                                     // celdas vigentes (price-time)
  hotZonePrice():number
}

interface IRenderer<T> { render(ctx:CanvasRenderingContext2D, vp:Viewport, model:T, ...args:any[]):void }

interface Viewport {
  W:number; H:number
  padL:number; padR:number; padT:number; padB:number
  chartW:number; chartH:number
  minP:number; maxP:number; rangeP:number
  tStart:number; tEnd:number; spanMs:number
  yOf(p:number):number
  xOf(t:number):number
}

/* =============================================================================
 * CONFIG (Open/Closed: agregar TFs/symbols sin tocar lógica)
 * ============================================================================= */
const SYMBOLS = ['BTC','ETH','SOL','HYPE'] as const
const TFS:TfKey[] = ['1H', '4H', '1D']

interface TfCfg { key:TfKey; binanceInterval:string; candleMs:number; spanMs:number; histLimit:number; padPct:number }
const TF_CFG:Record<TfKey,TfCfg> = {
  '1H': { key:'1H',  binanceInterval:'5m',  candleMs:300e3,   spanMs:6*3600e3,     histLimit:72,  padPct:0.015 },
  '4H': { key:'4H',  binanceInterval:'15m', candleMs:900e3,   spanMs:24*3600e3,    histLimit:96,  padPct:0.020 },
  '1D': { key:'1D',  binanceInterval:'1h',  candleMs:3600e3,  spanMs:7*24*3600e3,  histLimit:168, padPct:0.030 }
}

interface SymMeta { dec:number }
const SYM_META:Record<string,SymMeta> = { BTC:{dec:0}, ETH:{dec:0}, SOL:{dec:2}, HYPE:{dec:2} }

const CFG = {
  PRICE_BINS: 60,                 // Muy grandes y legibles
  TIME_BINS: 120,                // Proporción 2:1 para look cuadrado
  BOOK_POLL_MS: 6000,
  RECONNECT_BASE: 1500,
  RECONNECT_MAX: 30_000,
  WS_TIMEOUT: 35_000,
  WS_HEARTBEAT: 25_000,
  DECAY_HALFLIFE_FACTOR: 0.45,    // halflife = spanMs * este factor
  PADL: 8, PADR: 72, PADT: 12, PADB: 24,
  SAVGOL_ITER: 1                  // pases de SG
}

/* =============================================================================
 * UTIL (puro, SRP)
 * ============================================================================= */
const clamp = (v:number,a:number,b:number) => v<a?a:v>b?b:v
const smoothExp = (cur:number,tgt:number,dt:number,tau:number) => cur + (tgt-cur) * (1 - Math.exp(-dt/tau))

/* Hash determinístico (mulberry32) — reemplaza Math.random() en syncCandles.
 * Mismo seed → siempre el mismo valor. Evita que los pools varíen entre frames. */
function detNoise(seed:number):number {
  let s = (seed ^ 0xdeadbeef) >>> 0
  s = Math.imul(s ^ (s >>> 16), 0x45d9f3b) >>> 0
  s = Math.imul(s ^ (s >>> 16), 0x45d9f3b) >>> 0
  return (s ^ (s >>> 16)) / 0x100000000
}

/* Paleta Coinglass-style: navy → blue → cyan → green → yellow (Kardashev: escala de energía) */
function buildLUT():Uint8ClampedArray {
  const lut = new Uint8ClampedArray(256*4)
  const stops:[number,number,number,number][] = [
    [0.00, 11,  13,  18  ],  // Fondo app (#0B0D12)
    [0.20, 0,   122, 255 ],  // Azul (5x)
    [0.40, 46,  232, 156 ],  // Verde (10x)
    [0.60, 255, 0,   0   ],  // Rojo Puro (15x)
    [0.80, 255, 140, 0   ],  // Naranja (25x)
    [1.00, 255, 236, 60  ]   // Amarillo (40x)
  ]
  for(let i=0;i<256;i++){
    const f = i/255
    let a = stops[0], b = stops[stops.length-1]
    for(let k=0;k<stops.length-1;k++){
      if(f>=stops[k][0] && f<=stops[k+1][0]){ a=stops[k]; b=stops[k+1]; break }
    }
    const span = (b[0]-a[0])||1
    const t = (f-a[0])/span
    lut[i*4]   = a[1]*(1-t)+b[1]*t
    lut[i*4+1] = a[2]*(1-t)+b[2]*t
    lut[i*4+2] = a[3]*(1-t)+b[3]*t
    lut[i*4+3] = 255
  }
  return lut
}
const LUT = buildLUT()

/* Savitzky-Golay window=5 poly=2 (1D) — filtrado sin phase-shift */
function savGol1D(src:Float32Array):Float32Array {
  const n = src.length, out = new Float32Array(n)
  const c = [-3,12,17,12,-3], N = 35
  for(let i=0;i<n;i++){
    if(i<2 || i>=n-2){ out[i] = src[i]; continue }
    let s = 0
    for(let k=-2;k<=2;k++) s += c[k+2] * src[i+k]
    out[i] = s / N
  }
  return out
}

/* =============================================================================
 * STORE circular (SRP: solo almacenamiento)
 * ============================================================================= */
class Ring<T> {
  private a:T[] = []
  constructor(private max:number){}
  push(v:T){ this.a.push(v); if(this.a.length>this.max) this.a.shift() }
  all(){ return this.a }
  last(){ return this.a[this.a.length-1] }
  clear(){ this.a = [] }
  get length(){ return this.a.length }
}

/* =============================================================================
 * WS RESILIENT (Hamilton: zero-error, watchdog)
 * ============================================================================= */
class ResilientWS implements IStreamHandle {
  private ws:WebSocket|null = null
  private attempts = 0
  private dead = false
  private lastMsg = 0
  private wd:any = null
  constructor(
    private url:()=>string,
    private onOpen:(ws:WebSocket)=>void,
    private onMsg:(e:MessageEvent)=>void,
    private onStat:(s:WsStatus)=>void
  ){ this.connect() }
  private connect(){
    if(this.dead) return
    try{
      this.ws = new WebSocket(this.url())
      this.ws.onopen = () => { this.attempts=0; this.lastMsg=Date.now(); this.onStat('open'); this.onOpen(this.ws!); this.arm() }
      this.ws.onmessage = e => { this.lastMsg=Date.now(); this.onMsg(e) }
      this.ws.onerror = () => this.onStat('error')
      this.ws.onclose = () => { this.onStat('closed'); this.retry() }
    }catch{ this.retry() }
  }
  private arm(){
    clearInterval(this.wd)
    this.wd = setInterval(()=>{
      if(this.dead) return
      if(Date.now()-this.lastMsg > CFG.WS_TIMEOUT){ this.onStat('stale'); try{this.ws?.close()}catch{} }
    }, CFG.WS_HEARTBEAT)
  }
  private retryTimer:any=null
  private retry(){
    clearInterval(this.wd)
    if(this.dead) return
    this.attempts++
    clearTimeout(this.retryTimer)
    this.retryTimer = setTimeout(()=>this.connect(), Math.min(CFG.RECONNECT_MAX, CFG.RECONNECT_BASE * Math.pow(1.7, this.attempts)))
  }
  close(){ this.dead=true; clearInterval(this.wd); clearTimeout(this.retryTimer); try{ if(this.ws){ this.ws.onmessage=null; this.ws.onclose=null; this.ws.close() } }catch{} }
}

/* =============================================================================
 * BINANCE ADAPTER (LSP: cumple IMarketDataSource sin filtraciones)
 * ============================================================================= */
function fetchWithTimeout(url:string, init:RequestInit, parentSig:AbortSignal, ms=4500){
  const ac = new AbortController()
  const onAbort = () => ac.abort()
  parentSig.addEventListener('abort', onAbort, { once: true })
  const timer = setTimeout(() => ac.abort(), ms)
  return fetch(url, { ...init, signal: ac.signal }).finally(() => {
    clearTimeout(timer)
    parentSig.removeEventListener('abort', onAbort)
  })
}

class BinanceSource implements IMarketDataSource {
  async fetchCandles(sym:string, tf:TfCfg, sig:AbortSignal){
    try {
      const r = await fetchWithTimeout(`https://fapi.binance.com/fapi/v1/klines?symbol=${sym}USDT&interval=${tf.binanceInterval}&limit=${tf.histLimit}`, {}, sig, 4500)
      if(!r.ok) return []
      return (await r.json()).map((k:any):Candle => ({ t:k[0], o:+k[1], h:+k[2], l:+k[3], c:+k[4], v:+k[7] }))
    } catch { return [] }
  }
  async fetchBook(sym:string, sig:AbortSignal){
    try {
      const r = await fetchWithTimeout(`https://fapi.binance.com/fapi/v1/depth?symbol=${sym}USDT&limit=1000`, {}, sig, 4500)
      if(!r.ok) return []
      const d = await r.json()
      const out:BookLvl[] = []
      const now = Date.now()
      d.bids?.forEach((x:any)=>{ const p=+x[0], q=+x[1]; if(p>0&&q>0) out.push({ p, usd:p*q, side:'bid', t:now }) })
      d.asks?.forEach((x:any)=>{ const p=+x[0], q=+x[1]; if(p>0&&q>0) out.push({ p, usd:p*q, side:'ask', t:now }) })
      return out
    } catch { return [] }
  }
  openStream(sym:string, tf:TfCfg, h:StreamHandlers){
    const s = sym.toLowerCase()+'usdt'
    const streams = [`${s}@ticker`, `${s}@kline_${tf.binanceInterval}`].join('/')
    return new ResilientWS(
      ()=>`wss://fstream.binance.com/stream?streams=${streams}`,
      ()=>{},
      (e)=>{ try{
        const { stream, data } = JSON.parse(e.data)
        if(stream.includes('@ticker')) h.onTick({ price:+data.c, change24h:+data.P })
        else if(stream.includes('@kline_')) h.onCandle({ t:data.k.t, o:+data.k.o, h:+data.k.h, l:+data.k.l, c:+data.k.c, v:+data.k.q })
      }catch{} },
      (s)=>h.onStatus(s)
    )
  }
}

class HyperliquidSource implements IMarketDataSource {
  async fetchCandles(sym:string, tf:TfCfg, sig:AbortSignal){
    try {
      const endTime = Date.now()
      const startTime = endTime - (tf.histLimit * tf.candleMs)
      const r = await fetchWithTimeout('https://api.hyperliquid.xyz/info', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'candleSnapshot', req: { coin: sym, interval: tf.binanceInterval === '1h' ? '1h' : (tf.binanceInterval === '15m' ? '15m' : '5m'), startTime, endTime } }),
      }, sig, 4500)
      if(!r.ok) return []
      return (await r.json()).map((k:any):Candle => ({ t:k.t, o:+k.o, h:+k.h, l:+k.l, c:+k.c, v:+k.v * +k.c }))
    } catch { return [] }
  }
  async fetchBook(sym:string, sig:AbortSignal){
    try {
      const r = await fetchWithTimeout('https://api.hyperliquid.xyz/info', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'l2Book', coin: sym }),
      }, sig, 4500)
      if(!r.ok) return []
      const d = await r.json()
      const out:BookLvl[] = []
      const now = Date.now()
      d.levels[0]?.forEach((x:any)=>{ const p=+x.px, q=+x.sz; if(p>0&&q>0) out.push({ p, usd:p*q, side:'bid', t:now }) })
      d.levels[1]?.forEach((x:any)=>{ const p=+x.px, q=+x.sz; if(p>0&&q>0) out.push({ p, usd:p*q, side:'ask', t:now }) })
      return out
    } catch { return [] }
  }
  openStream(sym:string, tf:TfCfg, h:StreamHandlers){
    // Simplificación: HL usa websockets complejos, para el MVP de promedio usamos polling de book
    // y el stream de Binance para los eventos de precio real-time (el promedio se aplica en fetchBook/fetchCandles)
    return { close:()=>{} }
  }
}

class PhoenixSource implements IMarketDataSource {
  async fetchCandles(sym:string, tf:TfCfg, _sig:AbortSignal){
    try {
      const bars = await Promise.race([
        fetchPhoenixCandles(sym, tf.binanceInterval, tf.histLimit),
        new Promise<any[]>((_, rej) => setTimeout(() => rej(new Error('phx candles timeout')), 3500)),
      ])
      if (!Array.isArray(bars) || !bars.length) return []
      return bars.map((k:any):Candle => ({
        t: Number(k.t),
        o: Number(k.o),
        h: Number(k.h),
        l: Number(k.l),
        c: Number(k.c),
        v: Number(k.vq || (Number(k.v) * Number(k.c)) || 0),
      }))
    } catch { return [] }
  }
  async fetchBook(sym:string, _sig:AbortSignal){
    try {
      const ob:any = await Promise.race([
        phoenixHeatmapClient.api.orderbook().getOrderbook(sym),
        new Promise((_, rej) => setTimeout(() => rej(new Error('phx book timeout')), 3500)),
      ])
      if (!ob) return []
      const out:BookLvl[] = []
      const now = Date.now()
      const parseSide = (rows:any[], side:'bid'|'ask') => {
        if (!Array.isArray(rows)) return
        for (const r of rows) {
          const p = Number(r?.price ?? r?.[0] ?? 0)
          const q = Number(r?.size ?? r?.qty ?? r?.[1] ?? 0)
          if (p > 0 && q > 0) out.push({ p, usd: p * q, side, t: now })
        }
      }
      parseSide(ob.bids, 'bid')
      parseSide(ob.asks, 'ask')
      return out
    } catch { return [] }
  }
  openStream(_sym:string, _tf:TfCfg, _h:StreamHandlers){
    return { close:()=>{} }
  }
}

class MultiSource implements IMarketDataSource {
  constructor(private sources: IMarketDataSource[]){}

  async fetchCandles(sym:string, tf:TfCfg, sig:AbortSignal){
    const results = await Promise.all(this.sources.map(s => s.fetchCandles(sym, tf, sig)))
    const valid = results.filter(r => r.length > 0)
    if(!valid.length) return []
    
    // Promediar velas por timestamp
    const map = new Map<number, Candle[]>()
    valid.forEach(rs => rs.forEach(c => {
      if(!map.has(c.t)) map.set(c.t, [])
      map.get(c.t)!.push(c)
    }))
    
    return Array.from(map.entries()).map(([t, cs]):Candle => {
      const n = cs.length
      return {
        t,
        o: cs.reduce((s,x)=>s+x.o,0)/n,
        h: cs.reduce((s,x)=>s+x.h,0)/n,
        l: cs.reduce((s,x)=>s+x.l,0)/n,
        c: cs.reduce((s,x)=>s+x.c,0)/n,
        v: cs.reduce((s,x)=>s+x.v,0)/n
      }
    }).sort((a,b)=>a.t-b.t)
  }

  async fetchBook(sym:string, sig:AbortSignal){
    const results = await Promise.all(this.sources.map(s => s.fetchBook(sym, sig)))
    return results.flat() // Combinamos libros para el heatmap
  }

  openStream(sym:string, tf:TfCfg, h:StreamHandlers){
    const startHyperliquidPoll = () => {
      let alive = true
      const ac = new AbortController()
      const pollMid = async () => {
        if (!alive) return
        try {
          const r = await fetch('https://api.hyperliquid.xyz/info', {
            method: 'POST',
            signal: ac.signal,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'metaAndAssetCtxs' }),
          })
          if (r.ok) {
            const [meta, ctxs] = await r.json()
            const idx = meta?.universe?.findIndex((u:any) => u.name === sym) ?? -1
            if (idx >= 0 && ctxs?.[idx]) {
              const mark = Number(ctxs[idx].markPx || 0)
              const prev = Number(ctxs[idx].prevDayPx || mark)
              const chg = prev > 0 ? ((mark - prev) / prev) * 100 : 0
              if (mark > 0) {
                h.onStatus('open')
                h.onTick({ price: mark, change24h: chg })
              }
            }
          }
        } catch {}
      }
      pollMid()
      const iv = setInterval(pollMid, 4000)
      return { close: () => { alive = false; clearInterval(iv); ac.abort() } }
    }

    if (sym === 'HYPE') return startHyperliquidPoll()

    let fallbackHandle: { close: () => void } | null = null
    let opened = false
    const wrapped: StreamHandlers = {
      onTick: h.onTick,
      onCandle: h.onCandle,
      onStatus: (s) => {
        if (s === 'open') {
          opened = true
          fallbackHandle?.close()
          fallbackHandle = null
        }
        h.onStatus(s)
      },
    }
    const wsHandle = this.sources[0].openStream(sym, tf, wrapped)
    const fbTimer = setTimeout(() => {
      if (!opened && !fallbackHandle) {
        fallbackHandle = startHyperliquidPoll()
      }
    }, 5000)
    return {
      close: () => {
        clearTimeout(fbTimer)
        wsHandle.close()
        fallbackHandle?.close()
      },
    }
  }
}

/* =============================================================================
 * HEATMAP MODEL (SRP + Bayes/Simons)
 *
 * Motor del heatmap: acumula snapshots del order-book en una matriz 2D
 * (timeBin × priceBin). Cada celda decae exponencialmente con el tiempo
 * (halflife configurable). Esto replica el estilo Coinglass/Hyblock:
 * la liquidez "aparece" en un momento, persiste, y se disuelve.
 * ============================================================================= */
export interface HeatCell { tBin:number; pBin:number; usd:number }
export interface LevPool { p:number; usd:number; tStart:number; tEnd:number }

class HeatmapModel implements IHeatmapModel {
  private grid:Float32Array
  private nT = CFG.TIME_BINS
  private nP = CFG.PRICE_BINS
  private spanMs:number
  private minP = 0; private maxP = 0
  private candleMinP = Infinity; private candleMaxP = -Infinity
  private lastNow = 0
  private lastShiftT = 0
  private hotP = 0
  private pools: LevPool[] = []

  constructor(private tf:TfCfg){
    this.grid = new Float32Array(this.nT * this.nP)
    this.spanMs = tf.spanMs
  }

  reset(tf:TfCfg){
    this.tf = tf
    this.spanMs = tf.spanMs
    this.grid.fill(0)
    this.candleMinP = Infinity; this.candleMaxP = -Infinity
    this.minP = 0; this.maxP = 0
    this.lastShiftT = 0
    this.pools = []
  }

  /* Rango dinámico: sigue al precio y candles, pero con inercia para no resetear grid */
  private updateRange(price:number){
    const pad = 0.18 // Rango ampliado para que entren las liquidaciones grandes (hasta ~18% de distancia)
    let tgtMin = isFinite(this.candleMinP) ? this.candleMinP : price * (1-pad)
    let tgtMax = isFinite(this.candleMaxP) ? this.candleMaxP : price * (1+pad)
    tgtMin = Math.min(tgtMin, price) * (1 - pad)
    tgtMax = Math.max(tgtMax, price) * (1 + pad)

    if(this.minP === 0 && this.maxP === 0){ this.minP = tgtMin; this.maxP = tgtMax; return }

    /* Si el target se sale > 15% del rango actual, re-bin (remapear filas) */
    const range = this.maxP - this.minP
    const drift = Math.max(Math.abs(tgtMin - this.minP), Math.abs(tgtMax - this.maxP)) / Math.max(1, range)
    if(drift > 0.15){
      const newGrid = new Float32Array(this.nT * this.nP)
      const stepOld = range / this.nP
      const stepNew = (tgtMax - tgtMin) / this.nP
      for(let pb = 0; pb < this.nP; pb++){
        const price = this.minP + (pb + 0.5) * stepOld
        const nb = Math.floor((price - tgtMin) / stepNew)
        if(nb < 0 || nb >= this.nP) continue
        for(let tb = 0; tb < this.nT; tb++){
          newGrid[tb * this.nP + nb] += this.grid[tb * this.nP + pb]
        }
      }
      this.grid = newGrid
      this.minP = tgtMin
      this.maxP = tgtMax
    } else {
      /* Suavizado de bordes */
      this.minP = this.minP * 0.9 + tgtMin * 0.1
      this.maxP = this.maxP * 0.9 + tgtMax * 0.1
    }
  }

  /* Shift temporal: cuando avanza el tiempo, desplazamos columnas (ring buffer lógico) */
  private shiftTime(now:number){
    if(this.lastShiftT === 0){ this.lastShiftT = now; return }
    const dtMs = now - this.lastShiftT
    const colMs = this.spanMs / this.nT
    const shift = Math.floor(dtMs / colMs)
    if(shift <= 0) return
    if(shift >= this.nT){ this.grid.fill(0); this.lastShiftT = now; return }

    /* Desplazar izquierda: celdas[col-shift] <- celdas[col], nuevas columnas limpias */
    for(let tb = 0; tb < this.nT - shift; tb++){
      const src = (tb + shift) * this.nP
      const dst = tb * this.nP
      for(let pb = 0; pb < this.nP; pb++) this.grid[dst+pb] = this.grid[src+pb]
    }
    for(let tb = this.nT - shift; tb < this.nT; tb++){
      const base = tb * this.nP
      for(let pb = 0; pb < this.nP; pb++) this.grid[base+pb] = 0
    }
    this.lastShiftT = now
  }

  /* Decay exponencial (half-life). La liquidez vieja se desvanece gradualmente. Skip last column. */
  private decay(dtMs:number){
    const halflife = this.spanMs * CFG.DECAY_HALFLIFE_FACTOR
    const factor = Math.pow(0.5, dtMs / halflife)
    if(factor >= 0.999) return
    
    // Decay everything EXCEPT the current (last) column to keep "walls" stable
    const limit = (this.nT - 1) * this.nP
    for(let i=0; i<limit; i++) this.grid[i] *= factor
  }

  ingestBook(book:BookLvl[], now:number, price:number){
    if(!book.length || !price) return
    this.updateRange(price)

    const dt = this.lastNow === 0 ? 0 : now - this.lastNow
    if(dt > 0) this.decay(dt)
    this.shiftTime(now)

    /* Columna actual = última */
    const tbCur = this.nT - 1
    const base = tbCur * this.nP
    const step = (this.maxP - this.minP) / this.nP
    if(step <= 0) return

    /* Limpiar columna actual antes de inyectar nuevo snapshot del libro.
     * El order book es un snapshot, NO una serie acumulativa.
     * Sin esto, cada poll suma al anterior → columna crece infinitamente
     * → barra gigante en precio actual → todo lo demás se ve microscópico. */
    for(let pb = 0; pb < this.nP; pb++) this.grid[base + pb] = 0

    /* Inyectar libro en la columna actual (snapshot) */
    for(const lv of book){
      if(lv.p < this.minP || lv.p > this.maxP) continue
      const pb = clamp(Math.floor((lv.p - this.minP) / step), 0, this.nP-1)
      this.grid[base + pb] += lv.usd
    }

    /* Hot zone = bin con máximo agregado across time */
    let maxVal = 0, maxPb = 0
    for(let pb=0; pb<this.nP; pb++){
      let s = 0
      for(let tb=0; tb<this.nT; tb++) s += this.grid[tb*this.nP + pb]
      if(s > maxVal){ maxVal = s; maxPb = pb }
    }
    this.hotP = this.minP + (maxPb + 0.5) * step
    this.lastNow = now
  }

  syncCandles(candles:Candle[]){
    this.candleMinP = Infinity; this.candleMaxP = -Infinity
    for(const c of candles){
      if(c.h > this.candleMaxP) this.candleMaxP = c.h
      if(c.l < this.candleMinP) this.candleMinP = c.l
    }
    if(candles.length > 0 && this.minP === 0 && this.maxP === 0){
      this.updateRange(candles[candles.length - 1].c)
    }
    
    this.pools = []
    // Agregamos más niveles para simular la agregación masiva de Binance + Hyperliquid
    const leverages = [
      { l: 100, w: 0.12 }, { l: 50, w: 0.18 }, { l: 25, w: 0.22 }, 
      { l: 15, w: 0.15 }, { l: 10, w: 0.12 }, { l: 7, w: 0.10 }, { l: 5, w: 0.08 }
    ]
    const BASE_POOL_USD = 4_500_000 // Aumentado para reflejar agregación

    for(let i=0; i<candles.length; i++){
      const c = candles[i]
      // Ruido determinístico por timestamp
      const noise = 0.8 + detNoise(c.t) * 0.4
      // Cuantizar volumen: evita que cada tick cambie el volFactor.
      const volQ = Math.round(c.v / 100_000) * 100_000
      // Escala de volumen sensible al timeframe: 1D tiene mucho más volumen que 1H.
      const volDenom = this.tf.key === '1D' ? 12_000_000 : (this.tf.key === '4H' ? 2_500_000 : 800_000)
      const volFactor = clamp(volQ / volDenom, 0.3, 3.5) * noise
      
      for(const lv of leverages) {
        // Longs
        const liqP_Long = c.h * (1 - 0.96/lv.l)
        let tEndL = Infinity
        for(let j=i+1; j<candles.length; j++){
           if(candles[j].l <= liqP_Long) { tEndL = candles[j].t; break }
        }
        if(tEndL > candles[candles.length-1].t || tEndL === Infinity) {
          this.pools.push({ p: liqP_Long, usd: BASE_POOL_USD * lv.w * volFactor, tStart: c.t, tEnd: tEndL })
        }

        // Shorts
        const liqP_Short = c.l * (1 + 0.96/lv.l)
        let tEndS = Infinity
        for(let j=i+1; j<candles.length; j++){
           if(candles[j].h >= liqP_Short) { tEndS = candles[j].t; break }
        }
        if(tEndS > candles[candles.length-1].t || tEndS === Infinity) {
          this.pools.push({ p: liqP_Short, usd: BASE_POOL_USD * lv.w * volFactor, tStart: c.t, tEnd: tEndS })
        }
      }
    }
  }

  /* API de lectura */
  cells():HeatCell[] {
    const out:HeatCell[] = []
    for(let tb=0; tb<this.nT; tb++){
      for(let pb=0; pb<this.nP; pb++){
        const v = this.grid[tb*this.nP + pb]
        if(v > 0) out.push({ tBin:tb, pBin:pb, usd:v })
      }
    }
    return out
  }

  raw(){ return { grid:this.grid, nT:this.nT, nP:this.nP, minP:this.minP, maxP:this.maxP, pools:this.pools } }
  hotZonePrice(){ return this.hotP }
}

/* =============================================================================
 * ENGINE (DIP: depende de IMarketDataSource, no de BinanceSource)
 * ============================================================================= */
class Engine {
  candles = new Ring<Candle>(500)
  model:HeatmapModel
  price = 0; change24h = 0; depth = 0; topWall = 0; latency = 0
  nearestBidWall = 0; nearestAskWall = 0
  wsOn = false
  private stream:IStreamHandle|null = null
  private timers:any[] = []
  private abort = new AbortController()

  constructor(readonly sym:string, readonly tf:TfCfg, private src:IMarketDataSource){
    this.model = new HeatmapModel(tf)
  }

  async boot(){
    try{
      const snap = await rustApi.liquiditySnapshot(this.sym)
      if(this.abort.signal.aborted) return
      if(snap){
        if(snap.price > 0) this.price = snap.price
        if(snap.change_24h_pct) this.change24h = snap.change_24h_pct
        if(snap.depth_usd > 0) this.depth = snap.depth_usd
        if(snap.top_wall > 0) this.topWall = snap.top_wall
        if(snap.nearest_bid_wall > 0) this.nearestBidWall = snap.nearest_bid_wall
        if(snap.nearest_ask_wall > 0) this.nearestAskWall = snap.nearest_ask_wall
      }
    }catch{}

    if(this.abort.signal.aborted) return
    try{
      const cs = await this.src.fetchCandles(this.sym, this.tf, this.abort.signal)
      if(this.abort.signal.aborted) return
      cs.forEach(c => this.candles.push(c))
      this.model.syncCandles(this.candles.all())
      const last = this.candles.last()
      if(last) this.price = last.c
    }catch{}

    if(this.abort.signal.aborted) return
    this.stream = this.src.openStream(this.sym, this.tf, {
      onTick: t => {
        this.price = t.price
        this.change24h = t.change24h
        const all = this.candles.all()
        const last = all[all.length - 1]
        if (last && t.price > 0) {
          const bucket = Math.floor(Date.now() / this.tf.candleMs) * this.tf.candleMs
          if (bucket > last.t) {
            this.candles.push({ t: bucket, o: last.c, h: t.price, l: t.price, c: t.price, v: 0 })
          } else {
            last.c = t.price
            if (t.price > last.h) last.h = t.price
            if (t.price < last.l) last.l = t.price
          }
          this.model.syncCandles(this.candles.all())
        }
      },
      onCandle: c => {
        const all = this.candles.all()
        const last = all[all.length-1]
        if(last && last.t === c.t) all[all.length-1] = c
        else this.candles.push(c)
        this.model.syncCandles(this.candles.all())
      },
      onStatus: s => { this.wsOn = (s === 'open') }
    })

    this.startBookPoll()
  }

  private startBookPoll(){
    const run = async () => {
      try{
        const t0 = performance.now()
        const book = await this.src.fetchBook(this.sym, this.abort.signal)
        const t1 = performance.now()
        if(!book.length) return
        let total = 0, mwP = 0, mwU = 0
        let bestBidP = 0, bestBidU = 0, bestAskP = 0, bestAskU = 0
        const mid = this.price || book[0].p
        for(const lv of book){
          total += lv.usd
          if(lv.usd > mwU){ mwU = lv.usd; mwP = lv.p }
          if(lv.side === 'bid' && lv.p <= mid && lv.usd > bestBidU){ bestBidU = lv.usd; bestBidP = lv.p }
          if(lv.side === 'ask' && lv.p >= mid && lv.usd > bestAskU){ bestAskU = lv.usd; bestAskP = lv.p }
        }
        this.depth = total
        this.topWall = mwP
        this.nearestBidWall = bestBidP
        this.nearestAskWall = bestAskP
        this.latency = Math.round(t1 - t0)
        this.model.ingestBook(book, Date.now(), this.price || book[0].p)
      }catch{}
    }
    run()
    this.timers.push(setInterval(run, CFG.BOOK_POLL_MS))
  }

  dispose(){
    this.abort.abort()
    this.stream?.close()
    this.timers.forEach(t => clearInterval(t))
  }
}

/* =============================================================================
 * VIEWPORT FACTORY (SRP)
 * ============================================================================= */
function buildViewport(W:number, H:number, minP:number, maxP:number, tStart:number, tEnd:number):Viewport {
  const padL = CFG.PADL, padR = CFG.PADR, padT = CFG.PADT, padB = CFG.PADB
  const chartW = Math.max(1, W - padL - padR)
  const chartH = Math.max(1, H - padT - padB)
  const rangeP = Math.max(1e-9, maxP - minP)
  const spanMs = Math.max(1, tEnd - tStart)
  return {
    W, H, padL, padR, padT, padB, chartW, chartH,
    minP, maxP, rangeP, tStart, tEnd, spanMs,
    yOf(p:number){ return padT + chartH - ((p - minP) / rangeP) * chartH },
    xOf(t:number){ return padL + ((t - tStart) / spanMs) * chartW }
  }
}

/* =============================================================================
 * HEATMAP RENDERER — ImageData de una sola pasada (Yakovenko: throughput)
 *
 * Algoritmo:
 *  1. Tomar grid nT×nP del modelo.
 *  2. Filtrar SG-1D por fila de precio (suaviza verticalmente sin phase-shift).
 *  3. Normalizar por percentil 99 (EMA) — robusto a outliers (Simons).
 *  4. Renderizar en ImageData: cada celda → rectángulo vía pixel buffer.
 * ============================================================================= */
class HeatmapRenderer {
  public emaMax = 1
  private imgBuf:ImageData|null = null
  private offCanvas:HTMLCanvasElement|null = null
  private offCtx:CanvasRenderingContext2D|null = null
  private bufW = 0
  private bufH = 0

  render(ctx:CanvasRenderingContext2D, vp:Viewport, model:HeatmapModel, intensity:number){
    const { grid, nT, nP, minP, maxP, pools } = model.raw()
    if(maxP <= minP) return

    const cw = vp.chartW, ch = vp.chartH
    if(cw < 2 || ch < 2) return

    /* Buffer */
    if(!this.imgBuf || this.bufW !== (cw|0) || this.bufH !== (ch|0)){
      this.imgBuf = new ImageData(cw|0, ch|0)
      this.offCanvas = document.createElement('canvas')
      this.offCanvas.width = cw|0
      this.offCanvas.height = ch|0
      this.offCtx = this.offCanvas.getContext('2d')
      this.bufW = cw|0; this.bufH = ch|0
    }
    const img = this.imgBuf
    const data = img.data
    data.fill(0)

    /* Combinar order book real-time con leverage pools históricos */
    const combined = new Float32Array(grid.length)
    for(let i=0; i<grid.length; i++) combined[i] = grid[i]

    const vpSpanMs = vp.spanMs
    const vpTStart = vp.tStart
    const vpTEnd = vp.tEnd
    const stepP = (maxP - minP) / nP
    const colMs = vpSpanMs / nT

    for(const pool of pools) {
      if (pool.p < minP || pool.p > maxP) continue
      if (pool.tEnd < vpTStart || pool.tStart > vpTEnd) continue

      const pb = Math.floor((pool.p - minP) / stepP)
      if (pb < 0 || pb >= nP) continue

      const t0 = Math.max(vpTStart, pool.tStart)
      const t1 = Math.min(vpTEnd, pool.tEnd)
      
      const tbStart = Math.floor((t0 - vpTStart) / colMs)
      const tbEnd = Math.floor((t1 - vpTStart) / colMs)
      
      for(let tb = Math.max(0, tbStart); tb <= Math.min(nT-1, tbEnd); tb++){
         combined[tb*nP + pb] += pool.usd
      }
    }

    /* 1. SG pass vertical (por columna de tiempo) — suaviza a lo largo del eje precio */
    const smoothed = new Float32Array(combined.length)
    const colTmp = new Float32Array(nP)
    for(let tb=0; tb<nT; tb++){
      for(let pb=0; pb<nP; pb++) colTmp[pb] = combined[tb*nP + pb]
      const sg = savGol1D(colTmp)
      for(let pb=0; pb<nP; pb++) smoothed[tb*nP + pb] = Math.max(0, sg[pb])
    }

    /* 2. Percentil 99 por muestreo (Bayes: estimador robusto) */
    const samples:number[] = []
    const stride = Math.max(1, Math.floor(smoothed.length / 512))
    for(let i=0; i<smoothed.length; i+=stride){ if(smoothed[i] > 0) samples.push(smoothed[i]) }
    samples.sort((a,b)=>a-b)
    const p99 = samples.length ? samples[Math.floor(samples.length * 0.99)] : 1
    this.emaMax = this.emaMax * 0.90 + Math.max(1, p99) * 0.10

    const norm = 1 / (this.emaMax * clamp(intensity, 0.3, 2.5))

    /* 3. Render directo a pixel buffer */
    /* Cada celda (tb,pb) ocupa un rect en el chart */
    const colW = cw / nT
    const localYOf = (p:number) => Math.round(ch - ((p - vp.minP) / vp.rangeP) * ch)

    for(let tb=0; tb<nT; tb++){
      const x0 = Math.floor(tb * colW)
      const x1 = Math.floor((tb+1) * colW)
      const dx = Math.max(1, x1 - x0)
      for(let pb=0; pb<nP; pb++){
        const v = smoothed[tb*nP + pb]
        if(v <= 0) continue
        const f = clamp(v * norm, 0, 1)
        /* Curva γ=0.55 para ensanchar mid-range (estilo Coinglass) */
        const idx = Math.floor(Math.pow(f, 0.55) * 255)
        const lutI = idx * 4
        const r = LUT[lutI], g = LUT[lutI+1], b = LUT[lutI+2]
        /* Alpha total (sin opacidad) */
        const a = 255

        /* Proyección sobre Viewport dinámico (respeta el Zoom) */
        const pBase = minP + pb * stepP
        const pTop = minP + (pb + 1) * stepP
        const y0 = localYOf(pTop)
        const y1 = localYOf(pBase)
        
        // Si el bloque está completamente fuera del área visible localmente, lo saltamos
        if(y1 < 0 || y0 > ch) continue

        const dy = Math.max(1, y1 - y0)
        
        // Espaciado mínimo para definición de rejilla
        const drawW = dx > 2 ? dx - 1 : dx
        const drawH = dy > 2 ? dy - 1 : dy

        for(let yy = y0; yy < y0 + drawH && yy < ch; yy++){
          if(yy < 0) continue
          for(let xx = x0; xx < x0 + drawW && xx < cw; xx++){
            if(xx < 0) continue
            const p = (yy * cw + xx) * 4
            data[p]   = r
            data[p+1] = g
            data[p+2] = b
            data[p+3] = a
          }
        }
      }
    }

    /* Dibujar buffer en el canvas offscreen */
    this.offCtx!.putImageData(img, 0, 0)

    /* Fondo y dibujo en el canvas principal (escalado con DPR) */
    ctx.fillStyle = '#101010'
    ctx.fillRect(0, 0, vp.W, vp.H)
    ctx.drawImage(this.offCanvas!, vp.padL, vp.padT)
  }
}

/* =============================================================================
 * OVERLAY RENDERER — grid, candles, axis, crosshair
 * ============================================================================= */
class OverlayRenderer {
  render(
    ctx:CanvasRenderingContext2D, vp:Viewport,
    candles:Candle[], candleMs:number, price:number,
    hov:{on:boolean; x:number; y:number},
    fmt:(p:number)=>string,
    hotP:number
  ){
    /* Grid sutil */
    ctx.strokeStyle = 'rgba(120,150,200,0.05)'
    ctx.lineWidth = 1
    for(let i=1;i<8;i++){
      const y = vp.padT + (i/8) * vp.chartH
      ctx.beginPath(); ctx.moveTo(vp.padL, y); ctx.lineTo(vp.padL+vp.chartW, y); ctx.stroke()
    }
    for(let i=1;i<8;i++){
      const x = vp.padL + (i/8) * vp.chartW
      ctx.beginPath(); ctx.moveTo(x, vp.padT); ctx.lineTo(x, vp.padT+vp.chartH); ctx.stroke()
    }

    /* Candles */
    ctx.save()
    ctx.beginPath(); ctx.rect(vp.padL, vp.padT, vp.chartW, vp.chartH); ctx.clip()
    const slot = vp.chartW / (vp.spanMs / candleMs)
    const bw = Math.max(1, Math.floor(Math.min(10, slot * 0.65)))
    const bwHalf = Math.floor(bw / 2)
    for(const c of candles){
      if(c.t + candleMs < vp.tStart || c.t > vp.tEnd) continue
      const x = Math.round(vp.xOf(c.t + candleMs/2))
      const bull = c.c >= c.o
      ctx.strokeStyle = bull ? '#2ee89c' : '#ff5c6e'
      ctx.lineWidth = 1
      
      const yH = Math.round(vp.yOf(c.h))
      const yL = Math.round(vp.yOf(c.l))
      const yT = Math.round(vp.yOf(Math.max(c.o, c.c)))
      const yB = Math.round(vp.yOf(Math.min(c.o, c.c)))
      const bh = Math.max(1, yB - yT)

      ctx.beginPath()
      ctx.moveTo(x + 0.5, yH); ctx.lineTo(x + 0.5, yL)
      ctx.stroke()

      ctx.fillStyle = bull ? 'rgba(46,232,156,0.95)' : 'rgba(255,92,110,0.95)'
      ctx.fillRect(x - bwHalf, yT, bw, bh)
    }
    ctx.restore()

    /* Hot zone horizontal line */
    if(hotP > 0 && hotP >= vp.minP && hotP <= vp.maxP){
      const y = vp.yOf(hotP)
      ctx.strokeStyle = 'rgba(255,236,60,0.45)'
      ctx.setLineDash([3,4]); ctx.lineWidth = 1
      ctx.beginPath(); ctx.moveTo(vp.padL, y); ctx.lineTo(vp.padL+vp.chartW, y); ctx.stroke()
      ctx.setLineDash([])
    }

    /* Price line + tag */
    if(price > 0 && price >= vp.minP && price <= vp.maxP){
      const y = vp.yOf(price)
      ctx.strokeStyle = 'rgba(255,255,255,0.30)'
      ctx.setLineDash([5,4]); ctx.lineWidth = 1
      ctx.beginPath(); ctx.moveTo(vp.padL, y); ctx.lineTo(vp.padL+vp.chartW, y); ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = '#2ee89c'
      ctx.fillRect(vp.padL + vp.chartW, y - 9, vp.padR, 18)
      ctx.fillStyle = '#050813'; ctx.font = 'bold 10px ui-monospace, monospace'; ctx.textAlign = 'center'
      ctx.fillText(fmt(price), vp.padL + vp.chartW + vp.padR/2, y + 3)
    }

    /* Y-axis labels */
    ctx.fillStyle = '#a0b0cc'; ctx.font = '10px ui-monospace, monospace'; ctx.textAlign = 'left'
    for(let i=0;i<=8;i++){
      const p = vp.minP + (i/8) * vp.rangeP
      const y = vp.yOf(p)
      if(y > vp.padT + 8 && y < vp.padT + vp.chartH - 8){
        ctx.fillText(fmt(p), vp.padL + vp.chartW + 8, y + 3)
      }
    }

    /* Crosshair */
    if(hov.on){
      ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.setLineDash([3,3])
      ctx.beginPath()
      ctx.moveTo(vp.padL, hov.y); ctx.lineTo(vp.padL+vp.chartW, hov.y)
      ctx.moveTo(hov.x, vp.padT); ctx.lineTo(hov.x, vp.padT+vp.chartH)
      ctx.stroke(); ctx.setLineDash([])
    }
  }
}

class LiqMapRenderer {
  private smoothMaxV = 0
  private smoothCenterP = 0
  // Datos del último frame — expuestos para el tooltip de hover
  binsLongs  = new Float32Array(0)
  binsShorts = new Float32Array(0)
  lastMinP   = 0
  lastStep   = 0
  lastCurIdx = 0
  lastNBins  = 0

  reset() {
    this.smoothMaxV = 0
    this.smoothCenterP = 0
  }

  render(canvas:HTMLCanvasElement, model:HeatmapModel, curPrice:number, LUT:Uint8ClampedArray){
    const ctx = canvas.getContext('2d')
    if(!ctx) return

    const { pools } = model.raw()

    const dpr = Math.min(window.devicePixelRatio||1, 2)
    const W_BUF = canvas.width, H_BUF = canvas.height
    const W = W_BUF / dpr, H = H_BUF / dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)

    if(curPrice <= 0) return

    // Suavizado agresivo del centro del mapa para evitar saltos (Efecto "no es 1m")
    if (this.smoothCenterP === 0) this.smoothCenterP = curPrice
    else {
      // Inercia: el centro solo se mueve un 2% del gap por frame (muy estable)
      this.smoothCenterP += 0.02 * (curPrice - this.smoothCenterP)
    }

    const isMobile = W < 600
    const rangePct = isMobile ? 0.08 : 0.12
    const nBins    = isMobile ? 100  : 200

    const minP = this.smoothCenterP * (1 - rangePct)
    const maxP = this.smoothCenterP * (1 + rangePct)
    const step = (maxP - minP) / nBins

    const binsLongs  = new Float32Array(nBins)
    const binsShorts = new Float32Array(nBins)

    for(const p of pools){
      if(p.tEnd < Infinity) continue
      if(p.p < minP || p.p > maxP) continue
      const idx = Math.floor((p.p - minP) / step)
      if(idx < 0 || idx >= nBins) continue
      if(p.p < curPrice) binsLongs[idx]  += p.usd
      else               binsShorts[idx] += p.usd
    }

    const curIdx = clamp(Math.floor((curPrice - minP) / step), 0, nBins - 1)

    // Exponer para tooltip
    this.binsLongs  = binsLongs
    this.binsShorts = binsShorts
    this.lastMinP   = minP
    this.lastStep   = step
    this.lastCurIdx = curIdx
    this.lastNBins  = nBins

    // Normalización por Percentil 98 (Simons: robustez ante ballenas)
    // Evita que una sola barra gigante ponga a las demás "chicas".
    const allVals: number[] = []
    for(let i=0; i<nBins; i++) {
      const sum = binsLongs[i] + binsShorts[i]
      if (sum > 0) allVals.push(sum)
    }
    allVals.sort((a,b) => a - b)
    const p98 = allVals.length ? allVals[Math.floor(allVals.length * 0.98)] : 1

    this.smoothMaxV = this.smoothMaxV === 0
      ? p98
      : this.smoothMaxV + 0.1 * (p98 - this.smoothMaxV)

    const denom = Math.max(this.smoothMaxV, p98) * 1.1
    const binW  = W / nBins

    // ── Barras ──
    for(let i = 0; i < nBins; i++){
      const v = binsLongs[i] + binsShorts[i]
      if(v <= 0) continue
      ctx.fillStyle = i < curIdx ? '#ff3232' : '#2ee89c'
      const bh = clamp(v / denom, 0, 1) * H * 0.85
      ctx.fillRect(i * binW + 0.2, H - bh, Math.max(1, binW - 0.5), bh)
    }

    // ── Curvas acumulativas ──
    let totalL = 0, totalS = 0
    for(let i = 0; i < nBins; i++){ totalL += binsLongs[i]; totalS += binsShorts[i] }
    const maxCum = Math.max(totalL, totalS, 1)

    ctx.lineWidth = 1.5

    ctx.strokeStyle = '#ff3232'
    ctx.beginPath()
    let cumL = totalL
    for(let i = 0; i <= curIdx; i++){
      const x = i * binW, y = H - (cumL / maxCum) * H * 0.5
      if(i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y)
      cumL -= binsLongs[i]
    }
    ctx.stroke()

    ctx.strokeStyle = '#2ee89c'
    ctx.beginPath()
    let cumS = 0
    for(let i = curIdx; i < nBins; i++){
      const x = i * binW, y = H - (cumS / maxCum) * H * 0.5
      if(i === curIdx) ctx.moveTo(x, y); else ctx.lineTo(x, y)
      cumS += binsShorts[i]
    }
    ctx.stroke()
  }
}

/* =============================================================================
 * COMPONENT (Vue)
 * ============================================================================= */
const rootRef   = ref<HTMLElement>()
const heatRef   = ref<HTMLCanvasElement>()
const fgRef     = ref<HTMLCanvasElement>()
const liqMapRef = ref<HTMLCanvasElement>()

const { t } = useI18n()
const emit = defineEmits<{ navigate: [key: string] }>()

const sym = ref<string>('BTC')
const tf  = ref<TfKey>('1D')
const intensity = ref(0.5)

const wsOn = ref(false)
const booting = ref(true)
const price = ref(0)
const chg24 = ref(0)
const depth = ref(0)
const topWall = ref(0)
const nearestBidWall = ref(0)
const nearestAskWall = ref(0)
const latency = ref(0)
const hotZone = ref('—')

const hov = reactive({ on:false, x:0, y:0, price:'', dist:'', distCls:'', liq:'', color:'#fff' })
const liqHov = reactive({ on:false, x:0, y:0, price:'', dist:'', distCls:'', liq:'', isLong:true })
const statusLabel = computed(() => wsOn.value ? 'LIVE BINANCE+HYPERLIQUID+PHOENIX' : 'CONNECTING…')
const canvasW = ref(0)
const liqRangePct = computed(() => (canvasW.value > 0 && canvasW.value < 600 ? 0.08 : 0.12))
const liqMapPriceX = ref(50)

const engine = shallowRef<Engine|null>(null)
let rafId = 0, lastT = 0, W = 0, H = 0
const heatR = new HeatmapRenderer()
const overR = new OverlayRenderer()
const liqMapR = new LiqMapRenderer()

function fmtPrice(v:number){
  if(!v) return '—'
  const dec = SYM_META[sym.value]?.dec ?? 0
  return '$' + v.toLocaleString('en-US', { minimumFractionDigits:dec, maximumFractionDigits:dec })
}
function fmtAxis(p:number){ return (sym.value === 'SOL' || sym.value === 'HYPE') ? '$'+p.toFixed(2) : '$'+Math.round(p).toLocaleString() }
function fmtCompact(v:number){
  if(v>=1e9) return (v/1e9).toFixed(2)+'B'
  if(v>=1e6) return (v/1e6).toFixed(2)+'M'
  if(v>=1e3) return (v/1e3).toFixed(1)+'k'
  return v.toFixed(0)
}

function wallDistLabel(wallP:number){
  if(!wallP || !price.value) return ''
  const d = (wallP - price.value) / price.value * 100
  return (d >= 0 ? '+' : '') + d.toFixed(2) + '%'
}

function sendPriceToJournal(){
  if(!price.value) return
  sessionStorage.setItem('heatmap_journal_draft', JSON.stringify({
    source: 'liquidity-heatmap',
    asset: sym.value,
    entryPrice: price.value,
    nearestBidWall: nearestBidWall.value || null,
    nearestAskWall: nearestAskWall.value || null,
    tf: tf.value,
    timestamp: new Date().toISOString(),
  }))
  emit('navigate', 'journaling')
}

const traderStore = useTraderStore()
const router = useRouter()

function sendToTargetsPerp(){
  const cleanSym = String(sym.value || 'SOL').replace(/(-PERP|USDT|USDC)$/i, '')
  router.push({ path: '/perp', query: { sym: cleanSym } })
}

function sendToMarketDelta(){
  router.push('/delta')
}

function sendPriceToRiskCalc(){
  if(!price.value) return
  const sl = nearestBidWall.value > 0 ? nearestBidWall.value : price.value * 0.97
  traderStore.setBridgePrice(price.value, sl, sym.value)
  emit('navigate', 'crypto_risk')
}

let liqMapW = 0, liqMapH = 0

function setupCanvases(){
  if(!rootRef.value || !heatRef.value || !fgRef.value) return
  const dpr = Math.min(window.devicePixelRatio||1, 2)
  const body = rootRef.value.querySelector('.liq-body') as HTMLElement | null
  if (body) {
    const bw = Math.floor(body.clientWidth)
    const bh = Math.floor(body.clientHeight)
    if (bw > 0 && bh > 0) {
      W = bw; H = bh
      canvasW.value = W
      const targetW = Math.round(W * dpr)
      const targetH = Math.round(H * dpr)
      for (const c of [heatRef.value, fgRef.value]) {
        if (c.width !== targetW || c.height !== targetH) {
          c.width = targetW
          c.height = targetH
        }
        const ctx = c.getContext('2d')!
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      }
    }
  }

  if (liqMapRef.value?.parentElement) {
    const lmc = liqMapRef.value
    const parent = lmc.parentElement
    const lw = Math.floor(parent.clientWidth)
    const lh = Math.floor(parent.clientHeight)
    if (lw > 0 && lh > 0) {
      liqMapW = lw; liqMapH = lh
      const targetW = Math.round(lw * dpr)
      const targetH = Math.round(lh * dpr)
      if (lmc.width !== targetW || lmc.height !== targetH) {
        lmc.width = targetW
        lmc.height = targetH
      }
      const lctx = lmc.getContext('2d')!
      lctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
  }
}

let bootSeq = 0
let unmounted = false
let pendingEng: Engine | null = null

async function boot(){
  const myBoot = ++bootSeq
  booting.value = true
  pendingEng?.dispose()
  engine.value?.dispose()
  engine.value = null
  wsOn.value = false
  price.value = 0
  chg24.value = 0
  depth.value = 0
  topWall.value = 0
  nearestBidWall.value = 0
  nearestAskWall.value = 0
  hotZone.value = '—'
  heatR.emaMax = 1
  liqMapR.reset()

  const source = new MultiSource([new BinanceSource(), new HyperliquidSource(), new PhoenixSource()])
  const newEng = new Engine(sym.value, TF_CFG[tf.value], source)
  pendingEng = newEng
  await newEng.boot()

  if (unmounted || myBoot !== bootSeq) {
    newEng.dispose()
    return
  }
  pendingEng = null
  engine.value = newEng
  booting.value = false
  loop()
}

const zoomLevel = ref(5.0)
function onWheel(e: WheelEvent) {
  const delta = e.deltaY > 0 ? -0.1 : 0.1
  zoomLevel.value = clamp(zoomLevel.value + delta, 0.2, 5.0)
}

function zoomIn() { zoomLevel.value = clamp(zoomLevel.value + 0.2, 0.2, 5.0) }
function zoomOut() { zoomLevel.value = clamp(zoomLevel.value - 0.2, 0.2, 5.0) }
function resetZoom() { zoomLevel.value = 5.0 }

function loop(){
  cancelAnimationFrame(rafId)
  lastT = performance.now()
  const tick = (t:number) => {
    const dt = t - lastT; lastT = t
    rafId = requestAnimationFrame(tick)
    const eng = engine.value
    if(!eng || !heatRef.value || !fgRef.value) return
    if(W === 0 || H === 0) setupCanvases()
    if(W === 0 || H === 0) return

    wsOn.value = eng.wsOn
    if(eng.price > 0){
      price.value = price.value === 0 ? eng.price : smoothExp(price.value, eng.price, dt, 250)
      chg24.value = smoothExp(chg24.value, eng.change24h, dt, 400)
    }
    depth.value = eng.depth
    topWall.value = eng.topWall
    nearestBidWall.value = eng.nearestBidWall
    nearestAskWall.value = eng.nearestAskWall
    latency.value = eng.latency

    const { minP, maxP } = eng.model.raw()
    if(maxP <= minP) return

    const nowMs = Date.now()
    const tEnd = nowMs
    const tStart = tEnd - eng.tf.spanMs

    // Apply zoom level to the viewport centered on the current price
    const rawRange = maxP - minP
    const centerP = price.value > 0 ? price.value : (minP + rawRange / 2)
    const zoomedRange = rawRange / zoomLevel.value
    
    let vMin = centerP - zoomedRange / 2
    let vMax = centerP + zoomedRange / 2
    const padAbs = (vMax - vMin) * eng.tf.padPct

    const vp = buildViewport(W, H, vMin - padAbs, vMax + padAbs, tStart, tEnd)

    const hCtx = heatRef.value.getContext('2d')!
    const fCtx = fgRef.value.getContext('2d')!
    hCtx.clearRect(0, 0, W, H)
    fCtx.clearRect(0, 0, W, H)

    heatR.render(hCtx, vp, eng.model, intensity.value)
    overR.render(fCtx, vp, eng.candles.all(), eng.tf.candleMs, price.value, hov, fmtAxis, eng.model.hotZonePrice())
    
    if(liqMapRef.value){
      if(liqMapW === 0 || liqMapH === 0) setupCanvases()
      if(liqMapW > 0 && liqMapH > 0) {
        liqMapR.render(liqMapRef.value, eng.model, price.value, LUT)
        if (liqMapR.lastNBins > 0 && liqMapR.lastCurIdx >= 0) {
          liqMapPriceX.value = clamp((liqMapR.lastCurIdx / liqMapR.lastNBins) * 100, 0, 100)
        }
      }
    }
    hotZone.value = eng.model.hotZonePrice() > 0 ? fmtAxis(eng.model.hotZonePrice()) : '—'

    if(hov.on){
      const hP = vp.maxP - (hov.y - vp.padT) / vp.chartH * vp.rangeP
      hov.price = fmtAxis(hP)
      if(price.value > 0){
        const d = (hP - price.value) / price.value * 100
        hov.dist = (d>=0?'+':'') + d.toFixed(2) + '%'
        hov.distCls = d>=0 ? 'p' : 'n'
      }
      
      const raw = eng.model.raw()
      const pbH = clamp(Math.floor((hP - raw.minP) / (raw.maxP - raw.minP) * raw.nP), 0, raw.nP-1)
      const tbH = clamp(Math.floor((hov.x - vp.padL) / vp.chartW * raw.nT), 0, raw.nT - 1)
      
      let liq = 0
      for(let tb=0; tb<raw.nT; tb++) liq += raw.grid[tb*raw.nP + pbH]
      
      const stepP = (raw.maxP - raw.minP) / raw.nP
      for(const pool of raw.pools){
        const pb = Math.floor((pool.p - raw.minP) / stepP)
        if(pb === pbH) liq += pool.usd
      }
      hov.liq = fmtCompact(liq)

      // Color dinámico según la celda bajo el cursor
      const cellVal = raw.grid[tbH * raw.nP + pbH]
      if(cellVal > 0){
        const norm = 1 / (heatR.emaMax * clamp(intensity.value, 0.3, 2.5))
        const f = clamp(cellVal * norm, 0, 1)
        const colorIdx = Math.floor(Math.pow(f, 0.55) * 255)
        const r = LUT[colorIdx * 4], g = LUT[colorIdx * 4 + 1], b = LUT[colorIdx * 4 + 2]
        hov.color = `rgb(${r},${g},${b})`
      } else {
        hov.color = '#fff'
      }
    }
  }
  rafId = requestAnimationFrame(tick)
}

function onMove(e:MouseEvent){
  const r = (rootRef.value?.querySelector('.liq-body') as HTMLElement)?.getBoundingClientRect()
  if(!r) return
  hov.on = true
  hov.x = e.clientX - r.left
  hov.y = e.clientY - r.top
}
function onLeave(){ hov.on = false }

function onLiqMove(e:MouseEvent){
  const el = liqMapRef.value?.parentElement
  if(!el) return
  const r = el.getBoundingClientRect()
  const rx = e.clientX - r.left
  const ry = e.clientY - r.top

  const { lastNBins, lastStep, lastMinP, lastCurIdx, binsLongs, binsShorts } = liqMapR
  if(!lastNBins || !lastStep) { liqHov.on = false; return }

  const dpr = Math.min(window.devicePixelRatio||1, 2)
  const canvasW = (liqMapRef.value?.width || 0) / dpr
  const binW = canvasW / lastNBins
  const idx = Math.floor(rx / binW)
  if(idx < 0 || idx >= lastNBins) { liqHov.on = false; return }

  const longs  = binsLongs[idx]  || 0
  const shorts = binsShorts[idx] || 0
  const total  = longs + shorts
  if(total <= 0) { liqHov.on = false; return }

  const binPrice = lastMinP + (idx + 0.5) * lastStep
  const isLong   = idx < lastCurIdx

  liqHov.on      = true
  liqHov.x       = rx
  liqHov.y       = ry
  liqHov.isLong  = isLong
  liqHov.price   = fmtPrice(binPrice)
  liqHov.liq     = fmtCompact(total)

  if(price.value > 0){
    const d = (binPrice - price.value) / price.value * 100
    liqHov.dist    = (d >= 0 ? '+' : '') + d.toFixed(2) + '%'
    liqHov.distCls = d >= 0 ? 'p' : 'n'
  }
}
function onLiqLeave(){ liqHov.on = false }

let resizeObs: ResizeObserver | null = null
watch([sym, tf], boot)
onMounted(async () => {
  setupCanvases()
  window.addEventListener('resize', setupCanvases)
  if (typeof ResizeObserver !== 'undefined') {
    resizeObs = new ResizeObserver(() => setupCanvases())
    if (heatRef.value?.parentElement) resizeObs.observe(heatRef.value.parentElement)
    if (liqMapRef.value?.parentElement) resizeObs.observe(liqMapRef.value.parentElement)
  }
  await boot()
})
onBeforeUnmount(() => {
  unmounted = true
  bootSeq++
  pendingEng?.dispose()
  engine.value?.dispose()
  cancelAnimationFrame(rafId)
  resizeObs?.disconnect()
  window.removeEventListener('resize', setupCanvases)
})
</script>

<style scoped>
@keyframes spin { to { transform:rotate(360deg); } }
.animate-spin { animation:spin 1s linear infinite; }
.fade-enter-active,.fade-leave-active { transition:opacity .35s ease; }
.fade-enter-from,.fade-leave-to { opacity:0; }
</style>
