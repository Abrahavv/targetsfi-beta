import { createRouter, createWebHistory, createMemoryHistory } from 'vue-router'

// Lazy-loaded components
const Home = () => import('../components/Home.vue')
const TargetsPerp = () => import('../components/TargetsPerp.vue')
const TargetBox = () => import('../components/TargetBox.vue')
const TradingJournal = () => import('../components/TradingJournal.vue')
const LiquidityHeatmap = () => import('../components/LiquidityHeatmap.vue')
const Stonks = () => import('../components/Stonks.vue')
const RiskTerminal = () => import('../components/RiskTerminal.vue')
const Targets = () => import('../components/Targets.vue')
const PhoenixPortfolio = () => import('../components/PhoenixPortfolio.vue')
const AgentAudit = () => import('../components/AgentAudit.vue')

// Slugs por idioma para cada tool
// Formato: { key, es, en, pt, component }
export const TOOL_ROUTES = [
  { key: 'home',           es: 'inicio',                       en: 'home',                     pt: 'inicio',                   component: Home },
  { key: 'targetsperp',    es: 'perp',                         en: 'perp',                     pt: 'perp',                     component: TargetsPerp },
  { key: 'perp_portfolio', es: 'portfolio',                    en: 'portfolio',                pt: 'portfolio',                component: PhoenixPortfolio },
  { key: 'marketdelta',    es: 'delta',                        en: 'delta',                    pt: 'delta',                    component: TargetBox },
  { key: 'stonks',         es: 'stonks',                       en: 'stonks',                   pt: 'stonks',                   component: Stonks },
  { key: 'heatmap',        es: 'mapa-de-calor-de-liquidez',    en: 'liquidity-heatmap',        pt: 'mapa-de-calor-de-liquidez',component: LiquidityHeatmap },
  { key: 'journaling',     es: 'diario-de-trading',            en: 'trading-journal',          pt: 'journaling-quant',         component: TradingJournal },
  { key: 'agent_audit',    es: 'agents',                       en: 'agents',                   pt: 'agents',                   component: AgentAudit },
  { key: 'crypto_risk',    es: 'calculadora-riesgo-cripto',    en: 'crypto-risk-calculator',   pt: 'calculadora-risco-cripto', component: RiskTerminal },
  { key: 'dex',            es: 'calculadora-futuros-crypto',   en: 'crypto-perp-calculator',   pt: 'calculadora-futuros-cripto',component: RiskTerminal },
  { key: 'forex',          es: 'calculadora-lote-forex',       en: 'forex-lot-calculator',     pt: 'calculadora-lote-forex',   component: RiskTerminal },
  { key: 'cme',            es: 'calculadora-futuros-cme',      en: 'cme-futures-calculator',   pt: 'calculadora-futuros-cme',  component: RiskTerminal },
  { key: 'ev',             es: 'calculadora-valor-esperado',   en: 'expected-value-calculator',pt: 'calculadora-valor-esperado',component: RiskTerminal },
  { key: 'streak',         es: 'probabilidad-de-rachas',       en: 'loss-streak-probability',  pt: 'probabilidade-de-sequencias',component: RiskTerminal },
  { key: 'interes',        es: 'calculadora-interes-compuesto',en: 'compound-interest-calculator',pt: 'calculadora-juros-compostos',component: RiskTerminal },
  { key: 'targets',        es: 'targets-spot',                 en: 'targets-spot',             pt: 'targets-spot',             component: Targets },
]

// Build flat route list — clean English routes without /en/ prefix
const routes = [
  // Root redirect → home
  { path: '/', redirect: '/home' },

  // Primary clean routes
  ...TOOL_ROUTES.map(tool => ({
    path: `/${tool.en}`,
    name: tool.key,
    component: tool.component,
    meta: { toolKey: tool.key, lang: 'en' }
  })),

  // Backward-compatible redirects from legacy lang-prefixed URLs (/en/..., /es/..., /pt/...)
  ...TOOL_ROUTES.flatMap(tool =>
    ['es', 'en', 'pt'].map(lang => ({
      path: `/${lang}/${tool[lang]}`,
      redirect: `/${tool.en}`
    }))
  ),

  // Legacy redirects
  { path: '/t-shot', redirect: '/perp' },
  { path: '/perp-options', redirect: '/perp' },
  { path: '/option', redirect: '/perp' },
  { path: '/exit-lab', redirect: '/stonks' },
  ...['es', 'en', 'pt'].flatMap(lang => [
    { path: `/${lang}/t-shot`, redirect: '/perp' },
    { path: `/${lang}/perp-options`, redirect: '/perp' },
    { path: `/${lang}/option`, redirect: '/perp' },
    { path: `/${lang}/exit-lab`, redirect: '/stonks' },
  ]),

  // Fallback
  { path: '/:pathMatch(.*)*', redirect: '/home' }
]

const router = createRouter({
  history: typeof window !== 'undefined' ? createWebHistory() : createMemoryHistory(),
  routes,
  scrollBehavior() {
    return { top: 0, behavior: 'instant' }
  }
})

// Backward-compatible redirect from legacy hash URLs (`/#/es/perp` -> `/es/perp`)
router.beforeEach((to) => {
  if (typeof window !== 'undefined' && window.location.hash.startsWith('#/')) {
    return window.location.hash.slice(1)
  }
  return true
})

// ── Helpers ────────────────────────────────────────────────────────────────────

/** Get clean English route path for a toolKey */
export function getRoutePath(toolKey) {
  const normalized = toolKey === 'targetbox' ? 'marketdelta' : toolKey
  const tool = TOOL_ROUTES.find(t => t.key === normalized)
  if (!tool) return '/home'
  return `/${tool.en}`
}

/** Get toolKey from current route */
export function getToolKey(route) {
  return route.meta?.toolKey || 'home'
}

/** Get all slugs for a toolKey (for meta/SEO) */
export function getSlugsForKey(toolKey) {
  return TOOL_ROUTES.find(t => t.key === toolKey) || null
}

if (import.meta.hot) {
  import.meta.hot.accept(() => {
    window.location.reload()
  })
}

export default router
