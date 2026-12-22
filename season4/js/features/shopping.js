/**
 * Shopping, Pharmacy Meds dictionary, and Emergency/Partner Contacts tab.
 * Personal phone numbers removed; Kakao QR links enforced https:// + rel="noopener noreferrer".
 */

import { el, clear, safeUrl, safeEmergencyTel } from '../core/dom.js';
import { fmtVnd, fmtKrw } from '../core/format.js';
import { vndToKrwInt } from '../core/accounting.js';
import { getFamilyData, getState } from '../state/store.js';
import { PUBLIC_EMERGENCY_CONTACTS } from '../data/public-shell.js';
import { copyText } from './ui-helpers.js';

export function renderShopping(container) {
  const family = getFamilyData();
  if (!container || !family) return;
  clear(container);

  const st = getState();
  const shopping = family.shoppingData || [];
  const meds = family.medsData || [];
  const contacts = family.contactsData || [];

  const shopCard = el('div', { className: 'bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-4' }, [
    el('div', { className: 'flex flex-wrap items-center justify-between gap-2' }, [
      el('div', {}, [
        el('h2', { className: 'text-lg font-extrabold text-slate-900', text: '🛍️ 킹콩마트 & 현지 추천 쇼핑 리스트' }),
        el('p', { className: 'text-xs text-slate-600 tabular-nums', text: `현재 환율(100동 = ${st.rate}원) 자동 환산` })
      ]),
      el('span', { className: 'text-xs px-2.5 py-1 rounded-lg bg-ocean-50 text-ocean-800 font-bold', text: '소량 맛본 후 재구매 추천' })
    ]),
    el('div', { className: 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3' },
      shopping.map(item => el('div', { className: 'rounded-xl p-3 bg-slate-50 border border-slate-200 space-y-1' }, [
        el('div', { className: 'text-xs sm:text-sm font-extrabold text-slate-900 break-keep', text: item.name }),
        el('div', { className: 'text-xs font-bold text-sunset-700 tabular-nums', text: item.vnd ? `약 ${fmtVnd(item.vnd, '동')} (${fmtKrw(vndToKrwInt(item.vnd, st.rate))})` : (item.price || '현지 확인') }),
        item.note ? el('div', { className: 'text-[11px] text-slate-600 break-keep', text: item.note }) : null
      ]))
    )
  ]);

  const medGrid = el('div', { className: 'grid grid-cols-1 sm:grid-cols-2 gap-2.5' });
  const renderMedList = (query = '') => {
    clear(medGrid);
    const q = query.trim().toLowerCase();
    const list = q
      ? meds.filter(m => JSON.stringify(m).toLowerCase().includes(q))
      : meds;
    if (!list.length) {
      medGrid.appendChild(el('div', { className: 'text-xs text-slate-600 py-4', text: '검색 결과가 없습니다.' }));
      return;
    }
    for (const m of list) {
      medGrid.appendChild(el('div', { className: 'rounded-xl p-3 bg-slate-50 border border-slate-200 space-y-1' }, [
        el('div', { className: 'flex items-center justify-between gap-2' }, [
          el('span', { className: 'text-xs font-extrabold text-ocean-800', text: m.symptom || m.cat || '' }),
          el('button', {
            type: 'button',
            className: 'px-2 py-1 rounded bg-white border border-slate-300 text-[11px] font-bold',
            text: '약명 복사',
            onClick: () => copyText(m.drug || m.name || '', '약 이름')
          })
        ]),
        el('div', { className: 'text-sm font-extrabold text-slate-900', text: m.drug || m.name || '' }),
        el('div', { className: 'text-xs text-slate-600 break-keep', text: m.tip || m.note || '' })
      ]));
    }
  };
  const medSearch = el('input', {
    id: 'medSearchInput',
    type: 'search',
    placeholder: '증상 또는 약 이름 검색 (예: 설사, 해열)',
    className: 'w-full sm:w-64 px-3.5 py-2 text-base sm:text-xs rounded-xl border border-slate-300 min-h-[44px]',
    onInput: (e) => renderMedList(e.target.value)
  });
  renderMedList('');

  const medCard = el('div', { className: 'bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-4' }, [
    el('div', { className: 'flex flex-wrap items-center justify-between gap-3' }, [
      el('div', {}, [
        el('h2', { className: 'text-lg font-extrabold text-slate-900', text: '💊 베트남 현지 약국 상비약 사전' }),
        el('p', { className: 'text-xs text-slate-600', text: '증상 검색 후 약국에 약 이름을 보여주세요. (복용 전 약사 확인 필수)' })
      ]),
      medSearch
    ]),
    medGrid
  ]);

  // Public emergency contacts + family-encrypted partner contacts
  const allContacts = [...PUBLIC_EMERGENCY_CONTACTS, ...contacts];
  const contactCard = el('div', { className: 'bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-3' }, [
    el('h2', { className: 'text-lg font-extrabold text-slate-900', text: '🆘 비상 연락처 & 예약 파트너' }),
    el('div', { className: 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3' },
      allContacts.map(c => {
        const emergencyHref = c.tel ? safeEmergencyTel(c.tel) : null;
        return el('div', { className: 'rounded-xl p-3.5 bg-slate-50 border border-slate-200 flex flex-col justify-between gap-2' }, [
          el('div', {}, [
            el('div', { className: 'text-xs font-extrabold text-slate-900', text: c.title }),
            el('div', { className: 'text-xs font-bold text-ocean-800 mt-0.5 break-all', text: c.val }),
            el('div', { className: 'text-[11px] text-slate-600 mt-0.5 break-keep', text: c.sub || '' })
          ]),
          el('div', { className: 'flex flex-wrap gap-1.5' }, [
            el('button', {
              type: 'button',
              className: 'px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-extrabold min-h-[38px]',
              text: '복사',
              onClick: () => copyText(c.val, c.title)
            }),
            c.url ? el('a', {
              href: safeUrl(c.url),
              target: '_blank',
              rel: 'noopener noreferrer',
              className: 'px-3 py-1.5 rounded-lg bg-amber-300 hover:bg-amber-400 text-slate-900 text-xs font-extrabold min-h-[38px] inline-flex items-center',
              text: '💬 카톡 열기'
            }) : null,
            emergencyHref ? el('a', {
              href: emergencyHref,
              className: 'px-3 py-1.5 rounded-lg bg-rose-700 text-white text-xs font-extrabold min-h-[38px] inline-flex items-center',
              text: '전화'
            }) : null
          ])
        ]);
      })
    )
  ]);

  container.append(shopCard, medCard, contactCard);
}
