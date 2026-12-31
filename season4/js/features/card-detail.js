/**
 * 1-Page Magazine Card Detail View (6 tailored templates + Senior Mode AAA large-text support).
 * Supports both Day 1-6 schedule items (with sequential prev/next navigation) and standalone places.
 * Strictly reads all booking codes/prices/addresses dynamically from decrypted familyData / RAM vault.
 */

import { el, clear, safeUrl } from '../core/dom.js';
import { fmtVnd, fmtKrw } from '../core/format.js';
import { vndToKrwInt } from '../core/accounting.js';
import { resolveCardItemDetailSpec, buildPlaceDetailSpec } from '../data/card-detail-map.js';
import { getFamilyData, getState, getPlace } from '../state/store.js';
import { getPriceVisibility, getRevealedPrice } from '../state/vault-session.js';
import { openDriverCard } from './driver-card.js';
import { openPhrasebookModal } from './phrases.js';
import { openAlarmModal } from './alarms.js';
import { copyText } from './ui-helpers.js';
import { buildHouseGuideSection } from './house-guide.js';

function openPlaceMaps(place) {
  if (!place) return;
  const fallback = Number.isFinite(place.lat) && Number.isFinite(place.lng)
    ? `https://www.google.com/maps/search/?api=1&query=${place.lat},${place.lng}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent((place.name || '') + ' Phu Quoc')}`;
  window.open(safeUrl(place.mapUrl || fallback), '_blank', 'noopener,noreferrer');
}

function buildPlaceInfoBlock(place, rate, isSenior) {
  if (!place) return null;
  const txtBody = isSenior ? 'text-base sm:text-lg' : 'text-sm';
  const txtSmall = isSenior ? 'text-sm sm:text-base' : 'text-xs';
  const btnCls = isSenior ? 'min-h-[54px] text-base' : 'min-h-[44px] text-xs sm:text-sm';

  return el('div', { className: 'rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3' }, [
    el('div', { className: 'flex flex-wrap items-start justify-between gap-2' }, [
      el('div', { className: 'space-y-0.5 min-w-0 flex-1' }, [
        el('div', { className: 'flex flex-wrap items-center gap-1.5' }, [
          place.region ? el('span', { className: 'px-2 py-0.5 rounded-full bg-orange-100 text-orange-900 text-xs font-extrabold', text: place.region }) : null,
          place.cat ? el('span', { className: 'px-2 py-0.5 rounded-full bg-white border border-slate-300 text-slate-800 text-xs font-bold', text: place.cat }) : null,
          place.rating ? el('span', { className: 'text-xs font-extrabold text-amber-700', text: `★${place.rating}${place.reviews ? ` (${place.reviews.toLocaleString('ko-KR')})` : ''}` }) : null
        ]),
        el('h3', { className: `${isSenior ? 'text-xl' : 'text-base sm:text-lg'} font-black text-slate-900 break-keep`, text: place.name }),
        place.hours ? el('div', { className: `${txtSmall} font-semibold text-slate-600`, text: `🕒 ${place.hours}` }) : null
      ])
    ]),
    place.familyFit ? el('div', { className: `rounded-xl bg-white border border-emerald-200 p-3 ${txtBody} text-slate-800 leading-relaxed break-keep` }, [
      el('span', { className: 'font-extrabold text-emerald-800 mr-1', text: '👍 가족 포인트:' }),
      place.familyFit
    ]) : null,
    place.tip ? el('div', { className: `rounded-xl bg-ocean-50 border border-ocean-200 p-3 ${txtBody} text-ocean-950 leading-relaxed break-keep` }, [
      el('span', { className: 'font-extrabold text-ocean-800 mr-1', text: '💡 핵심 팁:' }),
      place.tip
    ]) : null,
    place.cons ? el('div', { className: `rounded-xl bg-amber-50 border border-amber-200 p-3 ${txtSmall} text-amber-950 leading-relaxed break-keep` }, [
      el('span', { className: 'font-extrabold text-amber-900 mr-1', text: '⚠️ 참고/주의:' }),
      place.cons
    ]) : null,
    Array.isArray(place.menus) && place.menus.length ? el('div', { className: 'space-y-2 pt-1' }, [
      el('div', { className: `${txtSmall} font-extrabold text-slate-700`, text: `🍽️ 대표 메뉴 (현재 환율 100동=${rate}원 적용)` }),
      el('div', { className: 'divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white overflow-hidden' },
        place.menus.map(m => el('div', { className: 'px-3.5 py-2.5 flex items-center justify-between gap-2' }, [
          el('span', { className: `${isSenior ? 'text-base' : 'text-xs sm:text-sm'} font-bold text-slate-900 break-keep`, text: m.name }),
          el('div', { className: 'text-right shrink-0 tabular-nums' }, [
            el('div', { className: `${isSenior ? 'text-base' : 'text-xs sm:text-sm'} font-extrabold text-sunset-700`, text: `약 ${fmtKrw(vndToKrwInt(m.vnd, rate))}` }),
            el('div', { className: 'text-[11px] text-slate-500', text: fmtVnd(m.vnd, '동') })
          ])
        ]))
      )
    ]) : null,
    el('div', { className: 'grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1' }, [
      el('button', {
        type: 'button',
        className: `px-3.5 py-2.5 rounded-xl bg-ocean-700 hover:bg-ocean-800 text-white font-extrabold ${btnCls}`,
        text: '📍 구글맵 열기',
        onClick: () => openPlaceMaps(place)
      }),
      el('button', {
        type: 'button',
        className: `px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold ${btnCls}`,
        text: '🚖 기사님 주소 보여주기',
        onClick: () => openDriverCard({
          koName: place.name,
          vietName: place.vietName || place.name,
          vietAddress: place.vietAddress || `${place.name}, Phu Quoc`
        })
      })
    ])
  ]);
}

