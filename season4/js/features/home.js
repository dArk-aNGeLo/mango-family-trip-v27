/**
 * Home tab: Overview, Flights (RAM selective price reveal), Currency Converter, Show hours.
 * Zero plaintext budget amounts; 2/19 airport departure unified to 20:30 (A11).
 */

import { el, clear, safeUrl } from '../core/dom.js';
import { fmtKrw, fmtVnd } from '../core/format.js';
import { vndToKrwInt, krwToVndInt, sanitizeRate } from '../core/accounting.js';
import { getFamilyData, getState, updateRate } from '../state/store.js';
import { getPriceVisibility, getRevealedPrice } from '../state/vault-session.js';
import { copyText } from './ui-helpers.js';

let lastCalcVnd = 100000;

export function renderHome(container) {
  const family = getFamilyData();
  if (!container || !family) return;
  clear(container);

  const st = getState();
  const vis = getPriceVisibility();
  const flights = family.flights || [];

  // Summary KPI Strip
  const kpi = el('div', { className: 'grid grid-cols-2 lg:grid-cols-4 gap-3' }, [
    el('div', { className: 'bg-white rounded-xl p-3.5 border border-slate-200 shadow-sm' }, [
      el('div', { className: 'text-xs text-slate-600 font-semibold', text: '여행 기간' }),
      el('div', { className: 'text-base sm:text-lg font-extrabold text-slate-900 mt-0.5', text: '5박 7일' }),
      el('div', { className: 'text-[11px] text-slate-600', text: family.tripMeta?.dates || '' })
    ]),
    el('div', { className: 'bg-white rounded-xl p-3.5 border border-slate-200 shadow-sm' }, [
      el('div', { className: 'text-xs text-slate-600 font-semibold', text: '여행 인원' }),
      el('div', { className: 'text-base sm:text-lg font-extrabold text-slate-900 mt-0.5', text: '3대 총 10명' }),
      el('div', { className: 'text-[11px] text-slate-600', text: '성인6 · 청소년2 · 초등2' })
    ]),
    el('div', { className: 'bg-white rounded-xl p-3.5 border border-slate-200 shadow-sm' }, [
      el('div', { className: 'text-xs text-slate-600 font-semibold', text: '적용 환율' }),
      el('div', { className: 'text-base sm:text-lg font-extrabold text-sunset-700 mt-0.5 tabular-nums', text: `100동 ≈ ${st.rate}원` }),
      el('div', { className: 'text-[11px] text-slate-600 tabular-nums', text: `10만동 ≈ ${fmtKrw(vndToKrwInt(100000, st.rate))}` })
    ]),
    el('div', { className: 'bg-white rounded-xl p-3.5 border border-slate-200 shadow-sm' }, [
      el('div', { className: 'text-xs text-slate-600 font-semibold', text: '비자 · 입국' }),
      el('div', { className: 'text-base sm:text-lg font-extrabold text-slate-900 mt-0.5', text: '45일 무비자' }),
      el('div', { className: 'text-[11px] text-rose-700 font-bold', text: '사전입국신고(PAI) 필수' })
    ])
  ]);

  // PAI Alert
  const pai = el('div', { className: 'bg-amber-50 border border-amber-300 rounded-xl p-4 space-y-2' }, [
    el('div', { className: 'flex flex-wrap items-center justify-between gap-2' }, [
      el('span', { className: 'text-xs sm:text-sm font-extrabold text-amber-950', text: '📢 입국 필수 체크 (2026.06 신설 PAI)' }),
      el('a', {
        href: safeUrl('https://prearrival.immigration.gov.vn'),
        target: '_blank',
        rel: 'noopener noreferrer',
        className: 'px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-extrabold min-h-[36px] inline-flex items-center',
        text: 'PAI 포털 열기 ↗'
      })
    ]),
    el('div', { className: 'flex flex-wrap gap-1.5 text-xs font-semibold text-amber-950' }, [
      el('span', { className: 'px-2.5 py-1 rounded-lg bg-white border border-amber-200', text: '✓ 45일 무비자 (~28.03.14)' }),
      el('span', { className: 'px-2.5 py-1 rounded-lg bg-white border border-amber-200', text: '✓ 여권 잔여 6개월↑' }),
      el('span', { className: 'px-2.5 py-1 rounded-lg bg-white border border-amber-200', text: '✓ 출발 72h 전 작성 → QR 캡처' })
    ])
  ]);

  // Flight cards
  const flightGrid = el('div', { className: 'grid grid-cols-1 md:grid-cols-2 gap-4' },
    flights.map(f => {
      const revealed = vis.flight ? getRevealedPrice('flight', f.priceKey) : null;
      const badgeText = revealed ? `확정 ${revealed}` : (f.priceStatus || '결제 완료');
      const isBusan = f.team === 'busan';
      return el('div', { className: 'bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3' }, [
        el('div', { className: 'flex items-center justify-between gap-2' }, [
          el('h3', { className: 'font-extrabold text-slate-900', text: `✈️ ${f.badge}` }),
          el('span', {
            className: `px-2.5 py-1 rounded-full text-xs font-extrabold whitespace-nowrap tabular-nums ${isBusan ? 'bg-ocean-50 text-ocean-800 border border-ocean-200' : 'bg-sunset-50 text-sunset-800 border border-sunset-200'}`,
            text: badgeText
          })
        ]),
        el('p', { className: 'text-xs text-slate-700 font-medium break-keep', text: f.members }),
        el('div', { className: 'bg-slate-50 rounded-xl p-3 space-y-2 text-xs' }, [
          el('div', { className: 'flex flex-wrap justify-between gap-1' }, [
            el('span', { className: 'font-bold text-ocean-800', text: f.outbound.code }),
            el('span', { className: 'font-semibold text-slate-800', text: f.outbound.text })
          ]),
          el('div', { className: 'flex flex-wrap justify-between gap-1 border-t border-slate-200 pt-2' }, [
            el('span', { className: 'font-bold text-sunset-700', text: f.inbound.code }),
            el('span', { className: 'font-semibold text-slate-800', text: f.inbound.text })
          ])
        ]),
        el('div', { className: 'flex flex-wrap items-center justify-between gap-2 text-xs' }, [
          el('span', { className: 'text-slate-600 font-medium break-keep', text: f.note }),
          f.copyCode ? el('button', {
            type: 'button',
            className: 'px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold min-h-[36px]',
            text: '예약번호 복사',
            onClick: () => copyText(f.copyCode, f.copyLabel || '예약번호')
          }) : null
        ])
      ]);
    })
  );

  // Currency converter (16px inputs, positive validation, unified updateRate)
  const vndInput = el('input', {
    id: 'vndInput',
    type: 'text',
    inputmode: 'numeric',
    value: lastCalcVnd.toLocaleString('ko-KR'),
    className: 'w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base font-extrabold text-slate-900 tabular-nums min-h-[46px]'
  });
  const krwInput = el('input', {
    id: 'krwInput',
    type: 'text',
    inputmode: 'numeric',
    value: vndToKrwInt(lastCalcVnd, st.rate).toLocaleString('ko-KR'),
    className: 'w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base font-extrabold text-sunset-700 tabular-nums min-h-[46px]'
  });
  const rateInput = el('input', {
    id: 'rateInput',
    type: 'text',
    inputmode: 'decimal',
    value: String(st.rate),
    className: 'w-20 text-right font-extrabold text-ocean-800 bg-white border border-slate-300 rounded-lg px-2 py-1 text-base tabular-nums min-h-[40px]'
  });

  const syncFromVnd = () => {
    const vnd = Math.max(0, Number(vndInput.value.replace(/[^0-9]/g, '')) || 0);
    lastCalcVnd = vnd;
    krwInput.value = vndToKrwInt(vnd, st.rate).toLocaleString('ko-KR');
  };
  const syncFromKrw = () => {
    const krw = Math.max(0, Number(krwInput.value.replace(/[^0-9]/g, '')) || 0);
    const vnd = krwToVndInt(krw, st.rate);
    lastCalcVnd = vnd;
    vndInput.value = vnd.toLocaleString('ko-KR');
  };

  vndInput.addEventListener('input', syncFromVnd);
  vndInput.addEventListener('blur', () => {
    const vnd = Math.max(0, Number(vndInput.value.replace(/[^0-9]/g, '')) || 0);
    vndInput.value = vnd.toLocaleString('ko-KR');
    syncFromVnd();
  });
  krwInput.addEventListener('input', syncFromKrw);
  krwInput.addEventListener('blur', () => {
    const krw = Math.max(0, Number(krwInput.value.replace(/[^0-9]/g, '')) || 0);
    krwInput.value = krw.toLocaleString('ko-KR');
    syncFromKrw();
  });
  rateInput.addEventListener('change', () => {
    const raw = parseFloat(rateInput.value);
    if (!Number.isFinite(raw) || raw <= 0 || raw >= 100) {
      rateInput.value = String(st.rate);
      return;
    }
    const clean = sanitizeRate(raw, st.rate);
    updateRate(clean);
  });

  const quickBtns = [
    { vnd: 20000, label: '2만동 (팁)' },
    { vnd: 50000, label: '5만동' },
    { vnd: 100000, label: '10만동' },
    { vnd: 150000, label: '15만동 (반쎄오)' },
    { vnd: 500000, label: '50만동' },
    { vnd: 1000000, label: '100만동' }
  ];

  const converter = el('div', { className: 'bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3' }, [
    el('div', { className: 'flex flex-wrap items-center justify-between gap-2' }, [
      el('div', {}, [
        el('h3', { className: 'text-base font-extrabold text-slate-900', text: '💱 실시간 베트남 동(VND) ↔ 원화(KRW) 계산기' }),
        el('p', { className: 'text-xs text-slate-600', text: '환율을 수정하면 쇼핑 리스트와 식당 메뉴 예상 식비도 즉시 바뀝니다.' })
      ]),
      el('div', { className: 'flex items-center gap-1.5 text-xs bg-slate-50 px-2.5 py-1.5 rounded-xl border border-slate-200' }, [
        el('label', { htmlFor: 'rateInput', className: 'text-slate-700 font-bold', text: '100동 =' }),
        rateInput,
        el('span', { className: 'text-slate-700 font-bold', text: '원' })
      ])
    ]),
    el('div', { className: 'grid grid-cols-1 sm:grid-cols-2 gap-3' }, [
      el('div', {}, [
        el('label', { htmlFor: 'vndInput', className: 'block text-xs font-bold text-slate-700 mb-1', text: '베트남 동 (VND)' }),
        vndInput
      ]),
      el('div', {}, [
        el('label', { htmlFor: 'krwInput', className: 'block text-xs font-bold text-slate-700 mb-1', text: '한국 원화 (KRW)' }),
        krwInput
      ])
    ]),
    el('div', { className: 'flex flex-wrap gap-1.5' },
      quickBtns.map(q => el('button', {
        type: 'button',
        className: 'px-3 py-2 rounded-xl bg-slate-100 hover:bg-ocean-100 text-xs font-bold text-slate-800 min-h-[38px]',
        text: q.label,
        onClick: () => {
          vndInput.value = fmtVnd(q.vnd, '');
          syncFromVnd();
        }
      }))
    )
  ]);

  // Show hours banner (A11 unified)
  const shows = [
    { name: '어웨이큰 씨', time: '매일 17:45 ~ 18:00', sub: '키스브릿지 앞 제트스키·플라이보드' },
    { name: '심포니 오브 더 씨', time: '매일 19:30 ~ 20:05', sub: '정가 70만동 / 씨엘로 발코니·해변 관람' },
    { name: '키스 오브 더 씨', time: '21:00 ~ 21:30 (화요일 휴무)', sub: '불꽃놀이는 화요일도 진행!' },
    { name: '혼똔섬 케이블카', time: '09:30~11:30 / 13:30~17:00', sub: '워터파크 09:45~16:45 (16시 퇴장)' }
  ];

  const showBanner = el('div', { className: 'bg-gradient-to-br from-ocean-900 to-slate-900 text-white rounded-2xl p-5 shadow-md space-y-3' }, [
    el('h3', { className: 'text-base font-extrabold', text: '🎆 선셋타운 쇼 & 혼똔섬 운영시간' }),
    el('div', { className: 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs' },
      shows.map(s => el('div', { className: 'bg-white/10 rounded-xl p-3 space-y-1' }, [
        el('div', { className: 'font-extrabold text-amber-300', text: s.name }),
        el('div', { className: 'font-semibold', text: s.time }),
        el('div', { className: 'text-slate-200', text: s.sub })
      ]))
    )
  ]);

  container.append(kpi, pai, flightGrid, converter, showBanner);
}
