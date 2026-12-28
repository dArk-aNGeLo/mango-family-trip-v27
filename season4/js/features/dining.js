/**
 * Dining & Menu picker tab (dynamically derives regions including '남부' for 반쎄오 꾸어이2,
 * displays 껌디디 and user-added 식당/카페 places, converts prices live via current rate).
 */

import { el, clear, safeUrl } from '../core/dom.js';
import { fmtVnd, fmtKrw } from '../core/format.js';
import { vndToKrwInt } from '../core/accounting.js';
import { getState, getAllPlaces, persistState, findPlaceAssignedDay } from '../state/store.js';
import { isVaultUnlocked } from '../state/vault-session.js';
import { openPlaceAdderModal } from './place-adder.js';
import { openDriverCard } from './driver-card.js';

export function renderDining(container) {
  if (!container) return;
  clear(container);

  const st = getState();
  const isAdmin = isVaultUnlocked();
  const allPlaces = Object.values(getAllPlaces());
  const diningPlaces = allPlaces.filter(p =>
    (Array.isArray(p.menus) && p.menus.length > 0) ||
    p.cat === '식당' ||
    p.cat === '카페' ||
    p.cat === '카페·디저트'
  );

  // Dynamically build regions so '남부' etc. are NEVER dropped
  const regionSet = new Set(['전체']);
  for (const p of diningPlaces) {
    if (p.region) regionSet.add(p.region);
  }
  const regions = [...regionSet];
  if (!regions.includes(st.diningRegion)) st.diningRegion = '전체';

  let grandQty = 0;
  let grandVnd = 0;
  for (const p of diningPlaces) {
    for (const m of p.menus || []) {
      const q = st.menuOrders[m.id] || 0;
      if (q > 0) {
        grandQty += q;
        grandVnd += q * (Number(m.vnd) || 0);
      }
    }
  }

  const header = el('div', { className: 'bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-3' }, [
    el('div', {}, [
      el('h2', { className: 'text-base sm:text-lg font-extrabold text-slate-900', text: '🍽️ 푸꾸옥 맛집·카페 & 메뉴 사전 선택' }),
      el('p', {
        className: 'text-xs text-slate-600 break-keep',
        text: isAdmin
          ? `현재 환율(100동 = ${st.rate}원) 반영 · 관리자 모드: 식당 추가/수정 후 [총무 예산 → 발행]으로 반영`
          : `현재 환율(100동 = ${st.rate}원) 실시간 반영 · 메뉴 수량 선택은 개인 기기에만 저장됩니다`
      })
    ]),
    el('div', { className: 'flex flex-wrap items-center gap-2' }, [
      isAdmin ? el('button', {
        id: 'diningAddPlaceBtn',
        type: 'button',
        className: 'px-3.5 py-2 rounded-xl bg-ocean-700 hover:bg-ocean-800 text-white text-xs font-extrabold min-h-[42px]',
        text: '➕ 식당·카페 추가',
        onClick: () => openPlaceAdderModal(null, st.activeDay || 1)
      }) : null,
      el('div', {
        className: 'px-3.5 py-2 rounded-xl bg-sunset-50 border border-sunset-200 text-xs font-extrabold text-sunset-800 tabular-nums',
        text: `선택 메뉴: ${grandQty}개 · ${fmtKrw(vndToKrwInt(grandVnd, st.rate))}`
      }),
      grandQty > 0 ? el('button', {
        id: 'diningResetOrdersBtn',
        type: 'button',
        className: 'px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-extrabold min-h-[40px]',
        text: '초기화',
        onClick: () => {
          st.menuOrders = {};
          persistState();
          renderDining(container);
        }
      }) : null
    ])
  ]);

  const filterBar = el('div', { className: 'flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5' },
    regions.map(r => el('button', {
      type: 'button',
      className: `px-3.5 py-2 rounded-full text-xs font-extrabold whitespace-nowrap min-h-[40px] transition ${st.diningRegion === r ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'}`,
      text: r,
      onClick: () => {
        st.diningRegion = r;
        renderDining(container);
      }
    }))
  );

  const visible = st.diningRegion === '전체'
    ? diningPlaces
    : diningPlaces.filter(p => p.region === st.diningRegion);

  const grid = el('div', { className: 'grid grid-cols-1 md:grid-cols-2 gap-4' },
    visible.map(p => {
      const assignedDay = findPlaceAssignedDay(p.id);
      const isAdded = Boolean(p.isCustom || p.isSharedAdded);
      return el('article', { className: 'bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-3' }, [
        el('div', { className: 'flex items-start justify-between gap-2' }, [
          el('div', { className: 'min-w-0 flex-1' }, [
            el('div', { className: 'flex flex-wrap items-center gap-1.5 mb-1' }, [
              el('span', { className: 'px-2 py-0.5 rounded-full bg-orange-50 text-orange-800 border border-orange-200 text-[11px] font-bold', text: p.region || '기타' }),
              isAdded ? el('span', {
                className: 'px-2 py-0.5 rounded-full bg-ocean-50 text-ocean-800 text-[11px] font-bold',
                text: p.isSharedAdded && !p.isCustom ? '공유 추가' : '관리자 초안'
              }) : null,
              assignedDay !== '0' ? el('span', { className: 'px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold', text: `${assignedDay}일차` }) : null
            ]),
            el('h3', { className: 'text-base font-extrabold text-slate-900 break-keep', text: p.name }),
            el('div', { className: 'text-xs text-slate-600 mt-0.5', text: `🕒 ${p.hours || '현지 확인'}${p.rating ? ` · ★${p.rating}` : ''}${p.reviews ? ` (${p.reviews.toLocaleString('ko-KR')})` : ''}` })
          ])
        ]),
        p.familyFit ? el('p', { className: 'text-sm text-slate-700 leading-relaxed break-keep', text: p.familyFit }) : null,
        Array.isArray(p.menus) && p.menus.length ? el('div', { className: 'space-y-2 border-t border-slate-100 pt-2.5' },
          p.menus.map(m => {
            const qty = st.menuOrders[m.id] || 0;
            const krw = vndToKrwInt(m.vnd, st.rate);
            return el('div', { className: 'flex items-center justify-between gap-2 bg-slate-50 rounded-xl p-2.5 border border-slate-200' }, [
              el('div', { className: 'min-w-0 flex-1' }, [
                el('div', { className: 'text-sm font-bold text-slate-900 break-keep', text: m.name }),
                el('div', { className: 'text-xs text-slate-600 tabular-nums', text: `${fmtVnd(m.vnd, '동')} (약 ${fmtKrw(krw)})` })
              ]),
              el('div', { className: 'flex items-center gap-1.5 shrink-0' }, [
                el('button', {
                  type: 'button',
                  'aria-label': `${m.name} 수량 감소`,
                  className: 'w-11 h-11 rounded-xl text-base bg-white border border-slate-300 font-extrabold text-slate-800 flex items-center justify-center',
                  text: '−',
                  onClick: () => {
                    st.menuOrders[m.id] = Math.max(0, (st.menuOrders[m.id] || 0) - 1);
                    if (st.menuOrders[m.id] === 0) delete st.menuOrders[m.id];
                    persistState();
                    renderDining(container);
                  }
                }),
                el('span', { className: 'w-6 text-center text-sm font-extrabold tabular-nums', text: String(qty) }),
                el('button', {
                  type: 'button',
                  'aria-label': `${m.name} 수량 증가`,
                  className: 'w-11 h-11 rounded-xl text-base bg-ocean-700 text-white font-extrabold flex items-center justify-center',
                  text: '+',
                  onClick: () => {
                    st.menuOrders[m.id] = Math.min(99, (st.menuOrders[m.id] || 0) + 1);
                    persistState();
                    renderDining(container);
                  }
                })
              ])
            ]);
          })
        ) : null,
        el('div', { className: 'flex flex-wrap gap-2 pt-1' }, [
          el('a', {
            href: safeUrl(p.mapUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name + ' Phu Quoc')}`),
            target: '_blank',
            rel: 'noopener noreferrer',
            className: 'px-3 py-2 rounded-xl bg-ocean-50 hover:bg-ocean-100 text-ocean-800 border border-ocean-200 text-xs font-extrabold min-h-[40px] inline-flex items-center',
            text: '📍 구글맵 열기'
          }),
          el('button', {
            type: 'button',
            className: 'px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-extrabold min-h-[40px]',
            text: '🚖 기사님 주소',
            onClick: () => openDriverCard({ koName: p.name, vietName: p.vietName || p.name, vietAddress: p.vietAddress || p.name + ', Phu Quoc' })
          }),
          (isAdmin && isAdded) ? el('button', {
            type: 'button',
            className: 'px-3 py-2 rounded-xl bg-slate-100 text-slate-800 text-xs font-extrabold min-h-[40px]',
            text: '✏️ 수정',
            onClick: () => openPlaceAdderModal(p)
          }) : null
        ])
      ]);
    })
  );

  container.append(header, filterBar, grid);
}
