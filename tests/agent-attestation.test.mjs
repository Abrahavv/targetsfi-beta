import test from 'node:test';
import assert from 'node:assert/strict';
import { Connection, PublicKey, SystemProgram, TransactionMessage, VersionedTransaction } from '@solana/web3.js';
import { assertTransactionSafety } from '../src/core/domain/SolanaWalletService.js';
import {
  DEVNET_RPC_URL,
  SAS_ATTESTATION_ACCOUNT_DISCRIMINATOR,
  SAS_PROGRAM_ID,
  buildSasAttestationV0Tx,
  computeAuditHashBytes,
  decodeSasAttestationAccount,
  deriveSasPdas,
  encodeSasAttestationData,
} from '../src/core/phoenix/AgentAttestationService.js';

const MOCK_AGENT_WALLET = 'G1ETRKzCnWB5Moa78Vph6pu5SZynbJQNW3a1y2xLegR';
const MOCK_AUDITOR_WALLET = '332xM3WW4ekckVhgLpRExdxoLw9byXgLtN8LNZVV4Uxt';
const MOCK_BLOCKHASH = '5Uz5VqQAqBwkFmarphARyqDGZKxffXu9qaGznqa84kut';

test('deriveSasPdas deterministically derives off-curve Credential, Schema, and Attestation PDAs on Official SAS', async () => {
  const first = await deriveSasPdas({ authority: MOCK_AUDITOR_WALLET, agentWallet: MOCK_AGENT_WALLET });
  const second = await deriveSasPdas({ authority: MOCK_AUDITOR_WALLET, agentWallet: MOCK_AGENT_WALLET });
  assert.equal(first.credentialPda, second.credentialPda);
  assert.equal(first.schemaPda, second.schemaPda);
  assert.equal(first.attestationPda, second.attestationPda);
  assert.equal(PublicKey.isOnCurve(first.credentialPk.toBytes()), false);
  assert.equal(PublicKey.isOnCurve(first.schemaPk.toBytes()), false);
  assert.equal(PublicKey.isOnCurve(first.attestationPk.toBytes()), false);
});

test('encodeSasAttestationData and decodeSasAttestationAccount preserve exact Borsh layout (positive & negative PnL)', async () => {
  const pdas = await deriveSasPdas({ authority: MOCK_AUDITOR_WALLET, agentWallet: MOCK_AGENT_WALLET });
  const { hex: hashHex } = await computeAuditHashBytes({
    wallet: MOCK_AGENT_WALLET,
    trustScore: 91,
    rawFillsCount: 1737,
    realizedPnlUsd: -12345.67,
    profitFactor: 6.29,
    winRatePct: 57.1,
  });

  const payload = await encodeSasAttestationData({
    wallet: MOCK_AGENT_WALLET,
    trustScore: 91,
    tierCode: 4,
    verifiedFills: 1737,
    realizedPnlUsd: -12345.67,
    profitFactor: 6.29,
    winRatePct: 57.1,
    auditHashHex: hashHex,
  });
  assert.equal(payload.length, 86);

  // Construct synthetic 259-byte Official SAS Attestation account buffer
  const acct = new Uint8Array(1 + 32 + 32 + 32 + 4 + payload.length + 32 + 8 + 32);
  const view = new DataView(acct.buffer);
  acct[0] = SAS_ATTESTATION_ACCOUNT_DISCRIMINATOR;
  acct.set(new PublicKey(MOCK_AGENT_WALLET).toBytes(), 1);
  acct.set(pdas.credentialPk.toBytes(), 33);
  acct.set(pdas.schemaPk.toBytes(), 65);
  view.setUint32(97, payload.length, true);
  acct.set(payload, 101);
  const signerOff = 101 + payload.length;
  acct.set(new PublicKey(MOCK_AUDITOR_WALLET).toBytes(), signerOff);
  view.setBigInt64(signerOff + 32, 1827951000n, true);

  const decoded = decodeSasAttestationAccount(acct);
  assert.equal(decoded.programId, SAS_PROGRAM_ID);
  assert.equal(decoded.agentWallet, MOCK_AGENT_WALLET);
  assert.equal(decoded.auditor, MOCK_AUDITOR_WALLET);
  assert.equal(decoded.credentialPda, pdas.credentialPda);
  assert.equal(decoded.schemaPda, pdas.schemaPda);
  assert.equal(decoded.trustScore, 91);
  assert.equal(decoded.tierCode, 4);
  assert.equal(decoded.tier, 'Tier S · Elite / Institutional');
  assert.equal(decoded.verifiedFills, 1737);
  assert.equal(decoded.realizedPnlMicro, -12345670000n);
  assert.equal(decoded.realizedPnlUsd, -12345.67);
  assert.equal(decoded.profitFactor, 6.29);
  assert.equal(decoded.winRatePct, 57.1);
  assert.equal(decoded.auditHashHex, hashHex);
  assert.equal(decoded.expirySec, 1827951000);
});

