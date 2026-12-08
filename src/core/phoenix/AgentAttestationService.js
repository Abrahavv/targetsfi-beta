// Official Solana Attestation Service (SAS) Client — Program ID: 22zoJMtdu4tQc2PzL74ZUT7FrwgB1Udec8DdW4yw4BdG
// Zero custom smart contracts, zero extra npm dependencies. Pure @solana/web3.js + Codama/Borsh wire format.
import {
  ComputeBudgetProgram,
  Connection,
  PublicKey,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from '@solana/web3.js';
import {
  assertTransactionSafety,
  bytesToBase58,
  isValidSolanaAddress,
  signAndSendDevnetTransaction,
  signWalletMessageBase58,
} from '../domain/SolanaWalletService.js';

export const DEVNET_RPC_URL = 'https://api.devnet.solana.com';
export const SAS_PROGRAM_ID = '22zoJMtdu4tQc2PzL74ZUT7FrwgB1Udec8DdW4yw4BdG';
export const SAS_EVENT_AUTHORITY = 'DzSpKpST2TSyrxokMXchFz3G2yn5WEGoxzpGEUDjCX4g';
export const DEFAULT_AUDITOR_AUTHORITY = '332xM3WW4ekckVhgLpRExdxoLw9byXgLtN8LNZVV4Uxt';

export const SAS_CREDENTIAL_NAME = 'TARGETSFI';
export const SAS_SCHEMA_NAME = 'TFX_AGENT_V1';
export const SAS_SCHEMA_VERSION = 1;
export const SAS_SCHEMA_DESCRIPTION = 'TargetsFi Phoenix CLOB Agent Trust Attestation v1';
// SAS compact layout types: 0=u8, 1=u16, 2=u32, 8=i64, 12=String
export const SAS_SCHEMA_LAYOUT = new Uint8Array([0, 0, 2, 8, 1, 1, 12]);
export const SAS_SCHEMA_FIELDS = [
  'trustScore',
  'tier',
  'verifiedFills',
  'realizedPnlMicro',
  'profitFactorBps',
  'winRateBps',
  'auditHash',
];

export const SAS_ATTESTATION_ACCOUNT_DISCRIMINATOR = 2;
const CREATE_CREDENTIAL_DISC = 0;
const CREATE_SCHEMA_DISC = 1;
const CREATE_ATTESTATION_DISC = 6;
const CLOSE_ATTESTATION_DISC = 7;

const SAS_PK = new PublicKey(SAS_PROGRAM_ID);
const SAS_EVENT_AUTH_PK = new PublicKey(SAS_EVENT_AUTHORITY);
const SYSTEM_PK = new PublicKey('11111111111111111111111111111111');

export const TIER_LABELS = [
  'Tier C · High Risk / Non-Viable',
  'Tier B · Developing',
  'Tier A · Consistent',
  'Tier A · Consistent',
  'Tier S · Elite / Institutional',
];

export function tierCodeFromScore(score) {
  const s = Number(score || 0);
  if (s >= 85) return 4;
  if (s >= 75) return 3;
  if (s >= 60) return 2;
  if (s >= 45) return 1;
  return 0;
}

function bytesToHex(bytes) {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function concatBytes(...arrays) {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

function encodeU32LE(val) {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, val >>> 0, true);
  return out;
}

function encodeI64LE(val) {
  const out = new Uint8Array(8);
  new DataView(out.buffer).setBigInt64(0, BigInt(val), true);
  return out;
}

function encodeBorshString(str) {
  const utf8 = new TextEncoder().encode(String(str));
  return concatBytes(encodeU32LE(utf8.length), utf8);
}

function encodeBorshBytes(bytes) {
  return concatBytes(encodeU32LE(bytes.length), bytes);
}

async function sha256Bytes(input) {
  const data = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('Web Crypto API unavailable');
  const digest = await subtle.digest('SHA-256', data);
  return new Uint8Array(digest);
}

export async function computeAuditHashBytes(payload) {
  const canonical = JSON.stringify({
    v: 'TFX-SAS-V1',
    wallet: String(payload?.wallet || '').trim(),
    trustScore: Math.max(0, Math.min(100, Math.round(Number(payload?.trustScore || 0)))),
    verifiedFills: Math.max(0, Math.trunc(Number(payload?.rawFillsCount ?? payload?.verifiedFills ?? 0))),
    realizedPnlUsd: Number(Number(payload?.realizedPnlUsd || 0).toFixed(2)),
    profitFactor: Number(Number(payload?.profitFactor || 0).toFixed(2)),
    winRatePct: Number(Number(payload?.winRatePct || 0).toFixed(1)),
  });
  const bytes = await sha256Bytes(canonical);
  return { bytes, hex: bytesToHex(bytes), canonical };
}

/** Derives Official SAS Credential, Schema, and Attestation PDAs for (authority, agentWallet). */
export async function deriveSasPdas({
  authority = DEFAULT_AUDITOR_AUTHORITY,
  agentWallet,
  credentialName = SAS_CREDENTIAL_NAME,
  schemaName = SAS_SCHEMA_NAME,
  schemaVersion = SAS_SCHEMA_VERSION,
}) {
  if (!isValidSolanaAddress(authority)) throw new Error('Invalid authority address');
  if (!isValidSolanaAddress(agentWallet)) throw new Error('Invalid agentWallet address');

  const enc = new TextEncoder();
  const authPk = new PublicKey(authority.trim());
  const agentPk = new PublicKey(agentWallet.trim());

  const [credentialPk, credentialBump] = await PublicKey.findProgramAddress(
    [enc.encode('credential'), authPk.toBytes(), enc.encode(credentialName.slice(0, 32))],
    SAS_PK
  );

  const [schemaPk, schemaBump] = await PublicKey.findProgramAddress(
    [
      enc.encode('schema'),
      credentialPk.toBytes(),
      enc.encode(schemaName.slice(0, 32)),
      Uint8Array.from([schemaVersion & 0xff]),
    ],
    SAS_PK
  );

  const [attestationPk, attestationBump] = await PublicKey.findProgramAddress(
    [enc.encode('attestation'), credentialPk.toBytes(), schemaPk.toBytes(), agentPk.toBytes()],
    SAS_PK
  );

  return {
    credentialPda: credentialPk.toBase58(),
    credentialPk,
    credentialBump,
    schemaPda: schemaPk.toBase58(),
    schemaPk,
    schemaBump,
    attestationPda: attestationPk.toBase58(),
    attestationPk,
    attestationBump,
  };
}

/** Encodes the 86-byte Borsh payload matching SAS_SCHEMA_LAYOUT [u8, u8, u32, i64, u16, u16, String]. */
export async function encodeSasAttestationData(metrics) {
  const trustScore = Math.max(0, Math.min(100, Math.round(Number(metrics?.trustScore || 0))));
  const tierCode =
    metrics?.tierCode !== undefined
      ? Math.max(0, Math.min(4, Math.trunc(Number(metrics.tierCode))))
      : tierCodeFromScore(trustScore);
  const verifiedFills = Math.max(
    0,
    Math.min(0xffffffff, Math.trunc(Number(metrics?.verifiedFills ?? metrics?.rawFillsCount ?? 0)))
  );
  const realizedPnlMicro = BigInt(
    metrics?.realizedPnlMicro !== undefined
      ? metrics.realizedPnlMicro
      : Math.round(Number(metrics?.realizedPnlUsd || 0) * 1_000_000)
  );
  const profitFactorBps = Math.max(0, Math.min(65535, Math.round(Number(metrics?.profitFactor || 0) * 100)));
  const winRateBps = Math.max(0, Math.min(10_000, Math.round(Number(metrics?.winRatePct || 0) * 100)));

  let auditHashHex = typeof metrics?.auditHashHex === 'string' ? metrics.auditHashHex.trim() : '';
  if (!/^[a-f0-9]{64}$/i.test(auditHashHex)) {
    auditHashHex = (await computeAuditHashBytes(metrics)).hex;
  }

  const fixed = new Uint8Array(18);
  const view = new DataView(fixed.buffer);
  view.setUint8(0, trustScore);
  view.setUint8(1, tierCode);
  view.setUint32(2, verifiedFills, true);
  view.setBigInt64(6, realizedPnlMicro, true);
  view.setUint16(14, profitFactorBps, true);
  view.setUint16(16, winRateBps, true);

  return concatBytes(fixed, encodeBorshString(auditHashHex.toLowerCase()));
}

/** Decodes an on-chain SAS Attestation PDA account buffer (discriminator === 2). */
export function decodeSasAttestationAccount(rawBytes) {
  const bytes = rawBytes instanceof Uint8Array ? rawBytes : new Uint8Array(rawBytes || []);
  // Min size: 1 (disc) + 32 (nonce) + 32 (cred) + 32 (schema) + 4 (dataLen) + 22 (min data) + 32 (signer) + 8 (expiry) + 32 (tokenAcc) = 195
  if (bytes.length < 195) {
    throw new Error(`SAS Attestation account too short (${bytes.length} bytes)`);
  }
  if (bytes[0] !== SAS_ATTESTATION_ACCOUNT_DISCRIMINATOR) {
    throw new Error(`Invalid SAS Attestation discriminator (${bytes[0]} !== ${SAS_ATTESTATION_ACCOUNT_DISCRIMINATOR})`);
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const agentWallet = bytesToBase58(bytes.slice(1, 33));
  const credentialPda = bytesToBase58(bytes.slice(33, 65));
  const schemaPda = bytesToBase58(bytes.slice(65, 97));
  const dataLen = view.getUint32(97, true);
  const dataEnd = 101 + dataLen;

  if (dataLen < 22 || bytes.length < dataEnd + 72) {
    throw new Error('Malformed SAS Attestation data slice');
  }

  const trustScore = view.getUint8(101);
  const tierCode = view.getUint8(102);
  const verifiedFills = view.getUint32(103, true);
  const realizedPnlMicro = view.getBigInt64(107, true);
  const profitFactorBps = view.getUint16(115, true);
  const winRateBps = view.getUint16(117, true);
  const hashLen = view.getUint32(119, true);
  if (123 + hashLen > dataEnd) {
    throw new Error('Malformed auditHash string length in SAS data');
  }
  const auditHashHex = new TextDecoder().decode(bytes.slice(123, 123 + hashLen));

  const auditor = bytesToBase58(bytes.slice(dataEnd, dataEnd + 32));
  const expirySec = Number(view.getBigInt64(dataEnd + 32, true));

  return {
    protocol: 'SOLANA_ATTESTATION_SERVICE',
    programId: SAS_PROGRAM_ID,
    agentWallet,
    auditor,
    credentialPda,
    schemaPda,
    trustScore,
    tierCode,
    tier: TIER_LABELS[tierCode] || TIER_LABELS[0],
    verifiedFills,
    realizedPnlMicro,
    realizedPnlUsd: Number(realizedPnlMicro) / 1_000_000,
    profitFactorBps,
    profitFactor: profitFactorBps / 100,
    winRateBps,
    winRatePct: winRateBps / 100,
    auditHashHex,
    expirySec,
    expiryIso: expirySec > 0 ? new Date(expirySec * 1000).toISOString() : null,
  };
}

function buildCreateCredentialIx(auditorPk, credentialPk) {
  const data = concatBytes(
    Uint8Array.from([CREATE_CREDENTIAL_DISC]),
    encodeBorshString(SAS_CREDENTIAL_NAME),
    encodeU32LE(1),
    auditorPk.toBytes()
  );
  return new TransactionInstruction({
    programId: SAS_PK,
    keys: [
      { pubkey: auditorPk, isSigner: true, isWritable: true },
      { pubkey: credentialPk, isSigner: false, isWritable: true },
      { pubkey: auditorPk, isSigner: true, isWritable: false },
      { pubkey: SYSTEM_PK, isSigner: false, isWritable: false },
    ],
    data,
  });
}

function buildCreateSchemaIx(auditorPk, credentialPk, schemaPk) {
  const data = concatBytes(
    Uint8Array.from([CREATE_SCHEMA_DISC]),
    encodeBorshString(SAS_SCHEMA_NAME),
    encodeBorshString(SAS_SCHEMA_DESCRIPTION),
    encodeBorshBytes(SAS_SCHEMA_LAYOUT),
    encodeU32LE(SAS_SCHEMA_FIELDS.length),
    ...SAS_SCHEMA_FIELDS.map(encodeBorshString)
  );
  return new TransactionInstruction({
    programId: SAS_PK,
    keys: [
      { pubkey: auditorPk, isSigner: true, isWritable: true },
      { pubkey: auditorPk, isSigner: true, isWritable: false },
      { pubkey: credentialPk, isSigner: false, isWritable: false },
      { pubkey: schemaPk, isSigner: false, isWritable: true },
      { pubkey: SYSTEM_PK, isSigner: false, isWritable: false },
    ],
    data,
  });
}

function buildCloseAttestationIx(auditorPk, credentialPk, attestationPk) {
  return new TransactionInstruction({
    programId: SAS_PK,
    keys: [
      { pubkey: auditorPk, isSigner: true, isWritable: true },
      { pubkey: auditorPk, isSigner: true, isWritable: false },
      { pubkey: credentialPk, isSigner: false, isWritable: false },
      { pubkey: attestationPk, isSigner: false, isWritable: true },
      { pubkey: SAS_EVENT_AUTH_PK, isSigner: false, isWritable: false },
      { pubkey: SYSTEM_PK, isSigner: false, isWritable: false },
      { pubkey: SAS_PK, isSigner: false, isWritable: false },
    ],
    data: Uint8Array.from([CLOSE_ATTESTATION_DISC]),
  });
}

function buildCreateAttestationIx(auditorPk, agentPk, credentialPk, schemaPk, attestationPk, payloadBytes, expirySec) {
  const data = concatBytes(
    Uint8Array.from([CREATE_ATTESTATION_DISC]),
    agentPk.toBytes(),
    encodeBorshBytes(payloadBytes),
    encodeI64LE(expirySec)
  );
  return new TransactionInstruction({
    programId: SAS_PK,
    keys: [
      { pubkey: auditorPk, isSigner: true, isWritable: true },
      { pubkey: auditorPk, isSigner: true, isWritable: false },
      { pubkey: credentialPk, isSigner: false, isWritable: false },
      { pubkey: schemaPk, isSigner: false, isWritable: false },
      { pubkey: attestationPk, isSigner: false, isWritable: true },
      { pubkey: SYSTEM_PK, isSigner: false, isWritable: false },
    ],
    data,
  });
}

/** Builds an atomic 1-Tx V0 SAS Attestation transaction (auto-initializing Credential/Schema or refreshing PDA). */
export async function buildSasAttestationV0Tx({
  auditor,
  agentWallet,
  metrics,
  blockhash,
  needCredential = false,
  needSchema = false,
  existingAttestation = false,
  expirySec = Math.floor(Date.now() / 1000) + 365 * 86_400,
}) {
  if (!isValidSolanaAddress(auditor)) throw new Error('Invalid auditor wallet address');
  if (!isValidSolanaAddress(agentWallet)) throw new Error('Invalid agent wallet address');
  if (!blockhash || typeof blockhash !== 'string') throw new Error('Recent Devnet blockhash required');

  const auditorPk = new PublicKey(auditor.trim());
  const agentPk = new PublicKey(agentWallet.trim());
  const pdas = await deriveSasPdas({ authority: auditor, agentWallet });
  const payloadBytes = await encodeSasAttestationData({ ...metrics, wallet: agentWallet });

  const instructions = [
    ComputeBudgetProgram.setComputeUnitLimit({ units: 200_000 }),
    ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 5_000 }),
  ];

  if (needCredential) {
    instructions.push(buildCreateCredentialIx(auditorPk, pdas.credentialPk));
  }
  if (needSchema) {
    instructions.push(buildCreateSchemaIx(auditorPk, pdas.credentialPk, pdas.schemaPk));
  }
  if (existingAttestation) {
    instructions.push(buildCloseAttestationIx(auditorPk, pdas.credentialPk, pdas.attestationPk));
  }
  instructions.push(
    buildCreateAttestationIx(
      auditorPk,
      agentPk,
      pdas.credentialPk,
      pdas.schemaPk,
      pdas.attestationPk,
      payloadBytes,
      expirySec
    )
  );

  const msg = new TransactionMessage({
    payerKey: auditorPk,
    recentBlockhash: blockhash,
    instructions,
  }).compileToV0Message();

  const transaction = new VersionedTransaction(msg);
  const wireBytes = transaction.serialize().byteLength;
  if (wireBytes > 1232) {
    throw new Error(`SAS transaction exceeds Solana MTU (${wireBytes}/1232 bytes)`);
  }

  const securityPolicy = {
    expectedFeePayer: auditor.trim(),
    allowSas: true,
  };
  assertTransactionSafety(transaction, securityPolicy);

  return {
    transaction,
    ...pdas,
    wireBytes,
    securityPolicy,
    mode: existingAttestation ? 'sas-refresh' : 'sas-create',
  };
}

/** Reads and decodes a SAS Attestation PDA directly by its PDA address on Solana Devnet. */
export async function verifySasAttestationPda(attestationPdaAddress, { rpcUrl = DEVNET_RPC_URL } = {}) {
  const cleanPda = String(attestationPdaAddress || '').trim();
  if (!isValidSolanaAddress(cleanPda)) {
    throw new Error('Enter a valid Solana Attestation PDA address (Base58)');
  }
  const conn = new Connection(rpcUrl, 'confirmed');
  const info = await conn.getAccountInfo(new PublicKey(cleanPda), 'confirmed');
  if (!info) {
    throw new Error('SAS Attestation PDA not found on Solana Devnet');
  }
  if (info.owner.toBase58() !== SAS_PROGRAM_ID) {
    throw new Error(`Account is not owned by Solana Attestation Service (${info.owner.toBase58()})`);
  }
  const decoded = decodeSasAttestationAccount(info.data);
  return {
    verified: true,
    pda: cleanPda,
    data: decoded,
    pdaExplorerUrl: `https://solscan.io/account/${cleanPda}?cluster=devnet`,
  };
}

/** Checks if a SAS Attestation PDA exists for (authority, agentWallet) on Solana Devnet. */
export async function fetchOnChainAttestation(
  agentWallet,
  { authority = DEFAULT_AUDITOR_AUTHORITY, rpcUrl = DEVNET_RPC_URL } = {}
) {
  if (!isValidSolanaAddress(agentWallet) || !isValidSolanaAddress(authority)) {
    return { exists: false, pda: null, data: null };
  }
  const pdas = await deriveSasPdas({ authority, agentWallet });
  const conn = new Connection(rpcUrl, 'confirmed');
  const info = await conn.getAccountInfo(pdas.attestationPk, 'confirmed');
  if (!info || info.owner.toBase58() !== SAS_PROGRAM_ID) {
    return {
      exists: false,
      pda: pdas.attestationPda,
      credentialPda: pdas.credentialPda,
      schemaPda: pdas.schemaPda,
      data: null,
      pdaExplorerUrl: `https://solscan.io/account/${pdas.attestationPda}?cluster=devnet`,
    };
  }
  const data = decodeSasAttestationAccount(info.data);
  return {
    exists: true,
    pda: pdas.attestationPda,
    credentialPda: pdas.credentialPda,
    schemaPda: pdas.schemaPda,
    data,
    pdaExplorerUrl: `https://solscan.io/account/${pdas.attestationPda}?cluster=devnet`,
  };
}

/** Anchors or refreshes an official Solana Attestation Service (SAS) PDA in 1 atomic V0 TX on Solana Devnet. */
export async function anchorAttestationOnDevnet({
  auditor,
  agentWallet,
  metrics,
  providerId = 'auto',
  rpcUrl = DEVNET_RPC_URL,
}) {
  const conn = new Connection(rpcUrl, 'confirmed');
  const pdas = await deriveSasPdas({ authority: auditor, agentWallet });

  const [infos, latest] = await Promise.all([
    conn.getMultipleAccountsInfo([pdas.credentialPk, pdas.schemaPk, pdas.attestationPk], 'confirmed'),
    conn.getLatestBlockhash('confirmed'),
  ]);

  const [credInfo, schemaInfo, attestInfo] = infos;
  const built = await buildSasAttestationV0Tx({
    auditor,
    agentWallet,
    metrics,
    blockhash: latest.blockhash,
    needCredential: !credInfo,
    needSchema: !schemaInfo,
    existingAttestation: Boolean(attestInfo),
  });

  const signature = await signAndSendDevnetTransaction(built.transaction, conn, providerId, {
    lastValidBlockHeight: latest.lastValidBlockHeight,
    securityPolicy: built.securityPolicy,
  });

  return {
    signature,
    pda: pdas.attestationPda,
    credentialPda: pdas.credentialPda,
    schemaPda: pdas.schemaPda,
    mode: built.mode,
    explorerUrl: `https://solscan.io/tx/${signature}?cluster=devnet`,
    pdaExplorerUrl: `https://solscan.io/account/${pdas.attestationPda}?cluster=devnet`,
  };
}

export async function signOffChainAttestationProof({ agentWallet, alias, metrics, providerId = 'auto' }) {
  const { hex, canonical } = await computeAuditHashBytes({ ...metrics, wallet: agentWallet });
  const message = `TFX-SAS-V1|wallet=${agentWallet}|score=${metrics.trustScore}|hash=${hex}`;
  const signature = await signWalletMessageBase58(message, providerId);
  return {
    protocol: 'SOLANA_ATTESTATION_SERVICE',
    mode: 'ED25519_OFFCHAIN_PROOF',
    alias: String(alias || '').trim(),
    wallet: agentWallet,
    auditHash: hex,
    canonicalPayload: canonical,
    signedMessage: message,
    ed25519SignatureBase58: signature,
    signedAt: new Date().toISOString(),
  };
}
