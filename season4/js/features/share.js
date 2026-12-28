/**
 * Share modal (A4, A8):
 * - Fixed web link & Senior link
 * - Kakao summary text (hides flight price unless RAM priceVisibility.flight is ON!)
 * - Removed broken .html download button and removed Google Sheet URL.
 */

import { el } from '../core/dom.js';
import { fmtVnd, fmtKrw } from '../core/format.js';
import { vndToKrwInt } from '../core/accounting.js';
import { getFamilyData, getState, getAllPlaces, getPlace, getActivePlan } from '../state/store.js';
import { getPriceVisibility, getRevealedPrice } from '../state/vault-session.js';
import { copyText, openModal, showToast } from './ui-helpers.js';

function getBaseShareUrl() {
  try {
    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      return window.location.origin + window.location.pathname;
    }
  } catch {}
  return '';
}

export function buildKakaoSummaryText() {
  const family = getFamilyData();
  const st = getState();
  const vis = getPriceVisibility();

  const busanFlightPrice = vis.flight ? getRevealedPrice('flight', 'busan_flight') : null;
  const seoulFlightPrice = vis.flight ? getRevealedPrice('flight', 'seoul_flight') : null;

  const busanFlight = (family?.flights || []).find(f => f.team === 'busan');
  const accomList = family?.accomData || [];
  const accomSummary = accomList.map(a => `${a.name.split(' ')[1] || a.name}(${a.code || '확정'})`).join(' → ');

  const lines = [
    '🥭 [망고패밀리가 떴다 시즌4 - 푸꾸옥 남부]',
    '📅 2027.02.14(일) ~ 02.20(토) · 10인 대가족',
    `✈️ 부산(이스타 ${busanFlight?.copyCode || ''}${busanFlightPrice ? ' · ' + busanFlightPrice : ''}) / 서울(제주 15kg${seoulFlightPrice ? ' · ' + seoulFlightPrice : ''})`,
    `🏨 ${accomSummary}`,
    ''
  ];

  const dayMaps = family?.dayMaps || {};
  const activePlan = getActivePlan();
  for (let d = 1; d <= 6; d++) {
    const stops = (activePlan[String(d)] || []).map(getPlace).filter(Boolean);
    const routeNames = stops.map((p, i) => `${i + 1}.${p.name.split(' (')[0]}`).join(' → ');
    const label = dayMaps[String(d)]?.label || `Day ${d}`;
    lines.push(`📍 ${label}: ${routeNames || '미정'}`);
  }

  let totalVnd = 0;
  const pickedLines = [];
  for (const p of Object.values(getAllPlaces())) {
    if (!Array.isArray(p.menus)) continue;
    const picked = p.menus.filter(m => (st.menuOrders[m.id] || 0) > 0);
    if (!picked.length) continue;
    const itemStr = picked.map(m => {
      const q = st.menuOrders[m.id];
      totalVnd += q * (Number(m.vnd) || 0);
      return `${m.name}×${q}`;
    }).join(', ');
    pickedLines.push(`- ${p.name.split(' (')[0]}: ${itemStr}`);
  }
  if (pickedLines.length) {
    const totalKrw = vndToKrwInt(totalVnd, st.rate);
    lines.push('', `🍽️ 사전 선택 메뉴 (예상 ${fmtVnd(totalVnd, '동')} / 약 ${fmtKrw(totalKrw)})`, ...pickedLines);
  }

  const base = getBaseShareUrl();
  if (base) {
    lines.push('', `🔗 가이드북 열기: ${base}`, `👴 부모님 큰글씨: ${base}?mode=senior`);
  }
  return lines.join('\n');
}

export function openShareModal() {
  let closeFn = null;
  const base = getBaseShareUrl();
  const vis = getPriceVisibility();

  const ta = el('textarea', {
    id: 'kakaoSharePreview',
    rows: '9',
    readOnly: true,
    className: 'w-full p-3 rounded-2xl border border-slate-300 bg-slate-50 text-xs sm:text-sm text-slate-800 leading-relaxed font-mono'
  });
  ta.value = buildKakaoSummaryText();

  const dialog = el('div', {
    className: 'w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl border border-slate-200 space-y-4 max-h-[85dvh] overflow-y-auto'
  }, [
    el('div', { className: 'flex items-center justify-between gap-2 border-b border-slate-200 pb-3' }, [
      el('h2', { className: 'text-lg font-extrabold text-slate-900', text: '🔗 가족 공유' }),
      el('button', {
        type: 'button',
        className: 'px-3 py-1.5 rounded-xl bg-slate-100 text-slate-800 text-sm font-extrabold min-h-[44px] min-w-[44px]',
        text: '닫기',
        onClick: () => closeFn && closeFn()
      })
    ]),
    el('div', { className: 'grid grid-cols-1 sm:grid-cols-2 gap-2.5' }, [
      el('button', {
        type: 'button',
        className: 'py-3 px-4 rounded-2xl bg-ocean-700 hover:bg-ocean-800 text-white text-sm font-extrabold min-h-[48px]',
        text: '🔗 일반 웹 링크 복사',
        onClick: () => base ? copyText(base, '가족용 웹 링크') : showToast('GitHub Pages 배포 후 고정 웹 주소가 복사됩니다.')
      }),
      el('button', {
        type: 'button',
        className: 'py-3 px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-extrabold min-h-[48px]',
        text: '👴 큰글씨 링크 복사',
        onClick: () => base ? copyText(base + '?mode=senior', '부모님 큰글씨 링크') : showToast('배포 후 큰글씨 링크가 복사됩니다.')
      })
    ]),
    el('div', { className: 'space-y-2' }, [
      el('div', { className: 'flex items-center justify-between' }, [
        el('span', { className: 'text-xs font-extrabold text-slate-700', text: '카톡방 요약 텍스트' }),
        el('span', {
          className: `text-[11px] font-bold px-2 py-0.5 rounded-full ${vis.flight || vis.variable ? 'bg-amber-100 text-amber-900' : 'bg-emerald-50 text-emerald-800'}`,
          text: vis.flight || vis.variable ? '일부 금액 공개 중' : '🔒 예산 금액 비공개 안전 상태'
        })
      ]),
      ta,
      el('button', {
        type: 'button',
        className: 'w-full py-3 rounded-2xl bg-sunset-700 hover:bg-sunset-800 text-white text-sm font-extrabold min-h-[48px]',
        text: '📋 카톡방 공유 요약 복사',
        onClick: () => copyText(ta.value, '카톡 공유 요약')
      })
    ]),
    el('p', {
      className: 'text-xs text-slate-600 break-keep',
      text: '※ 오프라인 열람은 상단 [📲 앱 설치]를 통해 홈 화면에 설치하면 비행기 모드에서도 모든 지도와 일정이 그대로 열립니다.'
    })
  ]);

  closeFn = openModal('shareModal', dialog);
}
