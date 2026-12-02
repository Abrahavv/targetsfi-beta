<template>
  <div class="fixed top-20 right-4 z-[100] flex flex-col gap-2 pointer-events-none">
    <transition-group name="toast">
      <div 
        v-for="toast in uiStore.toasts" 
        :key="toast.id"
        class="pointer-events-auto px-4 py-3 rounded-xl border shadow-2xl backdrop-blur-xl flex items-center gap-3 min-w-[200px] animate-slide-in"
        :class="[
          toast.type === 'success' ? 'bg-[#00EB9D]/10 border-[#00EB9D]/20 text-[#00EB9D]' : 'bg-red-500/10 border-red-500/20 text-red-500'
        ]"
      >
        <div class="w-2 h-2 rounded-full" :class="toast.type === 'success' ? 'bg-[#00EB9D]' : 'bg-red-500'"></div>
        <span class="text-xs font-bold uppercase tracking-widest">{{ toast.message }}</span>
        <button @click="uiStore.removeToast(toast.id)" class="ml-auto opacity-50 hover:opacity-100 transition-opacity">
          <svg xmlns="http://www.w3.org/2000/svg" class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
    </transition-group>
  </div>
</template>

<script setup>
import { uiStore } from '../stores/ui.js'
</script>

<style scoped>
.toast-enter-active,
.toast-leave-active {
  transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
}
.toast-enter-from {
  opacity: 0;
  transform: translateX(30px) scale(0.9);
}
.toast-leave-to {
  opacity: 0;
  transform: translateX(20px) scale(0.9);
}
</style>
