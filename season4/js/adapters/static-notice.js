/**
 * Phase 1 static JSON notice & shared addedPlaces adapter.
 * Uses AbortController 4-second timeout and canonical URL (no ?t= cache busting bloat).
 */

import { DEFAULT_NOTICE_FALLBACK } from '../data/public-shell.js';
import { parseGoogleMapsUrl } from '../core/dom.js';

export const ALLOWED_NOTICE_PRIORITIES = new Set(['normal', 'info', 'urgent']);
const FORBIDDEN_IDS = new Set(['__proto__', 'constructor', 'prototype']);
const PLAN_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const ALLOWED_DAYS = new Set(['0', '1', '2', '3', '4', '5', '6']);

function validRangeNum(val, min, max, fallback) {
  const n = Number(val);
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
}

function clampNum(val, min, max, fallback) {
  const n = Number(val);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

export function sanitizePlanObject(rawPlan) {
  if (!rawPlan || typeof rawPlan !== 'object' || Array.isArray(rawPlan)) return null;
  const clean = {};
  for (let d = 1; d <= 6; d++) {
    const k = String(d);
    if (!Array.isArray(rawPlan[k])) continue;
    const seen = new Set();
    const arr = [];
    for (const item of rawPlan[k]) {
      if (typeof item !== 'string') continue;
      const id = item.trim();
      if (!PLAN_ID_RE.test(id) || FORBIDDEN_IDS.has(id) || seen.has(id)) continue;
      seen.add(id);
      arr.push(id);
      if (arr.length >= 30) break;
    }
    clean[k] = arr;
  }
  return Object.keys(clean).length > 0 ? clean : null;
}

export function sanitizeNoticeFeed(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_NOTICE_FALLBACK, notices: [], addedPlaces: [], plan: null };
  }

  const notices = [];
  if (Array.isArray(raw.notices)) {
    for (const item of raw.notices.slice(0, 30)) {
      if (!item || typeof item !== 'object') continue;
      const id = String(item.id || '').trim();
      const title = String(item.title || '').trim().slice(0, 80);
      const body = String(item.body || '').trim().slice(0, 500);
      if (!/^notice-\d{8}-\d{2,4}$/.test(id) || !title || !body) continue;
      const priority = ALLOWED_NOTICE_PRIORITIES.has(item.priority) ? item.priority : 'normal';
      notices.push({
        id,
        title,
        body,
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(item.date || '')) ? String(item.date) : '',
        priority,
        active: item.active === true
      });
    }
  }

  const addedPlaces = [];
  if (Array.isArray(raw.addedPlaces)) {
    for (const p of raw.addedPlaces.slice(0, 50)) {
      if (!p || typeof p !== 'object') continue;
      const id = String(p.id || '').trim().slice(0, 64);
      const name = String(p.name || '').trim().slice(0, 80);
      if (!PLAN_ID_RE.test(id) || !name || FORBIDDEN_IDS.has(id)) continue;
      const parsed = parseGoogleMapsUrl(p.mapUrl || '');
      if (!parsed.ok) continue;
      const rawDay = String(p.day ?? '0').trim();
      const day = ALLOWED_DAYS.has(rawDay) ? rawDay : '0';
      addedPlaces.push({
        id,
        name,
        cat: String(p.cat || '기타').slice(0, 20),
        region: String(p.region || '기타').slice(0, 20),
        day,
        hours: String(p.hours || '').slice(0, 80),
        familyFit: String(p.familyFit || '').slice(0, 200),
        tip: String(p.tip || '').slice(0, 200),
        mapUrl: parsed.url,
        lat: validRangeNum(p.lat, -90, 90, parsed.lat),
        lng: validRangeNum(p.lng, -180, 180, parsed.lng),
        x: clampNum(p.x, 0, 100, 50),
        y: clampNum(p.y, 0, 100, 50),
        isSharedAdded: true
      });
    }
  }

  const plan = sanitizePlanObject(raw.plan);

  return {
    version: String(raw.version || 'v27').slice(0, 20),
    updatedAt: String(raw.updatedAt || '').slice(0, 32),
    notices,
    addedPlaces,
    plan
  };
}

export function createStaticJsonNoticeAdapter(url = './data.json', timeoutMs = 4000) {
  return {
    async fetchFeed() {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(url, {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal,
          credentials: 'same-origin'
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const json = await res.json();
        return sanitizeNoticeFeed(json);
      } catch {
        return { ...DEFAULT_NOTICE_FALLBACK, notices: [], addedPlaces: [], plan: null, offline: true };
      } finally {
        clearTimeout(timer);
      }
    }
  };
}
