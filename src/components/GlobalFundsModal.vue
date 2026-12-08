<template>
  <div
    v-if="protocolStore.fundsModalOpen"
    class="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    @mousedown.self="!busy && protocolStore.closeFundsModal()"
  >
    <div class="w-full max-w-md rounded-2xl bg-[#11151F] border border-white/[0.12] shadow-2xl overflow-hidden">
      <!-- Header + Tabs -->
      <div class="px-4 pt-4 pb-3 border-b border-white/[0.08] flex items-center justify-between">
        <div class="inline-flex p-0.5 rounded-xl bg-[#090B0F] border border-white/[0.08]">
          <button
            @click="protocolStore.fundsModalTab = 'deposit'"
            class="px-4 py-1.5 rounded-lg text-xs font-bold transition-colors"
            :class="protocolStore.fundsModalTab === 'deposit' ? 'bg-emerald-400 text-[#090B0F]' : 'text-zinc-400 hover:text-white'"
          >
            Deposit
          </button>
          <button
            @click="protocolStore.fundsModalTab = 'withdraw'"
            class="px-4 py-1.5 rounded-lg text-xs font-bold transition-colors"
            :class="protocolStore.fundsModalTab === 'withdraw' ? 'bg-white text-[#090B0F]' : 'text-zinc-400 hover:text-white'"
          >
            Withdraw
          </button>
        </div>
        <button
          @click="protocolStore.closeFundsModal()"
          class="w-7 h-7 rounded-lg hover:bg-white/[0.06] text-zinc-400 hover:text-white text-xs"
        >
          ✕
        </button>
      </div>

      <div class="p-4 space-y-4">
        <!-- Balances Summary -->
        <div class="grid grid-cols-2 gap-2.5 text-xs font-mono tabular-nums">
          <div class="p-2.5 rounded-xl bg-[#090B0F] border border-white/[0.07]">
            <div class="flex items-center justify-between gap-1">
              <span class="text-[10px] text-zinc-500 font-sans">Wallet USDC (Mainnet)</span>
              <button
                @click="protocolStore.refreshPhoenixFunds()"
                :disabled="busy"
                class="text-[10px] font-sans text-emerald-400 hover:text-emerald-300 disabled:opacity-40"
              >
                Refresh
              </button>
            </div>
            <span class="text-sm font-bold text-white">${{ protocolStore.walletUsdcBalance.toFixed(2) }}</span>
          </div>
          <div class="p-2.5 rounded-xl bg-[#090B0F] border border-white/[0.07]">
            <span class="text-[10px] text-zinc-500 font-sans block">Phoenix Withdrawable</span>
            <span class="text-sm font-bold text-emerald-400">${{ protocolStore.phoenixFreeCollateralUsd.toFixed(2) }}</span>
          </div>
        </div>

        <!-- Amount Input -->
        <div class="space-y-1.5">
          <div class="flex items-center justify-between text-[11px] text-zinc-400">
            <span>{{ protocolStore.fundsModalTab === 'deposit' ? 'Deposit amount (USDC)' : 'Withdraw amount (USDC)' }}</span>
            <button @click="setPct(1)" class="text-emerald-400 hover:text-emerald-300 font-mono font-semibold">
              MAX: ${{ maxAvailable.toFixed(2) }}
            </button>
          </div>
          <div class="relative">
            <input
              v-model.number="amountUsdc"
              type="number"
              min="0.01"
              step="any"
              class="w-full h-11 pl-3.5 pr-16 rounded-xl bg-[#090B0F] border border-white/[0.12] focus:border-emerald-400/60 outline-none text-base font-mono font-bold text-white"
            />
            <span class="absolute right-3.5 top-3 text-xs font-mono font-bold text-zinc-400">USDC</span>
          </div>
          <div class="grid grid-cols-4 gap-1.5">
            <button
              v-for="p in [0.25, 0.5, 0.75, 1]"
              :key="p"
              @click="setPct(p)"
              class="py-1 rounded-lg bg-[#090B0F] hover:bg-white/[0.08] border border-white/[0.08] text-[11px] font-mono text-zinc-300 transition-colors"
            >
              {{ p === 1 ? 'MAX' : `${p * 100}%` }}
            </button>
          </div>
        </div>

        <!-- Non-custodial note -->
        <p class="text-[11px] text-zinc-400 leading-relaxed">
          <template v-if="protocolStore.fundsModalTab === 'deposit'">
            Your USDC moves directly from your wallet into your official Phoenix CLOB subaccount #0 on Mainnet. TargetsFi never holds custody of funds.
          </template>
          <template v-else>
            100% self-custodial direct withdrawal from your Phoenix PDA to your Solana Mainnet wallet.
            <span v-if="protocolStore.phoenixTraderState?.openPositions?.length" class="text-amber-300 block mt-1">
              You have {{ protocolStore.phoenixTraderState.openPositions.length }} open position(s); you can only withdraw free collateral.
            </span>
          </template>
        </p>

        <!-- Insufficient Balance Guard -->
        <div
          v-if="isBuilderWallet && builderStateChecked && !builderStateInitialized"
          class="p-2.5 rounded-xl border bg-indigo-500/10 border-indigo-400/35 text-[11px] text-indigo-200 space-y-2"
        >
          <div class="font-bold">Phoenix Flight Builder PDA Not Initialized</div>
          <div class="text-indigo-200/80">One-time on-chain registration to collect 2 bps router fees for {{ PHOENIX_BUILDER_AUTHORITY.slice(0, 6) }}…</div>
          <button
            @click="registerFlightBuilder"
            :disabled="busy"
            class="w-full h-8 rounded-lg bg-indigo-400 hover:bg-indigo-300 text-[#090B0F] font-bold text-[11px] disabled:opacity-45"
          >
            {{ busy ? 'Registering...' : 'Activate Router Flight Fee Collector (2 bps, One-Time)' }}
          </button>
        </div>

        <div
          v-if="!isBuilderWallet && protocolStore.fundsModalTab === 'deposit' && virginReferralEligible"
          class="p-2.5 rounded-xl border bg-emerald-500/10 border-emerald-500/30 text-[11px] text-emerald-200"
        >
          New to Phoenix · Auto-onboarding with TargetsFi referral ({{ PHOENIX_DEFAULT_REFERRAL_CODE }})
        </div>

        <div
          v-if="insufficientFundsWarning"
          class="p-2.5 rounded-xl border bg-amber-500/10 border-amber-500/30 text-[11px] text-amber-300"
        >
          {{ insufficientFundsWarning }}
        </div>

        <!-- Status Feedback -->
        <div
          v-if="txStatus"
          class="p-2.5 rounded-xl border text-[11px] flex items-center justify-between gap-2"
          :class="txStatus.kind === 'error' ? 'bg-rose-500/10 border-rose-500/30 text-rose-300' : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'"
        >
          <span class="truncate">{{ txStatus.text }}</span>
          <a v-if="txStatus.url" :href="txStatus.url" target="_blank" rel="noopener noreferrer" class="underline font-bold shrink-0 text-white">Solscan</a>
        </div>

        <!-- CTA -->
        <button
          v-if="!protocolStore.walletAddress"
          @click="protocolStore.closeFundsModal(); protocolStore.openWalletModal()"
          class="w-full h-11 rounded-xl bg-white hover:bg-zinc-200 text-[#090B0F] font-bold text-sm transition-colors"
        >
          Connect Solana Wallet
        </button>
        <button
          v-else
          @click="submitFundsTx"
          :disabled="busy || !(amountUsdc > 0) || Boolean(insufficientFundsWarning)"
          class="w-full h-11 rounded-xl font-bold text-sm transition-colors disabled:opacity-45"
          :class="protocolStore.fundsModalTab === 'deposit'
            ? 'bg-emerald-400 hover:bg-emerald-300 text-[#090B0F]'
            : 'bg-white hover:bg-zinc-200 text-[#090B0F]'"
        >
          {{
            busy
              ? 'Signing transaction...'
              : protocolStore.fundsModalTab === 'deposit'
                ? `Deposit $${Number(amountUsdc || 0).toFixed(2)} USDC`
                : `Withdraw $${Number(amountUsdc || 0).toFixed(2)} USDC`
          }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { Connection } from '@solana/web3.js'
import { useProtocolStore } from '../stores/protocol.js'
import { signAndSendMainnetTransaction } from '../core/domain/SolanaWalletService.js'
import {
  MAINNET_RPC_URL,
  PHOENIX_BUILDER_AUTHORITY,
  PHOENIX_DEFAULT_REFERRAL_CODE,
  activateVirginUserReferral,
  buildPhoenixDepositTx,
  buildPhoenixWithdrawTx,
  buildRegisterFlightBuilderTx,
  checkFlightBuilderStateOnChain,
  checkVirginReferralStatus,
  simulatePhoenixTx,
} from '../core/phoenix/PhoenixNativeService.js'

const protocolStore = useProtocolStore()
const mainnetConn = new Connection(MAINNET_RPC_URL, 'confirmed')

const amountUsdc = ref(100)
const busy = ref(false)
const txStatus = ref(null)
const builderStateChecked = ref(false)
const builderStateInitialized = ref(true)
const virginReferralEligible = ref(false)

const isBuilderWallet = computed(() => protocolStore.walletAddress === PHOENIX_BUILDER_AUTHORITY)

const maxAvailable = computed(() =>
  protocolStore.fundsModalTab === 'deposit'
    ? Number(protocolStore.walletUsdcBalance || 0)
    : Number(protocolStore.phoenixFreeCollateralUsd || 0),
)

const insufficientFundsWarning = computed(() => {
  const amt = Number(amountUsdc.value || 0)
  if (!(amt > 0)) return ''
  if (protocolStore.fundsModalTab === 'deposit' && amt < 1) {
    return 'Minimum Phoenix USDC deposit is $1.00.'
  }
  if (protocolStore.fundsModalTab === 'deposit' && amt > maxAvailable.value + 0.0001) {
    return `Insufficient wallet USDC (${maxAvailable.value.toFixed(2)} USDC available).`
  }
  if (protocolStore.fundsModalTab === 'withdraw' && amt > maxAvailable.value + 0.01) {
    return `Exceeds free Phoenix collateral (${maxAvailable.value.toFixed(2)} USDC available).`
  }
  return ''
})

watch(
  () => [protocolStore.fundsModalOpen, protocolStore.fundsModalTab, protocolStore.walletAddress],
  async ([open, tab]) => {
    if (!open) return
    txStatus.value = null
    builderStateChecked.value = false
    virginReferralEligible.value = false
    await protocolStore.refreshPhoenixFunds()
    if (protocolStore.walletAddress) {
      if (isBuilderWallet.value) {
        const bState = await checkFlightBuilderStateOnChain(MAINNET_RPC_URL).catch(() => ({ initialized: false }))
        builderStateInitialized.value = Boolean(bState.initialized)
        builderStateChecked.value = true
      } else if (tab === 'deposit') {
        const refSt = await checkVirginReferralStatus(protocolStore.walletAddress, MAINNET_RPC_URL).catch(() => ({ eligibleForReferral: false }))
        virginReferralEligible.value = Boolean(refSt.eligibleForReferral)
      }
    }
    if (tab === 'withdraw') {
      amountUsdc.value = Number(protocolStore.phoenixFreeCollateralUsd || 0)
    } else {
      const avail = Number(protocolStore.walletUsdcBalance || 0)
      if (avail >= 1 && (amountUsdc.value > avail || !(amountUsdc.value > 0))) {
        amountUsdc.value = Number(Math.min(100, avail).toFixed(2))
      } else if (!(amountUsdc.value > 0)) {
        amountUsdc.value = 100
      }
    }
  },
  { immediate: true },
)

function setPct(frac) {
  amountUsdc.value = Math.max(0, Number((maxAvailable.value * frac).toFixed(2)))
}

async function registerFlightBuilder() {
  txStatus.value = null
  if (!(await protocolStore.ensureWalletSigner())) {
    protocolStore.openWalletModal()
    return
  }
  busy.value = true
  try {
    const built = await buildRegisterFlightBuilderTx({
      authority: protocolStore.walletAddress,
      rpcUrl: MAINNET_RPC_URL,
    })
    const activeRpc = built.activeRpcUrl || MAINNET_RPC_URL
    const sim = await simulatePhoenixTx(built.transaction, activeRpc)
    if (!sim.ok) throw new Error(sim.reason || 'Flight Builder registration simulation failed')
    const sendConn = activeRpc === MAINNET_RPC_URL ? mainnetConn : new Connection(activeRpc, 'confirmed')
    try {
      const fresh = await sendConn.getLatestBlockhash('confirmed')
      built.transaction.message.recentBlockhash = fresh.blockhash
      built.lastValidBlockHeight = fresh.lastValidBlockHeight
    } catch {}
    const sig = await signAndSendMainnetTransaction(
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
    await checkFlightBuilderStateOnChain(activeRpc, true)
    builderStateInitialized.value = true
    txStatus.value = {
      kind: 'ok',
      text: `Flight Builder PDA activated (${sig.slice(0, 8)}…)`,
      url: `https://solscan.io/tx/${sig}`,
    }
  } catch (err) {
    txStatus.value = {
      kind: 'error',
      text: err?.message || 'Error registering Flight Builder PDA',
    }
  } finally {
    busy.value = false
  }
}

async function submitFundsTx() {
  txStatus.value = null
  if (!(await protocolStore.ensureWalletSigner())) {
    protocolStore.openWalletModal()
    return
  }
  busy.value = true
  try {
    const isDeposit = protocolStore.fundsModalTab === 'deposit'
    let registeredByReferral = false
    if (isDeposit && virginReferralEligible.value && !isBuilderWallet.value) {
      try {
        await activateVirginUserReferral({
          walletAddress: protocolStore.walletAddress,
          referralCode: PHOENIX_DEFAULT_REFERRAL_CODE,
          providerId: protocolStore.walletProvider || 'auto',
          rpcUrl: MAINNET_RPC_URL,
        })
        virginReferralEligible.value = false
        registeredByReferral = true
      } catch (refErr) {
        if (/already|whitelisted/i.test(String(refErr?.message || ''))) {
          virginReferralEligible.value = false
        } else {
          throw refErr
        }
      }
    }

    const built = isDeposit
      ? await buildPhoenixDepositTx({
          authority: protocolStore.walletAddress,
          usdcAmount: amountUsdc.value,
          subaccountIndex: 0,
          needsOnboarding: registeredByReferral ? false : !protocolStore.phoenixTraderState?.initialized,
          rpcUrl: MAINNET_RPC_URL,
        })
      : await buildPhoenixWithdrawTx({
          authority: protocolStore.walletAddress,
          usdcAmount: amountUsdc.value,
          subaccountIndex: 0,
          rpcUrl: MAINNET_RPC_URL,
        })

    const activeRpc = built.activeRpcUrl || MAINNET_RPC_URL
    const sim = await simulatePhoenixTx(built.transaction, activeRpc)
    if (!sim.ok) {
      throw new Error(sim.reason || 'Pre-flight simulation failed')
    }

    const sendConn = activeRpc === MAINNET_RPC_URL ? mainnetConn : new Connection(activeRpc, 'confirmed')
    try {
      const fresh = await sendConn.getLatestBlockhash('confirmed')
      built.transaction.message.recentBlockhash = fresh.blockhash
      built.lastValidBlockHeight = fresh.lastValidBlockHeight
    } catch {}
    const sig = await signAndSendMainnetTransaction(
      built.transaction,
      sendConn,
      protocolStore.walletProvider || 'auto',
      {
        ...built,
        securityPolicy: {
          expectedFeePayer: protocolStore.walletAddress,
          phoenixProgramId: built.phoenixProgramId,
          flightProgramId: built.flightProgramId,
          allowSplToken: true,
        },
      },
    )
    txStatus.value = {
      kind: 'ok',
      text: `${isDeposit ? 'Deposit' : 'Withdrawal'} confirmed (${sig.slice(0, 8)}…)`,
      url: `https://solscan.io/tx/${sig}`,
    }
    await protocolStore.refreshPhoenixFunds()
  } catch (err) {
    txStatus.value = {
      kind: 'error',
      text: err?.message || 'Error signing transaction on Solana Mainnet',
    }
  } finally {
    busy.value = false
  }
}
</script>
