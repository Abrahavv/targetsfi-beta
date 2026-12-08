import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign as cryptoSign } from 'node:crypto';
import {
  isOriginAllowed,
  issueSessionCookie,
  verifySessionCookie,
  checkRateLimit,
  resetRateLimits,
} from '../api/_lib/security.js';
import rpcHandler, { resetRpcCache } from '../api/rpc.js';
import solanaRpcHandler from '../api/solana-rpc.js';
import { buildBatchBurnInsert, buildBatchFillInsert } from '../api/helius-webhook.js';
import phoenixSnapHandler, { serializeWithBigInt } from '../api/phoenix-snapshot.js';
import agentsLeaderboardHandler from '../api/agents-leaderboard.js';
import { bytesToBase58 } from '../src/core/domain/SolanaWalletService.js';
import { getExchangeSnap } from '../src/core/phoenix/PhoenixNativeService.js';

function createMockRes() {
  const headers = new Map();
  let statusCode = 200;
  let body = null;
  const res = {
    setHeader(k, v) {
      headers.set(String(k).toLowerCase(), v);
    },
    getHeader(k) {
      return headers.get(String(k).toLowerCase());
    },
    status(code) {
      statusCode = code;
      return res;
    },
    json(payload) {
      body = payload;
      return res;
    },
    send(payload) {
      body = payload;
      return res;
    },
    get statusCode() {
      return statusCode;
    },
    get body() {
      return body;
    },
  };
  return res;
}

function withProdEnv(fn) {
  const prevEnv = process.env.VERCEL_ENV;
  const prevSecret = process.env.API_SESSION_SECRET;
  process.env.VERCEL_ENV = 'production';
  process.env.API_SESSION_SECRET = 'test-prod-session-secret-32-bytes-minimum';
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      if (prevEnv === undefined) delete process.env.VERCEL_ENV;
      else process.env.VERCEL_ENV = prevEnv;
      if (prevSecret === undefined) delete process.env.API_SESSION_SECRET;
      else process.env.API_SESSION_SECRET = prevSecret;
    });
}

test('isOriginAllowed enforces strict same-origin in production and rejects wildcards/scripts', async () => {
  await withProdEnv(() => {
    assert.equal(
      isOriginAllowed({ headers: { host: 'targetsfi.app' } }, { requireOrigin: true }),
      false,
      'POST without Origin must be blocked'
    );
    assert.equal(
      isOriginAllowed({ headers: { host: 'targetsfi.app', origin: 'https://evil.vercel.app' } }, { requireOrigin: true }),
      false,
      'Wildcard *.vercel.app must be blocked'
    );
    assert.equal(
      isOriginAllowed({ headers: { host: 'targetsfi.app', origin: 'https://targetsfi.app' } }, { requireOrigin: true }),
      true
    );
    assert.equal(
      isOriginAllowed({ headers: { host: 'targetsfi.app', origin: 'https://targetsfi.com' } }, { requireOrigin: true }),
      true
    );
    assert.equal(
      isOriginAllowed({ headers: { host: 'preview-123.vercel.app', origin: 'https://preview-123.vercel.app' } }, { requireOrigin: true }),
      true,
      'Exact reqHost must be allowed for preview deployments'
    );
    assert.equal(
      isOriginAllowed({ headers: { host: 'targetsfi.app', 'sec-fetch-site': 'same-origin' } }, { requireOrigin: false }),
      true,
      'GET with Sec-Fetch-Site: same-origin must be allowed'
    );
    assert.equal(
      isOriginAllowed({ headers: { host: 'targetsfi.app' } }, { requireOrigin: false }),
      false,
      'GET without Origin, Referer, or Sec-Fetch-Site must be blocked'
    );
  });
});

test('issueSessionCookie and verifySessionCookie enforce HMAC, expiry, and User-Agent binding', async () => {
  await withProdEnv(() => {
    const req = {
      headers: {
        host: 'targetsfi.app',
        origin: 'https://targetsfi.app',
        'user-agent': 'TargetsFiTestBrowser/1.0',
      },
    };
    const res = createMockRes();
    assert.equal(issueSessionCookie(req, res), true);

    const setCookie = res.getHeader('set-cookie');
    assert.ok(setCookie && setCookie.includes('__Host-tfx_sid='));
    assert.ok(setCookie.includes('HttpOnly'));
    assert.ok(setCookie.includes('SameSite=Strict'));
    assert.ok(setCookie.includes('Secure'));

    const cookiePair = setCookie.split(';')[0];
    assert.equal(
      verifySessionCookie({
        headers: { cookie: cookiePair, 'user-agent': 'TargetsFiTestBrowser/1.0' },
      }),
      true
    );

    // Tampered signature
    const tampered = cookiePair.slice(0, -1) + (cookiePair.endsWith('0') ? '1' : '0');
    assert.equal(
      verifySessionCookie({
        headers: { cookie: tampered, 'user-agent': 'TargetsFiTestBrowser/1.0' },
      }),
      false
    );

    // Mismatched User-Agent
    assert.equal(
      verifySessionCookie({
        headers: { cookie: cookiePair, 'user-agent': 'curl/8.0.1' },
      }),
      false
    );

    // Expired token
    const [, rawVal] = cookiePair.split('=');
    const [, nonce, sig] = rawVal.split('.');
    assert.equal(
      verifySessionCookie({
        headers: {
          cookie: `__Host-tfx_sid=1000000000.${nonce}.${sig}`,
          'user-agent': 'TargetsFiTestBrowser/1.0',
        },
      }),
      false
    );
  });
});

