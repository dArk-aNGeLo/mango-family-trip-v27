/**
 * Phase 1 LocalStorage adapters with:
 * - Single unified public key: mango_s4_state_v27
 * - One-time non-destructive migration from legacy _v11 -> _v8 (dropping plaintext budgetItems/priceVisibility, preserving legacy keys for parallel v26 coexistence)
 * - Corruption recovery backup (mango_s4_corrupt_backup_v27)
 * - QuotaExceededError retry & in-memory fallback warning
 * - Encrypted-only vault override key: mango_s4_vault_v27
 * - Optional remember-device Family Tier key: mango_s4_family_key_v27
 */

import { sanitizeRate } from '../core/accounting.js';
import { sanitizePlainObject } from '../core/dom.js';
import { DEFAULT_RATE } from '../data/public-shell.js';

export const STATE_KEY = 'mango_s4_state_v27';
export const CORRUPT_BACKUP_KEY = 'mango_s4_corrupt_backup_v27';
export const FAMILY_KEY_STORAGE = 'mango_s4_family_key_v27';
export const VAULT_OVERRIDES_KEY = 'mango_s4_vault_v27';
export const LEGACY_KEYS = Object.freeze(['mango_s4_planner_v11', 'mango_s4_planner_v8']);
export const SCHEMA_VERSION = 27;

export function getDefaultPublicState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    plan: null, // populated from admin draft edits only
    customPlaces: {},
    removedSharedIds: [],
    menuOrders: {},
    checked: {},
    rate: DEFAULT_RATE,
    seniorMode: false,
    readNoticeIds: [],
    activeDay: 1,
    soundAlertEnabled: false,
    teamProfile: 'all',
    fontScale: 'normal',
    defaultMapMode: 'illust',
    showPinLabels: true,
    customChecklist: [],
    dayMemos: {}
  };
}

