import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'
import tailwindcss from 'tailwindcss'
import autoprefixer from 'autoprefixer'

function staleSwSelfHealPlugin() {
  const nukeSwScript = `
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
    await self.registration.unregister();
    const clients = await self.clients.matchAll({ type: 'window' });
    for (const client of clients) client.navigate(client.url);
  })());
});`.trim();

  const missingVueStub = `
if (typeof window !== 'undefined') {
  Promise.all([
    'caches' in window ? caches.keys().then((ks) => Promise.all(ks.map((k) => caches.delete(k)))) : Promise.resolve(),
    'serviceWorker' in navigator ? navigator.serviceWorker.getRegistrations().then((rs) => Promise.all(rs.map((r) => r.unregister()))) : Promise.resolve(),
  ]).finally(() => {
    if (!sessionStorage.getItem('tfx_sw_purged')) {
      sessionStorage.setItem('tfx_sw_purged', '1');
      window.location.reload();
    }
  });
}
export default { name: 'StaleCachePurgeStub', render() { return null; } };`.trim();

  return {
    name: 'stale-sw-self-heal',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const cleanUrl = req.url?.split('?')[0] || '';
        if (cleanUrl === '/sw.js') {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/javascript');
          res.setHeader('Cache-Control', 'no-store');
          res.end(nukeSwScript);
          return;
        }
        if (cleanUrl.startsWith('/src/') && cleanUrl.endsWith('.vue')) {
          const diskPath = path.join(process.cwd(), cleanUrl.replace(/^\/+/, ''));
          if (!fs.existsSync(diskPath)) {
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/javascript');
            res.setHeader('Cache-Control', 'no-store');
            res.end(missingVueStub);
            return;
          }
        }
        next();
      });
    },
  };
}

function localApiGuardPlugin() {
  let cachedUp = false
  let checkedAt = 0
  const checkPort = () =>
    new Promise((resolve) => {
      const sock = net.createConnection({ host: '127.0.0.1', port: 8787 })
      const done = (ok) => {
        sock.destroy()
        resolve(ok)
      }
      sock.setTimeout(120)
      sock.once('connect', () => done(true))
      sock.once('error', () => done(false))
      sock.once('timeout', () => done(false))
    })

  return {
    name: 'local-api-guard',
    configureServer(server) {
      server.middlewares.use('/api/v1', async (_req, res, next) => {
        const now = Date.now()
        if (now - checkedAt > 5000) {
          cachedUp = await checkPort()
          checkedAt = now
        }
        if (cachedUp) return next()
        res.statusCode = 503
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ ok: false, fallback: true, reason: 'Local targetsfi-api offline' }))
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const tokensXyzKey = (env.TOKENS_XYZ_API_KEY || process.env.TOKENS_XYZ_API_KEY || '').trim()
  const heliusKey = (env.HELIUS_API_KEY || process.env.HELIUS_API_KEY || '').trim()

  return {
  plugins: [
    staleSwSelfHealPlugin(),
    localApiGuardPlugin(),
    vue(),
    VitePWA({
      registerType: 'autoUpdate',
      devOptions: { enabled: false },
      selfDestroying: false,
      workbox: {
        globIgnores: ['**/html2pdf-*.js', '**/pdf-*.js', '**/xlsx-*.js'],
      },
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'masked-icon.svg'],
      manifest: {
        name: 'TargetsFi App',
        short_name: 'TargetsFi',
        description: 'The Swiss Army Knife for Crypto Traders',
        theme_color: '#0a0a0b',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ]
      }
    })
  ],
  css: {
    postcss: {
      plugins: [tailwindcss(), autoprefixer()],
    },
  },
  build: {
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          if (id.includes('/vue/') || id.includes('/vue-router/') || id.includes('/pinia/') || id.includes('/@vue/')) {
            return 'vue-vendor'
          }
          if (id.includes('/@ellipsis-labs/rise/')) return 'phoenix-rise'
          if (id.includes('/@solana/web3.js/')) return 'solana-web3'
          if (id.includes('/chart.js/')) return 'chart-vendor'
          if (id.includes('/jspdf/')) return 'pdf-jspdf'
          if (id.includes('/html2canvas/') || id.includes('/html2pdf.js/') || id.includes('/dompurify/')) {
            return 'pdf-canvas'
          }
          if (id.includes('/xlsx/')) return 'xlsx-vendor'
          return undefined
        },
      },
    },
  },
  server: {
    proxy: {
      '/api/v1': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
        configure(proxy) {
          proxy.on('error', (_err, _req, res) => {
            if (res && !res.headersSent) {
              res.writeHead(503, { 'Content-Type': 'application/json' })
              res.end(JSON.stringify({ ok: false, fallback: true, reason: 'Local targetsfi-api offline' }))
            }
          })
        },
      },
      '/api/rpc': {
        target: heliusKey ? 'https://mainnet.helius-rpc.com' : 'https://solana-rpc.publicnode.com',
        changeOrigin: true,
        rewrite: () => (heliusKey ? `/?api-key=${encodeURIComponent(heliusKey)}` : '/'),
      },
      '/api/tokens': {
        target: 'https://api.tokens.xyz/v1',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/tokens/, ''),
        configure(proxy) {
          proxy.on('proxyReq', (proxyReq) => {
            if (tokensXyzKey) proxyReq.setHeader('x-api-key', tokensXyzKey)
          })
        },
      }
    }
  }
}
})
