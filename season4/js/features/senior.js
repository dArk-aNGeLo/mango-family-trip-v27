/**
 * Senior Mode (70대 부모님 큰글씨) (A9, WCAG AAA >= 7:1, touch targets >= 48px):
 * - Single Source of Truth synced with CARD_SCHEDULES / accomData / notices
 * - Dual Clock bar (Phu Quoc ICT / Korea KST)
 * - Clickable schedule cards -> 1-page large-text Detail Card view
 * - One-tap Vietnamese Phrasebook & Driver Address cards
 * - ZERO budget exposure (auto-locks Treasurer Vault on entry)
 * - Personal phone button REMOVED (keeps only public emergency numbers)
 */

import { el, clear, safeEmergencyTel, scrollPageToTop } from '../core/dom.js';
import { fmtKrw } from '../core/format.js';
import { vndToKrwInt } from '../core/accounting.js';
import { getTripDayIndex, getDualClockInfo } from '../core/trip-time.js';
import { getFamilyData, getState, getNoticeFeed } from '../state/store.js';
import { openDriverCard } from './driver-card.js';
import { openPhrasebookModal } from './phrases.js';
import { buildSeniorHouseGuideCard, openHouseGuideLightbox } from './house-guide.js';
import { PUBLIC_EMERGENCY_CONTACTS } from '../data/public-shell.js';

