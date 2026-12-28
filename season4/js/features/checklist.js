/**
 * Pre-departure Checklist tab:
 * - Unified persistence key (mango_s4_state_v27)
 * - Team filters (전체 / 부산팀 / 서울팀 / 내 추가)
 * - Personal custom checklist items stored strictly on this device
 */

import { el, clear } from '../core/dom.js';
import {
  getFamilyData,
  getState,
  persistState,
  emit,
  addCustomChecklistItem,
  deleteCustomChecklistItem
} from '../state/store.js';
import { showToast } from './ui-helpers.js';

const BUILTIN_TEAM_MAP = Object.freeze({
  c4: 'seoul'
});

const TEAM_LABELS = Object.freeze({
  all: '공통',
  busan: '부산팀',
  seoul: '서울팀'
});

function getItemTeam(item) {
  if (item?.team === 'busan' || item?.team === 'seoul') return item.team;
  return BUILTIN_TEAM_MAP[item?.id] || 'all';
}

function getAllChecklistEntries(family, st) {
  const builtin = (family?.checklistGroups || []).flatMap(g => g.items || []);
  const custom = Array.isArray(st?.customChecklist) ? st.customChecklist : [];
  return [...builtin, ...custom];
}

export function updateChecklistBadge() {
  const family = getFamilyData();
  const badge = document.getElementById('navCheckBadge');
  if (!family || !badge) return;
  const st = getState();
  const items = getAllChecklistEntries(family, st);
  const done = items.filter(i => st.checked[i.id]).length;
  badge.textContent = `${done}/${items.length}`;
}

