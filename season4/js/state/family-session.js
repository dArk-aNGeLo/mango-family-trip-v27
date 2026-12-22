/**
 * Tier 1 Family Access Gate session manager.
 * Fetches ./data/family.enc.json, optionally restores remembered device JWK,
 * or unlocks with the shared 8-char alphanumeric family passcode.
 */

import {
  decryptJsonReturningKey,
  decryptJsonWithKey,
  exportKeyJwk,
  importKeyJwk,
  encryptJson,
  validatePassphrase,
  AAD_FAMILY
} from '../core/crypto.js';

let stateAdapter = null;
let cachedEnvelope = null;
let unlockedData = null;
let failCount = 0;
let lockUntilMs = 0;

export function initFamilySession(adapter) {
  stateAdapter = adapter;
}

export function isFamilyUnlocked() {
  return unlockedData !== null;
}

export function getFamilySessionData() {
  return unlockedData;
}

export function getFamilyEnvelope() {
  return cachedEnvelope;
}

export function getFamilyBackoffRemainingSec() {
  return Math.max(0, Math.ceil((lockUntilMs - Date.now()) / 1000));
}

function recordFailure() {
  failCount += 1;
  let delaySec = 0;
  if (failCount === 3) delaySec = 3;
  else if (failCount === 4) delaySec = 10;
  else if (failCount === 5) delaySec = 30;
  else if (failCount >= 6) delaySec = 60;
  lockUntilMs = delaySec > 0 ? Date.now() + delaySec * 1000 : 0;
  return delaySec;
}

async function fetchFamilyEnvelope() {
  if (cachedEnvelope) return cachedEnvelope;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch('./data/family.enc.json', {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
      credentials: 'same-origin'
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    cachedEnvelope = await res.json();
    return cachedEnvelope;
  } finally {
    clearTimeout(timer);
  }
}

export async function tryAutoUnlockFamily() {
  if (!globalThis.isSecureContext || !globalThis.crypto?.subtle) {
    return { ok: false, reason: 'insecure' };
  }
  let envelope;
  try {
    envelope = await fetchFamilyEnvelope();
  } catch {
    return { ok: false, reason: 'fetch_error' };
  }
  const saved = stateAdapter?.loadFamilyKey();
  if (!saved || saved.salt !== envelope.salt) {
    return { ok: false, reason: 'no_saved_key' };
  }
  try {
    const key = await importKeyJwk(saved.jwk);
    unlockedData = await decryptJsonWithKey(envelope, key, AAD_FAMILY);
    return { ok: true, data: unlockedData };
  } catch {
    stateAdapter?.clearFamilyKey();
    return { ok: false, reason: 'invalid_saved_key' };
  }
}

export async function unlockFamilyWithPassphrase(passphrase, rememberDevice = true) {
  if (!globalThis.isSecureContext || !globalThis.crypto?.subtle) {
    return { ok: false, error: '보안 연결(HTTPS 또는 localhost)에서만 암호 해제가 가능합니다.' };
  }
  const waitSec = getFamilyBackoffRemainingSec();
  if (waitSec > 0) {
    return { ok: false, error: `잠시 후(${waitSec}초 뒤) 다시 시도해 주세요.` };
  }
  if (!passphrase || String(passphrase).length < 1) {
    return { ok: false, error: '가족 접속 암호를 입력해 주세요.' };
  }
  let envelope;
  try {
    envelope = await fetchFamilyEnvelope();
  } catch {
    return { ok: false, error: '가족 데이터를 불러오지 못했습니다. 네트워크를 확인해 주세요.' };
  }
  try {
    const result = await decryptJsonReturningKey(envelope, String(passphrase), AAD_FAMILY, Boolean(rememberDevice));
    unlockedData = result.data;
    failCount = 0;
    lockUntilMs = 0;
    if (rememberDevice && stateAdapter) {
      const jwk = await exportKeyJwk(result.key);
      stateAdapter.saveFamilyKey({ jwk, salt: result.saltB64, iterations: result.iterations });
    }
    return { ok: true, data: unlockedData };
  } catch {
    const delay = recordFailure();
    const extra = delay > 0 ? ` (${delay}초간 입력 제한)` : '';
    return { ok: false, error: `가족 접속 암호가 일치하지 않습니다.${extra}` };
  }
}

export function lockFamilyAndForget() {
  unlockedData = null;
  stateAdapter?.clearFamilyKey();
}

export async function reencryptFamilyEnvelope(newPassphrase) {
  if (!unlockedData) {
    return { ok: false, error: '먼저 가족 접속 암호를 해제해 주세요.' };
  }
  const check = validatePassphrase(newPassphrase);
  if (!check.ok) return { ok: false, error: check.error };
  const envelope = await encryptJson(unlockedData, newPassphrase, AAD_FAMILY);
  return { ok: true, envelope };
}
