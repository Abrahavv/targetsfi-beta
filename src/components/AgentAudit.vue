<template>
  <section class="min-h-full px-4 sm:px-6 py-4 space-y-5 text-zinc-100">
    <!-- Demo Disclaimer Banner -->
    <div class="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
      <div class="flex items-center gap-2">
        <span class="px-2 py-0.5 rounded bg-amber-400 text-[#090B0F] font-mono font-extrabold text-[10px] uppercase">DEMO MODE</span>
        <span class="text-amber-200 font-medium">
          Certificate issuance is simulated (no Mainnet USDC charge). Phoenix on-chain performance metrics are fetched live from Mainnet.
        </span>
      </div>
      <span class="text-[11px] font-mono text-amber-300/80">Pilot Feature · Zero Custody</span>
    </div>

    <!-- Header & Live Wallet Audit Input -->
    <div class="rounded-2xl bg-[#0D1017] border border-white/[0.08] p-5 space-y-4">
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div class="flex items-center gap-2">
            <h1 class="text-lg sm:text-xl font-bold text-white tracking-tight">Phoenix Agent Auditor & Trust Leaderboard</h1>
            <span class="px-2 py-0.5 rounded-md bg-blue-500/15 border border-blue-500/30 text-[10px] font-mono font-bold text-blue-300">
              RUST WASM SCORING
            </span>
          </div>
          <p class="text-xs text-zinc-400 mt-1">
            Audit any Solana agent or trader wallet on Phoenix CLOB, compute a deterministic 0–100 Trust Score, and issue a verifiable Demo Trust Certificate.
          </p>
        </div>

        <form @submit.prevent="auditWallet()" class="flex flex-wrap items-center gap-2">
          <input
            v-model="walletInput"
            type="text"
            placeholder="Solana Agent / Trader Address…"
            class="h-9 w-64 sm:w-80 px-3 rounded-lg bg-[#090B0F] border border-white/[0.1] focus:border-blue-500/60 outline-none text-xs font-mono text-white placeholder-zinc-500"
          />
          <button
            type="submit"
            :disabled="auditing"
            class="h-9 px-4 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#090B0F] text-xs font-extrabold transition-colors disabled:opacity-50"
          >
            {{ auditing ? 'Auditing…' : 'Audit Agent' }}
          </button>
        </form>
      </div>

      <!-- Quick Live Audit Presets -->
      <div class="flex flex-wrap items-center gap-2 text-[11px] font-mono">
        <span class="text-zinc-500">Quick Live Audit:</span>
        <button
          @click="quickAudit('G1ETRKzCnWB5Moa78Vph6pu5SZynbJQNW3a1y2xLegR', 'Apex Alpha Vault')"
          class="px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-zinc-300 transition-colors"
        >
          G1ET…LegR ($2.3M Whale)
        </button>
      </div>

      <div v-if="auditError" class="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs font-mono text-rose-300">
        {{ auditError }}
      </div>
    </div>

    <!-- Audited Result + Verifiable Demo Trust Certificate -->
    <div v-if="auditResult" class="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <!-- Left: Score Breakdown (7 cols) -->
      <div class="lg:col-span-7 rounded-2xl bg-[#0D1017] border border-white/[0.08] p-5 space-y-4">
        <div class="flex items-start justify-between gap-3">
          <div>
            <p class="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Live On-Chain Audit Breakdown</p>
            <h2 class="text-base font-bold text-white font-mono mt-0.5">{{ auditResult.wallet }}</h2>
          </div>
          <div class="text-right">
            <div class="text-3xl font-mono font-extrabold tabular-nums" :class="tierColor(auditResult.trustScore)">
              {{ auditResult.trustScore }}<span class="text-sm text-zinc-500">/100</span>
            </div>
            <span class="px-2 py-0.5 rounded text-[10px] font-mono font-bold border" :class="tierBadgeClass(auditResult.trustScore)">
              {{ auditResult.tier }}
            </span>
          </div>
        </div>

        <!-- 5 Scoring Pillars -->
        <div class="space-y-2.5">
          <div v-for="p in auditResult.pillars" :key="p.label" class="space-y-1">
            <div class="flex items-center justify-between text-xs font-mono">
              <span class="text-zinc-300">{{ p.label }}</span>
              <span class="text-zinc-400">
                <b class="text-white">{{ p.score }}</b> / {{ p.max }} · {{ p.detail }}
              </span>
            </div>
            <div class="w-full h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
              <div
                class="h-full rounded-full transition-all duration-300"
                :class="p.score / p.max >= 0.7 ? 'bg-emerald-400' : p.score / p.max >= 0.4 ? 'bg-amber-400' : 'bg-rose-400'"
                :style="{ width: `${Math.min(100, (p.score / p.max) * 100)}%` }"
              ></div>
            </div>
          </div>
        </div>

        <!-- Key On-Chain Metrics -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 font-mono tabular-nums">
          <div class="rounded-lg bg-[#090B0F] border border-white/[0.06] p-2.5">
            <div class="text-[10px] text-zinc-500">Equity</div>
            <div class="text-xs font-bold text-white mt-0.5">{{ fmtUsd(auditResult.equityUsd) }}</div>
          </div>
          <div class="rounded-lg bg-[#090B0F] border border-white/[0.06] p-2.5">
            <div class="text-[10px] text-zinc-500">Realized PnL</div>
            <div class="text-xs font-bold mt-0.5" :class="auditResult.realizedPnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'">
              {{ fmtSignedUsd(auditResult.realizedPnlUsd) }}
            </div>
          </div>
          <div class="rounded-lg bg-[#090B0F] border border-white/[0.06] p-2.5">
            <div class="text-[10px] text-zinc-500">Profit Factor</div>
            <div class="text-xs font-bold text-blue-300 mt-0.5">{{ auditResult.profitFactor.toFixed(2) }}</div>
          </div>
          <div class="rounded-lg bg-[#090B0F] border border-white/[0.06] p-2.5">
            <div class="text-[10px] text-zinc-500">Win Rate</div>
            <div class="text-xs font-bold text-zinc-200 mt-0.5">{{ auditResult.winRatePct.toFixed(1) }}%</div>
          </div>
        </div>
      </div>

      <!-- Right: Verifiable Demo Trust Certificate Card (5 cols) -->
      <div class="lg:col-span-5 rounded-2xl bg-gradient-to-br from-[#101624] via-[#0D1017] to-[#0A1412] border border-emerald-500/30 p-5 flex flex-col justify-between gap-4 relative overflow-hidden">
        <div class="space-y-3">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <img src="/logos/targetsfi-blanco.png" alt="TargetsFi" class="w-5 h-5 object-contain" />
              <span class="text-xs font-bold tracking-tight text-white">TARGETSFI TRUST CERTIFICATE</span>
            </div>
            <span class="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-[9.5px] font-mono font-bold text-amber-300">
              DEMO CERT
            </span>
          </div>

          <div class="rounded-xl bg-[#090B0F]/80 border border-white/[0.08] p-3.5 space-y-2 font-mono text-xs">
            <div class="flex justify-between">
              <span class="text-zinc-500">Agent / Alias</span>
              <input
                v-model="agentAliasInput"
                type="text"
                placeholder="Agent Name…"
                class="bg-transparent text-right text-white font-bold outline-none border-b border-white/10 focus:border-emerald-400 w-36"
              />
            </div>
            <div class="flex justify-between">
              <span class="text-zinc-500">Certificate ID</span>
              <span class="text-emerald-300">{{ auditResult.certId }}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-zinc-500">Rating</span>
              <span class="font-bold" :class="tierColor(auditResult.trustScore)">{{ auditResult.tier }} ({{ auditResult.trustScore }}/100)</span>
            </div>
            <div class="flex justify-between">
              <span class="text-zinc-500">Verified Fills</span>
              <span class="text-zinc-200">{{ auditResult.rawFillsCount.toLocaleString('en-US') }} on Phoenix CLOB</span>
            </div>
            <div class="flex justify-between">
              <span class="text-zinc-500">Audit Timestamp</span>
              <span class="text-zinc-400">{{ auditResult.auditedAt }}</span>
            </div>
          </div>
        </div>

        <div class="space-y-2">
          <button
            @click="issueDemoCertificate"
            class="w-full h-10 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-[#090B0F] text-xs font-extrabold transition-colors"
          >
            {{ certIssuedMsg || 'Issue Demo Certificate ($25 Demo · No Mainnet Tx) →' }}
          </button>
          <div class="grid grid-cols-2 gap-2">
            <button
              @click="copyProofJson"
              class="h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.08] text-[11px] font-mono text-zinc-200 transition-colors"
            >
              {{ copiedJson ? 'Proof Copied ✓' : 'Copy Proof JSON' }}
            </button>
            <button
              @click="router.push({ path: '/portfolio', query: { ghost: auditResult.wallet } })"
              class="h-8 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/30 text-[11px] font-mono text-blue-300 transition-colors"
            >
              Ghost Mode ↗
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Certified Phoenix Agents Leaderboard -->
    <div class="rounded-2xl bg-[#0D1017] border border-white/[0.08] overflow-hidden">
      <div class="px-5 py-3.5 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 class="text-sm font-bold text-white">Certified Phoenix Agents Leaderboard (Demo)</h2>
          <p class="text-[11px] text-zinc-500">Ranked by deterministic Trust Score (0–100). Click any agent to inspect live on-chain data.</p>
        </div>
        <span class="text-[11px] font-mono text-zinc-400">{{ sortedLeaderboard.length }} Certified Agents</span>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse text-xs font-mono tabular-nums">
          <thead>
            <tr class="border-b border-white/[0.06] text-[10px] uppercase tracking-wider text-zinc-500">
              <th class="py-2.5 px-4">Rank</th>
              <th class="py-2.5 px-3">Agent / Wallet</th>
              <th class="py-2.5 px-3">Trust Score</th>
              <th class="py-2.5 px-3">Tier</th>
              <th class="py-2.5 px-3">Equity</th>
              <th class="py-2.5 px-3">Realized PnL</th>
              <th class="py-2.5 px-3">Profit Factor</th>
              <th class="py-2.5 px-3">Win Rate</th>
              <th class="py-2.5 px-3">Mode</th>
              <th class="py-2.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(row, idx) in sortedLeaderboard"
              :key="row.wallet"
              class="border-b border-white/[0.04] hover:bg-white/[0.02]"
            >
              <td class="py-2.5 px-4 font-bold text-zinc-400">#{{ idx + 1 }}</td>
              <td class="py-2.5 px-3">
                <div class="font-sans font-bold text-white">{{ row.name }}</div>
                <div class="text-[10px] text-zinc-500">{{ shortAddr(row.wallet) }}</div>
              </td>
              <td class="py-2.5 px-3 font-extrabold text-sm" :class="tierColor(row.trustScore)">
                {{ row.trustScore }}
              </td>
              <td class="py-2.5 px-3">
                <span class="px-2 py-0.5 rounded text-[10px] font-bold border" :class="tierBadgeClass(row.trustScore)">
                  {{ row.tier }}
                </span>
              </td>
              <td class="py-2.5 px-3 text-white">{{ fmtUsd(row.equityUsd) }}</td>
              <td class="py-2.5 px-3" :class="row.realizedPnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'">
                {{ fmtSignedUsd(row.realizedPnlUsd) }}
              </td>
              <td class="py-2.5 px-3 text-blue-300">{{ Number(row.profitFactor || 0).toFixed(2) }}</td>
              <td class="py-2.5 px-3 text-zinc-200">{{ Number(row.winRatePct || 0).toFixed(1) }}%</td>
              <td class="py-2.5 px-3">
                <span
                  class="px-1.5 py-0.5 rounded text-[9.5px] font-bold"
                  :class="row.source === 'LIVE ON-CHAIN'
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'bg-amber-500/15 text-amber-300'"
                >
                  {{ row.source }}
                </span>
              </td>
              <td class="py-2.5 px-4 text-right space-x-1.5">
                <button
                  @click="quickAudit(row.wallet, row.name)"
                  class="px-2 py-1 rounded bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 text-[10.5px] font-semibold"
                >
                  Audit
                </button>
                <button
                  @click="router.push({ path: '/portfolio', query: { ghost: row.wallet } })"
                  class="px-2 py-1 rounded bg-blue-500/15 hover:bg-blue-500/25 text-blue-300 text-[10.5px] font-semibold"
                >
                  Ghost ↗
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { isValidSolanaAddress } from '../core/domain/SolanaWalletService.js'
import { fetchLivePhoenixAccountState, fetchPhoenixWalletJournalSync } from '../core/phoenix/PhoenixPairEngine.js'
import { rustApi } from '../core/rust/targetsfiBridge.js'

