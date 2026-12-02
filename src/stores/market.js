import { reactive } from 'vue'
import { tokensXyzApi } from '../core/api/tokensXyzService.js'

export const marketStore = reactive({
  btcPrice: 0,
  solPrice: 0,
  btcChange24h: 0,
  solChange24h: 0,
  btcDominance: 52, // Default
  loading: false,
  lastUpdate: null,
  
  async fetchBtcPrice() {
    if (this.loading) return
    this.loading = true
    try {
      // Primary: Binance Public API (reliable, zero rate-limit issues in dev & prod)
      const [btcRes, solRes] = await Promise.all([
        fetch('https://api.binance.com/api/v3/ticker/24hr?symbol=BTCUSDT'),
        fetch('https://api.binance.com/api/v3/ticker/24hr?symbol=SOLUSDT'),
      ])
      if (btcRes.ok && solRes.ok) {
        const [btcData, solData] = await Promise.all([btcRes.json(), solRes.json()])
        this.btcPrice = Number(btcData.lastPrice) || this.btcPrice
        this.btcChange24h = Number(btcData.priceChangePercent) || 0
        this.solPrice = Number(solData.lastPrice) || this.solPrice
        this.solChange24h = Number(solData.priceChangePercent) || 0
        this.lastUpdate = new Date()
        return
      }

      // Fallback: Tokens.xyz API v1
      const [btc, sol] = await Promise.all([
        tokensXyzApi.getAssetDetail('bitcoin', 'markets').catch(() => null),
        tokensXyzApi.getAssetDetail('solana', 'markets').catch(() => null),
      ])
      if (btc?.stats?.price) {
        this.btcPrice = Number(btc.stats.price)
        this.btcChange24h = Number(btc.stats.priceChange24hPercent) || 0
      }
      if (sol?.stats?.price) {
        this.solPrice = Number(sol.stats.price)
        this.solChange24h = Number(sol.stats.priceChange24hPercent) || 0
      }

      this.lastUpdate = new Date()
    } catch (err) {
      console.error('Error fetching market data:', err)
    } finally {
      this.loading = false
    }
  }
})
