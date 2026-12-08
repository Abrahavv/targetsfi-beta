// 100% Non-Custodial Solana Wallet Standard Service (SSR/Node safe)
// Never requests, stores, or transmits private keys or seed phrases

export const SOLANA_ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function isValidSolanaAddress(address) {
  return typeof address === 'string' && SOLANA_ADDRESS_RE.test(address.trim());
}

export function shortenAddress(address) {
  if (!isValidSolanaAddress(address)) return '';
  const clean = address.trim();
  return `${clean.slice(0, 4)}…${clean.slice(-4)}`;
}

const standardWallets = new Map()
let standardInitDone = false

function ensureWalletStandardDiscovery() {
  if (standardInitDone || typeof window === 'undefined') return
  standardInitDone = true

  const registerWallet = (w) => {
    if (!w || typeof w.name !== 'string') return
    const chains = Array.isArray(w.chains) ? w.chains : []
    const isSolana = chains.length === 0 || chains.some((c) => String(c).startsWith('solana:'))
    if (!isSolana) return
    const key = `std:${w.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`
    standardWallets.set(key, w)
  }

  try {
    const navWallets = window.navigator?.wallets
    if (Array.isArray(navWallets)) {
      navWallets.forEach(registerWallet)
    } else if (navWallets && typeof navWallets.get === 'function') {
      navWallets.get().forEach(registerWallet)
    }
    window.addEventListener('wallet-standard:register-wallet', (evt) => {
      if (typeof evt?.detail === 'function') {
        evt.detail({ register: registerWallet })
      } else if (evt?.detail?.wallet) {
        registerWallet(evt.detail.wallet)
      }
    })
    window.dispatchEvent(
      new CustomEvent('wallet-standard:app-ready', {
        detail: { register: registerWallet },
      }),
    )
  } catch {
    // Fallback to injected globals when Wallet Standard event is restricted
  }
}

function wrapStandardWallet(stdWallet) {
  const connectFeat = stdWallet?.features?.['standard:connect']
  const disconnectFeat = stdWallet?.features?.['standard:disconnect']
  const signMsgFeat = stdWallet?.features?.['solana:signMessage']
  const signTxFeat = stdWallet?.features?.['solana:signTransaction']
  const signAndSendFeat = stdWallet?.features?.['solana:signAndSendTransaction']

  return {
    _isStandard: true,
    _std: stdWallet,
    async connect() {
      if (!connectFeat?.connect) throw new Error(`${stdWallet.name} does not support standard:connect`)
      const res = await connectFeat.connect()
      const acc = res?.accounts?.[0] || stdWallet.accounts?.[0]
      if (!acc) throw new Error(`${stdWallet.name} returned no Solana accounts`)
      const pk = acc.publicKey instanceof Uint8Array ? bytesToBase58(acc.publicKey) : String(acc.address || '')
      return { publicKey: pk }
    },
    async disconnect() {
      if (disconnectFeat?.disconnect) await disconnectFeat.disconnect()
    },
    async signMessage(messageBytes) {
      const acc = stdWallet.accounts?.[0]
      if (!signMsgFeat?.signMessage || !acc) {
        throw new Error(`${stdWallet.name} does not support solana:signMessage`)
      }
      const res = await signMsgFeat.signMessage({ account: acc, message: messageBytes })
      const first = Array.isArray(res) ? res[0] : res
      return first?.signature || first
    },
    async signTransaction(tx) {
      const acc = stdWallet.accounts?.[0]
      if (!signTxFeat?.signTransaction || !acc) {
        throw new Error(`${stdWallet.name} does not support solana:signTransaction`)
      }
      const bytes = tx.serialize()
      const res = await signTxFeat.signTransaction({ account: acc, transaction: bytes })
      const signedBytes = (Array.isArray(res) ? res[0] : res)?.signedTransaction
      if (!signedBytes) throw new Error('Wallet Standard did not return a signed transaction')
      return {
        serialize: () => signedBytes,
      }
    },
    signAndSendTransaction: signAndSendFeat?.signAndSendTransaction
      ? async (tx, chain = 'solana:mainnet') => {
          const acc = stdWallet.accounts?.[0]
          const bytes = tx.serialize()
          const res = await signAndSendFeat.signAndSendTransaction({
            account: acc,
            transaction: bytes,
            chain,
          })
          const sigBytes = (Array.isArray(res) ? res[0] : res)?.signature
          return { signature: sigBytes instanceof Uint8Array ? bytesToBase58(sigBytes) : String(sigBytes || '') }
        }
      : undefined,
  }
}

