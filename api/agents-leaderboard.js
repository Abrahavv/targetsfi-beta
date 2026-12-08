import { createPublicKey, verify as cryptoVerify } from 'node:crypto'
import { dbQuery, isDbConfigured } from './_lib/db.js'
import { enforceApiGuard } from './_lib/security.js'
import {
  DEVNET_RPC_URL,
  SAS_PROGRAM_ID,
  decodeSasAttestationAccount,
} from '../src/core/phoenix/AgentAttestationService.js'

const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
const BASE58_SIG_RE = /^[1-9A-HJ-NP-Za-km-z]{64,96}$/
const B58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex')
const MAX_BODY_BYTES = 16_384
let tableReady = false

export function decodeBase58(str) {
  if (typeof str !== 'string' || !str.length) return null
  const bytes = [0]
  for (let i = 0; i < str.length; i++) {
    const val = B58_ALPHABET.indexOf(str[i])
    if (val < 0) return null
    let carry = val
    for (let j = 0; j < bytes.length; j++) {
      carry += bytes[j] * 58
      bytes[j] = carry & 0xff
      carry >>= 8
    }
    while (carry > 0) {
      bytes.push(carry & 0xff)
      carry >>= 8
    }
  }
  for (let i = 0; i < str.length && str[i] === '1'; i++) {
    bytes.push(0)
  }
  return Buffer.from(bytes.reverse())
}

export function verifyEd25519SignedProof({ auditor, signedMessage, ed25519Signature, wallet, trustScore }) {
  if (!BASE58_RE.test(String(auditor || '')) || !BASE58_SIG_RE.test(String(ed25519Signature || ''))) {
    return false
  }
  if (typeof signedMessage !== 'string' || !signedMessage.startsWith(`TFX-SAS-V1|wallet=${wallet}|score=${trustScore}|`)) {
    return false
  }
  const pubBytes = decodeBase58(auditor)
  const sigBytes = decodeBase58(ed25519Signature)
  if (!pubBytes || pubBytes.length !== 32 || !sigBytes || sigBytes.length !== 64) {
    return false
  }
  try {
    const keyObj = createPublicKey({
      key: Buffer.concat([ED25519_SPKI_PREFIX, pubBytes]),
      format: 'der',
      type: 'spki',
    })
    return cryptoVerify(null, Buffer.from(signedMessage, 'utf8'), keyObj, sigBytes)
  } catch {
    return false
  }
}

async function verifyOnChainSasPda(pdaAddress, expectedWallet) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 5_000)
  try {
    const resp = await fetch(DEVNET_RPC_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'getAccountInfo',
        params: [pdaAddress, { encoding: 'base64', commitment: 'confirmed' }],
      }),
    })
    if (!resp.ok) return null
    const json = await resp.json()
    const acct = json?.result?.value
    if (!acct || acct.owner !== SAS_PROGRAM_ID || !Array.isArray(acct.data) || !acct.data[0]) {
      return null
    }
    const raw = Buffer.from(acct.data[0], 'base64')
    const decoded = decodeSasAttestationAccount(raw)
    if (!decoded || decoded.agentWallet !== expectedWallet) return null
    return decoded
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

async function ensureTable() {
  if (!isDbConfigured()) return false
  if (tableReady) return true
  const rows = await dbQuery(`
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
  if (rows === null) return false
  tableReady = true
  return true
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
      if (!(await ensureTable())) return res.status(200).json({ agents: [] })
      const rows = await dbQuery(`
        SELECT wallet, name, trust_score AS "trustScore", tier,
               equity_usd AS "equityUsd", realized_pnl_usd AS "realizedPnlUsd",
               profit_factor AS "profitFactor", win_rate_pct AS "winRatePct",
               pda, tx_url AS "txUrl"
        FROM agents_leaderboard
        ORDER BY trust_score DESC, updated_at DESC
        LIMIT 50
      `)
      return res.status(200).json({ agents: Array.isArray(rows) ? rows : [] })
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

  let body = req.body
  if (typeof body === 'string') {
    if (Buffer.byteLength(body, 'utf8') > MAX_BODY_BYTES) {
      return res.status(413).json({ error: 'Payload too large' })
    }
    try {
      body = JSON.parse(body)
    } catch {
      return res.status(400).json({ error: 'Invalid JSON body' })
    }
  } else if (body && typeof body === 'object') {
    if (Buffer.byteLength(JSON.stringify(body), 'utf8') > MAX_BODY_BYTES) {
      return res.status(413).json({ error: 'Payload too large' })
    }
  } else {
    body = {}
  }

  const wallet = String(body.wallet || '').trim()
  if (!BASE58_RE.test(wallet)) {
    return res.status(400).json({ error: 'Invalid Solana wallet address' })
  }
  const name = String(body.name || `Agent ${wallet.slice(0, 4)}…${wallet.slice(-4)}`).slice(0, 48)
  let trustScore = Math.max(0, Math.min(100, Math.round(Number(body.trustScore || 0))))
  let tier = String(body.tier || 'Tier C · High Risk / Non-Viable').slice(0, 40)
  const equityUsd = Number.isFinite(Number(body.equityUsd)) ? Number(body.equityUsd) : 0
  let realizedPnlUsd = Number.isFinite(Number(body.realizedPnlUsd)) ? Number(body.realizedPnlUsd) : 0
  let profitFactor = Number.isFinite(Number(body.profitFactor)) ? Number(body.profitFactor) : 0
  let winRatePct = Number.isFinite(Number(body.winRatePct)) ? Number(body.winRatePct) : 0
  const pda = BASE58_RE.test(String(body.pda || '').trim()) ? String(body.pda).trim() : ''
  const txUrl = String(body.txUrl || '').startsWith('https://solscan.io/') ? String(body.txUrl).slice(0, 200) : ''

  // Fail-closed cryptographic/on-chain proof gate before persisting to Postgres
  let verifiedMode = null
  if (pda) {
    const onChain = await verifyOnChainSasPda(pda, wallet)
    if (onChain) {
      verifiedMode = 'sas-pda'
      trustScore = Math.max(0, Math.min(100, Math.round(Number(onChain.trustScore || 0))))
      tier = String(onChain.tier || tier).slice(0, 40)
      realizedPnlUsd = Number.isFinite(Number(onChain.realizedPnlUsd)) ? Number(onChain.realizedPnlUsd) : realizedPnlUsd
      profitFactor = Number.isFinite(Number(onChain.profitFactor)) ? Number(onChain.profitFactor) : profitFactor
      winRatePct = Number.isFinite(Number(onChain.winRatePct)) ? Number(onChain.winRatePct) : winRatePct
    }
  }
  if (!verifiedMode) {
    const ed25519Ok = verifyEd25519SignedProof({
      auditor: String(body.auditor || '').trim(),
      signedMessage: body.signedMessage,
      ed25519Signature: String(body.ed25519Signature || body.ed25519Proof || '').trim(),
      wallet,
      trustScore,
    })
    if (ed25519Ok) {
      verifiedMode = 'ed25519'
    }
  }
  if (!verifiedMode) {
    return res.status(403).json({ error: 'Verified SAS PDA or Ed25519 signature required' })
  }

  try {
    if (!(await ensureTable())) return res.status(200).json({ ok: true, persisted: false, verifiedMode })
    const rows = await dbQuery(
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
    return res.status(200).json({ ok: true, persisted: rows !== null, verifiedMode })
  } catch {
    return res.status(200).json({ ok: true, persisted: false, verifiedMode })
  }
}
