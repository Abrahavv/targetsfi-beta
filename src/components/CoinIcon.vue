<template>
  <span
    class="inline-flex items-center justify-center rounded-full overflow-hidden shrink-0 bg-[#151A26] border border-white/[0.08]"
    :class="sizeClass"
  >
    <img
      v-if="iconUrl && !imgFailed"
      :src="iconUrl"
      :alt="cleanSymbol"
      loading="lazy"
      decoding="async"
      class="w-full h-full object-cover"
      @error="imgFailed = true"
    />
    <span v-else class="text-[10px] font-mono font-bold text-zinc-200 tracking-tighter select-none">
      {{ cleanSymbol.slice(0, 3) }}
    </span>
  </span>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { getCoinIconUrl, refreshCoinIconsFromApi } from '../core/domain/coinIcons.js'

const props = defineProps({
  symbol: { type: String, required: true },
  sizeClass: { type: String, default: 'w-7 h-7' },
})

const imgFailed = ref(false)
const cleanSymbol = computed(() => String(props.symbol || '').toUpperCase().replace(/-PERP$/i, ''))
const iconUrl = computed(() => getCoinIconUrl(cleanSymbol.value))

watch(cleanSymbol, () => {
  imgFailed.value = false
})

onMounted(() => {
  refreshCoinIconsFromApi([cleanSymbol.value])
})
</script>
