<template>
  <section class="min-h-full px-4 sm:px-6 py-4 space-y-5 text-zinc-100">
    <!-- Architecture Status Banner -->
    <div class="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
      <div class="flex items-center gap-2">
        <span class="px-2 py-0.5 rounded bg-emerald-400 text-[#090B0F] font-mono font-extrabold text-[10px] uppercase">SOLANA ATTESTATION SERVICE</span>
        <span class="text-emerald-200 font-medium">
          Phoenix CLOB fills & PnL read live from Solana Mainnet. Composable Trust PDAs anchor on Official Solana Attestation Service (<code class="text-emerald-300">22zoJMtd…4BdG</code> · Devnet).
        </span>
      </div>
      <span class="text-[11px] font-mono text-emerald-300/80">SAS v1 · Zero Custom Contracts</span>
    </div>

    <!-- Header & Live Wallet Audit Input -->
    <div class="rounded-2xl bg-[#0D1017] border border-white/[0.08] p-5 space-y-4">
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div class="flex items-center gap-2 flex-wrap">
            <h1 class="text-lg sm:text-xl font-bold text-white tracking-tight">Phoenix Agent Auditor & SAS Registry</h1>
            <span class="px-2 py-0.5 rounded-md bg-blue-500/15 border border-blue-500/30 text-[10px] font-mono font-bold text-blue-300">
              ON-CHAIN SCORING
            </span>
            <span class="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-mono font-bold text-emerald-300">
              OFFICIAL SAS PDA
            </span>
          </div>
          <p class="text-xs text-zinc-400 mt-1">
            Audit any Solana agent or trader on Phoenix CLOB, compute a deterministic 0–100 Trust Score, and issue an official Solana Attestation Service (SAS) PDA readable by any on-chain vault or router.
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
        <span class="text-zinc-500">Quick Live Mainnet Audit:</span>
        <button
          @click="quickAudit('G1ETRKzCnWB5Moa78Vph6pu5SZynbJQNW3a1y2xLegR', 'Apex Alpha Vault')"
          class="px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-zinc-300 transition-colors"
        >
          G1ET…LegR ($2.3M Whale)
        </button>
        <button
          @click="quickAudit('332xM3WW4ekckVhgLpRExdxoLw9byXgLtN8LNZVV4Uxt', 'TargetsFi Builder Desk')"
          class="px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-zinc-300 transition-colors"
        >
          332x…4Uxt (Builder Desk)
        </button>
      </div>

      <div v-if="auditError" class="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs font-mono text-rose-300">
        {{ auditError }}
      </div>
    </div>

    <!-- Audited Result + Official SAS Attestation PDA Card -->
    <div v-if="auditResult" class="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <!-- Left: Score Breakdown (7 cols) -->
      <div class="lg:col-span-7 rounded-2xl bg-[#0D1017] border border-white/[0.08] p-5 space-y-4">
        <div class="flex items-start justify-between gap-3">
          <div>
            <p class="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Live On-Chain Mainnet Breakdown</p>
            <h2 class="text-base font-bold text-white font-mono mt-0.5 break-all">{{ auditResult.wallet }}</h2>
          </div>
          <div class="text-right shrink-0">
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

      <!-- Right: Official SAS Attestation PDA Card (5 cols) -->
      <div class="lg:col-span-5 rounded-2xl bg-gradient-to-br from-[#101624] via-[#0D1017] to-[#0A1412] border border-emerald-500/30 p-5 flex flex-col justify-between gap-4 relative overflow-hidden">
        <div class="space-y-3">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <img src="/logos/targetsfi-blanco.png" alt="TargetsFi" class="w-5 h-5 object-contain" />
              <span class="text-xs font-bold tracking-tight text-white">SOLANA ATTESTATION PDA</span>
            </div>
            <span
              class="px-2 py-0.5 rounded text-[9.5px] font-mono font-bold border"
              :class="onChainPda?.exists
                ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                : 'bg-blue-500/20 border-blue-400/40 text-blue-300'"
            >
              {{ onChainPda?.exists ? 'SAS PDA ACTIVE ✓' : 'SAS · TFX_AGENT_V1' }}
            </span>
          </div>

          <div class="rounded-xl bg-[#090B0F]/80 border border-white/[0.08] p-3.5 space-y-2 font-mono text-xs">
            <div class="flex justify-between items-center gap-2">
              <span class="text-zinc-500">Agent / Alias</span>
              <input
                v-model="agentAliasInput"
                type="text"
                placeholder="Agent Name…"
                class="bg-transparent text-right text-white font-bold outline-none border-b border-white/10 focus:border-emerald-400 w-40"
              />
            </div>
            <div class="flex justify-between">
              <span class="text-zinc-500">SAS Program</span>
              <a
                href="https://solscan.io/account/22zoJMtdu4tQc2PzL74ZUT7FrwgB1Udec8DdW4yw4BdG?cluster=devnet"
                target="_blank"
                rel="noopener noreferrer"
                class="text-zinc-300 hover:text-white underline"
              >
                22zo…4BdG ↗
              </a>
            </div>
            <div v-if="onChainPda?.pda" class="flex justify-between items-center">
              <span class="text-zinc-500">Attestation PDA</span>
              <a
                :href="onChainPda.pdaExplorerUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="text-emerald-300 hover:text-emerald-200 underline"
              >
                {{ shortAddr(onChainPda.pda) }} ↗
              </a>
            </div>
            <div class="flex justify-between">
              <span class="text-zinc-500">SHA-256 Digest</span>
              <span class="text-blue-300">{{ auditResult.auditHashHex.slice(0, 12) }}…{{ auditResult.auditHashHex.slice(-6) }}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-zinc-500">Rating</span>
              <span class="font-bold" :class="tierColor(auditResult.trustScore)">{{ auditResult.tier }} ({{ auditResult.trustScore }}/100)</span>
            </div>
            <div class="flex justify-between">
              <span class="text-zinc-500">Verified Fills</span>
              <span class="text-zinc-200">{{ auditResult.rawFillsCount.toLocaleString('en-US') }} on Phoenix CLOB</span>
            </div>
          </div>

          <div v-if="attestStatusMsg" class="px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[11px] font-mono text-emerald-300 space-y-1">
            <div>{{ attestStatusMsg }}</div>
            <div class="flex flex-wrap gap-3">
              <a
                v-if="lastTxExplorerUrl"
                :href="lastTxExplorerUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="text-blue-300 hover:text-blue-200 underline"
              >
                Solscan TX ↗
              </a>
              <a
                v-if="onChainPda?.pdaExplorerUrl"
                :href="onChainPda.pdaExplorerUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="text-emerald-300 hover:text-emerald-200 underline"
              >
                SAS PDA Account ↗
              </a>
            </div>
          </div>
          <div v-if="attestErrorMsg" class="px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] font-mono text-amber-200">
            {{ attestErrorMsg }}
          </div>
        </div>

        <div class="space-y-2">
          <button
            @click="anchorOnDevnet"
            :disabled="anchoring"
            class="w-full h-10 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-[#090B0F] text-xs font-extrabold transition-colors disabled:opacity-50"
          >
            {{
              anchoring
                ? 'Anchoring SAS PDA on Solana Devnet…'
                : onChainPda?.exists
                  ? 'Refresh SAS Attestation PDA (Devnet) →'
                  : 'Anchor SAS Attestation PDA (Devnet) →'
            }}
          </button>
          <div class="grid grid-cols-3 gap-2">
            <button
              @click="signEd25519Proof"
              :disabled="signingProof"
              class="h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.08] text-[10.5px] font-mono text-zinc-200 transition-colors disabled:opacity-50"
            >
              {{ signingProof ? 'Signing…' : 'Ed25519 (0 Gas)' }}
            </button>
            <button
              @click="copyProofJson"
              class="h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.08] text-[10.5px] font-mono text-zinc-200 transition-colors"
            >
              {{ copiedJson ? 'Copied ✓' : 'Copy Proof' }}
            </button>
            <button
              @click="router.push({ path: '/portfolio', query: { ghost: auditResult.wallet } })"
              class="h-8 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/30 text-[10.5px] font-mono text-blue-300 transition-colors"
            >
              Ghost ↗
            </button>
          </div>

          <!-- Live SAS Attestation PDA On-Chain Decoder & Verifier -->
          <form @submit.prevent="verifyPdaOnChain" class="pt-2 border-t border-white/[0.07] space-y-1.5">
            <div class="flex items-center gap-1.5">
              <input
                v-model="verifyPdaInput"
                type="text"
                placeholder="Verify SAS Attestation PDA Address (Devnet)…"
                class="flex-1 h-8 px-2.5 rounded-lg bg-[#090B0F] border border-white/[0.1] focus:border-emerald-400/60 outline-none text-[10.5px] font-mono text-white placeholder-zinc-500"
              />
              <button
                type="submit"
                :disabled="verifyingPda"
                class="h-8 px-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.1] text-[10.5px] font-mono font-bold text-zinc-100 disabled:opacity-50"
              >
                {{ verifyingPda ? '…' : 'Verify PDA' }}
              </button>
            </div>
            <div v-if="verifiedPdaResult" class="px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[10.5px] font-mono text-emerald-300">
              SAS PDA VERIFIED ✓ · Agent {{ shortAddr(verifiedPdaResult.data.agentWallet) }} · Score {{ verifiedPdaResult.data.trustScore }}/100 ({{ verifiedPdaResult.data.tier }}) · Fills {{ verifiedPdaResult.data.verifiedFills }} · Auditor {{ shortAddr(verifiedPdaResult.data.auditor) }}
              <a :href="verifiedPdaResult.pdaExplorerUrl" target="_blank" rel="noopener noreferrer" class="underline text-blue-300 ml-1">Solscan ↗</a>
            </div>
            <div v-if="verifyPdaError" class="px-2.5 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-[10.5px] font-mono text-rose-300">
              {{ verifyPdaError }}
            </div>
          </form>
        </div>
      </div>
    </div>

    <!-- Agent Trust Tier Thermometer -->
    <div class="rounded-2xl bg-[#0D1017] border border-white/[0.08] p-4 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-xs font-bold text-white">Agent Trust Tier Scale (0–100)</span>
        <span v-if="auditResult" class="text-[11px] font-mono text-zinc-400">
          Active: <strong class="text-white">{{ auditResult.tier }}</strong> ({{ auditResult.trustScore }}/100)
        </span>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-4 gap-2">
        <div
          class="p-2.5 rounded-xl border transition-all"
          :class="auditResult && auditResult.trustScore >= 85 ? 'bg-emerald-500/15 border-emerald-400/60 ring-1 ring-emerald-400/40' : 'bg-[#090B0F] border-white/[0.06]'"
        >
          <div class="flex items-center justify-between text-[11px] font-mono font-bold text-emerald-300">
            <span>Tier S · 85–100</span>
            <span>Elite</span>
          </div>
          <p class="text-[10.5px] text-zinc-400 mt-1">Institutional · Very high risk-adjusted return and strict drawdown control.</p>
        </div>
        <div
          class="p-2.5 rounded-xl border transition-all"
          :class="auditResult && auditResult.trustScore >= 60 && auditResult.trustScore < 85 ? 'bg-sky-500/15 border-sky-400/60 ring-1 ring-sky-400/40' : 'bg-[#090B0F] border-white/[0.06]'"
        >
          <div class="flex items-center justify-between text-[11px] font-mono font-bold text-sky-300">
            <span>Tier A · 60–84</span>
            <span>Consistent</span>
          </div>
          <p class="text-[10.5px] text-zinc-400 mt-1">Profitable, disciplined long-term strategy with moderate volatility.</p>
        </div>
        <div
          class="p-2.5 rounded-xl border transition-all"
          :class="auditResult && auditResult.trustScore >= 45 && auditResult.trustScore < 60 ? 'bg-amber-500/15 border-amber-400/60 ring-1 ring-amber-400/40' : 'bg-[#090B0F] border-white/[0.06]'"
        >
          <div class="flex items-center justify-between text-[11px] font-mono font-bold text-amber-300">
            <span>Tier B · 45–59</span>
            <span>Developing</span>
          </div>
          <p class="text-[10.5px] text-zinc-400 mt-1">Capable of strong runs, but struggles in sideways/volatile markets.</p>
        </div>
        <div
          class="p-2.5 rounded-xl border transition-all"
          :class="auditResult && auditResult.trustScore < 45 ? 'bg-rose-500/15 border-rose-400/60 ring-1 ring-rose-400/40' : 'bg-[#090B0F] border-white/[0.06]'"
        >
          <div class="flex items-center justify-between text-[11px] font-mono font-bold text-rose-300">
            <span>Tier C · 0–44</span>
            <span>High Risk</span>
          </div>
          <p class="text-[10.5px] text-zinc-400 mt-1">Non-Viable · Impulsive or over-leveraged trading with high blowup risk.</p>
        </div>
      </div>
    </div>

    <!-- Audited Phoenix Agents Leaderboard -->
    <div class="rounded-2xl bg-[#0D1017] border border-white/[0.08] overflow-hidden">
      <div class="px-5 py-3.5 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 class="text-sm font-bold text-white">Verified Phoenix Agents Leaderboard</h2>
          <p class="text-[11px] text-zinc-500">Ranked by deterministic Trust Score (0–100). Attestations anchor into Official Solana Attestation Service PDAs.</p>
        </div>
        <span class="text-[11px] font-mono text-zinc-400">{{ sortedLeaderboard.length }} Audited Agents</span>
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
              <th class="py-2.5 px-3">Attestation</th>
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
              <td class="py-2.5 px-3 whitespace-nowrap">
                <span class="font-sans font-bold text-white">{{ row.name }}</span>
                <span class="text-[10px] text-zinc-500 ml-1.5">{{ shortAddr(row.wallet) }}</span>
              </td>
              <td class="py-2.5 px-3 font-extrabold text-sm" :class="tierColor(row.trustScore)">
                {{ row.trustScore }}
              </td>
              <td class="py-2.5 px-3">
                <span class="px-2 py-0.5 rounded text-[10px] font-bold border whitespace-nowrap" :class="tierBadgeClass(row.trustScore)">
                  {{ shortTierLabel(row.trustScore) }}
                </span>
              </td>
              <td class="py-2.5 px-3 text-white">{{ fmtUsd(row.equityUsd) }}</td>
              <td class="py-2.5 px-3" :class="row.realizedPnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'">
                {{ fmtSignedUsd(row.realizedPnlUsd) }}
              </td>
              <td class="py-2.5 px-3 text-blue-300">{{ Number(row.profitFactor || 0).toFixed(2) }}</td>
              <td class="py-2.5 px-3 text-zinc-200">{{ Number(row.winRatePct || 0).toFixed(1) }}%</td>
              <td class="py-2.5 px-3 whitespace-nowrap">
                <div class="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span
                    class="px-1.5 py-0.5 rounded text-[9.5px] font-bold whitespace-nowrap"
                    :class="row.pda
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-blue-500/15 text-blue-300'"
                  >
                    {{ row.pda ? 'SAS PDA ✓' : row.source }}
                  </span>
                  <a
                    v-if="row.pda"
                    :href="`https://solscan.io/account/${row.pda}?cluster=devnet`"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="px-1.5 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-[9.5px] font-bold transition-colors"
                  >
                    PDA ↗
                  </a>
                  <a
                    v-if="row.txUrl"
                    :href="row.txUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="px-1.5 py-0.5 rounded bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 text-[9.5px] font-bold transition-colors"
                  >
                    TX ↗
                  </a>
                  <button
                    v-if="row.pda"
                    @click="decodeRowPda(row)"
                    class="px-1.5 py-0.5 rounded bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 text-[9.5px] font-bold transition-colors"
                  >
                    Decode
                  </button>
                </div>
              </td>
              <td class="py-2.5 px-4 text-right whitespace-nowrap">
                <div class="inline-flex items-center gap-1.5 whitespace-nowrap">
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
                </div>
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
import {
  DEFAULT_AUDITOR_AUTHORITY,
  anchorAttestationOnDevnet,
  computeAuditHashBytes,
  fetchOnChainAttestation,
  signOffChainAttestationProof,
  verifySasAttestationPda,
} from '../core/phoenix/AgentAttestationService.js'
import { rustApi } from '../core/rust/targetsfiBridge.js'
import { useProtocolStore } from '../stores/protocol.js'
import { apiFetch } from '../core/api/sessionGuard.js'

