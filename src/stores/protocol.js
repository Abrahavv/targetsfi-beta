import { defineStore } from 'pinia';
import { ref } from 'vue';
import {
  SOV_ASSETS,
  DRIFT_BAND_BPS,
  USDC_BUFFER_TARGET_BPS,
  ITFX_MGMT_FEE_BPS,
  MICRO_USDC_PER_USD,
  resolveEffectiveWeights,
  computeCashFlowRebalance,
  computeInternalNetting,
} from '../core/math/RiskParityEngine.js';
import {
  isValidSolanaAddress,
  connectWallet as connectSolanaProvider,
  disconnectWallet as disconnectSolanaProvider,
} from '../core/domain/SolanaWalletService.js';
import {
  MAINNET_RPC_URL,
  fetchTraderRiskState,
  fetchWalletUsdcBalance,
} from '../core/phoenix/PhoenixNativeService.js';

const STORAGE_KEY = 'targetsfi_protocol_wallet';
const PROVIDER_STORAGE_KEY = 'targetsfi_protocol_wallet_provider';

const FREQUENCY_SECONDS = {
  daily: 86_400,
  weekly: 604_800,
  biweekly: 1_209_600,
  monthly: 2_592_000,
};

function loadSavedWallet() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return isValidSolanaAddress(raw) ? raw.trim() : '';
  } catch {
    return '';
  }
}

