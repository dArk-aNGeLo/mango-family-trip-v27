/**
 * Pre-departure Checklist tab (single unified persistence key fix!).
 */

import { el, clear } from '../core/dom.js';
import { getFamilyData, getState, persistState, emit } from '../state/store.js';
import { showToast } from './ui-helpers.js';

export function updateChecklistBadge() {
  const family = getFamilyData();
  const badge = document.getElementById('navCheckBadge');
  if (!family || !badge) return;
  const st = getState();
  const items = (family.checklistGroups || []).flatMap(g => g.items || []);
  const done = items.filter(i => st.checked[i.id]).length;
  badge.textContent = `${done}/${items.length}`;
}

export function renderChecklist(container) {
  const family = getFamilyData();
  if (!container || !family) return;
  clear(container);

  const st = getState();
  const groups = family.checklistGroups || [];
  const allItems = groups.flatMap(g => g.items || []);
  const doneCount = allItems.filter(i => st.checked[i.id]).length;
  const pct = allItems.length ? Math.round((doneCount / allItems.length) * 100) : 0;
  updateChecklistBadge();

  let confirmReset = false;
  const resetBtn = el('button', {
    type: 'button',
    className: 'px-3 py-2 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-xs font-extrabold text-slate-700 min-h-[40px]',
    text: '초기화',
    onClick: () => {
      if (!confirmReset) {
        confirmReset = true;
        resetBtn.textContent = '정말 초기화? (재클릭)';
        resetBtn.className = 'px-3 py-2 rounded-xl bg-rose-700 text-white text-xs font-extrabold min-h-[40px]';
        setTimeout(() => {
          confirmReset = false;
          resetBtn.textContent = '초기화';
          resetBtn.className = 'px-3 py-2 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-xs font-extrabold text-slate-700 min-h-[40px]';
        }, 4000);
        return;
      }
      st.checked = {};
      persistState();
      emit('checklist');
      renderChecklist(container);
      showToast('체크리스트를 초기화했습니다.');
    }
  });

  // Progress bar uses CSSOM width (CSP style-src 'self' compliant!)
  const barFill = el('div', {
    className: 'h-full bg-gradient-to-r from-ocean-600 to-emerald-500 transition-all duration-300',
    style: { width: `${pct}%` }
  });

  const summary = el('div', { className: 'bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-3' }, [
    el('div', { className: 'flex flex-wrap items-center justify-between gap-2' }, [
      el('div', {}, [
        el('h2', { className: 'text-lg font-extrabold text-slate-900', text: '✅ 출발 전 필수 체크리스트' }),
        el('p', { className: 'text-xs text-slate-600', text: '체크 상태는 이 기기에 자동 저장됩니다.' })
      ]),
      el('div', { className: 'flex items-center gap-2.5' }, [
        el('span', { className: 'text-sm font-extrabold text-ocean-800 tabular-nums', text: `${doneCount} / ${allItems.length} 완료 (${pct}%)` }),
        resetBtn
      ])
    ]),
    el('div', { className: 'w-full h-3 bg-slate-100 rounded-full overflow-hidden' }, [barFill])
  ]);

  const groupCards = groups.map(g => el('div', { className: 'bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-2.5' }, [
    el('h3', { className: 'text-sm font-extrabold text-slate-900 pb-1 border-b border-slate-100', text: g.group }),
    el('div', { className: 'space-y-1.5' },
      (g.items || []).map(item => {
        const isDone = Boolean(st.checked[item.id]);
        const chk = el('input', {
          type: 'checkbox',
          checked: isDone,
          className: 'mt-0.5 w-5 h-5 rounded accent-teal-700 shrink-0',
          onChange: (e) => {
            st.checked[item.id] = e.target.checked;
            persistState();
            emit('checklist');
            renderChecklist(container);
          }
        });
        return el('label', {
          className: `flex items-start gap-3 p-2.5 rounded-xl cursor-pointer min-h-[44px] ${isDone ? 'bg-ocean-50/70' : 'hover:bg-slate-50'}`
        }, [
          chk,
          el('span', {
            className: `text-xs sm:text-sm leading-relaxed break-keep ${isDone ? 'line-through text-slate-500' : 'text-slate-900 font-semibold'}`,
            text: item.text
          })
        ]);
      })
    )
  ]));

  container.append(summary, ...groupCards);
}
