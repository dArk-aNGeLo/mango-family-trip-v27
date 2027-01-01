/**
 * Accommodations Guide tab (SSOT, RAM selective price reveal, Vietnamese driver cards, Luna Sol map preview).
 */

import { el, clear } from '../core/dom.js';
import { getFamilyData, getState } from '../state/store.js';
import { getPriceVisibility, getRevealedPrice } from '../state/vault-session.js';
import { copyText } from './ui-helpers.js';
import { openDriverCard } from './driver-card.js';
import { buildHouseGuideSection } from './house-guide.js';

export function renderAccomGuide(container, navigateToSunsetMode) {
  const family = getFamilyData();
  if (!container || !family) return;
  clear(container);

  const st = getState();
  const vis = getPriceVisibility();
  const details = family.accomGuideDetails || [];
  const totalBadge = vis.accom ? (getRevealedPrice('accom', 'total') || '결제 완료') : '결제 완료';

  const filterPills = [
    { id: 'all', label: '전체 숙소 (3)' },
    { id: 'ara', label: '① 소나시 아라 (1박)' },
    { id: 'lunasol', label: '② 루나 솔 선셋 (2박)' },
    { id: 'newworld', label: '③ 뉴월드 풀빌라 (2박)' }
  ];

  const headerCard = el('div', { className: 'bg-white rounded-2xl shadow-sm border border-slate-200 p-4 sm:p-5 space-y-4' }, [
    el('div', { className: 'flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3' }, [
      el('div', {}, [
        el('span', { className: 'inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-ocean-50 text-ocean-800 border border-ocean-200 mb-1', text: '2027.02.14(일) ~ 02.19(금) · 총 5박 3개 숙소 확정' }),
        el('h2', { className: 'text-lg sm:text-xl font-extrabold text-slate-900', text: '🏨 망고패밀리 5박 숙소 통합 가이드' }),
        el('p', { className: 'text-xs sm:text-sm text-slate-600 mt-0.5 break-keep', text: '예약번호·체크인 시간·방 배정·기사님 베트남어 주소·주변 지도를 한곳에 모았습니다.' })
      ]),
      el('div', { className: 'px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-right shrink-0' }, [
        el('div', { className: 'text-[11px] font-bold text-amber-800', text: '5박 숙소 (10인)' }),
        el('div', { className: 'text-base font-extrabold text-amber-900 tabular-nums', text: totalBadge })
      ])
    ]),
    el('div', { className: 'grid grid-cols-1 sm:grid-cols-3 gap-2.5' },
      details.map((g, idx) => {
        const key = g.id || ['ara', 'lunasol', 'newworld'][idx];
        const revealed = vis.accom ? getRevealedPrice('accom', key) : null;
        return el('button', {
          type: 'button',
          className: 'text-left p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-ocean-50 hover:border-ocean-300 transition min-h-[60px]',
          onClick: () => {
            st.accomFilter = key;
            renderAccomGuide(container, navigateToSunsetMode);
          }
        }, [
          el('div', { className: 'flex items-center justify-between gap-2 text-[11px] font-bold text-ocean-800' }, [
            el('span', { text: g.nightsLabel || g.badge || '' }),
            el('span', { className: 'tabular-nums', text: revealed || g.priceStatus || '예약 확정' })
          ]),
          el('div', { className: 'text-sm font-extrabold text-slate-900 mt-0.5', text: g.shortTitle || g.name }),
          el('div', { className: 'text-[11px] text-slate-600 mt-0.5 truncate', text: g.summary || g.sub || '' })
        ]);
      })
    ),
    el('div', { className: 'flex flex-wrap gap-1.5 pt-1' },
      filterPills.map(p => el('button', {
        type: 'button',
        className: `px-3 py-2 rounded-full text-xs font-extrabold min-h-[40px] transition ${st.accomFilter === p.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`,
        text: p.label,
        onClick: () => {
          st.accomFilter = p.id;
          renderAccomGuide(container, navigateToSunsetMode);
        }
      }))
    )
  ]);

  const visible = st.accomFilter === 'all'
    ? details
    : details.filter((g, i) => (g.id || ['ara', 'lunasol', 'newworld'][i]) === st.accomFilter);

  const cardsWrap = el('div', { className: 'space-y-4' },
    visible.map((g, idx) => {
      const key = g.id || g.priceKey || ['ara', 'lunasol', 'newworld'][idx];
      const revealed = vis.accom ? getRevealedPrice('accom', key) : null;
      const isLunasol = key === 'lunasol';

      return el('article', { className: 'bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden' }, [
        el('div', { className: 'p-4 sm:p-5 space-y-3' }, [
          el('div', { className: 'flex flex-wrap items-start justify-between gap-2' }, [
            el('div', { className: 'min-w-0 flex-1' }, [
              el('span', { className: 'inline-block px-2.5 py-0.5 rounded-full bg-ocean-50 text-ocean-800 border border-ocean-200 text-xs font-bold mb-1', text: g.badge || g.nightsLabel || '' }),
              el('h3', { className: 'text-lg font-extrabold text-slate-900', text: g.name }),
              el('p', { className: 'text-xs text-slate-600 mt-0.5', text: g.sub || '' })
            ]),
            el('span', {
              className: 'px-3 py-1 rounded-xl bg-amber-50 border border-amber-200 text-xs font-extrabold text-amber-900 tabular-nums shrink-0',
              text: revealed || g.priceStatus || '예약 확정'
            })
          ]),
          el('div', { className: 'grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs' }, [
            el('div', { className: 'bg-slate-50 rounded-xl p-3 border border-slate-200 space-y-1' }, [
              el('div', { className: 'font-bold text-slate-600', text: '예약처 / 번호' }),
              el('div', { className: 'flex items-center justify-between gap-2' }, [
                el('span', { className: 'font-extrabold text-slate-900 break-all', text: `${g.platform || ''} · ${g.code || ''}` }),
                g.code ? el('button', {
                  type: 'button',
                  className: 'px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-extrabold shrink-0 min-h-[36px]',
                  text: '복사',
                  onClick: () => copyText(g.code, `${g.name} 예약번호`)
                }) : null
              ])
            ]),
            el('div', { className: 'bg-slate-50 rounded-xl p-3 border border-slate-200 space-y-1' }, [
              el('div', { className: 'font-bold text-slate-600', text: '객실 · 체크인/아웃' }),
              el('div', { className: 'font-bold text-slate-900 break-keep', text: g.room || '' }),
              el('div', { className: 'text-slate-700', text: g.checkin || g.time || '' })
            ])
          ]),
          g.cancel ? el('div', { className: 'text-xs text-slate-700 bg-slate-50 rounded-xl px-3 py-2 border border-slate-200', text: `📌 취소규정: ${g.cancel}` }) : null,
          Array.isArray(g.highlights || g.perks) ? el('ul', { className: 'space-y-1 text-xs text-slate-800 list-disc pl-5' },
            (g.highlights || g.perks).map(h => el('li', { className: 'break-keep', text: typeof h === 'string' ? h : (h.text || h.title || '') }))
          ) : null,
          Array.isArray(g.tips) && g.tips.length ? el('div', { className: 'bg-emerald-50 border border-emerald-200 rounded-xl p-3 space-y-1 text-xs text-emerald-900' }, [
            el('div', { className: 'font-extrabold', text: '💡 이용 꿀팁' }),
            ...g.tips.map(t => el('div', { className: 'break-keep', text: `• ${typeof t === 'string' ? t : (t.text || '')}` }))
          ]) : null,
          el('div', { className: 'flex flex-wrap gap-2 pt-1' }, [
            el('button', {
              type: 'button',
              className: 'px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-extrabold min-h-[44px]',
              text: '🚖 기사님께 주소 보여주기',
              onClick: () => openDriverCard({
                koName: g.name,
                vietName: g.vietName,
                vietAddress: g.vietAddress,
                note: g.checkin || g.time || ''
              })
            }),
            isLunasol ? el('button', {
              type: 'button',
              className: 'px-4 py-2.5 rounded-xl bg-sunset-700 hover:bg-sunset-800 text-white text-xs sm:text-sm font-extrabold min-h-[44px]',
              text: '🗺️ 루나솔 주변 지도 크게 보기',
              onClick: () => navigateToSunsetMode && navigateToSunsetMode('hillside')
            }) : null
          ]),
          g.houseGuide ? buildHouseGuideSection(g.houseGuide, { isSenior: false }) : null,
          isLunasol ? el('div', { className: 'rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 mt-2' }, [
            el('img', {
              src: './assets/hillside_lunasol_map.jpg',
              alt: '루나 솔 선셋 주변 공식 안내 지도',
              className: 'w-full h-auto block'
            })
          ]) : null
        ])
      ]);
    })
  );

  // 10-person room allocation card (team roster read dynamically from decrypted family.flights)
  const flightsRoster = Array.isArray(family.flights) ? family.flights : [];
  const roomCard = el('div', { className: 'bg-white rounded-2xl shadow-sm border border-slate-200 p-4 sm:p-5 space-y-3' }, [
    el('div', { className: 'flex flex-wrap items-center justify-between gap-2' }, [
      el('h3', { className: 'text-base font-extrabold text-slate-900', text: '👨‍👩‍👧‍👦 10인 3세대 숙소별 방 배정' }),
      el('span', { className: 'text-xs font-semibold text-slate-600', text: '부산팀 6인 + 서울팀 4인' })
    ]),
    flightsRoster.length ? el('div', { className: 'grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs' },
      flightsRoster.map(f => el('div', { className: 'rounded-xl bg-ocean-50/70 border border-ocean-200 px-3 py-2 space-y-0.5' }, [
        el('div', { className: 'font-extrabold text-ocean-900', text: f.badge || '' }),
        el('div', { className: 'font-semibold text-slate-800 break-keep', text: f.members || '' })
      ]))
    ) : null,
    el('div', { className: 'grid grid-cols-1 md:grid-cols-3 gap-3 text-xs' },
      (family.roomAlloc || []).map(r => el('div', { className: 'rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5' }, [
        el('div', { className: 'flex items-center justify-between gap-2' }, [
          el('span', { className: 'font-extrabold text-slate-900', text: r.title }),
          el('span', { className: 'px-2 py-0.5 rounded bg-ocean-50 text-ocean-800 text-[10px] font-bold', text: r.badge })
        ]),
        el('ul', { className: 'space-y-1 text-slate-700' },
          (r.items || []).map(line => el('li', { className: 'break-keep', text: line }))
        )
      ]))
    )
  ]);

  container.append(headerCard, cardsWrap, roomCard);
}
