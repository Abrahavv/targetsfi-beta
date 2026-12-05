import { enforceApiGuard } from './_lib/security.js'

const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
let tableReady = false
let pgPool = null

async function getPool() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || ''
  if (!url) return null
  if (!pgPool) {
    const pgPkg = 'pg'
    const { Pool } = await import(/* @vite-ignore */ pgPkg)
    pgPool = new Pool({ connectionString: url, max: 3, ssl: { rejectUnauthorized: false } })
  }
  if (!tableReady) {
    await pgPool.query(`
      CREATE TABLE IF NOT EXISTS agents_leaderboard (
        wallet TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        trust_score INTEGER NOT NULL,
        tier TEXT NOT NULL,
        equity_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
        realized_pnl_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
        profit_factor DOUBLE PRECISION NOT NULL DEFAULT 0,
        win_rate_pct DOUBLE PRECISION NOT NULL DEFAULT 0,
        pda TEXT DEFAULT '',
        tx_url TEXT DEFAULT '',
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `)
    tableReady = true
  }
  return pgPool
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    if (
      !enforceApiGuard(req, res, {
        requireOrigin: false,
        requireSession: false,
        bucket: 'agents-lb-get',
        limit: 120,
        windowMs: 60_000,
      })
    ) {
      return
    }
    try {
      const pool = await getPool()
      if (!pool) return res.status(200).json({ agents: [] })
      const { rows } = await pool.query(`
        SELECT wallet, name, trust_score AS "trustScore", tier,
               equity_usd AS "equityUsd", realized_pnl_usd AS "realizedPnlUsd",
               profit_factor AS "profitFactor", win_rate_pct AS "winRatePct",
               pda, tx_url AS "txUrl"
        FROM agents_leaderboard
        ORDER BY trust_score DESC, updated_at DESC
        LIMIT 50
      `)
      return res.status(200).json({ agents: rows || [] })
    } catch {
      return res.status(200).json({ agents: [] })
    }
  }

  if (req.method !== 'POST') {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  if (
    !enforceApiGuard(req, res, {
      requireOrigin: true,
      requireSession: true,
      bucket: 'agents-lb-post',
      limit: 30,
      windowMs: 60_000,
    })
  ) {
    return
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {}
  const wallet = String(body.wallet || '').trim()
  if (!BASE58_RE.test(wallet)) {
    return res.status(400).json({ error: 'Invalid Solana wallet address' })
  }
  const name = String(body.name || `Agent ${wallet.slice(0, 4)}…${wallet.slice(-4)}`).slice(0, 48)
  const trustScore = Math.max(0, Math.min(100, Math.round(Number(body.trustScore || 0))))
  const tier = String(body.tier || 'Tier C · High Risk / Non-Viable').slice(0, 40)
  const equityUsd = Number.isFinite(Number(body.equityUsd)) ? Number(body.equityUsd) : 0
  const realizedPnlUsd = Number.isFinite(Number(body.realizedPnlUsd)) ? Number(body.realizedPnlUsd) : 0
  const profitFactor = Number.isFinite(Number(body.profitFactor)) ? Number(body.profitFactor) : 0
  const winRatePct = Number.isFinite(Number(body.winRatePct)) ? Number(body.winRatePct) : 0
  const pda = BASE58_RE.test(String(body.pda || '').trim()) ? String(body.pda).trim() : ''
  const txUrl = String(body.txUrl || '').startsWith('https://solscan.io/') ? String(body.txUrl).slice(0, 200) : ''

  try {
    const pool = await getPool()
    if (!pool) return res.status(200).json({ ok: true, persisted: false })
    await pool.query(
      `
      INSERT INTO agents_leaderboard (
        wallet, name, trust_score, tier, equity_usd, realized_pnl_usd,
        profit_factor, win_rate_pct, pda, tx_url, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NOW())
      ON CONFLICT (wallet) DO UPDATE SET
        name = EXCLUDED.name,
        trust_score = EXCLUDED.trust_score,
        tier = EXCLUDED.tier,
        equity_usd = EXCLUDED.equity_usd,
        realized_pnl_usd = EXCLUDED.realized_pnl_usd,
        profit_factor = EXCLUDED.profit_factor,
        win_rate_pct = EXCLUDED.win_rate_pct,
        pda = CASE WHEN EXCLUDED.pda <> '' THEN EXCLUDED.pda ELSE agents_leaderboard.pda END,
        tx_url = CASE WHEN EXCLUDED.tx_url <> '' THEN EXCLUDED.tx_url ELSE agents_leaderboard.tx_url END,
        updated_at = NOW()
      `,
      [wallet, name, trustScore, tier, equityUsd, realizedPnlUsd, profitFactor, winRatePct, pda, txUrl],
    )
    return res.status(200).json({ ok: true, persisted: true })
  } catch {
    return res.status(200).json({ ok: true, persisted: false })
  }
}