function pickPublicFields(raw) {
  const safe = sanitizePlainObject(raw);
  if (!safe) return null;
  const out = getDefaultPublicState();

  if (safe.plan && typeof safe.plan === 'object' && !Array.isArray(safe.plan)) {
    const cleanPlan = {};
    for (let d = 1; d <= 6; d++) {
      const k = String(d);
      if (Array.isArray(safe.plan[k])) {
        cleanPlan[k] = safe.plan[k].filter(id => typeof id === 'string' && id.length <= 64).slice(0, 30);
      }
    }
    if (Object.keys(cleanPlan).length > 0) out.plan = cleanPlan;
  }

  if (safe.customPlaces && typeof safe.customPlaces === 'object' && !Array.isArray(safe.customPlaces)) {
    const cp = {};
    for (const [id, p] of Object.entries(safe.customPlaces)) {
      if (id === '__proto__' || id === 'constructor' || id === 'prototype') continue;
      if (!p || typeof p !== 'object') continue;
      if (typeof p.name !== 'string' || !p.name.trim()) continue;
      cp[id.slice(0, 64)] = {
        id: id.slice(0, 64),
        name: String(p.name).slice(0, 80),
        cat: String(p.cat || '기타').slice(0, 20),
        region: String(p.region || '기타').slice(0, 20),
        hours: String(p.hours || '').slice(0, 80),
        familyFit: String(p.familyFit || '').slice(0, 200),
        tip: String(p.tip || '').slice(0, 200),
        mapUrl: typeof p.mapUrl === 'string' && p.mapUrl.startsWith('https://') ? p.mapUrl : '',
        vietName: String(p.vietName || '').slice(0, 100),
        vietAddress: String(p.vietAddress || '').slice(0, 200),
        lat: Number.isFinite(Number(p.lat)) ? Number(p.lat) : null,
        lng: Number.isFinite(Number(p.lng)) ? Number(p.lng) : null,
        x: Number.isFinite(Number(p.x)) ? Number(p.x) : 50,
        y: Number.isFinite(Number(p.y)) ? Number(p.y) : 50,
        isCustom: true,
        rating: Number.isFinite(Number(p.rating)) ? Number(p.rating) : null,
        reviews: Number.isFinite(Number(p.reviews)) ? Number(p.reviews) : null,
        menus: Array.isArray(p.menus) ? p.menus.slice(0, 20) : []
      };
    }
    out.customPlaces = cp;
  }

  if (Array.isArray(safe.removedSharedIds)) {
    const seen = new Set();
    const cleanedRemoved = [];
    for (const rawId of safe.removedSharedIds) {
      if (typeof rawId !== 'string') continue;
      const id = rawId.trim().slice(0, 64);
      if (!id || id === '__proto__' || id === 'constructor' || id === 'prototype' || seen.has(id)) continue;
      seen.add(id);
      cleanedRemoved.push(id);
      if (cleanedRemoved.length >= 50) break;
    }
    out.removedSharedIds = cleanedRemoved;
  }

  if (safe.menuOrders && typeof safe.menuOrders === 'object' && !Array.isArray(safe.menuOrders)) {
    const mo = {};
    for (const [k, v] of Object.entries(safe.menuOrders)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      const n = Math.floor(Number(v));
      if (Number.isFinite(n) && n > 0 && n <= 99) mo[k.slice(0, 48)] = n;
    }
    out.menuOrders = mo;
  }

  if (safe.checked && typeof safe.checked === 'object' && !Array.isArray(safe.checked)) {
    const chk = {};
    for (const [k, v] of Object.entries(safe.checked)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (v === true) chk[k.slice(0, 32)] = true;
    }
    out.checked = chk;
  }

  out.rate = sanitizeRate(safe.rate, DEFAULT_RATE);
  out.seniorMode = safe.seniorMode === true;
  out.readNoticeIds = Array.isArray(safe.readNoticeIds)
    ? safe.readNoticeIds.filter(x => typeof x === 'string' && x.length <= 64).slice(0, 100)
    : [];
  const ad = Math.floor(Number(safe.activeDay));
  out.activeDay = (ad >= 1 && ad <= 6) ? ad : 1;
  out.soundAlertEnabled = safe.soundAlertEnabled === true;

  const allowedTeams = new Set(['all', 'busan', 'seoul']);
  out.teamProfile = allowedTeams.has(safe.teamProfile) ? safe.teamProfile : 'all';
  out.fontScale = safe.fontScale === 'large' ? 'large' : 'normal';
  out.defaultMapMode = safe.defaultMapMode === 'real' ? 'real' : 'illust';
  out.showPinLabels = safe.showPinLabels !== false;

  if (Array.isArray(safe.customChecklist)) {
    const cleaned = [];
    const seenIds = new Set();
    for (const rawItem of safe.customChecklist.slice(0, 30)) {
      if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) continue;
      const id = String(rawItem.id || '').trim();
      const text = String(rawItem.text || '').trim().slice(0, 100);
      if (!/^u_[A-Za-z0-9_-]{2,32}$/.test(id) || !text || seenIds.has(id)) continue;
      seenIds.add(id);
      cleaned.push({
        id,
        text,
        team: allowedTeams.has(rawItem.team) ? rawItem.team : 'all'
      });
    }
    out.customChecklist = cleaned;
  }

  if (safe.dayMemos && typeof safe.dayMemos === 'object' && !Array.isArray(safe.dayMemos)) {
    const memos = {};
    for (let d = 1; d <= 6; d++) {
      const k = String(d);
      if (typeof safe.dayMemos[k] === 'string') {
        const txt = safe.dayMemos[k].trim().slice(0, 600);
        if (txt) memos[k] = txt;
      }
    }
    out.dayMemos = memos;
  }

  // Explicitly NEVER carry over budgetItems, expenses, priceVisibility, or PAT
  return out;
}

