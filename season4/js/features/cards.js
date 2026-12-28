/**
 * Card News home tab (Summary + Day 1~6 + Tips) with:
 * - Auto-open today's schedule via getTripDayIndex() (UTC+7)
 * - Next upcoming event highlight banner
 * - Preview Day 1~6 dropdown simulator (for pre/post-trip testing)
 * - Safe touch swipe (|dx| > 50 && |dx| > |dy|*1.5, excluding 24px edges)
 * - Quick actions: .ics alarm, + add place, driver card
 * - ZERO plaintext budget amounts on Card 0!
 */

import { el, clear, safeUrl, scrollPageToTop } from '../core/dom.js';
import { getTripDayIndex, getNextUpcomingEvent } from '../core/trip-time.js';
import { getFamilyData, getState, getEffectiveCardDay, getPlace, getActivePlan } from '../state/store.js';
import { isVaultUnlocked } from '../state/vault-session.js';
import { openAlarmModal } from './alarms.js';
import { openPlaceAdderModal } from './place-adder.js';
import { openDriverCard } from './driver-card.js';

const KIND_STYLE = {
  flight: { icon: '✈️', bg: 'bg-sky-50 border-sky-200 text-sky-900' },
  van: { icon: '🚐', bg: 'bg-indigo-50 border-indigo-200 text-indigo-900' },
  stay: { icon: '🏨', bg: 'bg-emerald-50 border-emerald-200 text-emerald-900' },
  meal: { icon: '🍽️', bg: 'bg-orange-50 border-orange-200 text-orange-900' },
  shop: { icon: '🛍️', bg: 'bg-amber-50 border-amber-200 text-amber-900' },
  spa: { icon: '💆', bg: 'bg-rose-50 border-rose-200 text-rose-900' },
  cablecar: { icon: '🚡', bg: 'bg-cyan-50 border-cyan-200 text-cyan-900' },
  show: { icon: '🎆', bg: 'bg-purple-50 border-purple-200 text-purple-900' },
  activity: { icon: '🌴', bg: 'bg-teal-50 border-teal-200 text-teal-900' }
};

function openGmapsForDay(dayNum) {
  const stops = (getActivePlan()[String(dayNum)] || []).map(getPlace).filter(p => p && Number.isFinite(p.lat) && Number.isFinite(p.lng));
  if (!stops.length) return;
  const coords = stops.map(p => `${p.lat},${p.lng}`);
  const origin = encodeURIComponent(coords[0]);
  const dest = encodeURIComponent(coords[coords.length - 1]);
  const wp = coords.slice(1, -1).map(encodeURIComponent).join('|');
  const url = `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${dest}${wp ? '&waypoints=' + wp : ''}&travelmode=driving`;
  window.open(safeUrl(url), '_blank', 'noopener,noreferrer');
}

