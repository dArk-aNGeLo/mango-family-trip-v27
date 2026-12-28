/**
 * Shared utility helpers for copy-to-clipboard (iOS fallback safe) and toast/modal UI.
 */

import { el, clear } from '../core/dom.js';

let toastTimer = null;

export function showToast(msg, durationMs = 2600) {
  const box = document.getElementById('toast');
  if (!box) return;
  box.textContent = String(msg || '');
  box.classList.remove('opacity-0', 'pointer-events-none');
  box.classList.add('opacity-100');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    box.classList.remove('opacity-100');
    box.classList.add('opacity-0', 'pointer-events-none');
  }, durationMs);
}

function fallbackCopy(text, label) {
  const ta = document.createElement('textarea');
  ta.value = String(text ?? '');
  ta.readOnly = true;
  ta.setAttribute('aria-hidden', 'true');
  ta.className = 'fixed opacity-0 pointer-events-none top-0 left-0';
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  try {
    ta.setSelectionRange(0, 999999);
    document.execCommand('copy');
    showToast(`${label} 복사 완료!`);
  } catch {
    showToast('복사에 실패했습니다. 길게 눌러 직접 복사해 주세요.');
  }
  document.body.removeChild(ta);
}

export function copyText(text, label = '내용') {
  const val = String(text ?? '');
  if (!val) {
    showToast('복사할 내용이 없습니다.');
    return;
  }
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard.writeText(val)
      .then(() => showToast(`${label} 복사 완료!`))
      .catch(() => fallbackCopy(val, label));
  } else {
    fallbackCopy(val, label);
  }
}

const activeModalCleanups = new Map();
const activeModalPrevFocus = new Map();

export function openModal(modalId, contentNode, onClose = null) {
  const prevCleanup = activeModalCleanups.get(modalId);
  if (typeof prevCleanup === 'function') {
    prevCleanup();
    activeModalCleanups.delete(modalId);
  } else {
    const prevEl = typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    activeModalPrevFocus.set(modalId, prevEl);
  }

  let backdrop = document.getElementById(modalId);
  if (!backdrop) {
    backdrop = el('div', {
      id: modalId,
      role: 'dialog',
      'aria-modal': 'true',
      className: 'fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4'
    });
    document.body.appendChild(backdrop);
  }
  clear(backdrop);
  backdrop.appendChild(contentNode);
  backdrop.classList.remove('hidden');
  backdrop.classList.add('flex');

  const close = () => {
    const cleanup = activeModalCleanups.get(modalId);
    if (typeof cleanup === 'function') cleanup();
    activeModalCleanups.delete(modalId);
    const prevFocus = activeModalPrevFocus.get(modalId) || null;
    activeModalPrevFocus.delete(modalId);
    backdrop.classList.add('hidden');
    backdrop.classList.remove('flex');
    clear(backdrop);
    try { prevFocus?.focus?.(); } catch {}
    if (typeof onClose === 'function') onClose();
  };

  const onKey = (e) => {
    if (e.key === 'Escape') close();
  };

  backdrop.onclick = (e) => {
    if (e.target === backdrop) close();
  };
  activeModalCleanups.set(modalId, () => document.removeEventListener('keydown', onKey));
  document.addEventListener('keydown', onKey);
  return close;
}
