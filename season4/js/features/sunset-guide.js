/**
 * Sunset Town 3-map switcher guide (main 10 / hillside 7 / wide 6 pins preserved verbatim).
 * FIXES v26 critical bug: uses .ht-map-scroll (overflow: auto) instead of undefined .ht-map-viewport!
 */

import { el, clear } from '../core/dom.js';
import { getFamilyData } from '../state/store.js';

const stState = { mode: 'main', cat: 'all', selectedId: null, showLabels: true, hidePins: false, zoomed: false };

export function setSunsetMapMode(mode) {
  stState.mode = ['main', 'hillside', 'wide'].includes(mode) ? mode : 'main';
  stState.cat = 'all';
  stState.hidePins = false;
  stState.selectedId = null;
}

export function renderSunsetGuide(container) {
  const family = getFamilyData();
  if (!container || !family) return;
  clear(container);

  const maps = family.stMaps || {};
  const cats = family.stCats || {};
  const cfg = maps[stState.mode] || maps.main;
  if (!cfg) return;

  const allPins = cfg.pins || [];
  if (!stState.selectedId && allPins.length) stState.selectedId = allPins[0].id;
  const visible = stState.cat === 'all' ? allPins : allPins.filter(p => p.cat === stState.cat);
  if (visible.length && !visible.some(p => p.id === stState.selectedId)) {
    stState.selectedId = visible[0].id;
  }
  const cur = visible.find(p => p.id === stState.selectedId) || null;

  const modeDefs = [
    { key: 'main', label: '① 메인 지도 (10핀)' },
    { key: 'hillside', label: '② 루나솔 주변 (7핀)' },
    { key: 'wide', label: '③ 광역 이동 (6핀)' }
  ];

  const modeBar = el('div', { className: 'flex flex-wrap gap-1.5' },
    modeDefs.map(m => el('button', {
      type: 'button',
      dataset: { stmode: m.key },
      className: `px-3.5 py-2 rounded-xl text-xs font-extrabold min-h-[42px] transition ${stState.mode === m.key ? 'bg-sunset-700 text-white shadow-sm' : 'bg-orange-50 text-orange-900 border border-orange-200 hover:bg-orange-100'}`,
      text: m.label,
      onClick: () => {
        setSunsetMapMode(m.key);
        renderSunsetGuide(container);
      }
    }))
  );

  const filterBar = el('div', { className: 'flex flex-wrap gap-1.5' }, [
    el('button', {
      type: 'button',
      className: `px-3 py-2 rounded-full text-xs font-extrabold min-h-[38px] ${stState.cat === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'}`,
      text: `전체 (${allPins.length})`,
      onClick: () => { stState.cat = 'all'; stState.hidePins = false; renderSunsetGuide(container); }
    }),
    ...Object.entries(cats).map(([k, meta]) => {
      const cnt = allPins.filter(p => p.cat === k).length;
      return el('button', {
        type: 'button',
        disabled: cnt === 0,
        className: `px-3 py-2 rounded-full text-xs font-extrabold min-h-[38px] disabled:opacity-40 ${stState.cat === k ? 'ring-2 ring-offset-1 ring-slate-900 ' : ''}${meta.badge || 'bg-slate-100 text-slate-800 border border-slate-200'}`,
        text: `${meta.label} (${cnt})`,
        onClick: () => { stState.cat = k; stState.hidePins = false; renderSunsetGuide(container); }
      });
    })
  ]);

  const controls = el('div', { className: 'flex flex-wrap gap-1.5' }, [
    el('button', {
      type: 'button',
      className: 'px-3 py-2 rounded-xl bg-slate-100 text-slate-800 text-xs font-extrabold min-h-[40px]',
      text: stState.hidePins ? '📍 핀 다시 보이기' : '👁️ 원본만 보기',
      onClick: () => { stState.hidePins = !stState.hidePins; renderSunsetGuide(container); }
    }),
    el('button', {
      type: 'button',
      className: 'px-3 py-2 rounded-xl bg-slate-100 text-slate-800 text-xs font-extrabold min-h-[40px]',
      text: stState.showLabels ? '🏷️ 라벨 숨기기' : '🏷️ 라벨 보이기',
      onClick: () => { stState.showLabels = !stState.showLabels; renderSunsetGuide(container); }
    }),
    el('button', {
      id: 'stZoomBtn',
      type: 'button',
      className: 'px-3 py-2 rounded-xl bg-ocean-700 text-white text-xs font-extrabold min-h-[40px]',
      text: stState.zoomed ? '🔎 원래 크기 (1x)' : '🔍 원본 확대 (1.6x)',
      onClick: () => { stState.zoomed = !stState.zoomed; renderSunsetGuide(container); }
    })
  ]);

  const stage = el('div', {
    className: `ht-map-stage ${stState.zoomed ? 'zoomed' : ''} ${!stState.showLabels ? 'ht-labels-hidden' : ''} ${stState.hidePins ? 'ht-pins-hidden' : ''}`
  }, [
    el('img', {
      id: 'stMapImg',
      src: cfg.img,
      alt: cfg.title || '선셋타운 공식 지도',
      className: 'w-full h-auto block'
    }),
    ...visible.map(pin => {
      const catMeta = cats[pin.cat] || { dot: 'bg-sunset-700' };
      return el('button', {
        type: 'button',
        className: `ht-pin-btn ${pin.id === stState.selectedId ? 'selected' : ''}`,
        dataset: { stpin: pin.id },
        style: { left: `${pin.x}%`, top: `${pin.y}%` },
        'aria-label': pin.name,
        onClick: () => { stState.selectedId = pin.id; renderSunsetGuide(container); }
      }, [
        el('span', { className: `ht-pin-dot ${catMeta.dot || 'bg-sunset-700'}`, text: String(pin.num) }),
        el('span', { className: 'ht-pin-label', text: pin.short || pin.name })
      ]);
    })
  ]);

  // Fixed container class: .ht-map-scroll prevents mobile horizontal overflow on 1.6x zoom!
  const viewport = el('div', {
    id: 'stMapViewport',
    className: 'ht-map-scroll max-w-full overscroll-x-contain border border-slate-200'
  }, [stage]);

  const detailCard = cur
    ? el('div', { className: 'bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2 text-xs' }, [
        el('div', { className: 'flex items-center justify-between gap-2' }, [
          el('span', { className: `px-2.5 py-0.5 rounded-full font-bold border ${(cats[cur.cat]?.badge) || 'bg-slate-100 text-slate-800'}`, text: cats[cur.cat]?.label || cur.cat }),
          el('span', { className: 'text-slate-500 font-extrabold', text: `핀 #${cur.num}` })
        ]),
        el('h3', { className: 'text-base font-extrabold text-slate-900', text: cur.name }),
        cur.locationNote ? el('div', { className: 'bg-slate-50 rounded-xl p-2.5 text-slate-800 font-semibold', text: `📍 ${cur.locationNote}` }) : null,
        cur.hours ? el('div', { className: 'text-slate-700', text: `🕒 운영: ${cur.hours}` }) : null,
        cur.menu ? el('div', { className: 'text-slate-700', text: `✨ 핵심: ${cur.menu}` }) : null,
        cur.tip ? el('div', { className: 'pt-2 border-t border-slate-100 text-sunset-800 font-semibold break-keep', text: `💡 가족 팁: ${cur.tip}` }) : null
      ])
    : el('div', { className: 'bg-white rounded-2xl p-6 border border-slate-200 text-center text-xs font-bold text-slate-600', text: '선택한 분류에 해당하는 지점이 없습니다.' });

  const spotList = el('div', { className: 'grid grid-cols-1 sm:grid-cols-2 gap-2' },
    visible.map(pin => {
      const catMeta = cats[pin.cat] || { dot: 'bg-sunset-700' };
      return el('button', {
        type: 'button',
        className: `w-full text-left px-3 py-2.5 rounded-xl border flex items-center gap-2.5 min-h-[48px] ${pin.id === stState.selectedId ? 'bg-orange-50 border-orange-300' : 'bg-white border-slate-200'}`,
        onClick: () => { stState.selectedId = pin.id; stState.hidePins = false; renderSunsetGuide(container); }
      }, [
        el('span', { className: `w-6 h-6 rounded-full ${catMeta.dot || 'bg-sunset-700'} text-white text-xs font-extrabold flex items-center justify-center shrink-0`, text: String(pin.num) }),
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
          el('h2', { className: 'text-lg font-extrabold text-slate-900', text: '🌇 선셋타운 공식 지도 (3종 스위처)' }),
          el('p', { className: 'text-xs text-slate-600', text: cfg.subtitle || cfg.title || '공식 지도 원본 비율·핀 좌표 보존' })
        ]),
        el('span', { id: 'stPinCount', className: 'text-xs font-extrabold text-sunset-800 bg-sunset-50 border border-sunset-200 px-2.5 py-1 rounded-full', text: `${visible.length}개 지점 표시 중` })
      ]),
      modeBar,
      controls,
      filterBar,
      viewport
    ]),
    detailCard,
    spotList
  );
}