function resolveProviderHandle(providerId) {
  if (typeof window === 'undefined') return null
  ensureWalletStandardDiscovery()
  const w = window

  if (providerId === 'phantom') {
    return w.phantom?.solana?.isPhantom ? w.phantom.solana : (w.solana?.isPhantom ? w.solana : null)
  }
  if (providerId === 'solflare') {
    return w.solflare?.isSolflare ? w.solflare : (w.solana?.isSolflare ? w.solana : null)
  }
  if (providerId === 'backpack') return w.backpack?.solana || (w.xnft?.solana ?? null)
  if (providerId === 'solana') return w.solana ?? null
  if (providerId?.startsWith('std:')) {
    const std = standardWallets.get(providerId)
    return std ? wrapStandardWallet(std) : null
  }
  return null
}

function sanitizeWalletIcon(icon) {
  if (typeof icon !== 'string') return ''
  const s = icon.trim()
  return s.startsWith('data:image/') || s.startsWith('https://') ? s : ''
}

function findStandardIconByName(name) {
  const norm = String(name || '').toLowerCase()
  for (const std of standardWallets.values()) {
    if (std?.name?.toLowerCase() === norm && std.icon) {
      return sanitizeWalletIcon(std.icon)
    }
  }
  return ''
}

export function detectSolanaWallets() {
  if (typeof window === 'undefined') return [];
  ensureWalletStandardDiscovery()
  const candidates = [
    { id: 'solflare', name: 'Solflare' },
    { id: 'phantom', name: 'Phantom' },
    { id: 'backpack', name: 'Backpack' },
    { id: 'solana', name: 'Solana Wallet' },
  ];

  const found = [];
  for (const c of candidates) {
    if (c.id === 'solana' && found.length > 0) continue;
    if (resolveProviderHandle(c.id)) {
      found.push({ id: c.id, name: c.name, ready: true, icon: findStandardIconByName(c.name) });
    }
  }
  for (const [id, std] of standardWallets.entries()) {
    const norm = std.name.toLowerCase()
    if (found.some((f) => f.name.toLowerCase() === norm)) continue
    found.push({ id, name: std.name, ready: true, standard: true, icon: sanitizeWalletIcon(std.icon) })
  }
  return found;
}

export function subscribeWalletAccountChanges(providerId, { onAccountChange, onDisconnect } = {}) {
  if (typeof window === 'undefined') return () => {}
  const handle = resolveProviderHandle(providerId)
  if (!handle) return () => {}

  // Wallet Standard standard:events listener
  if (handle._isStandard) {
    const eventsFeat = handle._std?.features?.['standard:events']
    if (typeof eventsFeat?.on === 'function') {
      try {
        const off = eventsFeat.on('change', ({ accounts } = {}) => {
          if (!Array.isArray(accounts)) return
          if (accounts.length === 0) {
            onDisconnect?.()
          } else {
            const acc = accounts[0]
            const pk = acc?.publicKey instanceof Uint8Array ? bytesToBase58(acc.publicKey) : String(acc?.address || '')
            if (isValidSolanaAddress(pk)) onAccountChange?.(pk)
          }
        })
        return typeof off === 'function' ? off : () => {}
      } catch {
        return () => {}
      }
    }
    return () => {}
  }

  // Legacy injected provider listeners (Phantom / Solflare / Backpack)
  const cleanups = []
  if (typeof handle.on === 'function') {
    const handleAcc = (pkObj) => {
      const pk = typeof pkObj === 'string' ? pkObj : pkObj?.toBase58?.() || ''
      if (isValidSolanaAddress(pk)) onAccountChange?.(pk)
      else onDisconnect?.()
    }
    const handleDisc = () => onDisconnect?.()
    try {
      handle.on('accountChanged', handleAcc)
      handle.on('disconnect', handleDisc)
      cleanups.push(() => {
        try {
          handle.off?.('accountChanged', handleAcc)
          handle.off?.('disconnect', handleDisc)
          handle.removeListener?.('accountChanged', handleAcc)
          handle.removeListener?.('disconnect', handleDisc)
        } catch {}
      })
    } catch {}
  }
  return () => cleanups.forEach((fn) => fn())
}

export async function connectWallet(providerId = 'auto') {
  if (typeof window === 'undefined') {
    throw new Error('Wallet connection requires a browser environment');
  }

  let selected = null;
  if (providerId === 'auto') {
    const detected = detectSolanaWallets();
    if (detected.length > 0) {
      selected = { ...detected[0], handle: resolveProviderHandle(detected[0].id) };
    }
  } else {
    const handle = resolveProviderHandle(providerId);
    if (handle) selected = { id: providerId, name: providerId, handle };
  }

  if (!selected?.handle || typeof selected.handle.connect !== 'function') {
    throw new Error('No compatible Solana wallet extension detected (Phantom, Solflare, Backpack)');
  }

  const res = await selected.handle.connect();
  const pubkeyObj = res?.publicKey || selected.handle.publicKey;
  const publicKey = pubkeyObj?.toBase58 ? pubkeyObj.toBase58() : String(pubkeyObj || '');

  if (!isValidSolanaAddress(publicKey)) {
    throw new Error('Wallet returned an invalid Solana public key');
  }

  return {
    publicKey,
    providerId: selected.id,
    providerName: selected.name,
  };
}