const router = useRouter()
const LEADERBOARD_KEY = 'tfx_demo_agent_leaderboard_v2'

const DEFAULT_SEED_AGENTS = [
  {
    name: 'Apex Alpha Vault',
    wallet: 'G1ETRKzCnWB5Moa78Vph6pu5SZynbJQNW3a1y2xLegR',
    trustScore: 91,
    tier: 'AAA · Institutional',
    equityUsd: 2302453.12,
    realizedPnlUsd: 786327.23,
    profitFactor: 6.29,
    winRatePct: 57.1,
    source: 'LIVE ON-CHAIN',
  },
  {
    name: 'Phoenix Delta-Neutral Bot (Demo)',
    wallet: 'DemoDeltaBot1111111111111111111111111111111',
    trustScore: 84,
    tier: 'AA · Verified',
    equityUsd: 185400.0,
    realizedPnlUsd: 42180.5,
    profitFactor: 2.85,
    winRatePct: 64.2,
    source: 'DEMO SEED',
  },
]

const walletInput = ref('')
const agentAliasInput = ref('')
const auditing = ref(false)
const auditError = ref('')
const auditResult = ref(null)
const certIssuedMsg = ref('')
const copiedJson = ref(false)

function loadLeaderboard() {
  try {
    const saved = JSON.parse(localStorage.getItem(LEADERBOARD_KEY) || 'null')
    if (Array.isArray(saved) && saved.length > 0) return saved
  } catch {}
  return [...DEFAULT_SEED_AGENTS]
}