const router = useRouter()
const protocolStore = useProtocolStore()
const LEADERBOARD_KEY = 'tfx_sas_agent_leaderboard_v4'

const DEFAULT_SEED_AGENTS = [
  {
    name: 'Apex Alpha Vault',
    wallet: 'G1ETRKzCnWB5Moa78Vph6pu5SZynbJQNW3a1y2xLegR',
    trustScore: 91,
    tier: 'Tier S · Elite / Institutional',
    equityUsd: 2302453.12,
    realizedPnlUsd: 786327.23,
    profitFactor: 6.29,
    winRatePct: 57.1,
    source: 'LIVE MAINNET',
    pda: 'B6S8tHKg7Zk2WqYCP79YNRkAS7GDRETCJCM49AXcLH9T',
    txUrl: 'https://solscan.io/tx/3CACAXz118UbCVdcuNNTMiN8NUeDELCixctfgzvL262eHDTNpoXTRh2yPKBrYuym33FERHxuGCtS789aBh1BD8q?cluster=devnet',
  },
  {
    name: 'Agent 5FiG…EXxh',
    wallet: '5FiG1F2BMEFzt1qH4FF1qdTsRo5NagK7tMELCKLCEXxh',
    trustScore: 62,
    tier: 'Tier A · Consistent',
    equityUsd: 586725.53,
    realizedPnlUsd: 1323.12,
    profitFactor: 1.08,
    winRatePct: 12.4,
    source: 'LIVE MAINNET',
    pda: 'GvDD2UTLgFzQgTESNBppEB1GXxcDXAaUi6dCVT2fbYsD',
    txUrl: 'https://solscan.io/tx/64qMoziofkCmtHXpXkViEe4mibpz3vAGbajc3ozF7BWDDWoheFzuw39wqGoLnhStGKXbbALs6nswLvCyqLZhwvXV?cluster=devnet',
  },
]