function resolveAnyHandle(providerId = 'auto') {
  if (providerId !== 'auto') return resolveProviderHandle(providerId)
  const detected = detectSolanaWallets()
  if (detected.length > 0) return resolveProviderHandle(detected[0].id)
  return (
    resolveProviderHandle('solflare') ||
    resolveProviderHandle('phantom') ||
    resolveProviderHandle('backpack') ||
    resolveProviderHandle('solana')
  )
}

export async function disconnectWallet(providerId = 'auto') {
  if (typeof window === 'undefined') return;
  const handle = resolveAnyHandle(providerId);

  try {
    if (handle && typeof handle.disconnect === 'function') {
      await handle.disconnect();
    }
  } catch {
    // Silent cleanup
  }
}

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

export function bytesToBase58(bytesInput) {
  const bytes = bytesInput instanceof Uint8Array ? bytesInput : new Uint8Array(bytesInput);
  if (bytes.length === 0) return '';
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  let num = BigInt(`0x${hex}`);
  let out = '';
  while (num > 0n) {
    out = BASE58_ALPHABET[Number(num % 58n)] + out;
    num /= 58n;
  }
  for (let i = 0; i < bytes.length && bytes[i] === 0; i++) {
    out = `1${out}`;
  }
  return out;
}

/**
 * Signs an off-chain UTF-8 message (zero gas) with Phantom/Solflare/Backpack and returns Base58 signature.
 */
export async function signWalletMessageBase58(messageText, providerId = 'auto') {
  if (typeof window === 'undefined') {
    throw new Error('Message signing requires a browser with a Solana wallet');
  }

  const handle = resolveAnyHandle(providerId);

  if (!handle || typeof handle.signMessage !== 'function') {
    throw new Error('Your wallet does not support signMessage for Phoenix session auth');
  }

  const messageBytes = new TextEncoder().encode(messageText);
  const signed = await handle.signMessage(messageBytes, 'utf8');
  const rawSig = signed?.signature ? signed.signature : signed;
  if (!(rawSig instanceof Uint8Array) && !ArrayBuffer.isView(rawSig) && !Array.isArray(rawSig)) {
    throw new Error('Wallet returned invalid signature bytes');
  }
  return bytesToBase58(
    rawSig instanceof Uint8Array
      ? rawSig
      : new Uint8Array(rawSig.buffer || rawSig),
  );
}

const COMPUTE_BUDGET_PROGRAM_ID = 'ComputeBudget111111111111111111111111111111';
const MEMO_PROGRAM_ID = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';
const SPL_TOKEN_PROGRAM_ID = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const ATA_PROGRAM_ID = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL';
const PHOENIX_EMBER_PROGRAM_ID = 'EMBERpYNE6ehWmXymZZS2skiFmCa9V5dp14e1iduM5qy';
const SOLANA_ATTESTATION_SERVICE_PROGRAM_ID = '22zoJMtdu4tQc2PzL74ZUT7FrwgB1Udec8DdW4yw4BdG';
const SYSTEM_PROGRAM_ID = '11111111111111111111111111111111';

/** Fail-closed top-level Program ID & feePayer allowlist gate before wallet signing. */
export function assertTransactionSafety(transaction, policy = {}) {
  const msg = transaction?.message;
  const keys = msg?.staticAccountKeys || [];
  const ixs = msg?.compiledInstructions || [];
  if (!keys.length || !ixs.length) {
    throw new Error('Security gate: invalid or empty Solana VersionedTransaction');
  }
  const feePayer = keys[0]?.toBase58 ? keys[0].toBase58() : String(keys[0] || '');
  if (policy.expectedFeePayer && feePayer !== policy.expectedFeePayer) {
    throw new Error(`Security gate: feePayer mismatch (${feePayer})`);
  }
  const allowed = new Set([COMPUTE_BUDGET_PROGRAM_ID, MEMO_PROGRAM_ID]);
  if (policy.phoenixProgramId) allowed.add(String(policy.phoenixProgramId));
  if (policy.flightProgramId) allowed.add(String(policy.flightProgramId));
  if (policy.allowSas === true) allowed.add(SOLANA_ATTESTATION_SERVICE_PROGRAM_ID);
  if (policy.attestProgramId) allowed.add(String(policy.attestProgramId));
  if (policy.allowSplToken === true) {
    allowed.add(SPL_TOKEN_PROGRAM_ID);
    allowed.add(ATA_PROGRAM_ID);
    allowed.add(PHOENIX_EMBER_PROGRAM_ID);
  }
  for (const ix of ixs) {
    const key = keys[ix.programIdIndex];
    const pid = key?.toBase58 ? key.toBase58() : String(key || '');
    if (!pid || pid === SYSTEM_PROGRAM_ID || !allowed.has(pid)) {
      throw new Error(`Security gate blocked unauthorized program: ${pid || 'unknown'}`);
    }
  }
}

