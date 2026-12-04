<template>
  <svg
    class="w-4 h-4 shrink-0"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    stroke-width="1.65"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <!-- Home -->
    <template v-if="name === 'home'">
      <path d="M3 9.5L10 3.5l7 6" />
      <path d="M5 8.5V16.5h4v-4.5h2v4.5h4V8.5" />
    </template>

    <!-- Perp Terminal (Candlesticks) -->
    <template v-else-if="name === 'targetsperp'">
      <path d="M6 3.5v2.5m0 7v3.5" />
      <rect x="4.2" y="6" width="3.6" height="7" rx="0.8" />
      <path d="M14 4.5v3m0 5.5v3.5" />
      <rect x="12.2" y="7.5" width="3.6" height="5.5" rx="0.8" />
    </template>

    <!-- Delta Neutral (Opposing Pair Arrows) -->
    <template v-else-if="name === 'marketdelta' || name === 'targetbox'">
      <path d="M4 7h12l-3-3" />
      <path d="M16 13H4l3 3" />
    </template>

    <!-- Liquidity Map (Depth Bars) -->
    <template v-else-if="name === 'heatmap'">
      <path d="M3 5h10M3 10h14M3 15h7" />
      <circle cx="15.5" cy="5" r="1.3" fill="currentColor" stroke="none" />
      <circle cx="12.5" cy="15" r="1.3" fill="currentColor" stroke="none" />
    </template>

    <!-- On-Chain Journal (Analytics / Verified) -->
    <template v-else-if="name === 'journaling'">
      <rect x="3.5" y="3" width="13" height="14" rx="2" />
      <path d="M7 12.5l2-2.2 1.8 1.5L13.5 8" />
      <path d="M7 6.5h6" />
    </template>

    <!-- Target Stonks (Trend Line) -->
    <template v-else-if="name === 'stonks'">
      <path d="M3 14.5l4.5-4.5 3.2 2.8L17 5.5" />
      <path d="M13 5.5h4v4" />
    </template>

    <!-- Perp Portfolio (Wallet / Ledger) -->
    <template v-else-if="name === 'perp_portfolio'">
      <rect x="2.8" y="4.5" width="14.4" height="11" rx="2" />
      <path d="M12.5 10h4.7" />
      <circle cx="13.8" cy="10" r="0.8" fill="currentColor" stroke="none" />
    </template>

    <!-- Agent Audit (Shield Check) -->
    <template v-else-if="name === 'agent_audit'">
      <path d="M10 2.8l5.8 2.4v4.6c0 3.7-2.4 6.5-5.8 7.6-3.4-1.1-5.8-3.9-5.8-7.6V5.2L10 2.8z" />
      <path d="M7.5 10.2l1.8 1.8 3.4-3.6" />
    </template>

    <!-- Portfolio (Crosshair Target) -->
    <template v-else-if="name === 'targets'">
      <circle cx="10" cy="10" r="6" />
      <circle cx="10" cy="10" r="2.2" />
      <path d="M10 2.2v2M10 15.8v2M2.2 10h2M15.8 10h2" />
    </template>

    <!-- Calculators (Grid) -->
    <template v-else>
      <rect x="4" y="2.8" width="12" height="14.4" rx="2" />
      <path d="M6.8 6.2h6.4" />
      <path d="M7 10h1.5M11.5 10H13M7 13.5h1.5M11.5 13.5H13" />
    </template>
  </svg>
</template>

<script setup>
defineProps({
  name: { type: String, required: true },
})
</script>