const walletInput = ref('')
const agentAliasInput = ref('')
const auditing = ref(false)
const auditError = ref('')
const auditResult = ref(null)
const onChainPda = ref(null)
const anchoring = ref(false)
const signingProof = ref(false)
const attestStatusMsg = ref('')
const attestErrorMsg = ref('')
const lastTxExplorerUrl = ref('')
const lastSignedProof = ref(null)
const copiedJson = ref(false)
const verifyPdaInput = ref('')
const verifyingPda = ref(false)
const verifiedPdaResult = ref(null)
const verifyPdaError = ref('')

function loadLeaderboard() {
  try {
    const saved = JSON.parse(localStorage.getItem(LEADERBOARD_KEY) || 'null')
    if (Array.isArray(saved) && saved.length > 0) {
      const seedByWallet = new Map(DEFAULT_SEED_AGENTS.map((a) => [a.wallet, a]))
      const filtered = saved
        .filter((r) => r?.wallet && r.wallet !== '332xM3WW4ekckVhgLpRExdxoLw9byXgLtN8LNZVV4Uxt')
        .map((r) => {
          const seed = seedByWallet.get(r.wallet)
          const txUrl = r.txUrl || (r.devnetTx ? `https://solscan.io/tx/${r.devnetTx}?cluster=devnet` : '') || seed?.txUrl || ''
          const score = Number(r.trustScore ?? seed?.trustScore ?? 0)
          const tier = String(r.tier || '').startsWith('Tier ')
            ? r.tier
            : (score >= 85 ? 'Tier S · Elite / Institutional' : score >= 60 ? 'Tier A · Consistent' : score >= 45 ? 'Tier B · Developing' : 'Tier C · High Risk / Non-Viable')
          return seed ? { ...seed, ...r, tier, pda: r.pda || seed.pda, txUrl } : { ...r, tier, txUrl }
        })
      if (filtered.length > 0) return filtered
    }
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
    total >= 85 ? 'Tier S · Elite / Institutional' :
    total >= 60 ? 'Tier A · Consistent' :
    total >= 45 ? 'Tier B · Developing' : 'Tier C · High Risk / Non-Viable'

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

let auditSeq = 0

async function auditWallet(aliasOverride = '') {
  const reqId = ++auditSeq
  auditError.value = ''
  attestStatusMsg.value = ''
  attestErrorMsg.value = ''
  lastTxExplorerUrl.value = ''
  lastSignedProof.value = null
  verifiedPdaResult.value = null
  verifyPdaError.value = ''
  verifyPdaInput.value = ''
  onChainPda.value = null

  const addr = walletInput.value.trim()
  if (!isValidSolanaAddress(addr)) {
    auditError.value = 'Enter a valid Solana Base58 wallet address.'
    return
  }

  auditing.value = true
  try {
    const authorityToCheck = protocolStore.walletAddress || DEFAULT_AUDITOR_AUTHORITY
    const [sync, acct, sasPda] = await Promise.all([
      fetchPhoenixWalletJournalSync(addr, { skipAccountState: true }),
      fetchLivePhoenixAccountState(addr),
      fetchOnChainAttestation(addr, { authority: authorityToCheck }).catch(() => null),
    ])
    if (reqId !== auditSeq) return

    const rustMetrics = await rustApi
      .computeJournalMetrics(
        (sync.trades || []).map((t) => ({
          id: String(t.id),
          pnl_usd: Number(t.pnl || 0),
          risk_usd: Math.max(0, Number(t.sizeUsd || 0) * 0.02),
          fees_usd: 0, // t.pnl already net of fees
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

    const digest = await computeAuditHashBytes({
      wallet: addr,
      trustScore: scored.trustScore,
      rawFillsCount: Number(sync.rawFillsCount || 0),
      realizedPnlUsd: Number(sync.netPnlUsd || 0),
      profitFactor: pf,
      winRatePct,
    })

    agentAliasInput.value = aliasOverride || `Agent ${addr.slice(0, 4)}…${addr.slice(-4)}`
    onChainPda.value = sasPda
    if (sasPda?.pda) {
      verifyPdaInput.value = sasPda.pda
    }
    auditResult.value = {
      wallet: addr,
      auditHashHex: digest.hex,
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
    upsertLeaderboardEntry({ pda: sasPda?.exists ? sasPda.pda : '' })
  } catch (err) {
    if (reqId !== auditSeq) return
    auditError.value = err?.message || 'Unable to audit wallet on Phoenix CLOB.'
  } finally {
    if (reqId === auditSeq) auditing.value = false
  }
}

function quickAudit(addr, alias) {
  walletInput.value = addr
  auditWallet(alias)
}

function upsertLeaderboardEntry(extra = {}) {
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
    source: 'LIVE MAINNET',
    auditHashHex: auditResult.value.auditHashHex,
    ...extra,
  }
  leaderboard.value = [entry, ...leaderboard.value.filter((r) => r.wallet !== entry.wallet)]
  try {
    localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(leaderboard.value))
  } catch {}
  const hasVerifiableProof = Boolean(entry.pda || (entry.ed25519Proof && entry.signedMessage && entry.auditor))
  if (typeof window !== 'undefined' && hasVerifiableProof) {
    apiFetch('/api/agents-leaderboard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...entry,
        ed25519Signature: entry.ed25519Proof || undefined,
      }),
    }).catch(() => {})
  }
}

async function anchorOnDevnet() {
  if (!auditResult.value) return
  attestStatusMsg.value = ''
  attestErrorMsg.value = ''
  lastTxExplorerUrl.value = ''

  const ready = await protocolStore.ensureWalletSigner()
  if (!ready || !protocolStore.walletAddress) {
    protocolStore.openWalletModal()
    return
  }

  anchoring.value = true
  try {
    const res = await anchorAttestationOnDevnet({
      auditor: protocolStore.walletAddress,
      agentWallet: auditResult.value.wallet,
      metrics: auditResult.value,
      providerId: protocolStore.walletProvider || 'auto',
    })
    lastTxExplorerUrl.value = res.explorerUrl
    verifyPdaInput.value = res.pda
    onChainPda.value = {
      exists: true,
      pda: res.pda,
      credentialPda: res.credentialPda,
      schemaPda: res.schemaPda,
      pdaExplorerUrl: res.pdaExplorerUrl,
    }
    attestStatusMsg.value = `Official SAS Attestation PDA ${res.mode === 'sas-refresh' ? 'refreshed' : 'created'} (${shortAddr(res.pda)}) ✓`
    upsertLeaderboardEntry({ pda: res.pda, devnetTx: res.signature, txUrl: res.explorerUrl })
    await verifyPdaOnChain()
  } catch (err) {
    attestErrorMsg.value = err?.message || 'Unable to anchor SAS PDA on Solana Devnet (ensure wallet has ~0.005 Devnet SOL for PDA rent).'
  } finally {
    anchoring.value = false
  }
}

let verifyPdaSeq = 0

async function decodeRowPda(row) {
  if (!row?.pda) return
  const needsAudit = row.wallet && auditResult.value?.wallet !== row.wallet
  if (needsAudit) {
    quickAudit(row.wallet, row.name)
  }
  verifyPdaInput.value = row.pda
  await verifyPdaOnChain()
  if (typeof window !== 'undefined') {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
}

async function verifyPdaOnChain() {
  const reqId = ++verifyPdaSeq
  verifyPdaError.value = ''
  verifiedPdaResult.value = null
  const pdaAddr = verifyPdaInput.value.trim()
  if (!pdaAddr) return
  verifyingPda.value = true
  try {
    const res = await verifySasAttestationPda(pdaAddr)
    if (reqId !== verifyPdaSeq) return
    verifiedPdaResult.value = res
  } catch (err) {
    if (reqId !== verifyPdaSeq) return
    verifyPdaError.value = err?.message || 'SAS Attestation PDA not yet created on Solana Devnet.'
  } finally {
    if (reqId === verifyPdaSeq) verifyingPda.value = false
  }
}

async function signEd25519Proof() {
  if (!auditResult.value) return
  attestStatusMsg.value = ''
  attestErrorMsg.value = ''

  const ready = await protocolStore.ensureWalletSigner()
  if (!ready || !protocolStore.walletAddress) {
    protocolStore.openWalletModal()
    return
  }

  signingProof.value = true
  try {
    const proof = await signOffChainAttestationProof({
      agentWallet: auditResult.value.wallet,
      alias: agentAliasInput.value,
      metrics: auditResult.value,
      providerId: protocolStore.walletProvider || 'auto',
    })
    lastSignedProof.value = proof
    upsertLeaderboardEntry({
      ed25519Proof: proof.ed25519SignatureBase58,
      signedMessage: proof.signedMessage,
      auditor: protocolStore.walletAddress,
    })
    attestStatusMsg.value = `Ed25519 Proof Signed (${proof.ed25519SignatureBase58.slice(0, 10)}…) · 0 Gas ✓`
  } catch (err) {
    attestErrorMsg.value = err?.message || 'Wallet cancelled or does not support signMessage.'
  } finally {
    signingProof.value = false
  }
}

async function copyProofJson() {
  if (!auditResult.value) return
  try {
    const payload = lastSignedProof.value || {
      protocol: 'SOLANA_ATTESTATION_SERVICE',
      sasProgramId: '22zoJMtdu4tQc2PzL74ZUT7FrwgB1Udec8DdW4yw4BdG',
      alias: agentAliasInput.value,
      sasAttestationPda: onChainPda.value?.pda || null,
      ...auditResult.value,
    }
    await navigator.clipboard.writeText(JSON.stringify(payload, null, 2))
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

function shortTierLabel(score) {
  const s = Number(score || 0)
  if (s >= 85) return 'Elite'
  if (s >= 60) return 'Consistent'
  if (s >= 45) return 'Developing'
  return 'High Risk'
}

function tierBadgeClass(score) {
  if (score >= 85) return 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
  if (score >= 60) return 'bg-sky-500/15 border-sky-400/40 text-sky-300'
  if (score >= 45) return 'bg-amber-500/15 border-amber-400/40 text-amber-300'
  return 'bg-rose-500/15 border-rose-400/40 text-rose-300'
}

// Search input starts empty; user triggers audit manually or via Leaderboard / quick-fill chips.
onMounted(async () => {
  try {
    const res = await apiFetch('/api/agents-leaderboard')
    if (!res.ok) return
    const data = await res.json()
    if (Array.isArray(data?.agents) && data.agents.length > 0) {
      const byWallet = new Map(leaderboard.value.map((r) => [r.wallet, r]))
      for (const a of data.agents) {
        if (!a?.wallet || a.wallet === '332xM3WW4ekckVhgLpRExdxoLw9byXgLtN8LNZVV4Uxt') continue
        const prev = byWallet.get(a.wallet)
        byWallet.set(a.wallet, prev ? { ...a, ...prev, pda: prev.pda || a.pda, txUrl: prev.txUrl || a.txUrl } : a)
      }
      leaderboard.value = Array.from(byWallet.values())
    }
  } catch {}
})
</script>