test('checkRateLimit enforces per-IP limits cleanly', () => {
  resetRateLimits();
  const req = { headers: { 'x-forwarded-for': '203.0.113.42' } };
  for (let i = 0; i < 5; i++) {
    const res = checkRateLimit(req, { bucket: 'test-bucket', limit: 5, windowMs: 60_000 });
    assert.equal(res.allowed, true);
  }
  const blocked = checkRateLimit(req, { bucket: 'test-bucket', limit: 5, windowMs: 60_000 });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec > 0);
  resetRateLimits();
});

test('1,000 concurrent users on /api/rpc coalesce into 1 upstream call with exact id preservation and <500ms latency', async () => {
  resetRateLimits();
  resetRpcCache();

  const origFetch = globalThis.fetch;
  let upstreamCalls = 0;
  globalThis.fetch = async (_url, _opts) => {
    upstreamCalls += 1;
    await new Promise((r) => setTimeout(r, 15));
    return new Response(
      JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        result: { value: { blockhash: '11111111111111111111111111111111', lastValidBlockHeight: 999 } },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  try {
    await withProdEnv(async () => {
      const ua = 'TargetsFiLoadTest/1.0';
      const sessionRes = createMockRes();
      issueSessionCookie({ headers: { 'user-agent': ua } }, sessionRes);
      const cookiePair = sessionRes.getHeader('set-cookie').split(';')[0];

      const t0 = performance.now();
      const responses = await Promise.all(
        Array.from({ length: 1000 }, (_, idx) => {
          const req = {
            method: 'POST',
            headers: {
              host: 'targetsfi.app',
              origin: 'https://targetsfi.app',
              'user-agent': ua,
              cookie: cookiePair,
              'x-forwarded-for': `10.${Math.floor(idx / 250)}.${idx % 250}.1`,
            },
            body: {
              jsonrpc: '2.0',
              id: idx + 1,
              method: 'getLatestBlockhash',
              params: [{ commitment: 'confirmed' }],
            },
          };
          const res = createMockRes();
          return rpcHandler(req, res).then(() => res);
        })
      );
      const elapsedMs = performance.now() - t0;

      assert.equal(upstreamCalls, 1, '1,000 concurrent requests must coalesce to exactly 1 upstream fetch');
      assert.ok(elapsedMs < 500, `Expected <500ms for 1,000 concurrent calls, got ${elapsedMs.toFixed(1)}ms`);

      for (let i = 0; i < responses.length; i++) {
        assert.equal(responses[i].statusCode, 200);
        assert.equal(responses[i].body.id, i + 1);
        assert.equal(responses[i].body.result.value.lastValidBlockHeight, 999);
      }
    });
  } finally {
    globalThis.fetch = origFetch;
    resetRateLimits();
    resetRpcCache();
  }
});

test('buildBatchBurnInsert and buildBatchFillInsert build single multi-row parameterized SQL statements', () => {
  assert.equal(buildBatchBurnInsert([]), null);
  assert.equal(buildBatchFillInsert([]), null);

  const burnBatch = buildBatchBurnInsert([
    {
      signature: 'sig1',
      vault_type: 'economic',
      amount_raw: 100,
      entropy_rate_bps: 300,
      slot: 10,
      burned_at: '2026-01-01T00:00:00.000Z',
    },
    {
      signature: 'sig2',
      vault_type: 'blackbox',
      amount_raw: 200,
      entropy_rate_bps: 600,
      slot: 11,
      burned_at: '2026-01-01T00:00:01.000Z',
    },
  ]);
  assert.ok(burnBatch.sql.includes('($1, $2, $3, $4, $5, $6), ($7, $8, $9, $10, $11, $12)'));
  assert.equal(burnBatch.params.length, 12);

  const fillBatch = buildBatchFillInsert([
    {
      signature: 'fsig1',
      vault_pda: 'pda1',
      market: 'SOL/USDC',
      side: 1,
      notional_usdc_micro: 1_000_000,
      pnl_usdc_micro: 50_000,
      slot: 20,
      executed_at: '2026-01-01T00:00:00.000Z',
    },
    {
      signature: 'fsig2',
      vault_pda: 'pda2',
      market: 'BTC/USDC',
      side: -1,
      notional_usdc_micro: 2_000_000,
      pnl_usdc_micro: -10_000,
      slot: 21,
      executed_at: '2026-01-01T00:00:02.000Z',
    },
  ]);
  assert.ok(
    fillBatch.sql.includes(
      '($1, $2, $3, $4, $5, $6, $7, $8), ($9, $10, $11, $12, $13, $14, $15, $16)'
    )
  );
  assert.equal(fillBatch.params.length, 16);
});

test('phoenix-snapshot handler enforces method/origin/session guard and serializeWithBigInt preserves BigInt', async () => {
  const encoded = serializeWithBigInt({
    slot: 1234567890123456789n,
    markets: [{ symbol: 'SOL', maxSizeBaseLots: 9999999999999n, tickSize: 100 }],
  });
  assert.ok(encoded.includes('"__bi:1234567890123456789"'));
  assert.ok(encoded.includes('"__bi:9999999999999"'));

  const resMethod = createMockRes();
  await phoenixSnapHandler({ method: 'POST', headers: {} }, resMethod);
  assert.equal(resMethod.statusCode, 405);

  await withProdEnv(async () => {
    resetRateLimits();
    const resNoOrigin = createMockRes();
    await phoenixSnapHandler({ method: 'GET', headers: { host: 'targetsfi.app' } }, resNoOrigin);
    assert.equal(resNoOrigin.statusCode, 403);
    resetRateLimits();
  });
});

test('getExchangeSnap singleflights concurrent callers and caches snapshot', async () => {
  let calls = 0;
  const mockSnap = {
    slot: 42n,
    markets: [{ symbol: 'SOL', tickSize: 100 }],
  };
  const mockClient = {
    api: {
      exchange: () => ({
        getSnapshot: async () => {
          calls += 1;
          await new Promise((r) => setTimeout(r, 20));
          return mockSnap;
        },
      }),
    },
  };

  const [a, b, c] = await Promise.all([
    getExchangeSnap(mockClient, true),
    getExchangeSnap(mockClient, false),
    getExchangeSnap(mockClient, false),
  ]);
  const d = await getExchangeSnap(mockClient, false);

  assert.equal(calls, 1, 'Expected concurrent and sequential snapshot calls to coalesce into 1 fetch');
  assert.equal(a.slot, 42n);
  assert.equal(b, a);
  assert.equal(c, a);
  assert.equal(d, a);
});

test('agents-leaderboard handler enforces method, origin/session guard, Base58 validation, and clean fallback', async () => {
  const resMethod = createMockRes();
  await agentsLeaderboardHandler({ method: 'DELETE', headers: {} }, resMethod);
  assert.equal(resMethod.statusCode, 405);

  const resGet = createMockRes();
  await agentsLeaderboardHandler({ method: 'GET', headers: { host: 'localhost:5173' } }, resGet);
  assert.equal(resGet.statusCode, 200);
  assert.ok(Array.isArray(resGet.body?.agents));

  await withProdEnv(async () => {
    resetRateLimits();
    const resNoOrigin = createMockRes();
    await agentsLeaderboardHandler(
      { method: 'POST', headers: { host: 'targetsfi.app' }, body: { wallet: '11111111111111111111111111111111' } },
      resNoOrigin,
    );
    assert.equal(resNoOrigin.statusCode, 403);

    const reqCookie = { headers: { host: 'targetsfi.app', origin: 'https://targetsfi.app', 'user-agent': 'TestUA/1.0' } };
    const resCookie = createMockRes();
    issueSessionCookie(reqCookie, resCookie);
    const cookiePair = resCookie.getHeader('set-cookie').split(';')[0];

    const resBadWallet = createMockRes();
    await agentsLeaderboardHandler(
      {
        method: 'POST',
        headers: { host: 'targetsfi.app', origin: 'https://targetsfi.app', cookie: cookiePair, 'user-agent': 'TestUA/1.0' },
        body: { wallet: 'not-a-valid-wallet!' },
      },
      resBadWallet,
    );
    assert.equal(resBadWallet.statusCode, 400);

    // Unsigned body must be rejected fail-closed with 403
    const resUnsigned = createMockRes();
    await agentsLeaderboardHandler(
      {
        method: 'POST',
        headers: { host: 'targetsfi.app', origin: 'https://targetsfi.app', cookie: cookiePair, 'user-agent': 'TestUA/1.0' },
        body: {
          wallet: 'G1ETRKzCnWB5Moa78Vph6pu5SZynbJQNW3a1y2xLegR',
          trustScore: 99,
          tier: 'Tier S · Elite / Institutional',
        },
      },
      resUnsigned,
    );
    assert.equal(resUnsigned.statusCode, 403);

    // Real Ed25519 signed proof must be accepted (200, verifiedMode === 'ed25519')
    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    const spkiDer = publicKey.export({ format: 'der', type: 'spki' });
    const rawPub32 = spkiDer.subarray(spkiDer.length - 32);
    const auditorB58 = bytesToBase58(rawPub32);
    const agentWallet = 'G1ETRKzCnWB5Moa78Vph6pu5SZynbJQNW3a1y2xLegR';
    const signedMessage = `TFX-SAS-V1|wallet=${agentWallet}|score=91|hash=${'a'.repeat(64)}`;
    const sigBytes = cryptoSign(null, Buffer.from(signedMessage, 'utf8'), privateKey);
    const sigB58 = bytesToBase58(sigBytes);

    const resSignedOk = createMockRes();
    await agentsLeaderboardHandler(
      {
        method: 'POST',
        headers: { host: 'targetsfi.app', origin: 'https://targetsfi.app', cookie: cookiePair, 'user-agent': 'TestUA/1.0' },
        body: {
          wallet: agentWallet,
          trustScore: 91,
          tier: 'Tier S · Elite / Institutional',
          auditor: auditorB58,
          signedMessage,
          ed25519Signature: sigB58,
        },
      },
      resSignedOk,
    );
    assert.equal(resSignedOk.statusCode, 200);
    assert.equal(resSignedOk.body?.verifiedMode, 'ed25519');

    // Tampered trustScore with same signature must fail closed (403)
    const resTampered = createMockRes();
    await agentsLeaderboardHandler(
      {
        method: 'POST',
        headers: { host: 'targetsfi.app', origin: 'https://targetsfi.app', cookie: cookiePair, 'user-agent': 'TestUA/1.0' },
        body: {
          wallet: agentWallet,
          trustScore: 100,
          tier: 'Tier S · Elite / Institutional',
          auditor: auditorB58,
          signedMessage,
          ed25519Signature: sigB58,
        },
      },
      resTampered,
    );
    assert.equal(resTampered.statusCode, 403);
    resetRateLimits();
  });
});

test('solana-rpc handler uses a fresh AbortController on failover when primary Helius RPC aborts', async () => {
  const origFetch = globalThis.fetch;
  const origKey = process.env.HELIUS_API_KEY;
  process.env.HELIUS_API_KEY = 'unit-test-helius-key';
  let primaryCalls = 0;
  let fallbackCalls = 0;

  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes('helius-rpc.com')) {
      primaryCalls += 1;
      const err = new Error('Primary aborted');
      err.name = 'AbortError';
      throw err;
    }
    assert.equal(init?.signal?.aborted, false, 'Failover fetch must receive a fresh non-aborted signal');
    fallbackCalls += 1;
    const reqBody = JSON.parse(String(init?.body || '{}'));
    if (reqBody.method === 'getBalance') {
      return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: { context: { slot: 777 }, value: 2_500_000_000 } }), { status: 200 });
    }
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: { value: [] } }), { status: 200 });
  };

  try {
    await withProdEnv(async () => {
      resetRateLimits();
      const reqCookie = { headers: { host: 'targetsfi.app', origin: 'https://targetsfi.app', 'user-agent': 'TestUA/1.0' } };
      const resCookie = createMockRes();
      issueSessionCookie(reqCookie, resCookie);
      const cookiePair = resCookie.getHeader('set-cookie').split(';')[0];

      const res = createMockRes();
      await solanaRpcHandler(
        {
          method: 'GET',
          headers: {
            host: 'targetsfi.app',
            origin: 'https://targetsfi.app',
            'sec-fetch-site': 'same-origin',
            cookie: cookiePair,
            'user-agent': 'TestUA/1.0',
          },
          query: { wallet: '332xM3WW4ekckVhgLpRExdxoLw9byXgLtN8LNZVV4Uxt' },
        },
        res,
      );
      assert.equal(res.statusCode, 200);
      assert.ok(primaryCalls >= 1);
      assert.ok(fallbackCalls >= 1);
      assert.equal(res.body?.solAmount, 2.5);
    });
  } finally {
    globalThis.fetch = origFetch;
    if (origKey === undefined) delete process.env.HELIUS_API_KEY;
    else process.env.HELIUS_API_KEY = origKey;
    resetRateLimits();
  }
});
