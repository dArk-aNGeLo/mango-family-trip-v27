/**
 * Web Crypto PBKDF2-SHA256 (600,000 iterations) + AES-256-GCM encryption module.
 * Shared identically between Node 22 CLI/tests and modern browsers.
 */

export const CRYPTO_VERSION = 1;
export const CRYPTO_ALG = 'AES-256-GCM';
export const CRYPTO_KDF = 'PBKDF2-SHA256';
export const KDF_ITERATIONS = 600_000;
export const MIN_KDF_ITERATIONS = 600_000;
export const MAX_KDF_ITERATIONS = 2_000_000;
export const SALT_BYTES = 16;
export const IV_BYTES = 12;

export const AAD_FAMILY = 'mango-s4-family|v1|AES-256-GCM|PBKDF2-SHA256|600000';
export const AAD_VAULT = 'mango-s4-vault|v1|AES-256-GCM|PBKDF2-SHA256|600000';
export const AAD_LOCAL_VAULT = 'mango-s4-local|v1|AES-256-GCM|PBKDF2-SHA256|600000';
export const AAD_HISTORY = 'mango-s4-history|v1|AES-256-GCM|PBKDF2-SHA256|600000';

const WEAK_PATTERNS = new Set([
  '12345678', '123456789', '1234567890', 'password', 'password1', 'password123',
  'qwerty12', 'qwerty123', 'abcd1234', 'admin123', 'letmein1', '00000000',
  '11111111', 'mango123', 'phuquoc1', 'phuquoc2027'
]);

const textEnc = new TextEncoder();
const textDec = new TextDecoder('utf-8', { fatal: true });

function getSubtle() {
  const c = globalThis.crypto;
  if (!c || !c.subtle || typeof c.getRandomValues !== 'function') {
    throw new Error('Secure Web Crypto API is unavailable in this context.');
  }
  return c;
}