export function renderCardDetail(container, detailCtx, callbacks = {}) {
  const family = getFamilyData();
  if (!container || !family || !detailCtx) return;
  clear(container);

  const st = getState();
  const vis = getPriceVisibility();
  const isSenior = Boolean(detailCtx.isSenior);
  const { onBack, onSelectSibling, onNavigateTab } = callbacks;

  let spec = null;
  let item = null;
  let dayMeta = null;
  let totalSiblings = 0;
  let curSiblingIdx = 0;

  if (detailCtx.type === 'place') {
    const placeObj = getPlace(detailCtx.placeId);
    if (!placeObj) {
      if (typeof onBack === 'function') onBack();
      return;
    }
    spec = buildPlaceDetailSpec(placeObj, detailCtx.dayKey || '0');
    item = spec.item;
    dayMeta = Number(spec.dayKey) >= 1 ? family.dayMaps?.[spec.dayKey] : null;
  } else {
    const itemsList = Array.isArray(detailCtx.itemsList) ? detailCtx.itemsList : [];
    curSiblingIdx = Math.max(0, Math.min(itemsList.length - 1, Number(detailCtx.flatIndex) || 0));
    totalSiblings = itemsList.length;
    item = itemsList[curSiblingIdx];
    if (!item) {
      if (typeof onBack === 'function') onBack();
      return;
    }
    spec = resolveCardItemDetailSpec(detailCtx.dayKey, item, family);
    dayMeta = family.dayMaps?.[spec.dayKey] || null;
  }

  const linkedPlaces = (spec.placeIds || []).map(getPlace).filter(Boolean);
  const txtBody = isSenior ? 'text-base sm:text-lg' : 'text-sm';
  const btnMinH = isSenior ? 'min-h-[54px] text-base' : 'min-h-[44px] text-xs sm:text-sm';
  const backLabel = Number(spec.dayKey) >= 1 && Number(spec.dayKey) <= 6
    ? `← ${spec.dayKey}일차로 돌아가기`
    : '← 이전 화면으로 돌아가기';

  // Sticky top return bar
  const topBar = el('div', {
    id: 'cardDetailBackBar',
    className: 'sticky sticky-under-header z-30 bg-white/95 backdrop-blur rounded-2xl p-2.5 border border-slate-200 shadow-md flex items-center justify-between gap-2'
  }, [
    el('button', {
      id: 'cardDetailBackBtn',
      type: 'button',
      className: `px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold shrink-0 ${btnMinH}`,
      text: backLabel,
      onClick: () => { if (typeof onBack === 'function') onBack(); }
    }),
    el('div', { className: 'text-right min-w-0' }, [
      el('div', {
        className: 'inline-flex items-center px-2.5 py-1 rounded-full bg-ocean-50 border border-ocean-200 text-ocean-900 text-xs font-extrabold tabular-nums',
        text: totalSiblings > 0 ? `Day ${spec.dayKey} · ${curSiblingIdx + 1} / ${totalSiblings}` : spec.meta.label
      })
    ])
  ]);

  // Tailored Hero Banner
  const heroHeader = el('div', { className: `${spec.meta.headerCls} p-5 sm:p-6 space-y-2` }, [
    el('div', { className: 'flex flex-wrap items-center justify-between gap-2' }, [
      el('span', {
        className: 'inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/20 text-white text-xs font-extrabold',
        text: `${spec.meta.icon} ${spec.meta.label}`
      }),
      item.time ? el('span', {
        className: 'px-3 py-1 rounded-full bg-black/25 text-amber-200 text-xs sm:text-sm font-extrabold tabular-nums',
        text: `🕒 ${item.time}`
      }) : null
    ]),
    el('h2', {
      className: `${isSenior ? 'text-2xl sm:text-3xl' : 'text-xl sm:text-2xl'} font-black leading-snug break-keep`,
      text: item.title
    }),
    item.sub ? el('p', {
      className: `${isSenior ? 'text-lg' : 'text-sm'} text-white/90 font-semibold leading-relaxed break-keep`,
      text: item.sub
    }) : null,
    dayMeta?.label ? el('div', { className: 'text-xs font-bold text-white/80 pt-1', text: `📅 ${dayMeta.label}${dayMeta.stay ? ` · 🛏️ ${dayMeta.stay}` : ''}` }) : null
  ]);

  const bodySections = [];

  // 1) Template-specific primary rich block
  if (spec.template === 'flight') {
    const flights = family.flights || [];
    const sortedFlights = [...flights].sort((a, b) => {
      if (st.teamProfile === a.team) return -1;
      if (st.teamProfile === b.team) return 1;
      return 0;
    });
    bodySections.push(el('div', { className: 'space-y-3' }, [
      el('div', { className: 'text-xs font-extrabold text-ocean-800 uppercase tracking-wide', text: '✈️ 팀별 보딩패스 상세 (금액 기본 비공개)' }),
      ...sortedFlights.map(f => {
        const isMyTeam = st.teamProfile === f.team;
        const price = vis.flight ? getRevealedPrice('flight', f.priceKey) : null;
        return el('div', {
          className: `rounded-2xl p-4 border-2 space-y-2.5 ${isMyTeam ? 'bg-sky-50 border-ocean-700 shadow-sm' : 'bg-slate-50 border-slate-200'}`
        }, [
          el('div', { className: 'flex flex-wrap items-center justify-between gap-2' }, [
            el('div', { className: 'flex items-center gap-1.5' }, [
              el('span', { className: `${isSenior ? 'text-lg' : 'text-sm sm:text-base'} font-black text-slate-900`, text: f.badge }),
              isMyTeam ? el('span', { className: 'px-2 py-0.5 rounded-full bg-ocean-700 text-white text-[11px] font-extrabold', text: '★ 내 팀' }) : null
            ]),
            el('span', { className: 'px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-xs font-extrabold', text: price || f.priceStatus || '결제 완료' })
          ]),
          el('div', { className: 'text-xs font-semibold text-slate-600', text: f.members || '' }),
          el('div', { className: 'grid grid-cols-1 sm:grid-cols-2 gap-2' }, [
            el('div', { className: 'rounded-xl bg-white border border-slate-200 p-3' }, [
              el('div', { className: 'text-xs font-extrabold text-ocean-800', text: f.outbound?.code || '출국' }),
              el('div', { className: `${txtBody} font-bold text-slate-900 mt-0.5`, text: f.outbound?.text || '' })
            ]),
            el('div', { className: 'rounded-xl bg-white border border-slate-200 p-3' }, [
              el('div', { className: 'text-xs font-extrabold text-sunset-700', text: f.inbound?.code || '귀국' }),
              el('div', { className: `${txtBody} font-bold text-slate-900 mt-0.5`, text: f.inbound?.text || '' })
            ])
          ]),
          el('div', { className: 'flex flex-wrap items-center justify-between gap-2 pt-1' }, [
            el('span', { className: 'text-xs text-slate-700 font-semibold break-keep', text: f.note || '' }),
            f.copyCode ? el('button', {
              type: 'button',
              className: `px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold ${btnMinH}`,
              text: `📋 예약번호 복사 (${f.copyCode})`,
              onClick: () => copyText(f.copyCode, f.copyLabel || '항공 예약번호')
            }) : null
          ])
        ]);
      }),
      el('button', {
        type: 'button',
        className: `w-full py-3 rounded-2xl bg-sunset-700 hover:bg-sunset-800 text-white font-extrabold ${btnMinH}`,
        text: '⏰ 내 팀 항공·현지 알람(.ics) 등록',
        onClick: openAlarmModal
      })
    ]));
  } else if (spec.template === 'van') {
    const vehicles = (spec.vehicleIndices || []).map(i => family.vehicleData?.[i]).filter(Boolean);
    if (vehicles.length) {
      bodySections.push(el('div', { className: 'space-y-2.5' }, [
        el('div', { className: 'text-xs font-extrabold text-indigo-800 uppercase tracking-wide', text: '🚐 예약 차량 바우처 정보' }),
        ...vehicles.map(v => el('div', { className: 'rounded-2xl bg-indigo-50/70 border border-indigo-200 p-4 space-y-2' }, [
          el('div', { className: 'flex flex-wrap items-center justify-between gap-2' }, [
            el('span', { className: `${isSenior ? 'text-lg' : 'text-sm sm:text-base'} font-black text-slate-900`, text: v.name }),
            el('span', { className: 'px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-xs font-extrabold', text: v.priceStatus || '결제 완료' })
          ]),
          el('p', { className: `${txtBody} text-slate-800 font-semibold break-keep`, text: v.detail || '' }),
          el('div', { className: 'flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700' }, [
            el('span', { className: 'font-bold', text: `${v.platform || ''} · ${v.contact || ''}` }),
            v.code && !v.codePending ? el('button', {
              type: 'button',
              className: 'px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-extrabold min-h-[38px]',
              text: `📋 ${v.code}`,
              onClick: () => copyText(v.code, '차량 예약번호')
            }) : null
          ])
        ]))
      ]));
    }
    if (linkedPlaces.length) {
      bodySections.push(el('div', { className: 'space-y-2' }, [
        el('div', { className: 'text-xs font-extrabold text-indigo-800', text: '🧭 이동 경로 타임라인' }),
        el('div', { className: 'flex flex-wrap items-center gap-1.5' },
          linkedPlaces.flatMap((p, idx) => [
            el('span', { className: 'px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-xs sm:text-sm font-extrabold text-slate-900', text: `${idx + 1}. ${p.name.split(' (')[0]}` }),
            idx < linkedPlaces.length - 1 ? el('span', { className: 'text-indigo-600 font-black', text: '→' }) : null
          ])
        )
      ]));
      bodySections.push(buildPlaceInfoBlock(linkedPlaces[linkedPlaces.length - 1], st.rate, isSenior));
    }
  } else if (spec.template === 'stay') {
    const guide = (family.accomGuideDetails || []).find(a => a.id === spec.accomId) || null;
    const accom = (family.accomData || []).find(a => a.id === spec.accomId) || null;
    const roomIdx = spec.accomId === 'ara' ? 0 : (spec.accomId === 'lunasol' ? 1 : (spec.accomId === 'newworld' ? 2 : -1));
    const roomAlloc = roomIdx >= 0 ? family.roomAlloc?.[roomIdx] : null;

    if (spec.heroImg) {
      bodySections.push(el('div', { className: 'rounded-2xl overflow-hidden border border-slate-200 bg-slate-900' }, [
        el('img', { src: spec.heroImg, alt: item.title, className: 'w-full aspect-[16/9] object-cover block' })
      ]));
    }
    if (guide || accom) {
      const target = guide || accom;
      bodySections.push(el('div', { className: 'rounded-2xl bg-emerald-50/70 border border-emerald-200 p-4 space-y-3' }, [
        el('div', { className: 'flex flex-wrap items-center justify-between gap-2' }, [
          el('div', { className: `${isSenior ? 'text-xl' : 'text-base sm:text-lg'} font-black text-slate-900 break-keep`, text: target.name }),
          target.code ? el('button', {
            type: 'button',
            className: 'px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-extrabold min-h-[38px]',
            text: `📋 예약번호 ${target.code}`,
            onClick: () => copyText(target.code, '숙소 예약번호')
          }) : null
        ]),
        el('div', { className: `${txtBody} text-slate-800 space-y-1 font-semibold break-keep` }, [
          target.room ? el('div', { text: `🛏️ 객실: ${target.room}` }) : null,
          (target.checkin || target.time) ? el('div', { text: `🕒 체크인/아웃: ${target.checkin || target.time}` }) : null,
          target.cancel ? el('div', { className: 'text-xs text-emerald-900', text: `✅ 취소 규정: ${target.cancel}` }) : null
        ]),
        Array.isArray(guide?.perks) && guide.perks.length ? el('ul', { className: `${txtBody} list-disc pl-5 space-y-1 text-slate-800` },
          guide.perks.map(pk => el('li', { className: 'break-keep', text: pk }))
        ) : null,
        Array.isArray(guide?.tips) && guide.tips.length ? el('div', { className: 'rounded-xl bg-white border border-emerald-200 p-3 space-y-1.5' }, [
          el('div', { className: 'text-xs font-extrabold text-emerald-900', text: '💡 숙소 핵심 이용 팁' }),
          ...guide.tips.map(tp => el('p', { className: `${isSenior ? 'text-base' : 'text-xs sm:text-sm'} text-slate-700 leading-relaxed break-keep`, text: `• ${tp}` }))
        ]) : null,
        el('div', { className: 'grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1' }, [
          el('button', {
            type: 'button',
            className: `px-4 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold ${btnMinH}`,
            text: '🚖 기사님께 숙소 주소 보여주기',
            onClick: () => openDriverCard({ koName: target.name, vietName: target.vietName, vietAddress: target.vietAddress, note: target.checkin || target.time || '' })
          }),
          linkedPlaces[0] ? el('button', {
            type: 'button',
            className: `px-4 py-3 rounded-xl bg-ocean-700 hover:bg-ocean-800 text-white font-extrabold ${btnMinH}`,
            text: '📍 구글맵 열기',
            onClick: () => openPlaceMaps(linkedPlaces[0])
          }) : null
        ])
      ]));
    }
    if (guide?.houseGuide) {
      bodySections.push(buildHouseGuideSection(guide.houseGuide, { isSenior }));
    }
    if (roomAlloc) {
      bodySections.push(el('div', { className: 'rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2' }, [
        el('div', { className: 'flex items-center justify-between' }, [
          el('span', { className: 'text-sm font-extrabold text-ocean-900', text: `👨‍👩‍👧‍👦 3대 10인 객실 배정안 (${roomAlloc.title})` }),
          el('span', { className: 'text-xs font-bold text-slate-600', text: roomAlloc.badge || '' })
        ]),
        el('ul', { className: `${txtBody} list-disc pl-5 space-y-1 text-slate-800` },
          (roomAlloc.items || []).map(ri => el('li', { className: 'break-keep', text: ri }))
        )
      ]));
    }
    if (!guide && !accom && linkedPlaces[0]) {
      bodySections.push(buildPlaceInfoBlock(linkedPlaces[0], st.rate, isSenior));
    }
  } else if (spec.template === 'meal') {
    if (linkedPlaces.length > 1) {
      let selectedPlaceIdx = 0;
      const placeSlot = el('div', {});
      const pillsWrap = el('div', { className: 'flex flex-wrap gap-1.5' });

      const renderSelectedCandidate = () => {
        clear(pillsWrap);
        clear(placeSlot);
        linkedPlaces.forEach((p, idx) => {
          pillsWrap.appendChild(el('button', {
            type: 'button',
            className: `px-3 py-2 rounded-xl text-xs sm:text-sm font-extrabold min-h-[40px] transition ${idx === selectedPlaceIdx ? 'bg-sunset-700 text-white shadow-sm' : 'bg-orange-50 text-orange-950 border border-orange-200 hover:bg-orange-100'}`,
            text: p.name.split(' (')[0],
            onClick: () => {
              selectedPlaceIdx = idx;
              renderSelectedCandidate();
            }
          }));
        });
        placeSlot.appendChild(buildPlaceInfoBlock(linkedPlaces[selectedPlaceIdx], st.rate, isSenior));
      };
      renderSelectedCandidate();
      bodySections.push(el('div', { className: 'space-y-2.5' }, [
        el('div', { className: 'text-xs font-extrabold text-sunset-800', text: `🍽️ 추천 후보 식당 비교 (${linkedPlaces.length}곳 — 눌러서 전환)` }),
        pillsWrap,
        placeSlot
      ]));
    } else if (linkedPlaces.length === 1) {
      bodySections.push(buildPlaceInfoBlock(linkedPlaces[0], st.rate, isSenior));
    }
  } else if (spec.template === 'voucher') {
    if (linkedPlaces.length > 1) {
      let selectedIdx = 0;
      const slot = el('div', {});
      const tabs = el('div', { className: 'flex flex-wrap gap-1.5' });
      const draw = () => {
        clear(tabs);
        clear(slot);
        linkedPlaces.forEach((p, idx) => {
          tabs.appendChild(el('button', {
            type: 'button',
            className: `px-3 py-2 rounded-xl text-xs sm:text-sm font-extrabold min-h-[40px] ${idx === selectedIdx ? 'bg-rose-700 text-white' : 'bg-rose-50 text-rose-900 border border-rose-200'}`,
            text: p.name.split(' (')[0],
            onClick: () => { selectedIdx = idx; draw(); }
          }));
        });
        slot.appendChild(buildPlaceInfoBlock(linkedPlaces[selectedIdx], st.rate, isSenior));
      };
      draw();
      bodySections.push(el('div', { className: 'space-y-2.5' }, [
        el('div', { className: 'text-xs font-extrabold text-rose-800', text: `💆 스파·샵 후보 선택 (${linkedPlaces.length}곳)` }),
        tabs,
        slot
      ]));
    } else if (linkedPlaces.length === 1) {
      bodySections.push(buildPlaceInfoBlock(linkedPlaces[0], st.rate, isSenior));
    }

    if (spec.showShoppingList && Array.isArray(family.shoppingData) && family.shoppingData.length) {
      bodySections.push(el('div', { className: 'rounded-2xl bg-amber-50/70 border border-amber-200 p-4 space-y-2.5' }, [
        el('div', { className: 'text-sm font-extrabold text-amber-950', text: `🛍️ 킹콩마트 · 약국 추천 쇼핑 리스트 (100동=${st.rate}원)` }),
        el('div', { className: 'divide-y divide-amber-200/70 rounded-xl bg-white border border-amber-200 overflow-hidden' },
          family.shoppingData.slice(0, 12).map(s => el('div', { className: 'px-3.5 py-2 flex items-center justify-between gap-2' }, [
            el('div', { className: 'min-w-0 flex-1' }, [
              el('span', { className: `${isSenior ? 'text-base' : 'text-xs sm:text-sm'} font-bold text-slate-900`, text: s.name }),
              s.tag ? el('span', { className: 'ml-1.5 px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-bold text-slate-700', text: s.tag }) : null
            ]),
            el('span', { className: `${isSenior ? 'text-base' : 'text-xs'} font-extrabold text-ocean-800 tabular-nums shrink-0`, text: `약 ${fmtKrw(vndToKrwInt(s.vnd, st.rate))}` })
          ]))
        )
      ]));
    }
  } else {
    // brochure template
    if (spec.heroImg) {
      bodySections.push(el('div', { className: 'rounded-2xl overflow-hidden border border-slate-200 bg-slate-900' }, [
        el('img', { src: spec.heroImg, alt: item.title, className: 'w-full aspect-[16/9] object-cover block' })
      ]));
    }
    if (spec.showBuggyContacts) {
      const qrContacts = (family.contactsData || []).filter(c => typeof c.url === 'string' && c.url.startsWith('https://'));
      if (qrContacts.length) {
        bodySections.push(el('div', { className: 'rounded-2xl bg-amber-50 border border-amber-200 p-4 space-y-2' }, [
          el('div', { className: 'text-sm font-extrabold text-amber-950', text: '🛺 사전 예약 추천 기사님 카카오톡 연결' }),
          el('div', { className: 'grid grid-cols-1 sm:grid-cols-2 gap-2' },
            qrContacts.map(c => el('a', {
              href: safeUrl(c.url),
              target: '_blank',
              rel: 'noopener noreferrer',
              className: `px-3.5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 font-extrabold inline-flex items-center justify-center text-center ${btnMinH}`,
              text: `💬 ${c.title}`
            }))
          )
        ]));
      }
    }
    if (linkedPlaces.length) {
      bodySections.push(...linkedPlaces.slice(0, 2).map(p => buildPlaceInfoBlock(p, st.rate, isSenior)));
    }
  }

  // Common Family Action Tips
  if (spec.checklistTips && spec.checklistTips.length) {
    bodySections.push(el('div', { className: `rounded-2xl bg-slate-50 border ${spec.meta.accentBorder} p-4 space-y-2` }, [
      el('div', { className: `${isSenior ? 'text-lg' : 'text-sm'} font-extrabold text-slate-900`, text: '✅ 3대 대가족 현장 체크포인트' }),
      el('ul', { className: `${txtBody} list-disc pl-5 space-y-1.5 text-slate-800` },
        spec.checklistTips.map(t => el('li', { className: 'leading-relaxed break-keep', text: t }))
      )
    ]));
  }

  // Contextual Action Buttons (Vietnamese Phrasebook + Specialized Guide Tab)
  const actionBtns = [];
  if (spec.phraseCat) {
    actionBtns.push(el('button', {
      type: 'button',
      className: `flex-1 px-4 py-3 rounded-2xl bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 font-extrabold ${btnMinH}`,
      text: '🗣️ 상황별 베트남어 회화 카드',
      onClick: () => openPhrasebookModal(spec.phraseCat)
    }));
  }
  if (!isSenior && spec.guideTab && typeof onNavigateTab === 'function') {
    actionBtns.push(el('button', {
      type: 'button',
      className: `flex-1 px-4 py-3 rounded-2xl bg-ocean-700 hover:bg-ocean-800 text-white font-extrabold ${btnMinH}`,
      text: `📖 ${spec.guideLabel || '관련 가이드 탭 열기'}`,
      onClick: () => {
        if (Number(spec.dayKey) >= 1 && Number(spec.dayKey) <= 6) {
          st.activeDay = Number(spec.dayKey);
        }
        onNavigateTab(spec.guideTab);
      }
    }));
  }
  if (actionBtns.length) {
    bodySections.push(el('div', { className: 'flex flex-col sm:flex-row gap-2' }, actionBtns));
  }

  const cardArticle = el('article', {
    className: 'bg-white rounded-3xl overflow-hidden shadow-lg border border-slate-200'
  }, [
    heroHeader,
    el('div', { className: 'p-4 sm:p-5 space-y-4' }, bodySections)
  ]);

  // Bottom sequential navigation (◀ 이전 일정 / 다음 일정 ▶)
  const bottomNav = totalSiblings > 1 ? el('div', { className: 'flex items-center justify-between gap-2 pt-1 pb-4' }, [
    el('button', {
      id: 'cardDetailPrevBtn',
      type: 'button',
      disabled: curSiblingIdx <= 0,
      className: `px-4 py-3 rounded-2xl bg-white hover:bg-slate-100 disabled:opacity-40 border border-slate-200 shadow-sm font-extrabold text-slate-800 ${btnMinH}`,
      text: '◀ 이전 일정',
      onClick: () => {
        if (curSiblingIdx > 0 && typeof onSelectSibling === 'function') {
          onSelectSibling(curSiblingIdx - 1);
        }
      }
    }),
    el('span', { className: 'text-xs sm:text-sm font-extrabold text-slate-600 tabular-nums', text: `${curSiblingIdx + 1} / ${totalSiblings}` }),
    el('button', {
      id: 'cardDetailNextBtn',
      type: 'button',
      disabled: curSiblingIdx >= totalSiblings - 1,
      className: `px-4 py-3 rounded-2xl bg-ocean-700 hover:bg-ocean-800 disabled:opacity-40 text-white shadow-sm font-extrabold ${btnMinH}`,
      text: '다음 일정 ▶',
      onClick: () => {
        if (curSiblingIdx < totalSiblings - 1 && typeof onSelectSibling === 'function') {
          onSelectSibling(curSiblingIdx + 1);
        }
      }
    })
  ]) : el('div', { className: 'pb-4' }, [
    el('button', {
      type: 'button',
      className: `w-full py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold ${btnMinH}`,
      text: backLabel,
      onClick: () => { if (typeof onBack === 'function') onBack(); }
    })
  ]);

  container.append(topBar, cardArticle, bottomNav);
}