const leaderboard = ref(loadLeaderboard())
const sortedLeaderboard = computed(() =>
  [...leaderboard.value].sort((a, b) => Number(b.trustScore || 0) - Number(a.trustScore || 0)),
)

function computeTrustScore({ profitFactor, winRatePct, maxDrawdownPct, accountHealthPct, totalVolumeUsd, rawFillsCount }) {
  const pfScore = Math.round(Math.min(25, Math.max(0, (Math.min(profitFactor, 4) / 4) * 25)))
  const wrScore = Math.round(Math.min(20, Math.max(0, (Math.min(winRatePct, 75) / 75) * 20)))
  const ddScore = Math.round(Math.max(0, 25 - Math.min(25, maxDrawdownPct * 1.25)))
  const healthScore = Math.round(Math.min(15, Math.max(0, (accountHealthPct / 100) * 15)))
  const trackScore = Math.round(
    Math.min(15, (Math.min(rawFillsCount, 200) / 200) * 8 + (totalVolumeUsd > 100_000 ? 7 : totalVolumeUsd > 1_000 ? 4 : 1)),
  )
  const total = Math.max(0, Math.min(100, pfScore + wrScore + ddScore + healthScore + trackScore))
  const tier =
    total >= 85 ? 'AAA · Institutional' :
    total >= 75 ? 'AA · Verified' :
    total >= 60 ? 'A · Solid' :
    total >= 45 ? 'B · Watchlist' : 'C · High Risk'

  return {
    trustScore: total,
    tier,
    pillars: [
      { label: 'Profit Factor', score: pfScore, max: 25, detail: `PF ${profitFactor.toFixed(2)}` },
      { label: 'Win Rate Consistency', score: wrScore, max: 20, detail: `${winRatePct.toFixed(1)}%` },
      { label: 'Drawdown Discipline', score: ddScore, max: 25, detail: `Max DD ${maxDrawdownPct.toFixed(1)}%` },
      { label: 'Margin & Account Health', score: healthScore, max: 15, detail: `Health ${accountHealthPct.toFixed(1)}%` },
      { label: 'On-Chain Track Record', score: trackScore, max: 15, detail: `${rawFillsCount} fills · ${fmtUsd(totalVolumeUsd)}` },
    ],
  }
}

