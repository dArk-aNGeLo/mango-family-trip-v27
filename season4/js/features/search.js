/**
 * Offline Global Quick Search modal across schedules, places, bookings (no prices),
 * shopping list, pharmacy meds, and Vietnamese phrases.
 */

import { el, clear } from '../core/dom.js';
import { fmtVnd, fmtKrw } from '../core/format.js';
import { vndToKrwInt } from '../core/accounting.js';
import { VIET_PHRASES } from '../data/viet-phrases.js';
import { getFamilyData, getState, getAllPlaces } from '../state/store.js';
import { copyText, openModal } from './ui-helpers.js';
import { openPhraseFlashcard } from './phrases.js';

const QUICK_CHIPS = ['씨엘로', '킹콩마트', '해열제', '버기투어', '뉴월드', '고수 빼기', '껌디디'];

function flattenDaySchedules(family) {
  const map = {};
  for (let d = 1; d <= 6; d++) {
    const dk = String(d);
    const items = [];
    for (const slot of family?.cardSchedules?.[dk] || []) {
      for (const it of slot.items || []) {
        items.push({ ...it, slotLabel: slot.slot || '' });
      }
    }
    map[dk] = items;
  }
  return map;
}

export function openSearchModal({ onOpenScheduleItem, onOpenPlace, onNavigateTab }) {
  const family = getFamilyData();
  if (!family) return;
  const st = getState();
  const flatByDay = flattenDaySchedules(family);

  let closeFn = null;
  const resultsBox = el('div', { id: 'searchResultsBox', className: 'space-y-3' });

  const input = el('input', {
    id: 'globalSearchInput',
    type: 'search',
    autocomplete: 'off',
    placeholder: '장소, 일정, 예약번호, 쇼핑, 상비약, 베트남어 검색...',
    className: 'w-full px-4 py-3 rounded-2xl border-2 border-ocean-200 focus:border-ocean-700 bg-slate-50 text-base font-bold text-slate-900 min-h-[48px]'
  });

  const runSearch = (rawQuery) => {
    clear(resultsBox);
    const q = String(rawQuery || '').trim().toLowerCase();
    if (!q) {
      resultsBox.appendChild(el('p', {
        className: 'text-sm text-slate-500 text-center py-6 break-keep',
        text: '위 추천 키워드를 누르거나 찾고 싶은 단어(예: 씨엘로, 해열제, 고수)를 입력해 주세요.'
      }));
      return;
    }

    const groups = [];

    // 1) Schedules
    const schedHits = [];
    for (let d = 1; d <= 6; d++) {
      const dk = String(d);
      const list = flatByDay[dk] || [];
      list.forEach((it, idx) => {
        const hay = `${it.title || ''} ${it.sub || ''} ${it.time || ''} ${it.slotLabel || ''}`.toLowerCase();
        if (hay.includes(q)) {
          schedHits.push({ dk, idx, list, it });
        }
      });
    }
    if (schedHits.length) {
      groups.push(el('div', { className: 'space-y-1.5' }, [
        el('div', { className: 'text-xs font-extrabold text-ocean-800', text: `📅 일정 (${schedHits.length})` }),
        ...schedHits.slice(0, 8).map(hit => el('button', {
          type: 'button',
          className: 'w-full text-left p-3 rounded-xl bg-slate-50 hover:bg-ocean-50 border border-slate-200 transition min-h-[48px]',
          onClick: () => {
            if (closeFn) closeFn();
            if (typeof onOpenScheduleItem === 'function') {
              onOpenScheduleItem({ type: 'schedule', dayKey: hit.dk, flatIndex: hit.idx, itemsList: hit.list, isSenior: Boolean(st.seniorMode) });
            }
          }
        }, [
          el('div', { className: 'flex items-center justify-between gap-2' }, [
            el('span', { className: 'text-sm font-extrabold text-slate-900 break-keep', text: hit.it.title }),
            el('span', { className: 'text-[11px] font-extrabold text-ocean-700 shrink-0', text: `${hit.dk}일차 ›` })
          ]),
          el('div', { className: 'text-xs text-slate-600 truncate', text: `${hit.it.time || ''} · ${hit.it.sub || ''}` })
        ]))
      ]));
    }

    // 2) Places (official + shared + admin drafts)
    const placeHits = Object.values(getAllPlaces()).filter(p => {
      const menuNames = (p.menus || []).map(m => m.name).join(' ');
      const hay = `${p.name || ''} ${p.region || ''} ${p.cat || ''} ${p.familyFit || ''} ${p.tip || ''} ${p.vietName || ''} ${menuNames}`.toLowerCase();
      return hay.includes(q);
    });
    if (placeHits.length) {
      groups.push(el('div', { className: 'space-y-1.5' }, [
        el('div', { className: 'text-xs font-extrabold text-sunset-800', text: `📍 장소·맛집 (${placeHits.length})` }),
        ...placeHits.slice(0, 8).map(p => el('button', {
          type: 'button',
          className: 'w-full text-left p-3 rounded-xl bg-orange-50/60 hover:bg-orange-100/70 border border-orange-200 transition min-h-[48px]',
          onClick: () => {
            if (closeFn) closeFn();
            if (typeof onOpenPlace === 'function') {
              onOpenPlace({ type: 'place', placeId: p.id, dayKey: '0', isSenior: Boolean(st.seniorMode) });
            }
          }
        }, [
          el('div', { className: 'flex items-center justify-between gap-2' }, [
            el('span', { className: 'text-sm font-extrabold text-slate-900 break-keep', text: p.name }),
            el('span', { className: 'text-[11px] font-extrabold text-sunset-800 shrink-0', text: `${p.region || ''} · 상세 ›` })
          ]),
          el('div', { className: 'text-xs text-slate-600 truncate', text: `${p.cat || ''} · ${p.hours || '현지 확인'}` })
        ]))
      ]));
    }

    // 3) Booking codes / reservations (ZERO prices!)
    const bookingHits = [];
    for (const f of family.flights || []) {
      const hay = `${f.badge || ''} ${f.outbound?.code || ''} ${f.inbound?.code || ''} ${f.copyCode || ''} ${f.note || ''}`.toLowerCase();
      if (hay.includes(q)) bookingHits.push({ title: f.badge, sub: `${f.outbound?.code || ''} / ${f.inbound?.code || ''}`, copy: f.copyCode || '', tab: 'home' });
    }
    for (const a of family.accomData || []) {
      const hay = `${a.name || ''} ${a.platform || ''} ${a.code || ''} ${a.room || ''}`.toLowerCase();
      if (hay.includes(q)) bookingHits.push({ title: a.name, sub: `${a.platform || ''} · ${a.code || ''}`, copy: a.code || '', tab: 'accom' });
    }
    for (const v of family.vehicleData || []) {
      const hay = `${v.name || ''} ${v.platform || ''} ${v.code || ''} ${v.detail || ''}`.toLowerCase();
      if (hay.includes(q)) bookingHits.push({ title: v.name, sub: `${v.platform || ''} · ${v.code || ''}`, copy: v.code || '', tab: 'bookings' });
    }
    if (bookingHits.length) {
      groups.push(el('div', { className: 'space-y-1.5' }, [
        el('div', { className: 'text-xs font-extrabold text-indigo-800', text: `🧾 예약·바우처 (${bookingHits.length})` }),
        ...bookingHits.slice(0, 6).map(b => el('div', {
          className: 'p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 flex items-center justify-between gap-2'
        }, [
          el('button', {
            type: 'button',
            className: 'text-left min-w-0 flex-1',
            onClick: () => {
              if (closeFn) closeFn();
              if (typeof onNavigateTab === 'function') onNavigateTab(b.tab);
            }
          }, [
            el('div', { className: 'text-sm font-extrabold text-slate-900 break-keep', text: b.title }),
            el('div', { className: 'text-xs text-slate-600 truncate', text: b.sub })
          ]),
          b.copy ? el('button', {
            type: 'button',
            className: 'px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-extrabold shrink-0 min-h-[36px]',
            text: '번호 복사',
            onClick: () => copyText(b.copy, '예약번호')
          }) : null
        ]))
      ]));
    }

    // 4) Shopping & Pharmacy Meds
    const shopHits = (family.shoppingData || []).filter(s => `${s.name || ''} ${s.tag || ''}`.toLowerCase().includes(q));
    const medHits = (family.medsData || []).filter(m => `${m.sym || ''} ${m.name || ''} ${m.note || ''}`.toLowerCase().includes(q));
    if (shopHits.length || medHits.length) {
      groups.push(el('div', { className: 'space-y-1.5' }, [
        el('div', { className: 'text-xs font-extrabold text-emerald-800', text: `🛍️ 쇼핑·상비약 (${shopHits.length + medHits.length})` }),
        ...shopHits.slice(0, 5).map(s => el('button', {
          type: 'button',
          className: 'w-full text-left p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 flex items-center justify-between gap-2 min-h-[44px]',
          onClick: () => {
            if (closeFn) closeFn();
            if (typeof onNavigateTab === 'function') onNavigateTab('shopping');
          }
        }, [
          el('span', { className: 'text-sm font-extrabold text-slate-900', text: s.name }),
          el('span', { className: 'text-xs font-bold text-emerald-800 tabular-nums shrink-0', text: `${fmtVnd(s.vnd, '동')} (약 ${fmtKrw(vndToKrwInt(s.vnd, st.rate))})` })
        ])),
        ...medHits.slice(0, 5).map(m => el('button', {
          type: 'button',
          className: 'w-full text-left p-3 rounded-xl bg-rose-50/60 border border-rose-200 space-y-0.5 min-h-[44px]',
          onClick: () => {
            if (closeFn) closeFn();
            if (typeof onNavigateTab === 'function') onNavigateTab('shopping');
          }
        }, [
          el('div', { className: 'text-sm font-extrabold text-slate-900', text: `${m.sym} — ${m.name}` }),
          el('div', { className: 'text-xs text-slate-600 break-keep', text: m.note || '' })
        ]))
      ]));
    }

    // 5) Vietnamese Phrases
    const phraseHits = VIET_PHRASES.filter(p => `${p.ko} ${p.vi} ${p.pron} ${p.note}`.toLowerCase().includes(q));
    if (phraseHits.length) {
      groups.push(el('div', { className: 'space-y-1.5' }, [
        el('div', { className: 'text-xs font-extrabold text-slate-800', text: `🗣️ 베트남어 회화 (${phraseHits.length})` }),
        ...phraseHits.slice(0, 5).map(p => el('button', {
          type: 'button',
          className: 'w-full text-left p-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 space-y-0.5 min-h-[48px]',
          onClick: () => openPhraseFlashcard(p, () => openSearchModal({ onOpenScheduleItem, onOpenPlace, onNavigateTab }))
        }, [
          el('div', { className: 'text-sm font-extrabold text-slate-900', text: p.ko }),
          el('div', { className: 'driver-card-vi text-xs font-bold text-ocean-800', lang: 'vi', text: p.vi })
        ]))
      ]));
    }

    if (!groups.length) {
      resultsBox.appendChild(el('p', {
        className: 'text-sm text-slate-600 text-center py-6',
        text: `'${rawQuery.trim()}' 검색 결과가 없습니다. 다른 키워드로 찾아보세요.`
      }));
    } else {
      resultsBox.append(...groups);
    }
  };

  input.addEventListener('input', () => runSearch(input.value));
  runSearch('');

  const chips = el('div', { className: 'flex flex-wrap gap-1.5' },
    QUICK_CHIPS.map(chip => el('button', {
      type: 'button',
      className: 'px-2.5 py-1.5 rounded-full bg-slate-100 hover:bg-ocean-100 text-slate-800 text-xs font-bold min-h-[34px]',
      text: chip,
      onClick: () => {
        input.value = chip;
        runSearch(chip);
        input.focus();
      }
    }))
  );

  const dialog = el('div', {
    className: 'w-full sm:max-w-xl bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl border border-slate-200 space-y-3.5 max-h-[88dvh] overflow-y-auto'
  }, [
    el('div', { className: 'flex items-center justify-between gap-2 border-b border-slate-200 pb-3' }, [
      el('h2', { className: 'text-lg font-extrabold text-slate-900', text: '🔍 통합 빠른 검색' }),
      el('button', {
        type: 'button',
        className: 'px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-extrabold min-h-[44px] min-w-[44px]',
        text: '닫기',
        onClick: () => closeFn && closeFn()
      })
    ]),
    input,
    chips,
    resultsBox
  ]);

  closeFn = openModal('searchModal', dialog);
  setTimeout(() => { try { input.focus(); } catch {} }, 60);
}
