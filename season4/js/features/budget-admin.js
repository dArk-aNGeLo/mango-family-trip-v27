/**
 * Treasurer Budget & Admin Tab (🔒 총무 예산) (A2, A5, A7, A8, A13).
 * - Unauthenticated: shows only lock card; protected DOM (#budgetProtectedBody) completely empty!
 * - Unlocked:
 *   - 4 RAM-only selective visibility toggles (flight / accom / vehicle / variable)
 *   - Table 1: Budget Summary (tabular-nums, right-aligned, thousand commas)
 *   - Table 2: Confirmed Fixed Expenses (Air 2 + Accom 3 + Vehicle 3)
 *   - Table 3: Editable Variable Budget (16px inputmode="numeric", focus-out comma format, VND auto)
 *   - Table 4: On-site Actual Expense Ledger (4-pool auto deduction, rate snapshot, CSV BOM / JSON backup & restore)
 *   - Notice & shared place JSON generator + optional RAM-only GitHub 1-click publish
 *   - Passphrase re-encryption tool for family.enc.json & vault.enc.json
 */

import { el, clear } from '../core/dom.js';
import { fmtKrw, fmtVnd, fmtComma, parseCommaInt } from '../core/format.js';
import {
  computeBudgetSummary,
  krwToVndInt,
  vndToKrwInt,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  VARIABLE_CATEGORIES,
  CATEGORY_LABELS,
  exportLedgerCsv,
  exportBackupJson,
  validateAndParseBackupJson
} from '../core/accounting.js';
import {
  isVaultUnlocked,
  unlockVault,
  lockVault,
  getVaultSnapshot,
  setPriceVisibilityFlag,
  updateVariableItem,
  addVariableItem,
  deleteVariableItem,
  resetVariableItems,
  addExpenseRecord,
  deleteExpenseRecord,
  restoreBudgetBackup,
  reencryptVaultEnvelope,
  getRamPat,
  setRamPat
} from '../state/vault-session.js';
import { reencryptFamilyEnvelope } from '../state/family-session.js';
import {
  getState,
  getFamilyData,
  getNoticeFeed,
  setNoticeFeed,
  getActivePlan,
  findPlaceAssignedDay,
  hasUnpublishedAdminChanges,
  clearAdminDraftAfterPublish
} from '../state/store.js';
import { createGitHubPublishAdapter, validatePublishPayload } from '../adapters/github-publish.js';
import { copyText, showToast } from './ui-helpers.js';

const githubPublisher = createGitHubPublishAdapter();
const DAY_TO_TRIP_DATE = {
  '1일차': '2027-02-14',
  '2일차': '2027-02-15',
  '3일차': '2027-02-16',
  '4일차': '2027-02-17',
  '5일차': '2027-02-18',
  '6일차': '2027-02-19'
};

function collectSensitiveBookingTerms(snap) {
  const terms = new Set();
  const addTokens = (raw) => {
    const str = String(raw ?? '').trim();
    if (!str) return;
    for (const part of str.split(/[/,\s·]+/)) {
      const tok = part.trim();
      if (tok.length < 5) continue;
      if (/\d/.test(tok) || /^[A-Z0-9-]{5,}$/.test(tok)) {
        terms.add(tok);
      }
    }
  };
  const family = getFamilyData();
  if (family) {
    for (const f of family.flights || []) addTokens(f?.copyCode);
    for (const a of family.accomData || []) addTokens(a?.code);
    for (const v of family.vehicleData || []) addTokens(v?.code);
  }
  for (const fx of snap?.fixedItems || []) addTokens(fx?.ref);
  return [...terms];
}

function triggerDownload(content, fileName, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: fileName, className: 'hidden' });
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => { try { URL.revokeObjectURL(url); } catch {} }, 60_000);
}

function makeCommaInput(initialInt, attrs = {}) {
  const inp = el('input', {
    type: 'text',
    inputmode: 'numeric',
    pattern: '[0-9,]*',
    enterkeyhint: 'done',
    value: fmtComma(initialInt),
    ...attrs
  });
  inp.addEventListener('focus', () => {
    const n = parseCommaInt(inp.value);
    inp.value = n === 0 ? '' : String(n);
  });
  inp.addEventListener('input', () => {
    inp.value = inp.value.replace(/[^0-9]/g, '');
  });
  inp.addEventListener('blur', () => {
    const n = parseCommaInt(inp.value);
    inp.value = fmtComma(n);
  });
  return inp;
}

