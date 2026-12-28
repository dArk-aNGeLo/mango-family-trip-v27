/**
 * Layer 3: Centralized pub/sub store for non-sensitive public app state and
 * merged place catalog (familyData.places + data.json.addedPlaces + customPlaces).
 */

import { sanitizeRate } from '../core/accounting.js';
import { getTripDayIndex } from '../core/trip-time.js';
import { DEFAULT_RATE } from '../data/public-shell.js';
import { isVaultUnlocked } from './vault-session.js';

let storageAdapter = null;
let familyDataRef = null;
let feedData = { version: 'v27', updatedAt: '', notices: [], addedPlaces: [], plan: null };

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
  checklistFilter: 'all',
  seniorTab: 'days',
  // Persisted fields
  plan: null, // admin draft only; official schedule comes from feedData.plan ?? familyDataRef.defaultPlan
  customPlaces: {},
  removedSharedIds: [],
  menuOrders: {},
  checked: {},
  rate: DEFAULT_RATE,
  seniorMode: false,
  readNoticeIds: [],
  soundAlertEnabled: false,
  teamProfile: 'all',
  fontScale: 'normal',
  defaultMapMode: 'illust',
  showPinLabels: true,
  customChecklist: [],
  dayMemos: {},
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
  state.removedSharedIds = Array.isArray(loaded.removedSharedIds) ? loaded.removedSharedIds : [];
  state.menuOrders = loaded.menuOrders || {};
  state.checked = loaded.checked || {};
  state.rate = sanitizeRate(loaded.rate, DEFAULT_RATE);
  state.seniorMode = loaded.seniorMode === true;
  state.readNoticeIds = Array.isArray(loaded.readNoticeIds) ? loaded.readNoticeIds : [];
  state.activeDay = loaded.activeDay || 1;
  state.soundAlertEnabled = loaded.soundAlertEnabled === true;
  state.teamProfile = loaded.teamProfile || 'all';
  state.fontScale = loaded.fontScale === 'large' ? 'large' : 'normal';
  state.defaultMapMode = loaded.defaultMapMode === 'real' ? 'real' : 'illust';
  state.mapMode = state.defaultMapMode;
  state.showPinLabels = loaded.showPinLabels !== false;
  state.customChecklist = Array.isArray(loaded.customChecklist) ? loaded.customChecklist : [];
  state.dayMemos = (loaded.dayMemos && typeof loaded.dayMemos === 'object') ? loaded.dayMemos : {};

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
  emit('familyData');
}

export function getFamilyData() {
  return familyDataRef;
}

export function setNoticeFeed(feed) {
  feedData = feed || { version: 'v27', updatedAt: '', notices: [], addedPlaces: [], plan: null };
  emit('feed');
}

export function getNoticeFeed() {
  return feedData;
}

export function getOfficialPlan() {
  const out = {};
  for (let d = 1; d <= 6; d++) {
    const k = String(d);
    if (Array.isArray(feedData?.plan?.[k])) {
      out[k] = feedData.plan[k].slice();
    } else {
      out[k] = Array.isArray(familyDataRef?.defaultPlan?.[k])
        ? familyDataRef.defaultPlan[k].slice()
        : [];
    }
  }
  if (!feedData?.plan && Array.isArray(feedData?.addedPlaces)) {
    for (const p of feedData.addedPlaces) {
      const d = Number(p.day);
      if (d >= 1 && d <= 6) {
        const key = String(d);
        if (!out[key].includes(p.id)) {
          out[key].push(p.id);
        }
      }
    }
  }
  return out;
}

export function getActivePlan() {
  const official = getOfficialPlan();
  if (isVaultUnlocked() && state.plan && typeof state.plan === 'object') {
    const draft = {};
    for (let d = 1; d <= 6; d++) {
      const k = String(d);
      draft[k] = Array.isArray(state.plan[k]) ? state.plan[k].slice() : official[k];
    }
    return draft;
  }
  return official;
}

export function ensureAdminDraftPlan() {
  if (!isVaultUnlocked()) return null;
  if (!state.plan || typeof state.plan !== 'object') {
    state.plan = getOfficialPlan();
  } else {
    const official = getOfficialPlan();
    for (let d = 1; d <= 6; d++) {
      const k = String(d);
      if (!Array.isArray(state.plan[k])) state.plan[k] = official[k].slice();
    }
  }
  return state.plan;
}

export function updateAdminDayPlan(dayKey, nextIds) {
  if (!isVaultUnlocked()) return false;
  ensureAdminDraftPlan();
  state.plan[String(dayKey)] = Array.isArray(nextIds) ? nextIds.slice() : [];
  persistState();
  emit('places');
  return true;
}

export function resetDayPlanToOfficial(dayKey) {
  if (!isVaultUnlocked()) return false;
  ensureAdminDraftPlan();
  const k = String(dayKey);
  state.plan[k] = (getOfficialPlan()[k] || []).slice();
  persistState();
  emit('places');
  return true;
}