export function bytesToBase64(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (typeof Buffer !== 'undefined' && typeof Buffer.from === 'function') {
    return Buffer.from(u8).toString('base64');
  }
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < u8.length; i += chunk) {
    bin += String.fromCharCode(...u8.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export function base64ToBytes(b64) {
  if (typeof b64 !== 'string' || !b64.length) {
    throw new Error('Invalid Base64 string');
  }
  if (typeof Buffer !== 'undefined' && typeof Buffer.from === 'function') {
    const buf = Buffer.from(b64, 'base64');
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function validatePassphrase(pw) {
  if (typeof pw !== 'string') {
    return { ok: false, error: '암호를 문자열로 입력해 주세요.' };
  }
  if (pw.length < 8) {
    return { ok: false, error: '암호는 최소 8자 이상이어야 합니다.' };
  }
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) {
    return { ok: false, error: '암호는 영문과 숫자를 모두 포함해야 합니다.' };
  }
  if (WEAK_PATTERNS.has(pw.toLowerCase())) {
    return { ok: false, error: '너무 쉬운 암호입니다. 다른 영문+숫자 조합을 사용해 주세요.' };
  }
  return { ok: true, error: '' };
}

export function validateEnvelope(env, expectedAadContext = null) {
  if (!env || typeof env !== 'object' || Array.isArray(env)) {
    throw new Error('Invalid envelope structure');
  }
  if (env.v !== CRYPTO_VERSION) throw new Error('Unsupported envelope version');
  if (env.alg !== CRYPTO_ALG) throw new Error('Unsupported cipher algorithm');
  if (env.kdf !== CRYPTO_KDF) throw new Error('Unsupported KDF');
  const iters = env.iterations;
  if (!Number.isInteger(iters) || iters < MIN_KDF_ITERATIONS || iters > MAX_KDF_ITERATIONS) {
    throw new Error('Invalid KDF iteration count');
  }
  const salt = base64ToBytes(env.salt);
  const iv = base64ToBytes(env.iv);
  const ct = base64ToBytes(env.ct);
  if (salt.length !== SALT_BYTES) throw new Error('Invalid salt length');
  if (iv.length !== IV_BYTES) throw new Error('Invalid IV length');
  if (ct.length < 16) throw new Error('Invalid ciphertext length');
  if (typeof env.aad !== 'string' || !env.aad.length) throw new Error('Missing AAD');
  if (expectedAadContext !== null && env.aad !== expectedAadContext) {
    throw new Error('AAD mismatch');
  }
  return { salt, iv, ct, iterations: iters, aad: env.aad };
}

export async function deriveAesKey(passphrase, saltBytes, iterations = KDF_ITERATIONS, extractable = false) {
  const c = getSubtle();
  const pwdBytes = textEnc.encode(String(passphrase));
  try {
    const baseKey = await c.subtle.importKey('raw', pwdBytes, 'PBKDF2', false, ['deriveKey']);
    return await c.subtle.deriveKey(
      { name: 'PBKDF2', salt: saltBytes, iterations, hash: 'SHA-256' },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      Boolean(extractable),
      ['encrypt', 'decrypt']
    );
  } finally {
    pwdBytes.fill(0);
  }
}

export async function encryptBytes(plainBytes, passphrase, aadContext, options = {}) {
  const c = getSubtle();
  const iterations = options.iterations ?? KDF_ITERATIONS;
  const salt = c.getRandomValues(new Uint8Array(SALT_BYTES));
  const iv = c.getRandomValues(new Uint8Array(IV_BYTES));
  const key = await deriveAesKey(passphrase, salt, iterations, false);
  const aadBytes = textEnc.encode(aadContext);
  const ctBuf = await c.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aadBytes, tagLength: 128 },
    key,
    plainBytes
  );
  return {
    v: CRYPTO_VERSION,
    alg: CRYPTO_ALG,
    kdf: CRYPTO_KDF,
    iterations,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    aad: aadContext,
    ct: bytesToBase64(new Uint8Array(ctBuf))
  };
}

export async function decryptBytes(envelope, passphrase, expectedAadContext) {
  const c = getSubtle();
  const { salt, iv, ct, iterations, aad } = validateEnvelope(envelope, expectedAadContext);
  const key = await deriveAesKey(passphrase, salt, iterations, false);
  const aadBytes = textEnc.encode(aad);
  const ptBuf = await c.subtle.decrypt(
    { name: 'AES-GCM', iv, additionalData: aadBytes, tagLength: 128 },
    key,
    ct
  );
  return new Uint8Array(ptBuf);
}

export async function encryptJson(obj, passphrase, aadContext, options = {}) {
  const plain = textEnc.encode(JSON.stringify(obj));
  return encryptBytes(plain, passphrase, aadContext, options);
}

export async function decryptJson(envelope, passphrase, expectedAadContext) {
  const pt = await decryptBytes(envelope, passphrase, expectedAadContext);
  return JSON.parse(textDec.decode(pt));
}

export async function decryptJsonReturningKey(envelope, passphrase, expectedAadContext, extractable = false) {
  const c = getSubtle();
  const { salt, iv, ct, iterations, aad } = validateEnvelope(envelope, expectedAadContext);
  const key = await deriveAesKey(passphrase, salt, iterations, extractable);
  const aadBytes = textEnc.encode(aad);
  const ptBuf = await c.subtle.decrypt(
    { name: 'AES-GCM', iv, additionalData: aadBytes, tagLength: 128 },
    key,
    ct
  );
  return {
    data: JSON.parse(textDec.decode(new Uint8Array(ptBuf))),
    key,
    saltB64: envelope.salt,
    iterations
  };
}

export async function encryptJsonWithKey(obj, cryptoKey, aadContext, saltB64 = null, iterations = KDF_ITERATIONS) {
  const c = getSubtle();
  const iv = c.getRandomValues(new Uint8Array(IV_BYTES));
  const plain = textEnc.encode(JSON.stringify(obj));
  const aadBytes = textEnc.encode(aadContext);
  const ctBuf = await c.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aadBytes, tagLength: 128 },
    cryptoKey,
    plain
  );
  const effectiveSalt = saltB64 ?? bytesToBase64(c.getRandomValues(new Uint8Array(SALT_BYTES)));
  return {
    v: CRYPTO_VERSION,
    alg: CRYPTO_ALG,
    kdf: CRYPTO_KDF,
    iterations,
    salt: effectiveSalt,
    iv: bytesToBase64(iv),
    aad: aadContext,
    ct: bytesToBase64(new Uint8Array(ctBuf))
  };
}

export async function decryptJsonWithKey(envelope, cryptoKey, expectedAadContext) {
  const c = getSubtle();
  const { iv, ct, aad } = validateEnvelope(envelope, expectedAadContext);
  const aadBytes = textEnc.encode(aad);
  const ptBuf = await c.subtle.decrypt(
    { name: 'AES-GCM', iv, additionalData: aadBytes, tagLength: 128 },
    cryptoKey,
    ct
  );
  return JSON.parse(textDec.decode(new Uint8Array(ptBuf)));
}

export async function exportKeyJwk(key) {
  const c = getSubtle();
  return c.subtle.exportKey('jwk', key);
}

export async function importKeyJwk(jwk) {
  const c = getSubtle();
  return c.subtle.importKey(
    'jwk',
    jwk,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
}
