/**
 * Vehicles & Bookings tab (formerly 예산·차량, refactored to 🚐 차량·예약).
 * ZERO budget dashboard, ZERO savings text, 3 confirmed vehicles count fixed.
 */

import { el, clear } from '../core/dom.js';
import { getFamilyData } from '../state/store.js';
import { getPriceVisibility, getRevealedPrice } from '../state/vault-session.js';
import { copyText } from './ui-helpers.js';
import { openDriverCard } from './driver-card.js';

export function renderBookings(container, navigateTab) {
  const family = getFamilyData();
  if (!container || !family) return;
  clear(container);

  const vis = getPriceVisibility();
  const accoms = family.accomData || [];
  const vehicles = family.vehicleData || [];

  const hero = el('div', { className: 'relative rounded-2xl overflow-hidden shadow-sm bg-slate-900' }, [
    el('img', {
      src: './assets/resort_khem.jpg',
      alt: '푸꾸옥 켐비치 풀빌라',
      className: 'w-full h-44 sm:h-52 object-cover opacity-90 block'
    }),
    el('div', { className: 'absolute inset-0 bg-gradient-to-r from-slate-950/85 via-slate-900/45 to-transparent flex flex-col justify-end p-5 text-white' }, [
      el('span', { className: 'text-xs font-bold text-amber-300', text: '확정 예약 통합 관리' }),
      el('h2', { className: 'text-xl sm:text-2xl font-extrabold', text: '숙소 3곳 · 차량 3건 확정 예약' }),
      el('p', { className: 'text-xs text-slate-200 mt-0.5', text: '결제 금액 상세는 🔒 총무 예산 탭에서 암호 입력 후 확인하실 수 있습니다.' })
    ])
  ]);

  const accomSection = el('div', { className: 'space-y-3' }, [
    el('div', { className: 'flex items-center justify-between gap-2 px-1' }, [
      el('h3', { className: 'text-base font-extrabold text-slate-900', text: '🏨 확정 숙소 요약 (총 5박)' }),
      el('button', {
        type: 'button',
        className: 'px-3 py-1.5 rounded-xl bg-ocean-50 hover:bg-ocean-100 text-ocean-800 text-xs font-extrabold border border-ocean-200 min-h-[38px]',
        text: '숙소 상세·지도 보기 →',
        onClick: () => navigateTab('accom')
      })
    ]),
    el('div', { className: 'grid grid-cols-1 gap-3' },
      accoms.map(a => {
        const revealed = vis.accom ? getRevealedPrice('accom', a.priceKey) : null;
        return el('div', { className: 'bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-2.5' }, [
          el('div', { className: 'flex flex-wrap items-start justify-between gap-2' }, [
            el('div', {}, [
              el('span', { className: 'text-xs font-bold text-ocean-800', text: a.badge }),
              el('h4', { className: 'text-base font-extrabold text-slate-900', text: a.name }),
              el('p', { className: 'text-xs text-slate-600', text: a.sub })
            ]),
            el('span', {
              className: 'px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-extrabold tabular-nums',
              text: revealed || a.priceStatus || '결제 완료'
            })
          ]),
          el('div', { className: 'text-xs text-slate-700 space-y-1' }, [
            el('div', { text: `🛏️ ${a.room}` }),
            el('div', { text: `🕒 ${a.time}` }),
            el('div', { text: `📌 예약처: ${a.platform} · 코드: ${a.code}` })
          ]),
          el('div', { className: 'flex flex-wrap gap-2 pt-1' }, [
            el('button', {
              type: 'button',
              className: 'px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-extrabold min-h-[40px]',
              text: '예약번호 복사',
              onClick: () => copyText(a.code, `${a.name} 예약번호`)
            }),
            el('button', {
              type: 'button',
              className: 'px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold min-h-[40px]',
              text: '🚖 기사님 주소',
              onClick: () => openDriverCard({ koName: a.name, vietName: a.vietName, vietAddress: a.vietAddress })
            })
          ])
        ]);
      })
    )
  ]);

  const vehicleSection = el('div', { className: 'space-y-3' }, [
    el('h3', { className: 'text-base font-extrabold text-slate-900 px-1', text: '🚐 확정 차량 & 투어 (총 3건)' }),
    el('div', { className: 'grid grid-cols-1 md:grid-cols-2 gap-4' },
      vehicles.map(v => {
        const revealed = vis.vehicle ? getRevealedPrice('vehicle', v.priceKey) : null;
        return el('div', { className: 'bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-2.5' }, [
          el('div', { className: 'flex flex-wrap items-start justify-between gap-2' }, [
            el('div', {}, [
              el('span', { className: 'inline-block px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 text-[11px] font-bold mb-1', text: v.badge }),
              el('h4', { className: 'text-base font-extrabold text-slate-900', text: v.name })
            ]),
            el('span', {
              className: 'px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-extrabold tabular-nums',
              text: revealed || v.priceStatus || '결제 완료'
            })
          ]),
          el('div', { className: 'text-xs text-slate-700 space-y-1' }, [
            el('div', { text: `📌 ${v.platform}` }),
            el('div', { text: `🚗 ${v.detail}` }),
            el('div', { text: `📞 ${v.contact}` }),
            v.note ? el('div', { className: 'text-slate-600 break-keep', text: `※ ${v.note}` }) : null
          ]),
          el('div', { className: 'flex items-center justify-between gap-2 pt-1 border-t border-slate-100' }, [
            el('span', { className: 'text-xs font-bold text-slate-800 truncate', text: v.code }),
            v.codePending
              ? el('span', { className: 'px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 text-[11px] font-bold shrink-0', text: '바우처 대기' })
              : el('button', {
                  type: 'button',
                  className: 'px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-extrabold shrink-0 min-h-[38px]',
                  text: '코드 복사',
                  onClick: () => copyText(v.code, '차량 예약번호')
                })
          ])
        ]);
      })
    )
  ]);

  container.append(hero, accomSection, vehicleSection);
}