export function hasUnpublishedAdminChanges() {
  if (!isVaultUnlocked()) return false;
  if (Object.keys(state.customPlaces || {}).length > 0) return true;
  if ((state.removedSharedIds || []).length > 0) return true;
  return JSON.stringify(getActivePlan()) !== JSON.stringify(getOfficialPlan());
}

export function clearAdminDraftAfterPublish() {
  state.plan = null;
  state.customPlaces = {};
  state.removedSharedIds = [];
  persistState();
  emit('places');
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
    removedSharedIds: state.removedSharedIds,
    menuOrders: state.menuOrders,
    checked: state.checked,
    rate: state.rate,
    seniorMode: state.seniorMode,
    readNoticeIds: state.readNoticeIds,
    activeDay: state.activeDay,
    soundAlertEnabled: state.soundAlertEnabled,
    teamProfile: state.teamProfile,
    fontScale: state.fontScale,
    defaultMapMode: state.defaultMapMode,
    showPinLabels: state.showPinLabels,
    customChecklist: state.customChecklist,
    dayMemos: state.dayMemos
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
  const removedSet = isVaultUnlocked() ? new Set(state.removedSharedIds || []) : new Set();
  const shared = {};
  for (const p of feedData.addedPlaces || []) {
    if (!removedSet.has(p.id)) shared[p.id] = p;
  }
  if (isVaultUnlocked()) {
    return Object.assign({}, base, shared, state.customPlaces || {});
  }
  return Object.assign({}, base, shared);
}

export function getPlace(id) {
  const all = getAllPlaces();
  return all[id] || null;
}

export function addOrUpdateCustomPlace(place, targetDay = '0') {
  if (!isVaultUnlocked()) return null;
  ensureAdminDraftPlan();
  const id = place.id || `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const record = { ...place, id, isCustom: true };
  state.customPlaces = { ...state.customPlaces, [id]: record };
  state.removedSharedIds = (state.removedSharedIds || []).filter(x => x !== id);

  // Remove from other days if moving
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
  persistState();
  emit('places');
  return record;
}

export function deleteCustomPlace(id) {
  if (!isVaultUnlocked()) return false;
  ensureAdminDraftPlan();
  const next = { ...state.customPlaces };
  delete next[id];
  state.customPlaces = next;

  if ((feedData.addedPlaces || []).some(p => p.id === id)) {
    const removedSet = new Set(state.removedSharedIds || []);
    removedSet.add(id);
    state.removedSharedIds = [...removedSet];
  }

  for (let d = 1; d <= 6; d++) {
    const k = String(d);
    if (Array.isArray(state.plan[k])) {
      state.plan[k] = state.plan[k].filter(x => x !== id);
    }
  }
  if (state.selectedSpotId === id) state.selectedSpotId = null;
  persistState();
  emit('places');
  return true;
}

export function findPlaceAssignedDay(id) {
  const active = getActivePlan();
  for (let d = 1; d <= 6; d++) {
    const k = String(d);
    if (Array.isArray(active[k]) && active[k].includes(id)) return k;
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

export function setTeamProfile(team) {
  const clean = (team === 'busan' || team === 'seoul') ? team : 'all';
  state.teamProfile = clean;
  persistState();
  emit('prefs');
}

export function setFontScale(scale) {
  state.fontScale = scale === 'large' ? 'large' : 'normal';
  persistState();
  emit('prefs');
}

export function setMapPrefs({ defaultMapMode, showPinLabels } = {}) {
  if (defaultMapMode === 'illust' || defaultMapMode === 'real') {
    state.defaultMapMode = defaultMapMode;
    state.mapMode = defaultMapMode;
  }
  if (typeof showPinLabels === 'boolean') {
    state.showPinLabels = showPinLabels;
  }
  persistState();
  emit('prefs');
}

export function addCustomChecklistItem(text, team = 'all') {
  const cleanText = String(text || '').trim().slice(0, 100);
  if (!cleanText) return null;
  if ((state.customChecklist || []).length >= 30) return null;
  const cleanTeam = (team === 'busan' || team === 'seoul') ? team : 'all';
  const id = `u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const item = { id, text: cleanText, team: cleanTeam };
  state.customChecklist = [...(state.customChecklist || []), item];
  persistState();
  emit('checklist');
  return item;
}

export function deleteCustomChecklistItem(id) {
  const nextList = (state.customChecklist || []).filter(x => x.id !== id);
  state.customChecklist = nextList;
  if (state.checked && state.checked[id]) {
    const nextChk = { ...state.checked };
    delete nextChk[id];
    state.checked = nextChk;
  }
  persistState();
  emit('checklist');
}

export function setDayMemo(dayKey, text) {
  const k = String(dayKey || '');
  if (!['1', '2', '3', '4', '5', '6'].includes(k)) return false;
  const clean = String(text || '').trim().slice(0, 600);
  const next = { ...(state.dayMemos || {}) };
  if (clean) next[k] = clean;
  else delete next[k];
  state.dayMemos = next;
  persistState();
  emit('memo');
  return true;
}

export function resetPersonalData() {
  state.checked = {};
  state.customChecklist = [];
  state.menuOrders = {};
  state.dayMemos = {};
  persistState();
  emit('checklist');
  emit('places');
  emit('memo');
}