function saveWalletPublicOnly(address) {
  try {
    if (address && isValidSolanaAddress(address)) {
      localStorage.setItem(STORAGE_KEY, address.trim());
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignore storage restriction
  }
}

function loadSavedProvider() {
  try {
    return (localStorage.getItem(PROVIDER_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

function saveWalletProvider(providerId) {
  try {
    if (providerId) localStorage.setItem(PROVIDER_STORAGE_KEY, String(providerId).trim());
    else localStorage.removeItem(PROVIDER_STORAGE_KEY);
  } catch {
    // Ignore storage restriction
  }
}

export const useProtocolStore = defineStore('protocol', () => {
  const savedWallet = loadSavedWallet();
  const savedProvider = loadSavedProvider();

  // ── Wallet & Balances State ────────────────────────────────────────────────
  const walletAddress = ref(savedWallet);
  const walletProvider = ref(savedProvider);
  const walletMode = ref(savedWallet ? 'watch-only' : 'disconnected'); // 'disconnected' | 'connected' | 'watch-only'
  const solAmount = ref(0);
  const usdcBalance = ref(0);
  const tfxBalance = ref(0);
  const holdings = ref([]);
  const feeTier = ref({ flowFeeBps: 15, tier: 'Standard' });
  const lastRpcSlot = ref(null);

  // ── Protocol Data State ────────────────────────────────────────────────────
  const sovBasket = ref(null);
  const agentLeaderboard = ref([]);
  const protocolFees = ref(null);

  // ── Global Wallet & Phoenix Funds Modals ──────────────────────────────────
  const walletModalOpen = ref(false);
  const fundsModalOpen = ref(false);
  const fundsModalTab = ref('deposit');
  const phoenixTraderState = ref(null);
  const phoenixEquityUsd = ref(0);
  const phoenixFreeCollateralUsd = ref(0);
  const walletUsdcBalance = ref(0);

  function openWalletModal() {
    walletModalOpen.value = true;
    if (walletAddress.value) {
      refreshPhoenixFunds().catch(() => {});
    }
  }
  function closeWalletModal() {
    walletModalOpen.value = false;
  }
  function openFundsModal(tab = 'deposit') {
    fundsModalTab.value = tab === 'withdraw' ? 'withdraw' : 'deposit';
    fundsModalOpen.value = true;
  }
  function closeFundsModal() {
    fundsModalOpen.value = false;
  }

  async function refreshPhoenixFunds() {
    const addr = walletAddress.value;
    if (!addr) {
      phoenixTraderState.value = null;
      phoenixEquityUsd.value = 0;
      phoenixFreeCollateralUsd.value = 0;
      walletUsdcBalance.value = 0;
      return null;
    }

    // Update wallet USDC independently so RPC latency never blocks Phoenix Equity display
    fetchWalletUsdcBalance(addr, MAINNET_RPC_URL)
      .then((wBal) => {
        if (walletAddress.value === addr) {
          walletUsdcBalance.value = Number(wBal) || 0;
        }
      })
      .catch(() => {});

    const tState = await fetchTraderRiskState(addr, 0).catch(() => null);
    if (walletAddress.value !== addr) return null;
    if (tState) {
      phoenixTraderState.value = tState;
      phoenixEquityUsd.value = tState.initialized ? Math.max(0, Number(tState.equityUsd) || 0) : 0;
      phoenixFreeCollateralUsd.value = tState.initialized ? Math.max(0, Number(tState.freeCollateralUsd) || 0) : 0;
    }
    return tState;
  }

  // ── Loading & Error State ──────────────────────────────────────────────────
  const loadingWallet = ref(false);
  const loadingSov = ref(false);
  const loadingAgents = ref(false);
  const lastError = ref('');

  async function connectExtensionWallet(providerId = 'auto') {
    lastError.value = '';
    try {
      const conn = await connectSolanaProvider(providerId);
      walletAddress.value = conn.publicKey;
      walletProvider.value = conn.providerId;
      walletMode.value = 'connected';
      saveWalletPublicOnly(conn.publicKey);
      saveWalletProvider(conn.providerId);
      await refreshWalletBalances();
      return true;
    } catch (err) {
      lastError.value = err?.message || 'Unable to connect wallet';
      return false;
    }
  }

  async function ensureWalletSigner() {
    if (walletAddress.value && walletMode.value === 'connected') return true;
    if (!walletAddress.value) return false;
    return await connectExtensionWallet(walletProvider.value || 'auto');
  }

  async function setWatchWallet(address) {
    lastError.value = '';
    const clean = typeof address === 'string' ? address.trim() : '';
    if (!isValidSolanaAddress(clean)) {
      lastError.value = 'Invalid Solana address (Base58 required)';
      return false;
    }
    walletAddress.value = clean;
    walletProvider.value = '';
    walletMode.value = 'watch-only';
    saveWalletPublicOnly(clean);
    await refreshWalletBalances();
    return true;
  }

  async function disconnectWallet() {
    if (walletMode.value === 'connected') {
      await disconnectSolanaProvider(walletProvider.value || 'auto');
    }
    walletAddress.value = '';
    walletProvider.value = '';
    walletMode.value = 'disconnected';
    solAmount.value = 0;
    usdcBalance.value = 0;
    tfxBalance.value = 0;
    holdings.value = [];
    feeTier.value = { flowFeeBps: 15, tier: 'Standard' };
    lastRpcSlot.value = null;
    phoenixTraderState.value = null;
    phoenixEquityUsd.value = 0;
    phoenixFreeCollateralUsd.value = 0;
    walletUsdcBalance.value = 0;
    lastError.value = '';
    saveWalletPublicOnly('');
    saveWalletProvider('');
  }

  async function refreshWalletBalances() {
    if (!isValidSolanaAddress(walletAddress.value)) return;
    loadingWallet.value = true;
    lastError.value = '';
    try {
      const res = await fetch(`/api/solana-rpc?wallet=${encodeURIComponent(walletAddress.value)}`);
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const d = await res.json();
        solAmount.value = Number(d.solAmount ?? 0);
        usdcBalance.value = Number(d.usdcBalance ?? 0);
        tfxBalance.value = Number(d.tfxBalance ?? 0);
        holdings.value = Array.isArray(d.holdings) ? d.holdings : [];
        feeTier.value = d.feeTier || { flowFeeBps: 15, tier: 'Standard' };
        lastRpcSlot.value = d.slot ?? null;
        return;
      }

      // Local Vite dev fallback (public read-only getBalance)
      const fallbackRes = await fetch('https://api.mainnet-beta.solana.com', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'getBalance',
          params: [walletAddress.value, { commitment: 'confirmed' }],
        }),
      });
      if (!fallbackRes.ok) throw new Error('Solana RPC unavailable');
      const fbData = await fallbackRes.json();
      solAmount.value = Number(fbData?.result?.value ?? 0) / 1_000_000_000;
      lastRpcSlot.value = fbData?.result?.context?.slot ?? null;
    } catch {
      lastError.value = 'Unable to read Solana balances at this time';
    } finally {
      loadingWallet.value = false;
    }
  }

  async function fetchSovBasket(depositUsdc = 1000) {
    loadingSov.value = true;
    try {
      const res = await fetch(`/api/sov-basket?depositUsdc=${encodeURIComponent(depositUsdc)}`);
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        sovBasket.value = await res.json();
        return sovBasket.value;
      }
    } catch {
      // Fall through to deterministic local calculation
    } finally {
      loadingSov.value = false;
    }

    // Deterministic local fallback for vite dev
    const depositNum = Math.max(0, Number(depositUsdc) || 1000);
    const depositMicroUsdc = Math.round(depositNum * MICRO_USDC_PER_USD);
    const effectiveAssets = resolveEffectiveWeights(SOV_ASSETS);
    const fallback = {
      symbol: 'iTFX',
      model: 'Ray Dalio All-Weather Risk Parity',
      dataMode: 'architecture-preview',
      asOfTsMs: Date.now(),
      mgmtFeeBps: ITFX_MGMT_FEE_BPS,
      driftBandBps: DRIFT_BAND_BPS,
      usdcBufferTargetBps: USDC_BUFFER_TARGET_BPS,
      spacexGateOpen: false,
      assets: effectiveAssets,
      marketRef: { btcUsd: null, solUsd: null },
      revenueSplit: { burnBps: 5000, sovReserveBps: 3500, opsBps: 1500 },
      nettingExample: computeInternalNetting({
        inflowsMicroUsdc: depositMicroUsdc,
        outflowsMicroUsdc: Math.floor(depositMicroUsdc * 0.4),
        bufferMicroUsdc: 50_000 * MICRO_USDC_PER_USD,
      }),
      rebalancePreview: computeCashFlowRebalance({
        depositMicroUsdc,
        currentHoldingsMicroUsdc: {},
        assets: SOV_ASSETS,
      }),
    };
    sovBasket.value = fallback;
    return fallback;
  }

  async function fetchAgents(sort = 'score') {
    loadingAgents.value = true;
    try {
      const res = await fetch(`/api/agents?sort=${encodeURIComponent(sort)}`);
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const d = await res.json();
        agentLeaderboard.value = Array.isArray(d.vaults) ? d.vaults : [];
        protocolFees.value = d.protocolFees || null;
        return d;
      }
    } catch {
      // Ignore offline API in local vite dev
    } finally {
      loadingAgents.value = false;
    }
    return null;
  }

  async function requestDcaQuote({ amountUsdc = 100, tranches = 4, frequency = 'weekly', target = 'iTFX' } = {}) {
    const hasTfxTier = feeTier.value.flowFeeBps === 5;
    try {
      const qs = new URLSearchParams({
        amountUsdc: String(amountUsdc),
        tranches: String(tranches),
        frequency: String(frequency),
        target: String(target),
        hasTfxTier: String(hasTfxTier),
      }).toString();
      const res = await fetch(`/api/dca-quote?${qs}`);
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        return await res.json();
      }
    } catch {
      // Deterministic local fallback
    }

    const totalMicroUsdc = Math.round((Number(amountUsdc) || 100) * MICRO_USDC_PER_USD);
    const n = Math.max(1, Math.min(52, Math.trunc(Number(tranches) || 4)));
    const baseTrancheMicro = Math.floor(totalMicroUsdc / n);
    const remainderMicro = totalMicroUsdc - baseTrancheMicro * n;
    const feeBps = hasTfxTier ? 5 : 15;
    const intervalSeconds = FREQUENCY_SECONDS[frequency] || FREQUENCY_SECONDS.weekly;

    const schedule = [];
    for (let i = 0; i < n; i++) {
      const grossMicroUsdc = baseTrancheMicro + (i === 0 ? remainderMicro : 0);
      const feeMicroUsdc = Math.floor((grossMicroUsdc * feeBps) / 10_000);
      schedule.push({
        tranche: i + 1,
        offsetSeconds: i * intervalSeconds,
        grossMicroUsdc,
        feeMicroUsdc,
        netSpendMicroUsdc: grossMicroUsdc - feeMicroUsdc,
      });
    }

    return {
      target,
      frequency,
      tranches: n,
      feeBps,
      totalMicroUsdc,
      perTrancheGrossMicroUsdc: baseTrancheMicro,
      perTrancheFeeMicroUsdc: Math.floor((baseTrancheMicro * feeBps) / 10_000),
      perTrancheNetMicroUsdc: baseTrancheMicro - Math.floor((baseTrancheMicro * feeBps) / 10_000),
      sessionKeyPolicy: {
        allowedInstructions: ['Swap', 'PlaceOrder'],
        deniedInstructions: ['Transfer', 'Withdraw', 'CloseAccount', 'SetAuthority'],
        allowedPrograms: ['PhoenixCLOB', 'JupiterV6'],
        maxSpendPerIntervalMicroUsdc: baseTrancheMicro + remainderMicro,
        intervalSeconds,
        revocableInstant: true,
      },
      schedule,
    };
  }

  return {
    walletAddress,
    walletProvider,
    walletMode,
    solAmount,
    usdcBalance,
    tfxBalance,
    holdings,
    feeTier,
    lastRpcSlot,
    sovBasket,
    agentLeaderboard,
    protocolFees,
    loadingWallet,
    loadingSov,
    loadingAgents,
    lastError,
    walletModalOpen,
    fundsModalOpen,
    fundsModalTab,
    phoenixTraderState,
    phoenixEquityUsd,
    phoenixFreeCollateralUsd,
    walletUsdcBalance,
    openWalletModal,
    closeWalletModal,
    openFundsModal,
    closeFundsModal,
    refreshPhoenixFunds,
    connectExtensionWallet,
    ensureWalletSigner,
    setWatchWallet,
    disconnectWallet,
    refreshWalletBalances,
    fetchSovBasket,
    fetchAgents,
    requestDcaQuote,
  };
});