/** Signs a VersionedTransaction with the connected wallet (without broadcasting) for co-signed API flows. */
export async function signWalletTransactionOnly(
  transaction,
  providerId = 'auto',
  securityPolicy = null,
) {
  if (!securityPolicy || !securityPolicy.expectedFeePayer) {
    throw new Error('Security gate: securityPolicy with expectedFeePayer is required');
  }
  assertTransactionSafety(transaction, securityPolicy);
  if (typeof window === 'undefined') {
    throw new Error('Transaction signing requires a browser with a Solana wallet');
  }
  const handle = resolveAnyHandle(providerId);
  if (!handle || typeof handle.signTransaction !== 'function') {
    throw new Error('Connected wallet does not support signTransaction');
  }
  const signed = await handle.signTransaction(transaction);
  const raw = await signed.serialize();
  return raw instanceof Uint8Array ? raw : new Uint8Array(raw);
}

async function confirmSignatureOnChain(connection, signature, { raw = null, lastValidBlockHeight = null } = {}) {
  const maxHeight = lastValidBlockHeight !== null && lastValidBlockHeight !== undefined
    ? Number(lastValidBlockHeight)
    : null;

  // Bounded HTTP status polling (+ idempotent rebroadcast when raw bytes are available)
  for (let attempt = 0; attempt < 35; attempt++) {
    const statusRes = await connection
      .getSignatureStatuses([signature], { searchTransactionHistory: false })
      .catch(() => null);
    const st = statusRes?.value?.[0];
    if (st?.err) {
      throw new Error(`On-chain tx failed: ${JSON.stringify(st.err, (_, v) => (typeof v === 'bigint' ? v.toString() : v))}`);
    }
    if (st && (st.confirmationStatus === 'confirmed' || st.confirmationStatus === 'finalized')) {
      return signature;
    }

    if (maxHeight !== null) {
      const curHeight = await connection.getBlockHeight('confirmed').catch(() => null);
      if (curHeight !== null && Number(curHeight) > maxHeight) {
        throw new Error(`Signature ${signature} has expired: block height exceeded.`);
      }
    }

    await new Promise((r) => setTimeout(r, 1800));
    if (raw) {
      connection
        .sendRawTransaction(raw, { skipPreflight: true, maxRetries: 0 })
        .catch(() => {});
    }
  }

  throw new Error(`Signature ${signature} confirmation timed out. Check Solscan before retrying.`);
}

/**
 * Signs a Solana Transaction non-custodially and broadcasts directly to RPC with preflight + retries.
 */
export async function signAndSendMainnetTransaction(
  transaction,
  connection,
  providerId = 'auto',
  lifetime = null,
) {
  if (!lifetime?.securityPolicy || !lifetime.securityPolicy.expectedFeePayer) {
    throw new Error('Security gate: securityPolicy with expectedFeePayer is required');
  }
  assertTransactionSafety(transaction, lifetime.securityPolicy);
  if (typeof window === 'undefined') {
    throw new Error('Transaction signing requires a browser with a Solana wallet');
  }

  const handle = resolveAnyHandle(providerId);

  if (!handle) {
    throw new Error('No compatible Solana wallet detected (Solflare, Phantom, Backpack)');
  }

  if (typeof handle.signTransaction === 'function') {
    const signed = await handle.signTransaction(transaction);
    const raw = await signed.serialize();
    const signature = await connection.sendRawTransaction(raw, {
      skipPreflight: false,
      preflightCommitment: 'confirmed',
      maxRetries: 0,
    });
    return confirmSignatureOnChain(connection, signature, {
      raw,
      lastValidBlockHeight: lifetime?.lastValidBlockHeight,
    });
  }

  if (typeof handle.signAndSendTransaction === 'function') {
    const targetChain = lifetime?.chain || 'solana:mainnet';
    const res = await handle.signAndSendTransaction(transaction, targetChain);
    const signature = typeof res === 'string' ? res : res?.signature;
    if (!signature) throw new Error('Wallet did not return a transaction signature');
    return confirmSignatureOnChain(connection, signature, {
      raw: null,
      lastValidBlockHeight: lifetime?.lastValidBlockHeight,
    });
  }

  throw new Error('Connected wallet does not support transaction signing');
}

export async function signAndSendDevnetTransaction(
  transaction,
  connection,
  providerId = 'auto',
  lifetime = null,
) {
  return signAndSendMainnetTransaction(transaction, connection, providerId, {
    ...(lifetime || {}),
    chain: 'solana:devnet',
  });
}