export function renderBudgetAdmin(container, onVisibilityChanged) {
  if (!container) return;
  clear(container);

  if (!isVaultUnlocked()) {
    renderLockCard(container, onVisibilityChanged);
    return;
  }

  const snap = getVaultSnapshot();
  if (!snap) {
    renderLockCard(container, onVisibilityChanged);
    return;
  }

  const st = getState();
  const summary = computeBudgetSummary(snap.vaultData, snap.variableItems, snap.expenses, st.rate);
  const vis = snap.priceVisibility;

  const protectedBody = el('div', { id: 'budgetProtectedBody', className: 'space-y-5' });

  // Top Header + Lock Button + 4 RAM Visibility Toggles
  const toggleDefs = [
    { key: 'flight', label: '항공 금액 공개' },
    { key: 'accom', label: '숙소 금액 공개' },
    { key: 'vehicle', label: '차량 금액 공개' },
    { key: 'variable', label: '공유 요약에 변동예산 포함' }
  ];

  const headerCard = el('div', { className: 'bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-4' }, [
    el('div', { className: 'flex flex-wrap items-center justify-between gap-3' }, [
      el('div', {}, [
        el('div', { className: 'inline-block px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-extrabold mb-1', text: '🔓 관리자 편집 · AES-256-GCM 세션 (RAM 한정)' }),
        el('h2', { className: 'text-lg sm:text-xl font-extrabold text-slate-900', text: '🔒 총무 예산 · 일정 관리자 통합 콘솔' }),
        el('p', { className: 'text-xs text-slate-600 break-keep', text: '예산 공개 토글·일정 편집 권한·GitHub 토큰은 잠금 또는 앱 종료 시 즉시 완전 초기화됩니다.' })
      ]),
      el('button', {
        id: 'budgetLockBtn',
        type: 'button',
        className: 'px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-extrabold min-h-[44px] shrink-0',
        text: '🔒 다시 잠그기',
        onClick: () => {
          lockVault('manual');
          showToast('예산 탭을 잠그고 메모리 공개 표시를 초기화했습니다.');
        }
      })
    ]),
    el('div', { className: 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2' },
      toggleDefs.map(td => {
        const chk = el('input', {
          type: 'checkbox',
          checked: Boolean(vis[td.key]),
          dataset: { visKey: td.key },
          className: 'w-5 h-5 rounded accent-teal-700 shrink-0',
          onChange: (e) => {
            setPriceVisibilityFlag(td.key, e.target.checked);
            if (typeof onVisibilityChanged === 'function') onVisibilityChanged();
            showToast(`${td.label}: ${e.target.checked ? '세션 ON' : 'OFF'}`);
          }
        });
        return el('label', { className: 'flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer min-h-[46px]' }, [
          chk,
          el('span', { className: 'text-xs font-extrabold text-slate-800', text: td.label })
        ]);
      })
    )
  ]);

  // ===== TABLE 1: Budget Summary =====
  const t1Rows = [
    ['아버지 지원금 총액', fmtKrw(summary.support), '3대 가족여행 지원 예산', false],
    ['기집행 고정비 합계', '-' + fmtKrw(summary.fixedTotal), '항공 + 숙소 + 차량 확정 결제', false],
    ['잔여 가용 예산 (지원금 잔액)', fmtKrw(summary.remainAvailKrw), '지원금 − 기집행 고정비', true],
    ['└ 토스뱅크 VND 환전 보유액', fmtKrw(summary.tossEvalKrw), `${fmtVnd(summary.tossVndInit)} (원금 ${fmtKrw(summary.tossPrincipalKrw)} · ${summary.tossReturnPct}%)`, false],
    ['└ 잔여 원화 가용액 (원금 기준)', fmtKrw(summary.remainKrwInitPrincipal), `평가 기준 ${fmtKrw(summary.remainKrwInitEval)}`, false],
    ['현지 예상 변동비 합계', fmtKrw(summary.varTotalKrw), `환산 약 ${fmtVnd(summary.varTotalVnd)} (표 3 동적 합산)`, false],
    ['예상 초과분 (가족 곗돈 정산)', summary.projectedOverKrw > 0 ? '+' + fmtKrw(summary.projectedOverKrw) : '0원 (지원금 내)', '변동비 합계 − 잔여 가용 예산', true]
  ];

  const table1 = el('section', { className: 'bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-3' }, [
    el('div', { className: 'flex items-center justify-between gap-2' }, [
      el('h3', { className: 'text-base font-extrabold text-slate-900', text: '📊 표 1. 예산 총괄 요약표' }),
      el('span', { className: 'text-[11px] font-bold text-slate-600', text: snap.vaultData?.toss?.updatedLabel || '' })
    ]),
    el('div', { className: 'overflow-x-auto rounded-xl border border-slate-200' }, [
      el('table', { className: 'w-full text-xs sm:text-sm border-collapse' }, [
        el('thead', { className: 'bg-slate-100 text-slate-800' }, [
          el('tr', {}, [
            el('th', { className: 'text-left px-3 py-2.5 font-extrabold border-b border-slate-200 whitespace-nowrap min-w-[140px]', text: '항목' }),
            el('th', { className: 'text-right px-3 py-2.5 font-extrabold border-b border-slate-200 whitespace-nowrap', text: '금액 (원화)' }),
            el('th', { className: 'text-left px-3 py-2.5 font-extrabold border-b border-slate-200 whitespace-nowrap', text: '비고 / 외화 기준' })
          ])
        ]),
        el('tbody', {}, t1Rows.map(([k, amt, note, strong]) => el('tr', {
          className: `border-b border-slate-100 last:border-b-0 ${strong ? 'bg-ocean-50/70 font-extrabold' : 'bg-white'}`
        }, [
          el('td', { className: `px-3 py-2.5 whitespace-nowrap ${strong ? 'text-ocean-950 font-extrabold' : 'text-slate-800'}`, text: k }),
          el('td', { className: `px-3 py-2.5 text-right tabular-nums whitespace-nowrap ${strong ? 'text-ocean-900 font-black' : 'text-slate-900 font-bold'}`, text: amt }),
          el('td', { className: 'px-3 py-2.5 text-slate-600 whitespace-nowrap text-xs', text: note })
        ])))
      ])
    ])
  ]);

  // ===== TABLE 2: Fixed Expenses =====
  const fixed = snap.vaultData?.fixedItems || [];
  const makeFixedSubtotal = (label, desc, amount) => el('tr', { className: 'bg-slate-50 border-b border-slate-200 font-extrabold italic' }, [
    el('td', { className: 'px-3 py-2 text-slate-700', text: label }),
    el('td', { className: 'px-3 py-2 text-slate-700', text: desc }),
    el('td', { className: 'px-3 py-2' }),
    el('td', { className: 'px-3 py-2 text-right tabular-nums whitespace-nowrap text-slate-900', text: fmtKrw(amount) }),
    el('td', { className: 'px-3 py-2' })
  ]);

  const t2BodyRows = [];
  for (const [cat, label, desc, sub] of [
    ['air', '항공 소계', '총 10인 왕복 항공', summary.airTotal],
    ['accom', '숙소 소계', '총 5박 3개 숙소', summary.accomTotal],
    ['car', '차량 소계', '공항 픽업 2건 + 4시간 투어', summary.carTotal]
  ]) {
    for (const f of fixed.filter(x => x.cat === cat)) {
      t2BodyRows.push(el('tr', { className: 'border-b border-slate-100 bg-white' }, [
        el('td', { className: 'px-3 py-2 whitespace-nowrap font-bold text-slate-700', text: f.label }),
        el('td', { className: 'px-3 py-2 text-slate-900 font-semibold whitespace-nowrap', text: f.title }),
        el('td', { className: 'px-3 py-2 text-slate-600 font-mono text-[11px] whitespace-nowrap', text: f.ref }),
        el('td', { className: 'px-3 py-2 text-right tabular-nums whitespace-nowrap font-bold text-slate-900', text: fmtKrw(f.krw) }),
        el('td', { className: 'px-3 py-2 text-center whitespace-nowrap text-[11px] font-bold text-emerald-800', text: f.status })
      ]));
    }
    t2BodyRows.push(makeFixedSubtotal(label, desc, sub));
  }
  t2BodyRows.push(el('tr', { className: 'bg-slate-900 text-white font-extrabold' }, [
    el('td', { className: 'px-3 py-2.5 whitespace-nowrap', text: '고정비 총계' }),
    el('td', { className: 'px-3 py-2.5 whitespace-nowrap', text: '확정 기집행 합계' }),
    el('td', { className: 'px-3 py-2.5' }),
    el('td', { className: 'px-3 py-2.5 text-right tabular-nums whitespace-nowrap', text: fmtKrw(summary.fixedTotal) }),
    el('td', { className: 'px-3 py-2.5' })
  ]));

  const table2 = el('section', { className: 'bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-3' }, [
    el('div', { className: 'flex items-center justify-between gap-2' }, [
      el('h3', { className: 'text-base font-extrabold text-slate-900', text: '🧾 표 2. 기집행 고정비 상세표' }),
      el('span', { className: 'text-[11px] text-slate-600 font-semibold', text: '좌우 스크롤 가능 →' })
    ]),
    el('div', { className: 'overflow-x-auto rounded-xl border border-slate-200' }, [
      el('table', { className: 'w-full text-xs border-collapse' }, [
        el('thead', { className: 'bg-slate-100 text-slate-800' }, [
          el('tr', {}, [
            el('th', { className: 'text-left px-3 py-2.5 font-extrabold border-b border-slate-200 whitespace-nowrap', text: '구분' }),
            el('th', { className: 'text-left px-3 py-2.5 font-extrabold border-b border-slate-200 whitespace-nowrap', text: '항목' }),
            el('th', { className: 'text-left px-3 py-2.5 font-extrabold border-b border-slate-200 whitespace-nowrap', text: '예약처 / 번호' }),
            el('th', { className: 'text-right px-3 py-2.5 font-extrabold border-b border-slate-200 whitespace-nowrap', text: '결제 금액' }),
            el('th', { className: 'text-center px-3 py-2.5 font-extrabold border-b border-slate-200 whitespace-nowrap', text: '상태' })
          ])
        ]),
        el('tbody', {}, t2BodyRows)
      ])
    ])
  ]);

  // ===== TABLE 3: Editable Variable Budget =====
  let confirmVarReset = false;
  const resetVarBtn = el('button', {
    type: 'button',
    className: 'px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-extrabold min-h-[40px]',
    text: '↺ 기본값 복원',
    onClick: async () => {
      if (!confirmVarReset) {
        confirmVarReset = true;
        resetVarBtn.textContent = '정말 복원? (재클릭)';
        resetVarBtn.className = 'px-3 py-2 rounded-xl bg-rose-700 text-white text-xs font-extrabold min-h-[40px]';
        setTimeout(() => {
          confirmVarReset = false;
          resetVarBtn.textContent = '↺ 기본값 복원';
          resetVarBtn.className = 'px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-extrabold min-h-[40px]';
        }, 4000);
        return;
      }
      await resetVariableItems();
      renderBudgetAdmin(container, onVisibilityChanged);
      showToast('변동 예산을 기본값으로 복원했습니다.');
    }
  });

  const addCatSel = el('select', { className: 'px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-base sm:text-xs font-bold min-h-[44px]' },
    VARIABLE_CATEGORIES.map(c => el('option', { value: c, text: CATEGORY_LABELS[c] }))
  );
  const addDayInp = el('input', { type: 'text', placeholder: '일차(예: 4일차)', className: 'w-24 px-2.5 py-2 rounded-xl border border-slate-300 text-base sm:text-xs min-h-[44px]' });
  const addTitleInp = el('input', { type: 'text', placeholder: '항목명(예: 망고빙수)', className: 'flex-1 min-w-[130px] px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-xs min-h-[44px]' });
  const addKrwInp = makeCommaInput(0, { placeholder: '금액(원)', className: 'w-28 text-right px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-xs tabular-nums min-h-[44px]' });

  const table3Rows = [];
  for (const cat of VARIABLE_CATEGORIES) {
    const items = snap.variableItems.filter(x => x.cat === cat);
    if (!items.length && cat === 'transport') continue;
    const subTotal = items.reduce((s, x) => s + (Number(x.krw) || 0), 0);
    for (const it of items) {
      const krwEdit = makeCommaInput(it.krw, {
        'aria-label': `${it.title} 금액`,
        className: 'w-28 text-right px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-base sm:text-xs font-extrabold text-slate-900 tabular-nums min-h-[40px]'
      });
      krwEdit.addEventListener('change', async () => {
        const val = parseCommaInt(krwEdit.value);
        await updateVariableItem(it.id, val);
        renderBudgetAdmin(container, onVisibilityChanged);
      });
      table3Rows.push(el('tr', { className: 'border-b border-slate-100 bg-white' }, [
        el('td', { className: 'px-3 py-2 whitespace-nowrap font-bold text-slate-700', text: CATEGORY_LABELS[it.cat] || it.cat }),
        el('td', { className: 'px-3 py-2 whitespace-nowrap text-slate-900 font-semibold', text: `${it.day} · ${it.title}` }),
        el('td', { className: 'px-3 py-2 text-right whitespace-nowrap' }, [krwEdit]),
        el('td', { className: 'px-3 py-2 text-right tabular-nums whitespace-nowrap text-slate-600', text: fmtVnd(krwToVndInt(it.krw, st.rate)) }),
        el('td', { className: 'px-3 py-2 text-slate-600 whitespace-nowrap' }, [
          el('div', { className: 'flex items-center justify-between gap-2' }, [
            el('span', { className: 'text-[11px] max-w-[180px] truncate', text: it.note || '' }),
            el('button', {
              type: 'button',
              'aria-label': `${it.title} 삭제`,
              className: 'w-8 h-8 rounded-lg bg-slate-100 hover:bg-rose-50 text-rose-700 font-extrabold shrink-0',
              text: '×',
              onClick: async () => {
                await deleteVariableItem(it.id);
                renderBudgetAdmin(container, onVisibilityChanged);
              }
            })
          ])
        ])
      ]));
    }
    table3Rows.push(el('tr', { className: 'bg-slate-50 border-b border-slate-200 font-extrabold' }, [
      el('td', { className: 'px-3 py-2 text-slate-700', text: `${CATEGORY_LABELS[cat]} 소계` }),
      el('td', { className: 'px-3 py-2 text-slate-600', text: `${items.length}건` }),
      el('td', { className: 'px-3 py-2 text-right tabular-nums whitespace-nowrap text-slate-900', text: fmtKrw(subTotal) }),
      el('td', { className: 'px-3 py-2 text-right tabular-nums whitespace-nowrap text-slate-700', text: fmtVnd(krwToVndInt(subTotal, st.rate)) }),
      el('td', { className: 'px-3 py-2' })
    ]));
  }
  table3Rows.push(el('tr', { className: 'bg-ocean-900 text-white font-extrabold' }, [
    el('td', { className: 'px-3 py-2.5 whitespace-nowrap', text: '변동비 합계' }),
    el('td', { className: 'px-3 py-2.5 whitespace-nowrap', text: `총 ${snap.variableItems.length}건` }),
    el('td', { className: 'px-3 py-2.5 text-right tabular-nums whitespace-nowrap', text: fmtKrw(summary.varTotalKrw) }),
    el('td', { className: 'px-3 py-2.5 text-right tabular-nums whitespace-nowrap', text: fmtVnd(summary.varTotalVnd) }),
    el('td', { className: 'px-3 py-2.5' })
  ]));

  const table3 = el('section', { className: 'bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-3' }, [
    el('div', { className: 'flex flex-wrap items-center justify-between gap-2' }, [
      el('h3', { className: 'text-base font-extrabold text-slate-900', text: '🧮 표 3. 현지 변동 예산 & 정산표 (편집 가능)' }),
      resetVarBtn
    ]),
    el('div', { className: 'overflow-x-auto rounded-xl border border-slate-200' }, [
      el('table', { className: 'w-full text-xs border-collapse' }, [
        el('thead', { className: 'bg-slate-100 text-slate-800' }, [
          el('tr', {}, [
            el('th', { className: 'text-left px-3 py-2.5 font-extrabold border-b border-slate-200 whitespace-nowrap', text: '구분' }),
            el('th', { className: 'text-left px-3 py-2.5 font-extrabold border-b border-slate-200 whitespace-nowrap', text: '일차·항목' }),
            el('th', { className: 'text-right px-3 py-2.5 font-extrabold border-b border-slate-200 whitespace-nowrap', text: '예상 금액(원)' }),
            el('th', { className: 'text-right px-3 py-2.5 font-extrabold border-b border-slate-200 whitespace-nowrap', text: '환산 VND' }),
            el('th', { className: 'text-left px-3 py-2.5 font-extrabold border-b border-slate-200 whitespace-nowrap', text: '메모 / 삭제' })
          ])
        ]),
        el('tbody', {}, table3Rows)
      ])
    ]),
    el('div', { className: 'flex flex-wrap gap-2 pt-2 border-t border-slate-100' }, [
      addCatSel, addDayInp, addTitleInp, addKrwInp,
      el('button', {
        type: 'button',
        className: 'px-4 py-2 rounded-xl bg-ocean-700 hover:bg-ocean-800 text-white text-xs font-extrabold min-h-[44px]',
        text: '+ 항목 추가',
        onClick: async () => {
          const title = addTitleInp.value.trim();
          if (!title) { showToast('항목명을 입력해 주세요.'); return; }
          await addVariableItem({
            cat: addCatSel.value,
            day: addDayInp.value.trim() || '추가',
            title,
            krw: parseCommaInt(addKrwInp.value),
            note: '총무 직접 추가'
          });
          renderBudgetAdmin(container, onVisibilityChanged);
          showToast('변동 예산 항목을 암호화 저장했습니다.');
        }
      })
    ])
  ]);

  // ===== TABLE 4: On-site Actual Expense Ledger (4-Pool Accounting + Rate Snapshot + CSV/JSON) =====
  const expDaySel = el('select', { id: 'expDaySel', className: 'px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-base sm:text-xs font-bold min-h-[44px]' },
    ['1일차', '2일차', '3일차', '4일차', '5일차', '6일차'].map(d => el('option', { value: d, text: d }))
  );
  const expCatSel = el('select', { id: 'expCatSel', className: 'px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-base sm:text-xs font-bold min-h-[44px]' },
    VARIABLE_CATEGORIES.map(c => el('option', { value: c, text: CATEGORY_LABELS[c] }))
  );
  const expMethodSel = el('select', { id: 'expMethodSel', className: 'px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-base sm:text-xs font-bold min-h-[44px]' },
    PAYMENT_METHODS.map(pm => el('option', { value: pm, text: PAYMENT_METHOD_LABELS[pm] }))
  );
  const expCurSel = el('select', { id: 'expCurSel', className: 'px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-base sm:text-xs font-bold min-h-[44px]' }, [
    el('option', { value: 'VND', text: 'VND' }),
    el('option', { value: 'KRW', text: 'KRW' })
  ]);
  const expTitleInp = el('input', { id: 'expTitleInp', type: 'text', placeholder: '지출 항목명 (예: 킹콩마트 생수)', className: 'flex-1 min-w-[150px] px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-xs min-h-[44px]' });
  const expAmtInp = makeCommaInput(0, { id: 'expAmtInp', placeholder: '금액', className: 'w-32 text-right px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-xs font-bold tabular-nums min-h-[44px]' });
  const expMemoInp = el('input', { id: 'expMemoInp', type: 'text', placeholder: '메모 (선택)', className: 'flex-1 min-w-[120px] px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-xs min-h-[44px]' });

  const restoreFileInput = el('input', {
    id: 'budgetRestoreInput',
    type: 'file',
    accept: '.json,application/json',
    className: 'hidden',
    onChange: async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      try {
        const text = await f.text();
        const parsed = validateAndParseBackupJson(text);
        const res = await restoreBudgetBackup(parsed);
        if (res.ok) {
          renderBudgetAdmin(container, onVisibilityChanged);
          showToast('JSON 백업에서 안전하게 복원했습니다.');
        } else {
          showToast(res.error || '복원 실패');
        }
      } catch (err) {
        showToast('복원 차단: ' + (err.message || '잘못된 백업 파일'));
      } finally {
        e.target.value = '';
      }
    }
  });

  const poolCards = el('div', { className: 'grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs' }, [
    el('div', { className: `rounded-xl p-3 border ${summary.tossVndRemaining < 0 ? 'bg-rose-50 border-rose-300' : 'bg-sky-50 border-sky-200'}` }, [
      el('div', { className: 'font-bold text-sky-900', text: '토스 VND 풀 잔액' }),
      el('div', { id: 'poolTossRemaining', className: 'text-base font-black text-slate-900 tabular-nums mt-0.5', text: fmtVnd(summary.tossVndRemaining) }),
      el('div', { className: 'text-[11px] text-slate-600 tabular-nums', text: `지출 ${fmtVnd(summary.spentTossVnd)}${summary.tossVndOverrun > 0 ? ` (초과 ${fmtVnd(summary.tossVndOverrun)})` : ''}` })
    ]),
    el('div', { className: `rounded-xl p-3 border ${summary.krwPoolRemaining < 0 ? 'bg-rose-50 border-rose-300' : 'bg-emerald-50 border-emerald-200'}` }, [
      el('div', { className: 'font-bold text-emerald-900', text: '잔여 원화 풀 잔액' }),
      el('div', { id: 'poolKrwRemaining', className: 'text-base font-black text-slate-900 tabular-nums mt-0.5', text: fmtKrw(summary.krwPoolRemaining) }),
      el('div', { className: 'text-[11px] text-slate-600 tabular-nums', text: `현금·카드 지출 ${fmtKrw(summary.krwPoolSpent)}` })
    ]),
    el('div', { className: 'rounded-xl p-3 border bg-indigo-50 border-indigo-200' }, [
      el('div', { className: 'font-bold text-indigo-900', text: '가족 곗돈 집행/필요 누계' }),
      el('div', { id: 'poolFamilyTotal', className: 'text-base font-black text-slate-900 tabular-nums mt-0.5', text: fmtKrw(summary.totalFamilyPoolNeededKrw) }),
      el('div', { className: 'text-[11px] text-slate-600 tabular-nums', text: `직접 ${fmtKrw(summary.spentFamilyPoolKrw)} + 원화초과 ${fmtKrw(summary.krwPoolOverflowToFamilyPool)}` })
    ])
  ]);

  const table4 = el('section', { className: 'bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-3' }, [
    el('div', { className: 'flex flex-wrap items-center justify-between gap-2' }, [
      el('h3', { className: 'text-base font-extrabold text-slate-900', text: '💳 표 4. 현지 실지출 기록장 (4-풀 자동 차감)' }),
      el('div', { className: 'flex flex-wrap gap-1.5' }, [
        el('button', {
          id: 'exportCsvBtn',
          type: 'button',
          className: 'px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold min-h-[40px]',
          text: '📥 CSV 내보내기',
          onClick: () => {
            const csv = exportLedgerCsv(snap.expenses, snap.variableItems);
            triggerDownload(csv, 'mango-s4-ledger.csv', 'text/csv;charset=utf-8');
            showToast('CSV(UTF-8 BOM·수식방어) 저장 완료');
          }
        }),
        el('button', {
          id: 'exportJsonBtn',
          type: 'button',
          className: 'px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-extrabold min-h-[40px]',
          text: '💾 JSON 백업',
          onClick: () => {
            triggerDownload(exportBackupJson(snap.variableItems, snap.expenses), 'mango-s4-budget-backup.json', 'application/json');
            showToast('JSON 백업 파일 저장 완료');
          }
        }),
        el('button', {
          type: 'button',
          className: 'px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-extrabold min-h-[40px]',
          text: '📂 JSON 복원',
          onClick: () => restoreFileInput.click()
        }),
        restoreFileInput
      ])
    ]),
    poolCards,
    el('div', { className: 'bg-slate-50 rounded-xl p-3 border border-slate-200 space-y-2' }, [
      el('div', { className: 'text-xs font-extrabold text-slate-800', text: `실지출 기록 추가 (입력 당시 환율 100동=${st.rate}원 스냅샷 고정 저장)` }),
      el('div', { className: 'flex flex-wrap gap-2' }, [
        expDaySel, expCatSel, expMethodSel, expCurSel, expAmtInp, expTitleInp, expMemoInp,
        el('button', {
          id: 'addExpenseBtn',
          type: 'button',
          className: 'px-4 py-2 rounded-xl bg-sunset-700 hover:bg-sunset-800 text-white text-xs font-extrabold min-h-[44px]',
          text: '+ 지출 기록',
          onClick: async () => {
            const title = expTitleInp.value.trim();
            const amount = parseCommaInt(expAmtInp.value);
            if (!title || amount <= 0) {
              showToast('항목명과 0원 초과 금액을 입력해 주세요.');
              return;
            }
            const res = await addExpenseRecord({
              day: expDaySel.value,
              date: DAY_TO_TRIP_DATE[expDaySel.value] || '2027-02-15',
              category: expCatSel.value,
              paymentMethod: expMethodSel.value,
              currency: expCurSel.value,
              amount,
              title,
              memo: expMemoInp.value.trim()
            }, st.rate);
            if (res.ok) {
              renderBudgetAdmin(container, onVisibilityChanged);
              showToast('실지출을 암호화 저장하고 잔액을 차감했습니다.');
            }
          }
        })
      ])
    ]),
    snap.expenses.length ? el('div', { className: 'overflow-x-auto rounded-xl border border-slate-200' }, [
      el('table', { className: 'w-full text-xs border-collapse' }, [
        el('thead', { className: 'bg-slate-100 text-slate-800' }, [
          el('tr', {}, [
            el('th', { className: 'text-left px-3 py-2 font-extrabold border-b whitespace-nowrap', text: '일차' }),
            el('th', { className: 'text-left px-3 py-2 font-extrabold border-b whitespace-nowrap', text: '결제수단' }),
            el('th', { className: 'text-left px-3 py-2 font-extrabold border-b whitespace-nowrap', text: '항목' }),
            el('th', { className: 'text-right px-3 py-2 font-extrabold border-b whitespace-nowrap', text: 'VND' }),
            el('th', { className: 'text-right px-3 py-2 font-extrabold border-b whitespace-nowrap', text: 'KRW (스냅샷)' }),
            el('th', { className: 'text-center px-3 py-2 font-extrabold border-b whitespace-nowrap', text: '삭제' })
          ])
        ]),
        el('tbody', {}, snap.expenses.map(ex => el('tr', { className: 'border-b border-slate-100 bg-white' }, [
          el('td', { className: 'px-3 py-2 whitespace-nowrap', text: ex.day }),
          el('td', { className: 'px-3 py-2 whitespace-nowrap font-bold text-slate-700', text: PAYMENT_METHOD_LABELS[ex.paymentMethod] || ex.paymentMethod }),
          el('td', { className: 'px-3 py-2 whitespace-nowrap font-semibold text-slate-900', text: ex.title }),
          el('td', { className: 'px-3 py-2 text-right tabular-nums whitespace-nowrap', text: fmtVnd(ex.amountVnd) }),
          el('td', { className: 'px-3 py-2 text-right tabular-nums whitespace-nowrap font-bold', text: `${fmtKrw(ex.amountKrw)} (@${ex.appliedRatePer100})` }),
          el('td', { className: 'px-3 py-2 text-center' }, [
            el('button', {
              type: 'button',
              className: 'w-8 h-8 rounded-lg bg-slate-100 hover:bg-rose-50 text-rose-700 font-extrabold',
              text: '×',
              onClick: async () => {
                await deleteExpenseRecord(ex.id);
                renderBudgetAdmin(container, onVisibilityChanged);
              }
            })
          ])
        ])))
      ])
    ]) : el('p', { className: 'text-xs text-slate-600 text-center py-3', text: '아직 기록된 현지 실지출이 없습니다.' })
  ]);

  // ===== Notice JSON Generator + RAM-only GitHub 1-Click Publish (A5) =====
  const noticeTitleInp = el('input', { type: 'text', placeholder: '공지 제목 (최대 80자)', className: 'w-full px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-xs min-h-[44px]' });
  const noticeBodyInp = el('textarea', { rows: '2', placeholder: '공지 내용 (최대 500자, 개인전화·예약번호 입력 금지)', className: 'w-full px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-xs' });
  const noticePriSel = el('select', { className: 'px-3 py-2 rounded-xl border border-slate-300 bg-white text-base sm:text-xs font-bold min-h-[44px]' }, [
    el('option', { value: 'normal', text: '일반 공지' }),
    el('option', { value: 'urgent', text: '긴급 공지' }),
    el('option', { value: 'info', text: '안내' })
  ]);
  const noticeJsonArea = el('textarea', { id: 'noticeJsonArea', rows: '6', readOnly: true, className: 'w-full p-3 rounded-xl border border-slate-300 bg-slate-50 font-mono text-[11px]' });
  const patInp = el('input', {
    type: 'password',
    autocomplete: 'off',
    spellcheck: 'false',
    value: '',
    placeholder: getRamPat() ? '세션에 토큰 보관 중 (변경 시에만 재입력)' : 'github_pat_... (RAM 세션 전용 · 저장 안됨)',
    className: 'flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-xs min-h-[44px]'
  });
  patInp.addEventListener('change', () => {
    const val = patInp.value.trim();
    if (val) setRamPat(val);
  });

  const buildFeedPayload = () => {
    const curFeed = getNoticeFeed();
    const notices = (curFeed.notices || []).slice();
    const title = noticeTitleInp.value.trim();
    const body = noticeBodyInp.value.trim();
    if (title && body) {
      const today = new Date().toISOString().slice(0, 10);
      const ymd = today.replaceAll('-', '');
      const dayRe = new RegExp(`^notice-${ymd}-(\\d+)$`);
      let maxSeq = 0;
      for (const n of notices) {
        const m = String(n?.id || '').match(dayRe);
        if (m) maxSeq = Math.max(maxSeq, Number(m[1]) || 0);
      }
      const seq = String(maxSeq + 1).padStart(2, '0');
      notices.unshift({
        id: `notice-${ymd}-${seq}`,
        title,
        body,
        date: today,
        priority: noticePriSel.value,
        active: true
      });
    }
    const removedSet = new Set(st.removedSharedIds || []);
    const customShared = Object.values(st.customPlaces || {}).map(p => ({
      id: p.id, name: p.name, cat: p.cat, region: p.region, day: findPlaceAssignedDay(p.id),
      hours: p.hours, familyFit: p.familyFit, tip: p.tip, mapUrl: p.mapUrl,
      lat: p.lat, lng: p.lng, x: p.x, y: p.y
    }));
    const existingSharedIds = new Set(customShared.map(p => p.id));
    const mergedPlaces = [
      ...(curFeed.addedPlaces || [])
        .filter(p => !existingSharedIds.has(p.id) && !removedSet.has(p.id))
        .map(p => ({ ...p, day: findPlaceAssignedDay(p.id) })),
      ...customShared
    ];
    const activePlan = getActivePlan();
    const normalizedPlan = {};
    for (let d = 1; d <= 6; d++) {
      const k = String(d);
      normalizedPlan[k] = Array.isArray(activePlan[k]) ? activePlan[k].slice() : [];
    }
    return {
      version: 'v27',
      updatedAt: new Date().toISOString().slice(0, 10),
      notices,
      addedPlaces: mergedPlaces,
      plan: normalizedPlan
    };
  };

  noticeJsonArea.value = JSON.stringify(buildFeedPayload(), null, 2);

  const hasDraft = hasUnpublishedAdminChanges();
  const draftBadge = el('span', {
    id: 'adminDraftStatusBadge',
    className: `inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-extrabold border ${hasDraft ? 'bg-amber-50 text-amber-900 border-amber-300' : 'bg-emerald-50 text-emerald-800 border-emerald-200'}`,
    text: hasDraft ? '📝 미발행 일정/장소 변경 있음 — 발행 시 가족 전체에 반영' : '✅ 공식 일정·장소와 동기화됨'
  });

  const publishBtn = el('button', {
    type: 'button',
    className: 'px-4 py-2 rounded-xl bg-sunset-700 hover:bg-sunset-800 disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-extrabold min-h-[44px]',
    text: '🚀 GitHub 1클릭 발행',
    onClick: async () => {
      if (publishBtn.disabled) return;
      const typed = patInp.value.trim();
      const token = typed || getRamPat() || '';
      if (typed) {
        setRamPat(typed);
        patInp.value = '';
        patInp.placeholder = '세션에 토큰 보관 중 (변경 시에만 재입력)';
      }
      const payload = buildFeedPayload();
      const extraBlockedTerms = collectSensitiveBookingTerms(snap);
      publishBtn.disabled = true;
      publishBtn.textContent = '⏳ 발행 중...';
      try {
        const res = await githubPublisher.publishFeed(
          token,
          payload,
          'chore: update season4 notices, plan & shared places',
          { extraBlockedTerms }
        );
        if (res.ok) {
          setNoticeFeed(payload);
          clearAdminDraftAfterPublish();
          noticeTitleInp.value = '';
          noticeBodyInp.value = '';
          renderBudgetAdmin(container, onVisibilityChanged);
          if (typeof onVisibilityChanged === 'function') onVisibilityChanged();
          showToast('GitHub season4/data.json 발행 완료! 잠시 후 가족 앱에 반영됩니다.', 5000);
        } else {
          showToast(res.error || '발행 실패', 4500);
        }
      } finally {
        if (publishBtn.isConnected) {
          publishBtn.disabled = false;
          publishBtn.textContent = '🚀 GitHub 1클릭 발행';
        }
      }
    }
  });

  const publishCard = el('section', { className: 'bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-3' }, [
    el('div', { className: 'flex flex-wrap items-center justify-between gap-2' }, [
      el('h3', { className: 'text-base font-extrabold text-slate-900', text: '📢 공지 · 공식 일정 · 추가 장소 data.json 발행 도구' }),
      draftBadge
    ]),
    el('p', { className: 'text-xs text-slate-600 break-keep', text: '기본은 JSON 복사 후 GitHub 반영이며, Fine-grained PAT(단일 저장소 · Contents Read/Write · 만료 2027-02-28) 입력 시 바로 커밋할 수 있습니다. 일정(plan)·추가 장소·공지사항이 한 번에 반영되며 토큰은 잠금 시 즉시 폐기됩니다.' }),
    el('div', { className: 'grid grid-cols-1 sm:grid-cols-3 gap-2' }, [
      el('div', { className: 'sm:col-span-2' }, [noticeTitleInp]),
      noticePriSel
    ]),
    noticeBodyInp,
    el('div', { className: 'flex flex-wrap gap-2' }, [
      el('button', {
        id: 'previewFeedJsonBtn',
        type: 'button',
        className: 'px-3.5 py-2 rounded-xl bg-ocean-700 text-white text-xs font-extrabold min-h-[42px]',
        text: '🧩 JSON 생성 미리보기',
        onClick: () => {
          const check = validatePublishPayload(buildFeedPayload(), { extraBlockedTerms: collectSensitiveBookingTerms(snap) });
          if (!check.ok) { showToast(check.error, 4500); return; }
          noticeJsonArea.value = check.serialized;
          showToast('스키마·보안 검증 통과 JSON을 생성했습니다.');
        }
      }),
      el('button', {
        type: 'button',
        className: 'px-3.5 py-2 rounded-xl bg-slate-800 text-white text-xs font-extrabold min-h-[42px]',
        text: '📋 JSON 복사',
        onClick: () => copyText(noticeJsonArea.value, 'data.json')
      })
    ]),
    noticeJsonArea,
    el('div', { className: 'flex flex-wrap gap-2 pt-2 border-t border-slate-100' }, [
      patInp,
      publishBtn
    ])
  ]);

  // ===== Passphrase Re-encryption Tool (A13) =====
  const newFamPwInp = el('input', { type: 'password', autocomplete: 'new-password', placeholder: '새 가족 암호 (영문+숫자 8자+)', className: 'flex-1 min-w-[160px] px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-xs min-h-[44px]' });
  const newVaultPwInp = el('input', { type: 'password', autocomplete: 'new-password', placeholder: '새 총무 암호 (영문+숫자 8자+)', className: 'flex-1 min-w-[160px] px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-xs min-h-[44px]' });

  const reencryptCard = el('section', { className: 'bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-3' }, [
    el('h3', { className: 'text-base font-extrabold text-slate-900', text: '🔑 암호 재암호화 도구 (family.enc.json / vault.enc.json)' }),
    el('p', { className: 'text-xs text-slate-600 break-keep', text: '새 암호를 지정하면 PBKDF2 600,000회 + 새 16B salt + 새 12B IV로 재암호화된 JSON 파일을 내려받습니다. GitHub season4/data/ 폴더에 교체 커밋하세요.' }),
    el('div', { className: 'flex flex-wrap gap-2' }, [
      newFamPwInp,
      el('button', {
        type: 'button',
        className: 'px-3.5 py-2 rounded-xl bg-ocean-700 text-white text-xs font-extrabold min-h-[44px]',
        text: 'family.enc.json 생성',
        onClick: async () => {
          const res = await reencryptFamilyEnvelope(newFamPwInp.value);
          if (!res.ok) { showToast(res.error); return; }
          triggerDownload(JSON.stringify(res.envelope, null, 2) + '\n', 'family.enc.json', 'application/json');
          newFamPwInp.value = '';
          showToast('새 family.enc.json 생성 완료!');
        }
      })
    ]),
    el('div', { className: 'flex flex-wrap gap-2' }, [
      newVaultPwInp,
      el('button', {
        type: 'button',
        className: 'px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-extrabold min-h-[44px]',
        text: 'vault.enc.json 생성',
        onClick: async () => {
          const res = await reencryptVaultEnvelope(newVaultPwInp.value);
          if (!res.ok) { showToast(res.error); return; }
          triggerDownload(JSON.stringify(res.envelope, null, 2) + '\n', 'vault.enc.json', 'application/json');
          newVaultPwInp.value = '';
          showToast('새 vault.enc.json 생성 완료!');
        }
      })
    ])
  ]);

  protectedBody.append(headerCard, table1, table2, table3, table4, publishCard, reencryptCard);
  container.appendChild(protectedBody);
}

