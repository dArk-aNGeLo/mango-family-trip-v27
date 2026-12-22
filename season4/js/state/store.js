/**
 * Layer 3: Centralized pub/sub store for non-sensitive public app state and
 * merged place catalog (familyData.places + data.json.addedPlaces + customPlaces).
 */

import { sanitizeRate } from '../core/accounting.js';
import { getTripDayIndex } from '../core/trip-time.js';
import { DEFAULT_RATE } from '../data/public-shell.js';

let storageAdapter = null;
let familyDataRef = null;
let feedData = { version: 'v27', updatedAt: '', notices: [], addedPlaces: [] };

const listeners = new Set();

const state = {
  activeTab: 'cards',
  activeDay: 1,
  cardIndex: 0,
  previewDay: 0,
  mapMode: 'illust',
  selectedSpotId: null,
  diningRegion: '전체',
  accomFilter: 'all',
  seniorTab: 'days',
  // Persisted fields
  plan: null,
  customPlaces: {},
  menuOrders: {},
  checked: {},
  rate: DEFAULT_RATE,
  seniorMode: false,
  readNoticeIds: [],
  soundAlertEnabled: false,
  // Transient UI state
  storageWarning: '',
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
  toastMessage: ''
};

export function initStore(adapter) {
  storageAdapter = adapter;
  const loaded = adapter.loadState();
  state.plan = loaded.plan || null;
  state.customPlaces = loaded.customPlaces || {};
  state.menuOrders = loaded.menuOrders || {};
  state.checked = loaded.checked || {};
  state.rate = sanitizeRate(loaded.rate, DEFAULT_RATE);
  state.seniorMode = loaded.seniorMode === true;
  state.readNoticeIds = Array.isArray(loaded.readNoticeIds) ? loaded.readNoticeIds : [];
  state.activeDay = loaded.activeDay || 1;
  state.soundAlertEnabled = loaded.soundAlertEnabled === true;

  // Query param override ALWAYS runs last and immediately persists (fixes PWA senior regression!)
  try {
    const qp = new URLSearchParams(window.location.search);
    const mode = qp.get('mode');
    if (mode === 'senior') {
      state.seniorMode = true;
      persistState();
    } else if (mode === 'normal') {
      state.seniorMode = false;
      persistState();
    }
  } catch {}

  const autoDay = getTripDayIndex();
  if (autoDay >= 1 && autoDay <= 6) {
    state.activeDay = autoDay;
    state.cardIndex = autoDay;
  }

  return state;
}

export function setFamilyData(data) {
  familyDataRef = data;
  if (data && data.defaultPlan && !state.plan) {
    state.plan = JSON.parse(JSON.stringify(data.defaultPlan));
  }
  emit('familyData');
}

export function getFamilyData() {
  return familyDataRef;
}

export function setNoticeFeed(feed) {
  feedData = feed || { version: 'v27', updatedAt: '', notices: [], addedPlaces: [] };
  // Merge newly shared addedPlaces into plan if not present yet
  if (state.plan && Array.isArray(feedData.addedPlaces)) {
    for (const p of feedData.addedPlaces) {
      const d = Number(p.day);
      if (d >= 1 && d <= 6) {
        const key = String(d);
        if (!Array.isArray(state.plan[key])) state.plan[key] = [];
        if (!state.plan[key].includes(p.id)) {
          state.plan[key].push(p.id);
        }
      }
    }
  }
  emit('feed');
}

export function getNoticeFeed() {
  return feedData;
}

export function getUnreadNotices() {
  const readSet = new Set(state.readNoticeIds);
  return (feedData.notices || []).filter(n => n.active && !readSet.has(n.id));
}

export function markNoticeRead(id) {
  if (!state.readNoticeIds.includes(id)) {
    state.readNoticeIds = [...state.readNoticeIds, id].slice(-100);
    persistState();
    emit('notices');
  }
}

export function markAllNoticesRead() {
  const ids = new Set(state.readNoticeIds);
  for (const n of feedData.notices || []) {
    if (n.active) ids.add(n.id);
  }
  state.readNoticeIds = [...ids].slice(-100);
  persistState();
  emit('notices');
}

export function getState() {
  return state;
}

export function persistState() {
  if (!storageAdapter) return { ok: true };
  const res = storageAdapter.saveState({
    plan: state.plan,
    customPlaces: state.customPlaces,
    menuOrders: state.menuOrders,
    checked: state.checked,
    rate: state.rate,
    seniorMode: state.seniorMode,
    readNoticeIds: state.readNoticeIds,
    activeDay: state.activeDay,
    soundAlertEnabled: state.soundAlertEnabled
  });
  state.storageWarning = res.warning || '';
  return res;
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function emit(topic = 'state') {
  for (const fn of listeners) {
    try { fn(topic, state); } catch {}
  }
}

export function getAllPlaces() {
  const base = familyDataRef?.places || {};
  const shared = {};
  for (const p of feedData.addedPlaces || []) {
    shared[p.id] = p;
  }
  return Object.assign({}, base, shared, state.customPlaces || {});
}

export function getPlace(id) {
  const all = getAllPlaces();
  return all[id] || null;
}

export function addOrUpdateCustomPlace(place, targetDay = '0') {
  const id = place.id || `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const record = { ...place, id, isCustom: true };
  state.customPlaces = { ...state.customPlaces, [id]: record };

  // Remove from other days if moving
  if (state.plan) {
    for (let d = 1; d <= 6; d++) {
      const k = String(d);
      if (Array.isArray(state.plan[k]) && k !== String(targetDay)) {
        state.plan[k] = state.plan[k].filter(x => x !== id);
      }
    }
    const td = Number(targetDay);
    if (td >= 1 && td <= 6) {
      const k = String(td);
      if (!Array.isArray(state.plan[k])) state.plan[k] = [];
      if (!state.plan[k].includes(id)) {
        state.plan[k] = [...state.plan[k], id];
      }
    }
  }
  persistState();
  emit('places');
  return record;
}

export function deleteCustomPlace(id) {
  const next = { ...state.customPlaces };
  delete next[id];
  state.customPlaces = next;
  if (state.plan) {
    for (let d = 1; d <= 6; d++) {
      const k = String(d);
      if (Array.isArray(state.plan[k])) {
        state.plan[k] = state.plan[k].filter(x => x !== id);
      }
    }
  }
  if (state.selectedSpotId === id) state.selectedSpotId = null;
  persistState();
  emit('places');
}

export function findPlaceAssignedDay(id) {
  if (!state.plan) return '0';
  for (let d = 1; d <= 6; d++) {
    const k = String(d);
    if (Array.isArray(state.plan[k]) && state.plan[k].includes(id)) return k;
  }
  return '0';
}

export function updateRate(newRate) {
  const r = Number(newRate);
  if (!Number.isFinite(r) || r <= 0 || r >= 100) return false;
  state.rate = Math.round(r * 100) / 100;
  persistState();
  emit('rate');
  return true;
}

export function getEffectiveCardDay() {
  if (state.previewDay >= 1 && state.previewDay <= 6) return state.previewDay;
  return getTripDayIndex();
}

export function notifyToast(msg) {
  state.toastMessage = String(msg || '');
  emit('toast');
}