export function renderChecklist(container) {
  const family = getFamilyData();
  if (!container || !family) return;
  clear(container);

  const st = getState();
  const groups = family.checklistGroups || [];
  const customItems = Array.isArray(st.customChecklist) ? st.customChecklist : [];
  const allItems = getAllChecklistEntries(family, st);
  const doneCount = allItems.filter(i => st.checked[i.id]).length;
  const pct = allItems.length ? Math.round((doneCount / allItems.length) * 100) : 0;
  const filter = st.checklistFilter || 'all';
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
      showToast('체크 상태를 초기화했습니다.');
    }
  });

  const barFill = el('div', {
    className: 'h-full bg-gradient-to-r from-ocean-600 to-emerald-500 transition-all duration-300',
    style: { width: `${pct}%` }
  });

  const filters = [
    { id: 'all', label: '전체' },
    { id: 'busan', label: '✈️ 부산팀' },
    { id: 'seoul', label: '✈️ 서울팀' },
    { id: 'custom', label: `🧳 내 추가 (${customItems.length})` }
  ];

  const filterBar = el('div', { className: 'flex flex-wrap gap-1.5 pt-1' },
    filters.map(f => el('button', {
      type: 'button',
      dataset: { chkFilter: f.id },
      className: `px-3 py-2 rounded-full text-xs font-extrabold min-h-[38px] transition ${filter === f.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`,
      text: f.label,
      onClick: () => {
        st.checklistFilter = f.id;
        renderChecklist(container);
      }
    }))
  );

  const summary = el('div', { className: 'bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-3' }, [
    el('div', { className: 'flex flex-wrap items-center justify-between gap-2' }, [
      el('div', {}, [
        el('h2', { className: 'text-lg font-extrabold text-slate-900', text: '✅ 출발 전 필수 체크리스트' }),
        el('p', { className: 'text-xs text-slate-600 break-keep', text: '체크 상태와 개인 준비물은 이 기기에만 안전하게 저장됩니다.' })
      ]),
      el('div', { className: 'flex items-center gap-2.5' }, [
        el('span', { className: 'text-sm font-extrabold text-ocean-800 tabular-nums', text: `${doneCount} / ${allItems.length} 완료 (${pct}%)` }),
        resetBtn
      ])
    ]),
    el('div', { className: 'w-full h-3 bg-slate-100 rounded-full overflow-hidden' }, [barFill]),
    filterBar
  ]);

  const matchesFilter = (item) => {
    if (filter === 'all') return true;
    if (filter === 'custom') return false;
    const t = getItemTeam(item);
    return t === 'all' || t === filter;
  };

  const groupCards = filter === 'custom' ? [] : groups.map(g => {
    const visibleItems = (g.items || []).filter(matchesFilter);
    if (!visibleItems.length) return null;
    return el('div', { className: 'bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-2.5' }, [
      el('h3', { className: 'text-sm font-extrabold text-slate-900 pb-1 border-b border-slate-100', text: g.group }),
      el('div', { className: 'space-y-1.5' },
        visibleItems.map(item => {
          const isDone = Boolean(st.checked[item.id]);
          const team = getItemTeam(item);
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
            el('div', { className: 'min-w-0 flex-1 flex flex-wrap items-center gap-1.5' }, [
              team !== 'all' ? el('span', {
                className: `px-2 py-0.5 rounded-full text-[11px] font-extrabold shrink-0 ${team === 'seoul' ? 'bg-sunset-100 text-sunset-800' : 'bg-ocean-100 text-ocean-800'}`,
                text: TEAM_LABELS[team]
              }) : null,
              el('span', {
                className: `text-xs sm:text-sm leading-relaxed break-keep ${isDone ? 'line-through text-slate-500' : 'text-slate-900 font-semibold'}`,
                text: item.text
              })
            ])
          ]);
        })
      )
    ]);
  }).filter(Boolean);

  // Personal custom checklist add form + list
  const defaultTeam = (st.teamProfile === 'busan' || st.teamProfile === 'seoul') ? st.teamProfile : 'all';
  const customInput = el('input', {
    id: 'customCheckInput',
    type: 'text',
    maxlength: '100',
    placeholder: '예: 부모님 혈압약, 아이 튜브, 선풍기...',
    className: 'flex-1 min-w-[170px] px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-sm min-h-[44px]'
  });
  const customTeamSel = el('select', {
    id: 'customCheckTeamSel',
    'aria-label': '준비물 대상 팀',
    className: 'px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-base sm:text-xs font-extrabold min-h-[44px]'
  }, [
    el('option', { value: 'all', text: '공통', selected: defaultTeam === 'all' }),
    el('option', { value: 'busan', text: '부산팀', selected: defaultTeam === 'busan' }),
    el('option', { value: 'seoul', text: '서울팀', selected: defaultTeam === 'seoul' })
  ]);

  const handleAdd = () => {
    const val = customInput.value.trim();
    if (!val) {
      showToast('추가할 준비물 이름을 입력해 주세요.');
      customInput.focus();
      return;
    }
    const added = addCustomChecklistItem(val, customTeamSel.value);
    if (!added) {
      showToast('개인 준비물은 최대 30개까지 추가할 수 있습니다.');
      return;
    }
    showToast('내 기기 개인 준비물을 추가했습니다.');
    renderChecklist(container);
  };

  customInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAdd();
    }
  });

  const visibleCustom = customItems.filter(it => filter === 'all' || filter === 'custom' || it.team === 'all' || it.team === filter);
  const customCard = el('div', { className: 'bg-white rounded-2xl p-4 sm:p-5 border border-ocean-200 shadow-sm space-y-3' }, [
    el('div', { className: 'flex items-center justify-between gap-2' }, [
      el('h3', { className: 'text-sm font-extrabold text-ocean-900', text: '🧳 내 기기 개인 준비물' }),
      el('span', { className: 'text-[11px] font-bold text-slate-600', text: '공식 목록에 영향 없음' })
    ]),
    el('div', { className: 'flex flex-wrap gap-2' }, [
      customInput,
      customTeamSel,
      el('button', {
        id: 'customCheckAddBtn',
        type: 'button',
        className: 'px-4 py-2 rounded-xl bg-ocean-700 hover:bg-ocean-800 text-white text-xs sm:text-sm font-extrabold min-h-[44px] shrink-0',
        text: '+ 추가',
        onClick: handleAdd
      })
    ]),
    visibleCustom.length ? el('div', { className: 'space-y-1.5 pt-1' },
      visibleCustom.map(item => {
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
        return el('div', {
          className: `flex items-center gap-2 p-2.5 rounded-xl border ${isDone ? 'bg-ocean-50/70 border-ocean-200' : 'bg-slate-50 border-slate-200'}`
        }, [
          el('label', { className: 'flex items-start gap-2.5 flex-1 min-w-0 cursor-pointer min-h-[36px]' }, [
            chk,
            el('div', { className: 'min-w-0 flex-1 flex flex-wrap items-center gap-1.5' }, [
              el('span', {
                className: `px-2 py-0.5 rounded-full text-[11px] font-extrabold shrink-0 ${item.team === 'seoul' ? 'bg-sunset-100 text-sunset-800' : (item.team === 'busan' ? 'bg-ocean-100 text-ocean-800' : 'bg-slate-200 text-slate-700')}`,
                text: TEAM_LABELS[item.team] || '공통'
              }),
              el('span', {
                className: `text-xs sm:text-sm break-keep ${isDone ? 'line-through text-slate-500' : 'text-slate-900 font-semibold'}`,
                text: item.text
              })
            ])
          ]),
          el('button', {
            type: 'button',
            'aria-label': `${item.text} 삭제`,
            className: 'w-9 h-9 rounded-lg bg-white hover:bg-rose-50 border border-slate-200 text-rose-700 font-extrabold shrink-0',
            text: '×',
            onClick: () => {
              deleteCustomChecklistItem(item.id);
              renderChecklist(container);
              showToast('개인 준비물을 삭제했습니다.');
            }
          })
        ]);
      })
    ) : el('p', { className: 'text-xs text-slate-500 text-center py-2', text: '아직 직접 추가한 개인 준비물이 없습니다.' })
  ]);

  container.append(summary, ...groupCards, customCard);
}