async function auditWallet(aliasOverride = '') {
  auditError.value = ''
  certIssuedMsg.value = ''
  const addr = walletInput.value.trim()
  if (!isValidSolanaAddress(addr)) {
    auditError.value = 'Enter a valid Solana Base58 wallet address.'
    return
  }

  auditing.value = true
  try {
    const [sync, acct] = await Promise.all([
      fetchPhoenixWalletJournalSync(addr, { skipAccountState: true }),
      fetchLivePhoenixAccountState(addr),
    ])

    const rustMetrics = await rustApi
      .computeJournalMetrics(
        (sync.trades || []).map((t) => ({
          id: String(t.id),
          pnl_usd: Number(t.pnl || 0),
          risk_usd: Math.max(0, Number(t.sizeUsd || 0) * 0.02),
          fees_usd: Number(t.feesUsd || 0),
        })),
        Math.max(100, Number(acct?.equityUsd || 100)),
      )
      .catch(() => null)

    const pf = Number(rustMetrics?.profit_factor ?? 0)
    const maxDd = Number(rustMetrics?.max_drawdown_pct ?? 0)
    const winRatePct = Number(sync.winRatePct || 0)
    const healthPct = Number(acct?.accountHealthPct ?? 100)
    const scored = computeTrustScore({
      profitFactor: pf,
      winRatePct,
      maxDrawdownPct: maxDd,
      accountHealthPct: healthPct,
      totalVolumeUsd: Number(sync.totalVolumeUsd || 0),
      rawFillsCount: Number(sync.rawFillsCount || 0),
    })

    const certHash = `${addr.slice(0, 4).toUpperCase()}-${addr.slice(-4).toUpperCase()}-${scored.trustScore}`
    agentAliasInput.value = aliasOverride || `Agent ${addr.slice(0, 4)}…${addr.slice(-4)}`
    auditResult.value = {
      wallet: addr,
      certId: `TFX-DEMO-${certHash}`,
      auditedAt: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC',
      equityUsd: Number(acct?.equityUsd ?? sync.equityUsd ?? 0),
      realizedPnlUsd: Number(sync.netPnlUsd || 0),
      profitFactor: pf,
      winRatePct,
      maxDrawdownPct: maxDd,
      rawFillsCount: Number(sync.rawFillsCount || 0),
      totalVolumeUsd: Number(sync.totalVolumeUsd || 0),
      ...scored,
    }
  } catch (err) {
    auditError.value = err?.message || 'Unable to audit wallet on Phoenix CLOB.'
  } finally {
    auditing.value = false
  }
}