test('decodeSasAttestationAccount fails closed on truncated buffers and bad discriminators', () => {
  assert.throws(() => decodeSasAttestationAccount(new Uint8Array(100)), /too short/i);
  const badDisc = new Uint8Array(259);
  badDisc[0] = 99;
  assert.throws(() => decodeSasAttestationAccount(badDisc), /discriminator/i);
});

test('I-9 Security Gate: buildSasAttestationV0Tx passes with allowSas and blocks unauthorized/SystemProgram', async () => {
  const built = await buildSasAttestationV0Tx({
    auditor: MOCK_AUDITOR_WALLET,
    agentWallet: MOCK_AGENT_WALLET,
    metrics: {
      wallet: MOCK_AGENT_WALLET,
      trustScore: 91,
      rawFillsCount: 1737,
      realizedPnlUsd: 786327.23,
      profitFactor: 6.29,
      winRatePct: 57.1,
    },
    blockhash: MOCK_BLOCKHASH,
    needCredential: true,
    needSchema: true,
    existingAttestation: false,
  });

  assert.ok(built.wireBytes > 0 && built.wireBytes <= 1232, `wireBytes=${built.wireBytes} must fit Solana MTU`);
  assert.doesNotThrow(() => assertTransactionSafety(built.transaction, built.securityPolicy));

  // Omitting allowSas must fail closed
  assert.throws(
    () => assertTransactionSafety(built.transaction, { expectedFeePayer: MOCK_AUDITOR_WALLET }),
    /blocked unauthorized program/i
  );

  // Top-level SystemProgram transfer must remain unconditionally blocked even when allowSas is true
  const maliciousIx = SystemProgram.transfer({
    fromPubkey: new PublicKey(MOCK_AUDITOR_WALLET),
    toPubkey: new PublicKey(MOCK_AGENT_WALLET),
    lamports: 1_000_000,
  });
  const badMsg = new TransactionMessage({
    payerKey: new PublicKey(MOCK_AUDITOR_WALLET),
    recentBlockhash: MOCK_BLOCKHASH,
    instructions: [maliciousIx],
  }).compileToV0Message();
  assert.throws(
    () => assertTransactionSafety(new VersionedTransaction(badMsg), built.securityPolicy),
    /blocked unauthorized program/i
  );
});

test('I-9 Live Devnet SAS Simulation: Official Solana Attestation Service (22zoJMtd...4BdG) simulates cleanly and decodes PDA', async () => {
  const conn = new Connection(DEVNET_RPC_URL, 'confirmed');
  const pdas = await deriveSasPdas({ authority: MOCK_AUDITOR_WALLET, agentWallet: MOCK_AGENT_WALLET });

  let infos;
  let latest;
  try {
    [infos, latest] = await Promise.all([
      conn.getMultipleAccountsInfo([pdas.credentialPk, pdas.schemaPk, pdas.attestationPk], 'confirmed'),
      conn.getLatestBlockhash('confirmed'),
    ]);
  } catch {
    // Gracefully skip network assertion if offline sandbox blocks external RPC
    return;
  }

  const [credInfo, schemaInfo, attestInfo] = infos;
  const built = await buildSasAttestationV0Tx({
    auditor: MOCK_AUDITOR_WALLET,
    agentWallet: MOCK_AGENT_WALLET,
    metrics: {
      wallet: MOCK_AGENT_WALLET,
      trustScore: 91,
      rawFillsCount: 1737,
      realizedPnlUsd: 786327.23,
      profitFactor: 6.29,
      winRatePct: 57.1,
    },
    blockhash: latest.blockhash,
    needCredential: !credInfo,
    needSchema: !schemaInfo,
    existingAttestation: Boolean(attestInfo),
  });

  const sim = await conn.simulateTransaction(built.transaction, {
    sigVerify: false,
    replaceRecentBlockhash: true,
    accounts: { encoding: 'base64', addresses: [pdas.attestationPda] },
  });

  assert.equal(sim.value.err, null, `SAS Devnet simulation failed: ${JSON.stringify(sim.value.err)}`);
  const b64 = sim.value.accounts?.[0]?.data?.[0];
  assert.ok(b64, 'Simulated SAS Attestation PDA account data must be returned');
  const decoded = decodeSasAttestationAccount(Uint8Array.from(Buffer.from(b64, 'base64')));
  assert.equal(decoded.trustScore, 91);
  assert.equal(decoded.verifiedFills, 1737);
  assert.equal(decoded.agentWallet, MOCK_AGENT_WALLET);
});
