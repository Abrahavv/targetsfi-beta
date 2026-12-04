import { createApp } from 'vue'
import { createPinia } from 'pinia'
import './style.css'
import App from './App.vue'
import router from './router/index.js'

import { StorageFactory } from './core/infrastructure/StorageFactory.js'
import { ensureApiSession } from './core/api/sessionGuard.js'

async function init() {
  ensureApiSession().catch(() => {})
  // Robust Infrastructure Init (Margaret Hamilton)
  try {
    await StorageFactory.migrateFromLocalStorage();
  } catch (e) {
    console.error('Core Storage Init Failed:', e);
  }

  const app = createApp(App)
  app.use(createPinia())
  app.use(router)
  app.mount('#app')
}

init();

if ('serviceWorker' in navigator && import.meta.env.DEV) {
  navigator.serviceWorker.getRegistrations().then((regs) => {
    for (const reg of regs) reg.unregister()
  }).catch(() => {})
}
