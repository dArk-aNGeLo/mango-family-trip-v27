/**
 * Notices modal & unread badge system fed by ./data.json.
 * Strictly renders title/body via textContent + CSS whitespace-pre-line (zero XSS).
 */

import { el } from '../core/dom.js';
import { getNoticeFeed, getUnreadNotices, markNoticeRead, markAllNoticesRead } from '../state/store.js';
import { openModal } from './ui-helpers.js';

function priorityBadge(priority) {
  if (priority === 'urgent') {
    return el('span', { className: 'px-2 py-0.5 rounded-full bg-rose-700 text-white text-[11px] font-extrabold', text: '긴급' });
  }
  if (priority === 'info') {
    return el('span', { className: 'px-2 py-0.5 rounded-full bg-sky-700 text-white text-[11px] font-extrabold', text: '안내' });
  }
  return el('span', { className: 'px-2 py-0.5 rounded-full bg-ocean-700 text-white text-[11px] font-extrabold', text: '공지' });
}

export function updateNoticeBadge() {
  const badge = document.getElementById('noticeUnreadBadge');
  if (!badge) return;
  const count = getUnreadNotices().length;
  if (count > 0) {
    badge.textContent = String(count);
    badge.classList.remove('hidden');
  } else {
    badge.textContent = '0';
    badge.classList.add('hidden');
  }
}

export function openNoticesModal(onlyUnread = false) {
  const feed = getNoticeFeed();
  const list = onlyUnread
    ? getUnreadNotices()
    : (feed.notices || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  let closeFn = null;
  const bodyItems = list.length
    ? list.map(n => el('div', {
        className: `rounded-2xl p-4 border space-y-2 ${n.priority === 'urgent' ? 'bg-rose-50 border-rose-200' : 'bg-slate-50 border-slate-200'}`
      }, [
        el('div', { className: 'flex items-center justify-between gap-2' }, [
          el('div', { className: 'flex items-center gap-2' }, [
            priorityBadge(n.priority),
            el('span', { className: 'text-xs font-bold text-slate-600', text: n.date || '' })
          ]),
          !n.active ? el('span', { className: 'text-[11px] font-semibold text-slate-500', text: '종료됨' }) : null
        ]),
        el('h3', { className: 'text-base font-extrabold text-slate-900 break-keep', text: n.title }),
        el('p', { className: 'text-sm text-slate-800 whitespace-pre-line leading-relaxed break-keep', text: n.body }),
        onlyUnread ? el('div', { className: 'flex justify-end pt-1' }, [
          el('button', {
            type: 'button',
            className: 'px-3.5 py-2 rounded-xl bg-ocean-700 hover:bg-ocean-800 text-white text-xs font-extrabold min-h-[40px]',
            text: '확인 완료',
            onClick: () => {
              markNoticeRead(n.id);
              updateNoticeBadge();
              if (getUnreadNotices().length === 0 && closeFn) closeFn();
              else openNoticesModal(true);
            }
          })
        ]) : null
      ]))
    : [el('div', {
        className: 'text-center py-8 text-sm text-slate-600 font-semibold',
        text: '현재 등록된 공지사항이 없습니다.'
      })];

  const dialog = el('div', {
    className: 'w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl border border-slate-200 space-y-4 max-h-[85dvh] overflow-y-auto'
  }, [
    el('div', { className: 'flex items-center justify-between gap-2 border-b border-slate-200 pb-3' }, [
      el('h2', {
        className: 'text-lg font-extrabold text-slate-900',
        text: onlyUnread ? '📢 새 여행 공지 확인' : '🔔 전체 공지 이력'
      }),
      el('button', {
        type: 'button',
        className: 'px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-extrabold min-h-[44px] min-w-[44px]',
        text: '닫기',
        onClick: () => closeFn && closeFn()
      })
    ]),
    el('div', { className: 'space-y-3' }, bodyItems),
    onlyUnread && list.length > 0 ? el('button', {
      type: 'button',
      className: 'w-full py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-extrabold min-h-[48px]',
      text: '모두 확인 완료 (닫기)',
      onClick: () => {
        markAllNoticesRead();
        updateNoticeBadge();
        if (closeFn) closeFn();
      }
    }) : null
  ]);

  closeFn = openModal('noticesModal', dialog);
}

export function maybeAutoPopupNotices() {
  updateNoticeBadge();
  const unread = getUnreadNotices();
  if (unread.length > 0) {
    openNoticesModal(true);
  }
}