function renderLockCard(container, onVisibilityChanged) {
  const errBox = el('p', {
    id: 'budgetLockError',
    role: 'alert',
    className: 'hidden text-xs sm:text-sm font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5 text-center'
  });

  const pwInput = el('input', {
    id: 'budgetPassInput',
    type: 'password',
    name: 'password',
    autocomplete: 'current-password',
    enterkeyhint: 'done',
    placeholder: '총무 예산 암호 입력 (영문+숫자 8자+)',
    className: 'w-full px-4 py-3 rounded-2xl border-2 border-slate-300 bg-white text-base font-bold text-slate-900 focus:outline-none focus:border-ocean-700 min-h-[50px]'
  });

  const unlockBtn = el('button', {
    id: 'budgetUnlockBtn',
    type: 'submit',
    className: 'w-full py-3.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-base font-extrabold min-h-[50px]',
    text: '🔓 잠금 해제'
  });

  const form = el('form', {
    autocomplete: 'on',
    className: 'space-y-3.5',
    onSubmit: async (e) => {
      e.preventDefault();
      errBox.classList.add('hidden');
      unlockBtn.disabled = true;
      unlockBtn.textContent = '복호화 중...';
      try {
        const res = await unlockVault(pwInput.value);
        if (res.ok) {
          pwInput.value = '';
          renderBudgetAdmin(container, onVisibilityChanged);
          if (typeof onVisibilityChanged === 'function') onVisibilityChanged();
          showToast('총무 금고 및 관리자 편집 모드가 해제되었습니다.');
        } else {
          errBox.textContent = res.error || '암호가 일치하지 않습니다.';
          errBox.classList.remove('hidden');
        }
      } finally {
        unlockBtn.disabled = false;
        unlockBtn.textContent = '🔓 잠금 해제';
      }
    }
  }, [
    el('input', {
      type: 'text',
      name: 'username',
      autocomplete: 'username',
      value: 'mango-s4-treasurer',
      readOnly: true,
      tabIndex: '-1',
      className: 'sr-only',
      'aria-hidden': 'true'
    }),
    pwInput,
    errBox,
    unlockBtn
  ]);

  const card = el('div', { className: 'max-w-md mx-auto bg-white rounded-3xl border border-slate-200 shadow-lg p-6 space-y-4 my-6' }, [
    el('div', { className: 'text-center space-y-1.5' }, [
      el('div', { className: 'w-14 h-14 rounded-2xl bg-slate-900 text-white text-2xl flex items-center justify-center mx-auto shadow-md', text: '🔒' }),
      el('h2', { className: 'text-xl font-extrabold text-slate-900', text: '총무 전용 예산 금고 · 관리자 모드' }),
      el('p', { className: 'text-xs sm:text-sm text-slate-600 break-keep', text: '예산·환전·실지출 내역 조회와 공식 일정·장소 추가/수정 권한이 동시에 열립니다. 총무 암호를 입력해 복호화하세요.' })
    ]),
    form
  ]);

  // Empty placeholder ensures #budgetProtectedBody exists nowhere with data while locked
  container.appendChild(card);
}
