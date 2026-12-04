import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'
import { ALLOWED_METHODS, isAllowedRpcRequest } from '../api/rpc.js'
import {
  PHOENIX_FLIGHT_PROGRAM_ID,
  PHOENIX_PERP_PROGRAM_ID,
  classifyHeliusEvent,
} from '../api/helius-webhook.js'
import { resolvePortfolioRangeWindow } from '../src/core/phoenix/PhoenixPairEngine.js'

test('Zero-Trust /api/rpc allowlist permits required Solana methods and blocks dangerous ones', () => {
  for (const method of ['getLatestBlockhash', 'simulateTransaction', 'sendTransaction', 'getAccountInfo']) {
    assert.equal(ALLOWED_METHODS.has(method), true, `${method} must be allowed`)
    assert.equal(isAllowedRpcRequest({ jsonrpc: '2.0', id: 1, method, params: [] }), true)
  }

  for (const blocked of ['getProgramAccounts', 'getSignaturesForAddress', 'requestAirdrop', 'admin_shutdown']) {
    assert.equal(ALLOWED_METHODS.has(blocked), false, `${blocked} must be blocked`)
    assert.equal(isAllowedRpcRequest({ jsonrpc: '2.0', id: 1, method: blocked, params: [] }), false)
  }

  assert.equal(isAllowedRpcRequest([]), false)
  assert.equal(isAllowedRpcRequest(null), false)
  assert.equal(isAllowedRpcRequest({ jsonrpc: '1.0', method: 'getSlot' }), false)
  const validBatch = Array.from({ length: 5 }, (_, i) => ({ jsonrpc: '2.0', id: i, method: 'getSlot' }))
  assert.equal(isAllowedRpcRequest(validBatch), true)
  const oversizedBatch = Array.from({ length: 6 }, (_, i) => ({ jsonrpc: '2.0', id: i, method: 'getSlot' }))
  assert.equal(isAllowedRpcRequest(oversizedBatch), false)
})

test('Phoenix Portfolio range windows stay in milliseconds and strictly <= 365 days', () => {
  const MAX_SPAN_MS = 365 * 86_400_000
  for (const range of ['1D', '1W', '1M', '3M', '6M', 'YTD', '1Y', 'All']) {
    const { resolution, startTime, endTime } = resolvePortfolioRangeWindow(range)
    assert.ok(resolution === '1h' || resolution === '1d', `valid resolution for ${range}`)
    assert.ok(startTime > 1e12 && endTime > 1e12, `timestamps must be in ms for ${range}`)
    assert.ok(endTime > startTime, `endTime > startTime for ${range}`)
    assert.ok(endTime - startTime <= MAX_SPAN_MS, `span <= 365d for ${range}`)
  }
})

test('Helius Webhook classifier indexes Phoenix Perp & Flight fills and rejects malformed signatures', () => {
  const validSig = '5Uz5VqQAqBwkFmarphARyqDGZKxffXu9qaGznqa84kut4QQFRAf8KdXS7QxdwpWg7weKrhMsoAMPSz5u8EAQTCew'

  const perpRes = classifyHeliusEvent({
    signature: validSig,
    slot: 477392934,
    timestamp: 1796391385,
    market: 'SPY-PERP-EXTRA-LONG-UNBOUNDED-STRING-1234567890',
    instructions: [{ programId: PHOENIX_PERP_PROGRAM_ID }],
  })
  assert.ok(perpRes.fill, 'Phoenix Perp Program ID must be indexed')
  assert.equal(perpRes.fill.signature, validSig)
  assert.ok(perpRes.fill.market.length <= 32, 'market string must be bounded <= 32 chars')

  const flightRes = classifyHeliusEvent({
    signature: validSig,
    slot: 477392935,
    instructions: [{ programId: PHOENIX_FLIGHT_PROGRAM_ID }],
  })
  assert.ok(flightRes.fill, 'Phoenix Flight Program ID must be indexed')

  // Reject SQLi / non-Base58 / truncated signatures
  for (const badSig of ["'; DROP TABLE verified_fills;--", 'short_sig', '0OIl_invalid_base58_' + '1'.repeat(60)]) {
    const bad = classifyHeliusEvent({
      signature: badSig,
      instructions: [{ programId: PHOENIX_PERP_PROGRAM_ID }],
    })
    assert.equal(bad.fill, null)
    assert.equal(bad.burn, null)
  }
})

test('Client Bundle Secret Hygiene: dist/assets/*.js contains zero leaked RPC or API keys', () => {
  const assetsDir = path.resolve(process.cwd(), 'dist', 'assets')
  if (!fs.existsSync(assetsDir)) return
  const jsFiles = fs.readdirSync(assetsDir).filter((f) => f.endsWith('.js'))
  assert.ok(jsFiles.length > 0, 'dist/assets must contain built JS bundles')

  for (const file of jsFiles) {
    const content = fs.readFileSync(path.join(assetsDir, file), 'utf8')
    assert.equal(
      content.includes('mainnet.helius-rpc.com/?api-key='),
      false,
      `Bundle ${file} must never inline Helius API key`,
    )
    assert.equal(
      content.includes('TOKENS_XYZ_API_KEY'),
      false,
      `Bundle ${file} must never inline TOKENS_XYZ_API_KEY`,
    )
  }
})
