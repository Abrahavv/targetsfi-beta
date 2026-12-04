// Zero-Trust JSON-RPC Proxy for Dedicated Helius / Solana Mainnet RPC
// Keeps HELIUS_API_KEY strictly server-side with method allowlist and payload cap.

export const ALLOWED_METHODS = new Set([
  'getLatestBlockhash',
  'getAccountInfo',
  'getMultipleAccounts',
  'getBalance',
  'getTokenAccountsByOwner',
  'getTokenAccountBalance',
  'getRecentPrioritizationFees',
  'getFeeForMessage',
  'simulateTransaction',
  'sendTransaction',
  'getSignatureStatuses',
  'getTransaction',
  'getAddressLookupTable',
  'getSlot',
  'getEpochInfo',
  'getMinimumBalanceForRentExemption',
])

const MAX_BODY_BYTES = 65_536
const MAX_BATCH_SIZE = 5
const PUBLIC_FALLBACK_RPC = 'https://solana-rpc.publicnode.com'

function isValidSingleCall(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false
  if (item.jsonrpc !== '2.0') return false
  if (typeof item.method !== 'string' || !ALLOWED_METHODS.has(item.method)) return false
  return true
}

export function isAllowedRpcRequest(body) {
  if (!body || typeof body !== 'object') return false
  if (Array.isArray(body)) {
    if (body.length === 0 || body.length > MAX_BATCH_SIZE) return false
    return body.every(isValidSingleCall)
  }
  return isValidSingleCall(body)
}

function getUpstreamRpcUrl() {
  const heliusKey = process.env.HELIUS_API_KEY
  if (heliusKey && typeof heliusKey === 'string' && heliusKey.trim().length > 0) {
    return `https://mainnet.helius-rpc.com/?api-key=${encodeURIComponent(heliusKey.trim())}`
  }
  return PUBLIC_FALLBACK_RPC
}

function isOriginAllowed(req) {
  if (process.env.VERCEL_ENV !== 'production') return true
  const origin = String(req.headers?.origin || '').trim()
  if (!origin) return true
  try {
    const parsed = new URL(origin)
    const host = parsed.hostname.toLowerCase()
    const reqHost = String(req.headers?.host || '').split(':')[0].toLowerCase()
    return (
      host === reqHost ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === 'targetsfi.com' ||
      host.endsWith('.targetsfi.com') ||
      host.endsWith('.vercel.app')
    )
  } catch {
    return false
  }
}

export default async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Cache-Control', 'no-store')

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  if (!isOriginAllowed(req)) {
    return res.status(403).json({ error: 'Origin not allowed' })
  }

  let body = req.body
  if (typeof body === 'string') {
    if (Buffer.byteLength(body, 'utf8') > MAX_BODY_BYTES) {
      return res.status(413).json({ error: 'Payload too large' })
    }
    try {
      body = JSON.parse(body)
    } catch {
      return res.status(400).json({ error: 'Invalid JSON payload' })
    }
  } else {
    const rawSize = Buffer.byteLength(JSON.stringify(body || {}), 'utf8')
    if (rawSize > MAX_BODY_BYTES) {
      return res.status(413).json({ error: 'Payload too large' })
    }
  }

  if (!isAllowedRpcRequest(body)) {
    return res.status(403).json({ error: 'RPC method not permitted' })
  }

  const upstream = getUpstreamRpcUrl()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8_000)

  try {
    const upstreamRes = await fetch(upstream, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const text = await upstreamRes.text()
    res.setHeader('Content-Type', 'application/json')
    return res.status(upstreamRes.status).send(text)
  } catch {
    return res.status(502).json({ error: 'Solana RPC temporarily unavailable' })
  } finally {
    clearTimeout(timer)
  }
}
