/**
 * Tier 2 Treasurer Vault RAM-only session closure (A2, A8, A13).
 * - Zero browser session storage usage.
 * - extractable: false AES-256-GCM CryptoKey held strictly in private closure RAM.
 * - Selective priceVisibility toggles live strictly in RAM and reset on lock/close/senior mode.
 * - Local variable/expense overrides saved exclusively as AES-256-GCM envelopes (fresh 12B IV per write).
 * - Optional GitHub PAT held strictly in RAM (cleared immediately on lockVault()).
 */

import {
  decryptJsonReturningKey,
  encryptJsonWithKey,
  decryptJsonWithKey,
  encryptJson,
  validatePassphrase,
  AAD_VAULT,
  AAD_LOCAL_VAULT
} from '../core/crypto.js';
import { normalizeVariableItem, normalizeExpense } from '../core/accounting.js';

let vaultAdapter = null;
let cachedEnvelope = null;

// Strictly private RAM-only state (never attached to window, never persisted in browser storage)
let vaultKey = null;
let vaultSaltB64 = null;
let vaultIterations = 600_000;
let vaultData = null;
let variableItems = [];
let expenses = [];
let priceVisibility = { flight: false, accom: false, vehicle: false, variable: false };
let ramPat = null;

let failCount = 0;
let lockUntilMs = 0;
let lastActivityMs = Date.now();
let hiddenAtMs = 0;
let lockCallback = null;

const BG_AUTO_LOCK_MS = 5 * 60_000;
const IDLE_AUTO_LOCK_MS = 15 * 60_000;

export function initVaultSession(adapter, onLocked = null) {
  vaultAdapter = adapter;
  lockCallback = onLocked;

  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', () => {
      if (isVaultUnlocked()) lockVault('pagehide');
    });
    window.addEventListener('beforeunload', () => {
      if (isVaultUnlocked()) lockVault('unload');
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        hiddenAtMs = Date.now();
      } else if (isVaultUnlocked() && hiddenAtMs > 0 && Date.now() - hiddenAtMs > BG_AUTO_LOCK_MS) {
        lockVault('background_timeout');
      } else {
        hiddenAtMs = 0;
      }
    });
    const touch = () => { lastActivityMs = Date.now(); };
    window.addEventListener('pointerdown', touch, { passive: true });
    window.addEventListener('keydown', touch, { passive: true });
    setInterval(() => {
      if (isVaultUnlocked() && Date.now() - lastActivityMs > IDLE_AUTO_LOCK_MS) {
        lockVault('idle_timeout');
      }
    }, 30_000);
  }
}

export function isVaultUnlocked() {
  return vaultKey !== null && vaultData !== null;
}