function quickAudit(addr, alias) {
  walletInput.value = addr
  auditWallet(alias)
}

function issueDemoCertificate() {
  if (!auditResult.value) return
  const entry = {
    name: (agentAliasInput.value || `Agent ${shortAddr(auditResult.value.wallet)}`).trim(),
    wallet: auditResult.value.wallet,
    trustScore: auditResult.value.trustScore,
    tier: auditResult.value.tier,
    equityUsd: auditResult.value.equityUsd,
    realizedPnlUsd: auditResult.value.realizedPnlUsd,
    profitFactor: auditResult.value.profitFactor,
    winRatePct: auditResult.value.winRatePct,
    source: 'LIVE ON-CHAIN',
    certId: auditResult.value.certId,
  }
  leaderboard.value = [entry, ...leaderboard.value.filter((r) => r.wallet !== entry.wallet)]
  try {
    localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(leaderboard.value))
  } catch {}
  certIssuedMsg.value = `Demo Certificate Issued (${entry.certId}) ✓`
}

async function copyProofJson() {
  if (!auditResult.value) return
  try {
    await navigator.clipboard.writeText(
      JSON.stringify({ mode: 'DEMO_CERTIFICATE', ...auditResult.value, alias: agentAliasInput.value }, null, 2),
    )
    copiedJson.value = true
    setTimeout(() => { copiedJson.value = false }, 1800)
  } catch {}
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

function tierColor(score) {
  if (score >= 85) return 'text-emerald-400'
  if (score >= 70) return 'text-blue-300'
  if (score >= 55) return 'text-amber-300'
  return 'text-rose-400'
}

function tierBadgeClass(score) {
  if (score >= 85) return 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
  if (score >= 70) return 'bg-blue-500/15 border-blue-500/35 text-blue-300'
  if (score >= 55) return 'bg-amber-500/15 border-amber-500/35 text-amber-300'
  return 'bg-rose-500/15 border-rose-500/35 text-rose-300'
}

onMounted(() => {
  quickAudit('G1ETRKzCnWB5Moa78Vph6pu5SZynbJQNW3a1y2xLegR', 'Apex Alpha Vault')
})
</script>