export function renderSeniorView(container, onOpenDetail) {
  const family = getFamilyData();
  if (!container || !family) return;
  clear(container);

  const st = getState();
  const r = st.rate || 5.07;
  const clock = getDualClockInfo();

  const clockBar = el('div', {
    className: 'bg-slate-900 text-white rounded-3xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-lg font-black tabular-nums'
  }, [
    el('span', {}, ['🇻🇳 푸꾸옥 ', el('span', { id: 'seniorClockVn', className: 'text-amber-300', text: clock.vnTime })]),
    el('span', {}, ['🇰🇷 한국 ', el('span', { id: 'seniorClockKr', className: 'text-white', text: clock.krTime })])
  ]);

  // Large-text active urgent notice banner
  const urgentNotices = (getNoticeFeed().notices || []).filter(n => n.active && n.priority === 'urgent');
  const noticeBanner = urgentNotices.length
    ? el('div', { className: 'bg-rose-50 border-2 border-rose-700 rounded-3xl p-5 space-y-2' }, [
        el('div', { className: 'text-base font-extrabold text-rose-800', text: `📢 긴급 공지: ${urgentNotices[0].title}` }),
        el('p', { className: 'text-lg font-bold text-slate-900 whitespace-pre-line leading-relaxed break-keep', text: urgentNotices[0].body })
      ])
    : null;

  const tabs = [
    { id: 'days', label: '📅 오늘 일정' },
    { id: 'flight', label: '✈️ 비행기·숙소' },
    { id: 'food', label: '💵 환율·공연' },
    { id: 'help', label: '🆘 긴급·팁' }
  ];

  const tabBar = el('div', { className: 'grid grid-cols-2 sm:grid-cols-4 gap-2.5' },
    tabs.map(t => el('button', {
      type: 'button',
      className: `py-3.5 px-3 rounded-2xl text-base font-extrabold min-h-[54px] shadow-sm transition ${st.seniorTab === t.id ? 'bg-ocean-800 text-white ring-2 ring-ocean-300' : 'bg-white text-slate-900 border-2 border-slate-300'}`,
      text: t.label,
      onClick: () => {
        st.seniorTab = t.id;
        renderSeniorView(container, onOpenDetail);
        scrollPageToTop();
      }
    }))
  );

  let body = null;
  if (st.seniorTab === 'days') {
    const todayIdx = getTripDayIndex();
    const day = (st.activeDay >= 1 && st.activeDay <= 6) ? st.activeDay : (todayIdx || 1);
    const meta = family.dayMaps?.[String(day)] || {};
    const slots = family.cardSchedules?.[String(day)] || [];
    const flatItems = [];
    for (const slot of slots) {
      for (const it of slot.items || []) {
        flatItems.push({ ...it, slotLabel: slot.slot || '' });
      }
    }
    const stays = family.accomData || [];
    const stay = day <= 1 ? stays[0] : (day <= 3 ? stays[1] : stays[2]) || stays[0];

    body = el('div', { className: 'space-y-4' }, [
      el('div', { className: 'grid grid-cols-3 gap-2.5' },
        [1, 2, 3, 4, 5, 6].map(dn => el('button', {
          type: 'button',
          className: `py-3.5 px-2 rounded-2xl text-base font-extrabold min-h-[58px] transition ${dn === day ? 'bg-sunset-700 text-white shadow-md' : 'bg-white text-slate-900 border-2 border-slate-300'}`,
          onClick: () => {
            st.activeDay = dn;
            renderSeniorView(container, onOpenDetail);
            scrollPageToTop();
          }
        }, [
          el('div', { text: `${dn}일차${todayIdx === dn ? ' (오늘)' : ''}` }),
          el('div', { className: 'text-xs font-bold opacity-95', text: (family.dayMaps?.[String(dn)]?.label || '').split(' · ')[1] || '' })
        ]))
      ),
      el('div', { className: 'bg-white rounded-3xl p-5 border-2 border-ocean-800 shadow-sm space-y-3' }, [
        el('div', { className: 'text-base font-extrabold text-sunset-700', text: meta.label || '' }),
        el('h2', { className: 'text-2xl font-black text-slate-900 leading-snug break-keep', text: meta.theme || '' }),
        el('div', { className: 'text-lg font-extrabold text-ocean-900 bg-ocean-50 rounded-2xl px-4 py-3 break-keep', text: `🛏️ 오늘 숙소: ${meta.stay || ''}` }),
        stay ? el('button', {
          type: 'button',
          className: 'w-full py-3.5 px-4 rounded-2xl bg-slate-900 text-white text-lg font-extrabold min-h-[54px]',
          text: '🚖 기사님께 숙소 주소 보여주기',
          onClick: () => openDriverCard({ koName: stay.name, vietName: stay.vietName, vietAddress: stay.vietAddress })
        }) : null
      ]),
      (day === 2 || day === 3) ? (() => {
        const lunasolGuide = (family.accomGuideDetails || []).find(g => g.id === 'lunasol')?.houseGuide;
        return lunasolGuide ? buildSeniorHouseGuideCard(lunasolGuide) : null;
      })() : (day >= 4 && day <= 6) ? (() => {
        const newworldGuide = (family.accomGuideDetails || []).find(g => g.id === 'newworld')?.houseGuide;
        return newworldGuide ? buildSeniorHouseGuideCard(newworldGuide) : null;
      })() : null,
      el('div', { className: 'space-y-3' },
        flatItems.map((it, idx) => el('button', {
          type: 'button',
          dataset: { seniorItemIdx: String(idx) },
          className: 'w-full text-left bg-white hover:bg-ocean-50 rounded-3xl p-5 border-2 border-slate-200 shadow-sm space-y-1.5 transition',
          onClick: () => {
            if (typeof onOpenDetail === 'function') {
              onOpenDetail({ type: 'schedule', dayKey: String(day), flatIndex: idx, itemsList: flatItems, isSenior: true });
            }
          }
        }, [
          el('div', { className: 'flex items-center justify-between gap-2' }, [
            el('div', { className: 'text-base font-extrabold text-ocean-800', text: `${it.slotLabel} · ${it.time || ''}` }),
            el('span', { className: 'px-3 py-1 rounded-full bg-ocean-100 text-ocean-950 text-sm font-extrabold shrink-0', text: '자세히 보기 ›' })
          ]),
          el('div', { className: 'text-xl font-black text-slate-900 leading-snug break-keep', text: it.title }),
          it.sub ? el('div', { className: 'text-lg text-slate-800 font-semibold leading-relaxed break-keep', text: it.sub }) : null
        ]))
      )
    ]);
  } else if (st.seniorTab === 'flight') {
    const busan = (family.flights || []).find(f => f.team === 'busan');
    const accoms = family.accomData || [];
    const guideMap = new Map(
      (family.accomGuideDetails || [])
        .filter(g => g?.id && g?.houseGuide)
        .map(g => [g.id, g.houseGuide])
    );
    body = el('div', { className: 'space-y-4' }, [
      busan ? el('div', { className: 'bg-white rounded-3xl p-6 border-2 border-ocean-800 shadow-sm space-y-4' }, [
        el('div', { className: 'inline-block px-3.5 py-1.5 rounded-full bg-ocean-100 text-ocean-950 text-base font-extrabold', text: '✈️ 타시는 비행기 (부산팀)' }),
        el('h2', { className: 'text-2xl font-black text-slate-900', text: '이스타항공 (김해 ↔ 푸꾸옥)' }),
        busan.members ? el('div', { className: 'text-base font-bold text-slate-700 break-keep', text: busan.members }) : null,
        el('div', { className: 'p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1' }, [
          el('div', { className: 'text-base font-extrabold text-ocean-800', text: busan.outbound.code }),
          el('div', { className: 'text-lg font-black text-slate-900', text: busan.outbound.text })
        ]),
        el('div', { className: 'p-4 rounded-2xl bg-sunset-50 border border-sunset-200 space-y-1' }, [
          el('div', { className: 'text-base font-extrabold text-sunset-800', text: busan.inbound.code }),
          el('div', { className: 'text-lg font-black text-slate-900', text: busan.inbound.text })
        ]),
        el('div', { className: 'text-lg font-extrabold text-slate-900', text: `예약번호: ${busan.copyCode}` })
      ]) : null,
      el('div', { className: 'bg-white rounded-3xl p-6 border-2 border-slate-200 shadow-sm space-y-3' }, [
        el('h2', { className: 'text-xl font-black text-slate-900', text: '🏨 묵으실 숙소 (총 5박)' }),
        ...accoms.map((a, idx) => {
          const hg = guideMap.get(a.id);
          const allocIdx = a.id === 'ara' ? 0 : (a.id === 'lunasol' ? 1 : (a.id === 'newworld' ? 2 : idx));
          const alloc = family.roomAlloc?.[allocIdx];
          const btnCls = hg?.seniorTone === 'emerald'
            ? 'w-full py-3 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white text-base font-extrabold min-h-[50px]'
            : 'w-full py-3 rounded-2xl bg-sunset-700 hover:bg-sunset-800 text-white text-base font-extrabold min-h-[50px]';
          return el('div', { className: 'p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2' }, [
            el('div', { className: 'text-base font-extrabold text-ocean-800', text: a.badge }),
            el('div', { className: 'text-xl font-black text-slate-900', text: a.name }),
            el('div', { className: 'text-base font-semibold text-slate-800', text: a.room }),
            (alloc?.items?.length) ? el('div', {
              className: 'rounded-2xl bg-white border border-slate-300 p-3.5 space-y-1.5',
              dataset: { seniorRoomAlloc: 'true', accomId: String(a.id || '') }
            }, [
              el('div', { className: 'text-sm font-extrabold text-ocean-900', text: '🛏️ 방 배정' }),
              el('ul', { className: 'space-y-1 text-base font-bold text-slate-900 leading-snug' },
                alloc.items.map(line => el('li', { className: 'break-keep', text: line }))
              )
            ]) : null,
            el('button', {
              type: 'button',
              className: 'w-full py-3 rounded-2xl bg-slate-900 text-white text-base font-extrabold min-h-[50px]',
              text: '🚖 기사님께 주소 보여주기',
              onClick: () => openDriverCard({ koName: a.name, vietName: a.vietName, vietAddress: a.vietAddress })
            }),
            (hg?.images?.length) ? el('button', {
              type: 'button',
              className: btnCls,
              text: hg.seniorButtonText || '🖼️ 숙소 도면·안내 크게 보기',
              onClick: () => openHouseGuideLightbox(hg.images, 0, hg.modalTitle || hg.title)
            }) : null
          ]);
        })
      ])
    ]);
  } else if (st.seniorTab === 'food') {
    const amounts = [50000, 100000, 200000, 500000, 1000000];
    body = el('div', { className: 'space-y-4' }, [
      el('div', { className: 'bg-white rounded-3xl p-6 border-2 border-slate-200 shadow-sm space-y-4' }, [
        el('h2', { className: 'text-xl font-black text-slate-900', text: `💵 베트남 돈 쉽게 보기 (100동 ≈ ${r}원)` }),
        el('p', { className: 'text-lg font-bold text-slate-800 break-keep', text: '뒤에 0을 하나 빼고 반으로 나누면 대략 원화입니다!' }),
        el('div', { className: 'space-y-2.5' },
          amounts.map(v => el('div', { className: 'flex items-center justify-between px-4 py-3.5 rounded-2xl bg-slate-50 border border-slate-300' }, [
            el('span', { className: 'text-lg font-black text-slate-900', text: `${(v / 10000).toLocaleString('ko-KR')}만 동` }),
            el('span', { className: 'text-xl font-black text-sunset-700 tabular-nums', text: `약 ${fmtKrw(vndToKrwInt(v, r))}` })
          ]))
        )
      ]),
      el('div', { className: 'bg-white rounded-3xl p-6 border-2 border-slate-200 shadow-sm space-y-3' }, [
        el('h2', { className: 'text-xl font-black text-slate-900', text: '🎆 꼭 볼 공연 & 케이블카 시간' }),
        el('div', { className: 'p-4 rounded-2xl bg-amber-50 border border-amber-300' }, [
          el('div', { className: 'text-lg font-black text-slate-900', text: '심포니 오브 더 씨 (2/18 목)' }),
          el('div', { className: 'text-base font-bold text-slate-800', text: '저녁 7시 30분 ~ 8시 5분 (씨엘로 발코니)' })
        ]),
        el('div', { className: 'p-4 rounded-2xl bg-ocean-50 border border-ocean-300' }, [
          el('div', { className: 'text-lg font-black text-slate-900', text: '혼똔섬 해상 케이블카 (2/16 화)' }),
          el('div', { className: 'text-base font-bold text-slate-800', text: '오전 9시 30분 탑승 · 오후 3시 복귀' })
        ]),
        el('div', { className: 'p-4 rounded-2xl bg-rose-50 border border-rose-300' }, [
          el('div', { className: 'text-lg font-black text-slate-900', text: '키스 오브 더 씨 쇼 (2/18 목)' }),
          el('div', { className: 'text-base font-bold text-slate-800', text: '밤 9시 ~ 9시 30분 (불꽃놀이 피날레)' })
        ])
      ])
    ]);
  } else {
    // Public emergency numbers ONLY (personal phone button removed per A9)
    body = el('div', { className: 'space-y-4' }, [
      el('button', {
        type: 'button',
        className: 'w-full p-5 rounded-3xl bg-amber-100 hover:bg-amber-200 border-2 border-amber-500 text-slate-950 text-xl font-black min-h-[64px] shadow-sm',
        text: '🗣️ 베트남어 회화 카드 (식당·약국·마사지)',
        onClick: () => openPhrasebookModal('restaurant')
      }),
      el('div', { className: 'bg-white rounded-3xl p-6 border-2 border-slate-900 shadow-sm space-y-3' }, [
        el('h2', { className: 'text-xl font-black text-slate-900', text: '🆘 공용 긴급 연락처' }),
        el('p', { className: 'text-base font-semibold text-slate-700 break-keep', text: '가족 통화는 휴대폰 기본 연락처나 카카오톡을 이용해 주세요.' }),
        ...PUBLIC_EMERGENCY_CONTACTS.map(c => el('a', {
          href: safeEmergencyTel(c.tel),
          className: 'flex items-center justify-between p-4 rounded-2xl bg-slate-900 text-white min-h-[60px]'
        }, [
          el('div', {}, [
            el('div', { className: 'text-sm font-bold text-slate-200', text: c.title }),
            el('div', { className: 'text-xl font-black', text: c.val })
          ]),
          el('span', { className: 'text-2xl', text: '📞' })
        ]))
      ]),
      el('div', { className: 'bg-white rounded-3xl p-6 border-2 border-slate-200 shadow-sm space-y-2.5' }, [
        el('h2', { className: 'text-xl font-black text-slate-900', text: '💡 핵심 체크 4가지' }),
        ...[
          ['🕒 시차', '한국보다 2시간 느림'],
          ['🔌 전기', '한국 220V 그대로'],
          ['💊 물·약', '생수만 · 복용약 기내'],
          ['☀️ 옷차림', '30℃ 여름옷 + 얇은 겉옷']
        ].map(([k, v]) => el('div', { className: 'p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-lg' }, [
          el('span', { className: 'font-black text-ocean-900', text: k }),
          el('span', { className: 'font-bold text-slate-900', text: v })
        ]))
      ])
    ]);
  }

  container.append(clockBar, noticeBanner || '', tabBar, body);
}