export function getVaultBackoffRemainingSec() {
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

async function fetchVaultEnvelope() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch('./data/vault.enc.json', {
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

export async function unlockVault(passphrase) {
  if (!globalThis.isSecureContext || !globalThis.crypto?.subtle) {
    return { ok: false, error: '보안 연결(HTTPS 또는 localhost)에서만 예산 금고 해제가 가능합니다.' };
  }
  const waitSec = getVaultBackoffRemainingSec();
  if (waitSec > 0) {
    return { ok: false, error: `잠시 후(${waitSec}초 뒤) 다시 시도해 주세요.` };
  }
  if (!passphrase || String(passphrase).length < 1) {
    return { ok: false, error: '총무 예산 암호를 입력해 주세요.' };
  }

  let envelope;
  try {
    envelope = await fetchVaultEnvelope();
  } catch {
    return { ok: false, error: '암호화된 예산 금고 파일을 불러오지 못했습니다.' };
  }

  try {
    // extractable: false strictly enforced for Treasurer Vault!
    const result = await decryptJsonReturningKey(envelope, String(passphrase), AAD_VAULT, false);
    vaultKey = result.key;
    vaultSaltB64 = result.saltB64;
    vaultIterations = result.iterations;
    vaultData = result.data;
    lastActivityMs = Date.now();
    hiddenAtMs = 0;
    failCount = 0;
    lockUntilMs = 0;

    // Default variable items from vault, overridden if encrypted local envelope exists
    variableItems = (vaultData.defaultVariableItems || []).map((it, i) => normalizeVariableItem(it, i));
    expenses = [];

    const encOverride = vaultAdapter?.loadEncryptedOverrides();
    if (encOverride) {
      try {
        const localPayload = await decryptJsonWithKey(encOverride, vaultKey, AAD_LOCAL_VAULT);
        if (Array.isArray(localPayload?.variableItems)) {
          variableItems = localPayload.variableItems.map((it, i) => normalizeVariableItem(it, i));
        }
        if (Array.isArray(localPayload?.expenses)) {
          expenses = localPayload.expenses.map((ex) => normalizeExpense(ex, ex.appliedRatePer100));
        }
      } catch {
        // Ignore stale overrides encrypted under previous salt/key
      }
    }

    priceVisibility = { flight: false, accom: false, vehicle: false, variable: false };
    return { ok: true };
  } catch {
    const delay = recordFailure();
    const extra = delay > 0 ? ` (${delay}초간 입력 제한)` : '';
    return { ok: false, error: `총무 예산 암호가 일치하지 않습니다.${extra}` };
  }
}

export function lockVault(reason = 'manual') {
  vaultKey = null;
  vaultSaltB64 = null;
  vaultData = null;
  variableItems = [];
  expenses = [];
  ramPat = null;
  priceVisibility = { flight: false, accom: false, vehicle: false, variable: false };
  hiddenAtMs = 0;
  if (typeof lockCallback === 'function') {
    lockCallback(reason);
  }
}

export function getVaultSnapshot() {
  if (!isVaultUnlocked()) return null;
  return {
    vaultData,
    variableItems: variableItems.slice(),
    expenses: expenses.slice(),
    priceVisibility: { ...priceVisibility }
  };
}

export function getPriceVisibility() {
  if (!isVaultUnlocked()) return { flight: false, accom: false, vehicle: false, variable: false };
  return { ...priceVisibility };
}

export function getRevealedPrice(section, key) {
  if (!isVaultUnlocked() || !priceVisibility[section]) return null;
  return vaultData?.revealedPrices?.[section]?.[key] || null;
}

export function setPriceVisibilityFlag(section, value) {
  if (!isVaultUnlocked()) return false;
  if (!Object.prototype.hasOwnProperty.call(priceVisibility, section)) return false;
  priceVisibility[section] = Boolean(value);
  return true;
}

export function setRamPat(token) {
  if (!isVaultUnlocked()) return;
  ramPat = token ? String(token).trim() : null;
}

export function getRamPat() {
  return isVaultUnlocked() ? ramPat : null;
}

async function persistEncryptedOverrides() {
  if (!isVaultUnlocked() || !vaultAdapter) return false;
  const payload = {
    v: 1,
    updatedAt: new Date().toISOString(),
    variableItems,
    expenses
  };
  // Fresh 12-byte CSPRNG IV generated on every write inside encryptJsonWithKey!
  const envelope = await encryptJsonWithKey(payload, vaultKey, AAD_LOCAL_VAULT, vaultSaltB64, vaultIterations);
  return vaultAdapter.saveEncryptedOverrides(envelope);
}

export async function updateVariableItem(id, newKrw) {
  if (!isVaultUnlocked()) return false;
  const target = variableItems.find(x => x.id === id);
  if (!target) return false;
  target.krw = Math.max(0, Math.min(1_000_000_000, Math.round(Number(newKrw) || 0)));
  return persistEncryptedOverrides();
}

export async function addVariableItem(raw) {
  if (!isVaultUnlocked()) return false;
  variableItems.push(normalizeVariableItem({ ...raw, id: `bc_${Date.now()}_${Math.random().toString(36).slice(2, 5)}` }));
  return persistEncryptedOverrides();
}

export async function deleteVariableItem(id) {
  if (!isVaultUnlocked()) return false;
  variableItems = variableItems.filter(x => x.id !== id);
  return persistEncryptedOverrides();
}

export async function resetVariableItems() {
  if (!isVaultUnlocked()) return false;
  variableItems = (vaultData.defaultVariableItems || []).map((it, i) => normalizeVariableItem(it, i));
  return persistEncryptedOverrides();
}

export async function addExpenseRecord(raw, currentRate) {
  if (!isVaultUnlocked()) return { ok: false, error: '잠금 상태입니다.' };
  const record = normalizeExpense(raw, currentRate);
  expenses.unshift(record);
  const ok = await persistEncryptedOverrides();
  return { ok, record };
}

export async function deleteExpenseRecord(id) {
  if (!isVaultUnlocked()) return false;
  expenses = expenses.filter(x => x.id !== id);
  return persistEncryptedOverrides();
}

export async function restoreBudgetBackup(parsedBackup) {
  if (!isVaultUnlocked()) return { ok: false, error: '잠금 상태입니다.' };
  const prevVar = variableItems.slice();
  const prevExp = expenses.slice();
  try {
    variableItems = parsedBackup.variableItems.slice();
    expenses = parsedBackup.expenses.slice();
    const ok = await persistEncryptedOverrides();
    if (!ok) throw new Error('저장 실패');
    return { ok: true };
  } catch {
    // Atomic rollback
    variableItems = prevVar;
    expenses = prevExp;
    return { ok: false, error: '복원 저장에 실패하여 이전 상태로 되돌렸습니다.' };
  }
}

export async function reencryptVaultEnvelope(newPassphrase) {
  if (!isVaultUnlocked()) {
    return { ok: false, error: '먼저 총무 예산 암호를 해제해 주세요.' };
  }
  const check = validatePassphrase(newPassphrase);
  if (!check.ok) return { ok: false, error: check.error };
  const mergedVault = {
    ...vaultData,
    defaultVariableItems: variableItems
  };
  const envelope = await encryptJson(mergedVault, newPassphrase, AAD_VAULT);
  return { ok: true, envelope };
}
