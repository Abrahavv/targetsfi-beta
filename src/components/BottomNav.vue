<template>
  <nav
    class="md:hidden fixed bottom-0 left-0 w-full h-[68px] bg-[#090B0F]/95 backdrop-blur-2xl border-t border-white/[0.08] flex items-center justify-around px-2 z-50 pb-safe"
    aria-label="Mobile navigation"
  >
    <button
      v-for="item in navItems"
      :key="item.key"
      @click="$emit('navigate', item.key)"
      class="flex flex-col items-center justify-center min-w-[56px] min-h-[44px] px-2 py-1 rounded-xl transition-colors"
      :class="isItemActive(item) ? 'text-blue-400 bg-blue-500/10' : 'text-zinc-400 hover:text-white'"
    >
      <img
        :src="item.icon"
        alt=""
        class="w-4 h-4 object-contain mb-1"
        :class="isItemActive(item) ? 'brightness-125' : 'opacity-60 grayscale'"
      />
      <span class="text-[9.5px] font-bold tracking-tight whitespace-nowrap">{{ item.label }}</span>
    </button>

    <!-- Menu Toggle -->
    <button
      @click="$emit('toggle-sidebar')"
      aria-label="Open full menu"
      class="flex flex-col items-center justify-center min-w-[56px] min-h-[44px] px-2 py-1 rounded-xl text-zinc-400 hover:text-white transition-colors"
    >
      <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4 mb-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2" d="M4 6h16M4 12h16M4 18h16" />
      </svg>
      <span class="text-[9.5px] font-bold tracking-tight">Menu</span>
    </button>
  </nav>
</template>

<script setup>
const props = defineProps({
  active: { type: String, required: true },
})

defineEmits(['navigate', 'toggle-sidebar'])

const navItems = [
  { key: 'targetsperp', label: 'Targets Perp',       icon: '/logos/targetsfi-blanco.png', matchKeys: ['targetsperp'] },
  { key: 'marketdelta', label: 'Market Delta',       icon: '/logos/targetsfi-blanco.png', matchKeys: ['marketdelta', 'targetbox'] },
  { key: 'perpoptions', label: 'Isolated Knock-Out', icon: '/logos/oraculo-icon-dark.png', matchKeys: ['perpoptions'] },
  { key: 'journaling',  label: 'Verified Journal',   icon: '/logos/docs-icon.svg', matchKeys: ['journaling'] },
]

function isItemActive(item) {
  return item.matchKeys.includes(props.active)
}
</script>

<style scoped>
.pb-safe {
  padding-bottom: env(safe-area-inset-bottom);
}
</style>
