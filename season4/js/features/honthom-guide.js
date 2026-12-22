/**
 * Hon Thom Island official map guide (11 pins, original coordinates preserved verbatim).
 * CSSOM pin positioning (CSP style-src 'self' compliant), explicit empty-category state.
 */

import { el, clear } from '../core/dom.js';
import { getFamilyData } from '../state/store.js';

const htState = { cat: 'all', selectedId: null, showLabels: true, hidePins: false, zoomed: false };

export function renderHonThom(container) {
  const family = getFamilyData();
  if (!container || !family) return;
  clear(container);

  const pins = family.htPins || [];
  const cats = family.htCats || {};
  if (!htState.selectedId && pins.length) htState.selectedId = pins[0].id;

  const visible = htState.cat === 'all' ? pins : pins.filter(p => p.cat === htState.cat);
  if (visible.length && !visible.some(p => p.id === htState.selectedId)) {
    htState.selectedId = visible[0].id;
  }
  const cur = visible.find(p => p.id === htState.selectedId) || null;

  const filterBar = el('div', { className: 'flex flex-wrap gap-1.5' }, [
    el('button', {
      type: 'button',
      className: `px-3 py-2 rounded-full text-xs font-extrabold min-h-[40px] ${htState.cat === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'}`,
      text: `전체 (${pins.length})`,
      onClick: () => { htState.cat = 'all'; htState.hidePins = false; renderHonThom(container); }
    }),
    ...Object.entries(cats).map(([k, meta]) => {
      const cnt = pins.filter(p => p.cat === k).length;
      return el('button', {
        type: 'button',
        disabled: cnt === 0,
        className: `px-3 py-2 rounded-full text-xs font-extrabold min-h-[40px] disabled:opacity-40 ${htState.cat === k ? 'ring-2 ring-offset-1 ring-slate-900 ' : ''}${meta.badge || 'bg-slate-100 text-slate-800 border border-slate-200'}`,
        text: `${meta.label} (${cnt})`,
        onClick: () => { htState.cat = k; htState.hidePins = false; renderHonThom(container); }
      });
    })
  ]);

  const controls = el('div', { className: 'flex flex-wrap gap-1.5' }, [
    el('button', {
      type: 'button',
      className: 'px-3 py-2 rounded-xl bg-slate-100 text-slate-800 text-xs font-extrabold min-h-[40px]',
      text: htState.hidePins ? '📍 핀 보이기' : '👁️ 원본만 보기',
      onClick: () => { htState.hidePins = !htState.hidePins; renderHonThom(container); }
    }),
    el('button', {
      type: 'button',
      className: 'px-3 py-2 rounded-xl bg-slate-100 text-slate-800 text-xs font-extrabold min-h-[40px]',
      text: htState.showLabels ? '🏷️ 라벨 숨기기' : '🏷️ 라벨 보이기',
      onClick: () => { htState.showLabels = !htState.showLabels; renderHonThom(container); }
    }),
    el('button', {
      type: 'button',
      className: 'px-3 py-2 rounded-xl bg-ocean-700 text-white text-xs font-extrabold min-h-[40px]',
      text: htState.zoomed ? '🔎 원래 크기 (1x)' : '🔍 원본 확대 (1.6x)',
      onClick: () => { htState.zoomed = !htState.zoomed; renderHonThom(container); }
    })
  ]);

  const stage = el('div', {
    className: `ht-map-stage ${htState.zoomed ? 'zoomed' : ''} ${!htState.showLabels ? 'ht-labels-hidden' : ''} ${htState.hidePins ? 'ht-pins-hidden' : ''}`
  }, [
    el('img', {
      src: './assets/hon_thom_map.jpg',
      alt: '썬월드 혼똔섬 공식 안내 지도',
      className: 'w-full h-auto block'
    }),
    ...visible.map(pin => {
      const catMeta = cats[pin.cat] || { dot: 'bg-ocean-700' };
      return el('button', {
        type: 'button',
        className: `ht-pin-btn ${pin.id === htState.selectedId ? 'selected' : ''}`,
        dataset: { htpin: pin.id },
        style: { left: `${pin.x}%`, top: `${pin.y}%` },
        'aria-label': pin.name,
        onClick: () => { htState.selectedId = pin.id; renderHonThom(container); }
      }, [
        el('span', { className: `ht-pin-dot ${catMeta.dot || 'bg-ocean-700'}`, text: String(pin.num) }),
        el('span', { className: 'ht-pin-label', text: pin.short || pin.name })
      ]);
    })
  ]);

  const mapBox = el('div', { className: 'ht-map-scroll max-w-full overscroll-x-contain border border-slate-200' }, [stage]);

  const detailCard = cur
    ? el('div', { className: 'bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2 text-xs' }, [
        el('div', { className: 'flex items-center justify-between gap-2' }, [
          el('span', { className: `px-2.5 py-0.5 rounded-full font-bold border ${(cats[cur.cat]?.badge) || 'bg-slate-100 text-slate-800'}`, text: cats[cur.cat]?.label || cur.cat }),
          el('span', { className: 'text-slate-500 font-extrabold', text: `핀 #${cur.num}` })
        ]),
        el('h3', { className: 'text-base font-extrabold text-slate-900', text: cur.name }),
        cur.locationNote ? el('div', { className: 'bg-slate-50 rounded-xl p-2.5 text-slate-800 font-semibold', text: `📍 ${cur.locationNote}` }) : null,
        cur.hours ? el('div', { className: 'text-slate-700', text: `🕒 운영: ${cur.hours}` }) : null,
        cur.menu || cur.desc ? el('div', { className: 'text-slate-700', text: `✨ 핵심: ${cur.menu || cur.desc}` }) : null,
        cur.tip ? el('div', { className: 'pt-2 border-t border-slate-100 text-sunset-800 font-semibold break-keep', text: `💡 가족 팁: ${cur.tip}` }) : null
      ])
    : el('div', { className: 'bg-white rounded-2xl p-6 border border-slate-200 text-center text-xs font-bold text-slate-600', text: '선택한 분류에 해당하는 지점이 없습니다.' });

  const spotList = el('div', { className: 'grid grid-cols-1 sm:grid-cols-2 gap-2' },
    visible.map(pin => {
      const catMeta = cats[pin.cat] || { dot: 'bg-ocean-700' };
      return el('button', {
        type: 'button',
        className: `w-full text-left px-3 py-2.5 rounded-xl border flex items-center gap-2.5 min-h-[48px] ${pin.id === htState.selectedId ? 'bg-ocean-50 border-ocean-300' : 'bg-white border-slate-200'}`,
        onClick: () => { htState.selectedId = pin.id; htState.hidePins = false; renderHonThom(container); }
      }, [
        el('span', { className: `w-6 h-6 rounded-full ${catMeta.dot || 'bg-ocean-700'} text-white text-xs font-extrabold flex items-center justify-center shrink-0`, text: String(pin.num) }),
        el('div', { className: 'min-w-0 flex-1' }, [
          el('div', { className: 'text-xs font-extrabold text-slate-900 truncate', text: pin.name }),
          el('div', { className: 'text-[11px] text-slate-600 truncate', text: pin.hours || '' })
        ])
      ]);
    })
  );

  container.append(
    el('div', { className: 'bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-3' }, [
      el('div', { className: 'flex flex-wrap items-center justify-between gap-2' }, [
        el('div', {}, [
          el('h2', { className: 'text-lg font-extrabold text-slate-900', text: '🏝️ 혼똔섬 공식 지도 가이드' }),
          el('p', { className: 'text-xs text-slate-600', text: '아쿠아토피아 중앙 그늘 썬베드 베이스캠프 + 간편식 3곳 + 안바 커피 대안 (11개 핀)' })
        ]),
        el('span', { className: 'text-xs font-extrabold text-ocean-800 bg-ocean-50 border border-ocean-200 px-2.5 py-1 rounded-full', text: `${visible.length}개 지점` })
      ]),
      controls,
      filterBar,
      mapBox
    ]),
    detailCard,
    spotList
  );
}