export function createLocalStorageStateAdapter(storage = globalThis.localStorage) {
  let memoryFallback = null;

  function safeGet(k) {
    try { return storage ? storage.getItem(k) : null; } catch { return null; }
  }
  function safeSet(k, v) {
    if (!storage) throw new Error('Storage unavailable');
    storage.setItem(k, v);
  }
  function safeRemove(k) {
    try { if (storage) storage.removeItem(k); } catch {}
  }

  function migrateLegacyNonDestructive() {
    let migrated = null;
    for (const key of LEGACY_KEYS) {
      const raw = safeGet(key);
      if (!raw) continue;
      if (!migrated) {
        try {
          const parsed = JSON.parse(raw);
          const cleaned = pickPublicFields(parsed);
          if (cleaned) migrated = cleaned;
        } catch {
          // ignore malformed legacy payload
        }
      }
      // Preserve legacy keys untouched during parallel v26 coexistence
    }
    return migrated;
  }

  return {
    loadState() {
      const currentRaw = safeGet(STATE_KEY);
      if (currentRaw) {
        try {
          const parsed = JSON.parse(currentRaw);
          const cleaned = pickPublicFields(parsed);
          if (cleaned) {
            return cleaned;
          }
        } catch {
          try { safeSet(CORRUPT_BACKUP_KEY, currentRaw.slice(0, 50_000)); } catch {}
          safeRemove(STATE_KEY);
        }
      }

      const migrated = migrateLegacyNonDestructive();
      if (migrated) {
        this.saveState(migrated);
        return migrated;
      }

      return memoryFallback ? { ...memoryFallback } : getDefaultPublicState();
    },

    saveState(state) {
      const cleaned = pickPublicFields(state) || getDefaultPublicState();
      const serialized = JSON.stringify(cleaned);
      try {
        safeSet(STATE_KEY, serialized);
        memoryFallback = cleaned;
        return { ok: true };
      } catch {
        // Retry once after purging legacy keys
        for (const lk of LEGACY_KEYS) safeRemove(lk);
        try {
          safeSet(STATE_KEY, serialized);
          memoryFallback = cleaned;
          return { ok: true };
        } catch {
          memoryFallback = cleaned;
          return {
            ok: false,
            fallbackMemory: true,
            warning: '브라우저 저장공간이 부족하거나 제한되어 임시 메모리로만 유지됩니다.'
          };
        }
      }
    },

    loadFamilyKey() {
      const raw = safeGet(FAMILY_KEY_STORAGE);
      if (!raw) return null;
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && parsed.jwk && typeof parsed.salt === 'string') {
          return parsed;
        }
      } catch {}
      return null;
    },

    saveFamilyKey(record) {
      try {
        safeSet(FAMILY_KEY_STORAGE, JSON.stringify({
          v: 1,
          jwk: record.jwk,
          salt: record.salt,
          iterations: record.iterations
        }));
        return true;
      } catch {
        return false;
      }
    },

    clearFamilyKey() {
      safeRemove(FAMILY_KEY_STORAGE);
    }
  };
}

export function createLocalEncryptedVaultAdapter(storage = globalThis.localStorage) {
  return {
    loadEncryptedOverrides() {
      try {
        const raw = storage ? storage.getItem(VAULT_OVERRIDES_KEY) : null;
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && parsed.alg === 'AES-256-GCM' && parsed.ct && parsed.iv) {
          return parsed;
        }
      } catch {}
      return null;
    },

    saveEncryptedOverrides(envelope) {
      try {
        if (!storage) return false;
        if (!envelope || envelope.alg !== 'AES-256-GCM' || !envelope.ct || !envelope.iv) {
          throw new Error('Refusing to persist non-encrypted vault payload');
        }
        storage.setItem(VAULT_OVERRIDES_KEY, JSON.stringify(envelope));
        return true;
      } catch {
        return false;
      }
    },

    clearOverrides() {
      try {
        if (storage) storage.removeItem(VAULT_OVERRIDES_KEY);
      } catch {}
    }
  };
}
