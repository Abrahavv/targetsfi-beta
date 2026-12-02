import { reactive } from 'vue'

export const uiStore = reactive({
  toasts: [],
  
  showToast(message, type = 'success', duration = 3000) {
    const id = Date.now()
    this.toasts.push({ id, message, type })
    
    setTimeout(() => {
      this.removeToast(id)
    }, duration)
  },
  
  removeToast(id) {
    this.toasts = this.toasts.filter(t => t.id !== id)
  }
})