export function renderCards(container, navigateTab) {
  const family = getFamilyData();
  if (!container || !family) return;
  clear(container);

  const st = getState();
  const isAdmin = isVaultUnlocked();
  const labels = family.cardLabels || ['전체 요약', '1일차', '2일차', '3일차', '4일차', '5일차', '6일차', '꿀팁·체크'];
  const maxIdx = labels.length - 1;
  if (st.cardIndex < 0) st.cardIndex = 0;
  if (st.cardIndex > maxIdx) st.cardIndex = maxIdx;

  const goToCard = (nextIdx, shouldScroll = true) => {
    const clamped = Math.max(0, Math.min(maxIdx, Number(nextIdx) || 0));
    st.cardIndex = clamped;
    if (clamped >= 1 && clamped <= 6) st.activeDay = clamped;
    renderCards(container, navigateTab);
    if (shouldScroll) scrollPageToTop();
  };

  const actualTripDay = getTripDayIndex();
  const effDay = getEffectiveCardDay();

  // Today / Preview simulation banner
  const previewSel = el('select', {
    id: 'previewDaySelect',
    'aria-label': '오늘 일정 미리보기 일차 선택',
    className: 'px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-base sm:text-xs font-extrabold text-slate-900 min-h-[40px]',
    onChange: (e) => {
      const val = Number(e.target.value) || 0;
      st.previewDay = val;
      goToCard(val, true);
    }
  }, [
    el('option', { value: '0', text: '미리보기 끄기 (기본)', selected: st.previewDay === 0 }),
    ...[1, 2, 3, 4, 5, 6].map(d => el('option', {
      value: String(d),
      text: `Day ${d} 일정 미리보기`,
      selected: st.previewDay === d
    }))
  ]);

  let highlightBanner = null;
  if (effDay >= 1 && effDay <= 6) {
    const dayMeta = family.dayMaps?.[String(effDay)];
    const nextEv = getNextUpcomingEvent(family.alarmEvents || [], actualTripDay === effDay ? Date.now() : Date.parse('2027-02-13T00:00:00Z'), effDay);
    const labelPrefix = actualTripDay === effDay ? `📍 오늘(Day ${effDay})` : `🧪 미리보기(Day ${effDay})`;
    highlightBanner = el('div', {
      id: 'todayHighlightBanner',
      className: 'bg-gradient-to-r from-ocean-800 to-ocean-700 text-white rounded-2xl px-4 py-3 shadow-md flex flex-wrap items-center justify-between gap-2'
    }, [
      el('div', { className: 'space-y-0.5 min-w-0 flex-1' }, [
        el('div', { className: 'text-xs font-extrabold text-amber-300', text: `${labelPrefix} · ${dayMeta?.label || ''}` }),
        el('div', {
          className: 'text-sm sm:text-base font-extrabold break-keep',
          text: nextEv ? `다음 일정: [${nextEv.displayTime}] ${nextEv.title}` : (dayMeta?.theme || '오늘 일정 진행 중')
        })
      ]),
      el('button', {
        type: 'button',
        className: 'px-3 py-2 rounded-xl bg-white text-ocean-900 text-xs font-extrabold min-h-[40px] shrink-0',
        text: '이 일차 카드 보기',
        onClick: () => goToCard(effDay, true)
      })
    ]);
  }

  // Quick utility bar (ICS alarm, Place adder [admin only], Driver card, Preview dropdown)
  const quickBar = el('div', {
    className: 'bg-white rounded-2xl p-2.5 sm:p-3 border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-2'
  }, [
    el('div', { className: 'flex flex-wrap gap-1.5' }, [
      el('button', {
        id: 'cardAlarmBtn',
        type: 'button',
        className: 'px-3 py-2 rounded-xl bg-sunset-700 hover:bg-sunset-800 text-white text-xs font-extrabold min-h-[42px]',
        text: '⏰ 폰 알람(.ics)',
        onClick: openAlarmModal
      }),
      isAdmin ? el('button', {
        id: 'cardAddPlaceBtn',
        type: 'button',
        className: 'px-3 py-2 rounded-xl bg-ocean-700 hover:bg-ocean-800 text-white text-xs font-extrabold min-h-[42px]',
        text: '➕ 장소·식당 추가',
        onClick: () => openPlaceAdderModal(null, st.cardIndex >= 1 && st.cardIndex <= 6 ? st.cardIndex : st.activeDay)
      }) : null,
      el('button', {
        type: 'button',
        className: 'px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold min-h-[42px]',
        text: '🚖 기사님 주소',
        onClick: () => {
          const stays = family.accomData || [];
          const stay = st.cardIndex <= 1 ? stays[0] : (st.cardIndex <= 3 ? stays[1] : stays[2]) || stays[0];
          if (stay) openDriverCard({ koName: stay.name, vietName: stay.vietName, vietAddress: stay.vietAddress, note: stay.time });
        }
      })
    ]),
    previewSel
  ]);

  // Sticky chip bar under header
  const chipScroller = el('div', { className: 'flex gap-1.5 overflow-x-auto no-scrollbar pr-5 lg:pr-0' },
    labels.map((lbl, idx) => {
      const active = idx === st.cardIndex;
      return el('button', {
        type: 'button',
        dataset: { cardIdx: String(idx) },
        className: `px-3 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap min-h-[40px] shrink-0 transition-colors ${active ? 'bg-ocean-700 text-white shadow-sm' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`,
        text: lbl,
        onClick: () => goToCard(idx, true)
      });
    })
  );

  const chipScrollerWrap = el('div', { className: 'relative min-w-0 flex-1' }, [
    chipScroller,
    el('div', {
      'aria-hidden': 'true',
      className: 'lg:hidden pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-white/95 via-white/70 to-transparent'
    })
  ]);

  const chipRow = el('div', {
    id: 'cardNewsStickyBar',
    className: 'sticky sticky-under-header z-30 bg-white/95 backdrop-blur rounded-2xl p-2.5 border border-slate-200 shadow-md flex items-center justify-between gap-2'
  }, [
    chipScrollerWrap,
    el('span', {
      className: 'text-xs font-extrabold text-ocean-900 bg-ocean-50 border border-ocean-200 px-2.5 py-1 rounded-full shrink-0 tabular-nums',
      text: `${st.cardIndex + 1} / ${labels.length}`
    })
  ]);

  // Card body builder
  let cardBody = null;
  if (st.cardIndex === 0) {
    // Card 0: Trip Overview (ZERO budget figures!)
    cardBody = el('div', { className: 'space-y-0' }, [
      el('div', { className: 'overflow-hidden bg-slate-900' }, [
        el('img', {
          src: './assets/banner.jpg',
          alt: '망고패밀리가 떴다 시즌4 푸꾸옥 남부',
          className: 'w-full aspect-[16/9] object-cover block'
        })
      ]),
      el('div', { className: 'px-5 pt-4 pb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100' }, [
        el('div', { className: 'space-y-1 min-w-0' }, [
          el('span', { className: 'inline-block px-2.5 py-0.5 rounded-full bg-sunset-700 text-white text-xs font-extrabold', text: 'SEASON 4 · 푸꾸옥 남부' }),
          el('h2', { className: 'text-xl sm:text-2xl font-extrabold text-slate-900 leading-tight', text: '망고패밀리가 떴다 시즌4' })
        ]),
        el('p', { className: 'text-xs sm:text-sm font-bold text-ocean-800', text: family.tripMeta?.dates || '' })
      ]),
      el('div', { className: 'px-5 pb-5 pt-3 space-y-4' }, [
        el('div', { className: 'grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-center' }, [
          el('div', { className: 'rounded-2xl bg-ocean-50 border border-ocean-200 p-3' }, [
            el('div', { className: 'text-[11px] font-bold text-ocean-800', text: '일정' }),
            el('div', { className: 'text-base font-extrabold text-slate-900', text: '5박 7일' })
          ]),
          el('div', { className: 'rounded-2xl bg-sunset-50 border border-sunset-200 p-3' }, [
            el('div', { className: 'text-[11px] font-bold text-sunset-800', text: '인원' }),
            el('div', { className: 'text-base font-extrabold text-slate-900', text: '3대 10명' })
          ]),
          el('div', { className: 'rounded-2xl bg-emerald-50 border border-emerald-200 p-3 col-span-2 sm:col-span-1' }, [
            el('div', { className: 'text-[11px] font-bold text-emerald-800', text: '숙소 3곳' }),
            el('div', { className: 'text-base font-extrabold text-slate-900', text: '예약 확정' })
          ])
        ]),
        el('div', { className: 'space-y-2' },
          [1, 2, 3, 4, 5, 6].map(d => {
            const dm = family.dayMaps?.[String(d)];
            return el('button', {
              type: 'button',
              className: 'w-full text-left flex items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 hover:bg-ocean-50 border border-slate-200 transition min-h-[48px]',
              onClick: () => goToCard(d, true)
            }, [
              el('div', { className: 'min-w-0 flex-1' }, [
                el('div', { className: 'text-xs font-extrabold text-ocean-800', text: dm?.label || `Day ${d}` }),
                el('div', { className: 'text-sm font-bold text-slate-900 truncate', text: dm?.theme || '' })
              ]),
              el('span', { className: 'text-xs font-extrabold text-slate-600 shrink-0', text: '보기 ▶' })
            ]);
          })
        )
      ])
    ]);
  } else if (st.cardIndex >= 1 && st.cardIndex <= 6) {
    const dayKey = String(st.cardIndex);
    const dm = family.dayMaps?.[dayKey] || {};
    const slots = family.cardSchedules?.[dayKey] || [];
    // Show shared/custom added places assigned to this day!
    const customInDay = (getActivePlan()[dayKey] || [])
      .map(getPlace)
      .filter(p => p && (p.isCustom || p.isSharedAdded));

    cardBody = el('div', { className: 'space-y-4' }, [
      el('div', { className: 'relative overflow-hidden bg-slate-900' }, [
        el('img', {
          src: dm.img || `./assets/map_day${dayKey}.jpg`,
          alt: dm.label || `Day ${dayKey}`,
          className: 'w-full aspect-[16/9] object-cover block'
        }),
        el('div', { className: 'absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-transparent p-4 text-white' }, [
          el('div', { className: 'text-xs font-extrabold text-amber-300', text: dm.label || `Day ${dayKey}` }),
          el('h2', { className: 'text-lg sm:text-xl font-extrabold', text: dm.theme || '' }),
          dm.stay ? el('div', { className: 'text-xs text-slate-100 mt-0.5', text: `🛏️ ${dm.stay}` }) : null
        ])
      ]),
      el('div', { className: 'px-4 pb-5 space-y-4' }, [
        el('div', { className: 'flex flex-wrap gap-2' }, [
          el('button', {
            type: 'button',
            className: 'flex-1 py-2.5 px-3 rounded-xl bg-ocean-700 hover:bg-ocean-800 text-white text-xs font-extrabold min-h-[44px]',
            text: isAdmin ? '🗺️ 지도 플래너에서 편집' : '🗺️ 지도 플래너에서 보기',
            onClick: () => {
              st.activeDay = Number(dayKey);
              navigateTab('planner');
            }
          }),
          el('button', {
            type: 'button',
            className: 'py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold min-h-[44px]',
            text: '🧭 구글지도 경로',
            onClick: () => openGmapsForDay(Number(dayKey))
          })
        ]),
        el('div', { className: 'space-y-3' },
          slots.map(slot => el('div', { className: 'space-y-2' }, [
            el('div', { className: 'text-xs font-extrabold text-slate-700 uppercase tracking-wide border-b border-slate-200 pb-1', text: slot.slot }),
            el('div', { className: 'space-y-2' },
              (slot.items || []).map(it => {
                const style = KIND_STYLE[it.kind] || KIND_STYLE.activity;
                return el('div', { className: `rounded-2xl p-3.5 border ${style.bg} space-y-1` }, [
                  el('div', { className: 'flex items-center justify-between gap-2' }, [
                    el('span', { className: 'text-xs font-extrabold tabular-nums', text: `${style.icon} ${it.time || ''}` })
                  ]),
                  el('div', { className: 'text-sm font-extrabold text-slate-900 break-keep', text: it.title }),
                  it.sub ? el('div', { className: 'text-sm text-slate-700 leading-relaxed break-keep', text: it.sub }) : null
                ]);
              })
            )
          ]))
        ),
        customInDay.length ? el('div', { className: 'space-y-2 pt-2 border-t border-dashed border-slate-300' }, [
          el('div', { className: 'text-xs font-extrabold text-ocean-800', text: '✨ 추가된 장소·식당' }),
          ...customInDay.map(cp => el('div', { className: 'rounded-2xl p-3.5 bg-ocean-50 border border-ocean-200 flex items-center justify-between gap-2' }, [
            el('div', { className: 'min-w-0 flex-1' }, [
              el('div', { className: 'text-sm font-extrabold text-slate-900 truncate', text: `${cp.cat} · ${cp.name}` }),
              el('div', { className: 'text-xs text-slate-700 truncate', text: `${cp.region} · ${cp.hours}` })
            ]),
            cp.mapUrl ? el('a', {
              href: safeUrl(cp.mapUrl),
              target: '_blank',
              rel: 'noopener noreferrer',
              className: 'px-3 py-2 rounded-xl bg-ocean-700 text-white text-xs font-extrabold shrink-0 min-h-[40px] inline-flex items-center',
              text: '지도'
            }) : null
          ]))
        ]) : null
      ])
    ]);
  } else {
    // Tips card (index 7)
    cardBody = el('div', { className: 'p-5 space-y-4' }, [
      el('div', { className: 'rounded-2xl bg-gradient-to-br from-ocean-800 to-slate-900 text-white p-5 space-y-1' }, [
        el('div', { className: 'text-xs font-extrabold text-amber-300', text: 'CHECK & TIPS' }),
        el('h2', { className: 'text-xl font-extrabold', text: '출발 전 핵심 체크리스트 & 꿀팁' })
      ]),
      el('div', { className: 'grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm' }, [
        el('div', { className: 'rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-1' }, [
          el('div', { className: 'font-extrabold text-ocean-800', text: '🕒 시차 · 전압' }),
          el('div', { className: 'text-slate-700', text: '한국보다 2시간 느림 · 220V 콘센트 그대로 사용' })
        ]),
        el('div', { className: 'rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-1' }, [
          el('div', { className: 'font-extrabold text-ocean-800', text: '🦟 2월 건기 옷차림' }),
          el('div', { className: 'text-slate-700', text: '낮 30℃ 여름옷 + 리조트/기내용 얇은 겉옷' })
        ]),
        el('div', { className: 'rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-1' }, [
          el('div', { className: 'font-extrabold text-ocean-800', text: '💧 식수 · 약국' }),
          el('div', { className: 'text-slate-700', text: '양치·음용은 생수만 · 복용약은 기내 수하물' })
        ]),
        el('div', { className: 'rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-1' }, [
          el('div', { className: 'font-extrabold text-ocean-800', text: '🆘 공용 긴급번호' }),
          el('div', { className: 'text-slate-700', text: '경찰 113 · 소방 114 · 구급 115 · 영사 +82-2-3210-0404' })
        ])
      ]),
      el('div', { className: 'grid grid-cols-2 gap-2.5' }, [
        el('button', {
          type: 'button',
          className: 'py-3 rounded-2xl bg-ocean-700 hover:bg-ocean-800 text-white text-sm font-extrabold min-h-[48px]',
          text: '✅ 체크리스트 열기',
          onClick: () => navigateTab('checklist')
        }),
        el('button', {
          type: 'button',
          className: 'py-3 rounded-2xl bg-sunset-700 hover:bg-sunset-800 text-white text-sm font-extrabold min-h-[48px]',
          text: '🍽️ 맛집 메뉴 선택',
          onClick: () => navigateTab('dining')
        })
      ])
    ]);
  }

  // Swipe viewport (safe dy check + 24px edge exclusion)
  const viewport = el('div', {
    id: 'cardNewsViewport',
    className: 'overflow-hidden rounded-3xl shadow-lg border border-slate-200 bg-white touch-pan-y select-none'
  }, [cardBody]);

  let touchStartX = 0;
  let touchStartY = 0;
  let edgeBlocked = false;
  viewport.addEventListener('touchstart', (e) => {
    const t = e.changedTouches?.[0];
    if (!t) return;
    touchStartX = t.clientX;
    touchStartY = t.clientY;
    edgeBlocked = t.clientX < 24 || t.clientX > (window.innerWidth - 24);
  }, { passive: true });
  viewport.addEventListener('touchend', (e) => {
    if (edgeBlocked) return;
    const t = e.changedTouches?.[0];
    if (!t) return;
    const dx = t.clientX - touchStartX;
    const dy = t.clientY - touchStartY;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      const next = dx < 0 ? st.cardIndex + 1 : st.cardIndex - 1;
      if (next >= 0 && next <= maxIdx) {
        goToCard(next, true);
      }
    }
  }, { passive: true });

  const navBar = el('div', { className: 'flex items-center justify-between gap-2 mt-3' }, [
    el('button', {
      id: 'cardPrevBtn',
      type: 'button',
      disabled: st.cardIndex === 0,
      className: 'px-4 py-3 rounded-2xl bg-white hover:bg-slate-100 disabled:opacity-40 border border-slate-200 shadow-sm text-sm font-extrabold text-slate-800 min-h-[48px]',
      text: '◀ 이전',
      onClick: () => {
        if (st.cardIndex > 0) goToCard(st.cardIndex - 1, true);
      }
    }),
    el('div', { className: 'hidden sm:flex items-center gap-1' },
      labels.map((_, idx) => el('button', {
        type: 'button',
        'aria-label': `${labels[idx]} 이동`,
        className: `p-2 flex items-center justify-center min-w-[24px] min-h-[36px]`,
        onClick: () => goToCard(idx, true)
      }, [
        el('span', { className: `block rounded-full transition-all ${idx === st.cardIndex ? 'w-5 h-2.5 bg-ocean-700' : 'w-2 h-2 bg-slate-300'}` })
      ]))
    ),
    el('button', {
      id: 'cardNextBtn',
      type: 'button',
      disabled: st.cardIndex === maxIdx,
      className: 'px-4 py-3 rounded-2xl bg-ocean-700 hover:bg-ocean-800 disabled:opacity-40 text-white shadow-sm text-sm font-extrabold min-h-[48px]',
      text: '다음 ▶',
      onClick: () => {
        if (st.cardIndex < maxIdx) goToCard(st.cardIndex + 1, true);
      }
    })
  ]);

  container.append(
    highlightBanner || '',
    quickBar,
    chipRow,
    el('div', { className: 'max-w-2xl mx-auto w-full' }, [viewport, navBar])
  );

  // Center active day chip horizontally without affecting vertical scroll
  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    window.requestAnimationFrame(() => {
      const activeBtn = chipScroller.querySelector(`button[data-card-idx="${st.cardIndex}"]`);
      if (!activeBtn) return;
      const targetLeft = activeBtn.offsetLeft - (chipScroller.clientWidth - activeBtn.offsetWidth) / 2;
      chipScroller.scrollLeft = Math.max(0, targetLeft);
    });
  }
}
