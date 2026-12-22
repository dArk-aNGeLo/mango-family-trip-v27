/**
 * Driver Card (A10): high-contrast Vietnamese address full-screen modal
 * with lang="vi" font stack, Grab copy button, and Wake Lock support.
 */

import { el } from '../core/dom.js';
import { copyText, openModal } from './ui-helpers.js';

let activeWakeLock = null;

async function acquireWakeLock() {
  try {
    if (navigator.wakeLock && typeof navigator.wakeLock.request === 'function') {
      activeWakeLock = await navigator.wakeLock.request('screen');
    }
  } catch {}
}

function releaseWakeLock() {
  try {
    if (activeWakeLock && typeof activeWakeLock.release === 'function') {
      activeWakeLock.release().catch(() => {});
    }
  } catch {}
  activeWakeLock = null;
}

export function openDriverCard({ koName, vietName, vietAddress, note = '' }) {
  const displayVietName = vietName || koName || 'Phú Quốc';
  const displayAddr = vietAddress || displayVietName;
  acquireWakeLock();

  let closeFn = null;
  const dialog = el('div', {
    className: 'w-full sm:max-w-lg bg-white text-black rounded-t-3xl sm:rounded-3xl p-6 sm:p-7 shadow-2xl border-2 border-black space-y-5 max-h-[90dvh] overflow-y-auto'
  }, [
    el('div', { className: 'flex items-center justify-between gap-2' }, [
      el('span', {
        className: 'px-3 py-1 rounded-full bg-slate-900 text-white text-xs font-extrabold shrink-0 whitespace-nowrap',
        text: '🚖 기사님 보여주기 카드'
      }),
      el('span', {
        className: 'text-xs font-bold text-slate-600 text-right break-keep',
        text: koName || ''
      })
    ]),
    el('div', { className: 'driver-card-vi space-y-3 border-y-2 border-black py-5', lang: 'vi' }, [
      el('p', {
        className: 'text-base font-bold text-slate-800',
        text: 'Xin vui lòng đưa tôi đến địa chỉ này. Cảm ơn!'
      }),
      el('h2', {
        className: 'text-3xl font-black leading-tight break-words text-black',
        text: displayVietName
      }),
      el('p', {
        className: 'text-xl font-bold leading-snug break-words text-black',
        text: displayAddr
      })
    ]),
    note ? el('div', {
      className: 'rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 text-sm font-semibold text-amber-950 break-keep',
      text: '💡 참고: ' + note
    }) : null,
    el('div', { className: 'grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1' }, [
      el('button', {
        type: 'button',
        className: 'py-3.5 px-4 rounded-2xl bg-ocean-700 hover:bg-ocean-800 text-white text-base font-extrabold min-h-[52px]',
        text: '📋 그랩(Grab)용 주소 복사',
        onClick: () => copyText(`${displayVietName}, ${displayAddr}`, '베트남어 주소')
      }),
      el('button', {
        type: 'button',
        className: 'py-3.5 px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-base font-extrabold min-h-[52px]',
        text: '닫기',
        onClick: () => closeFn && closeFn()
      })
    ])
  ]);

  closeFn = openModal('driverCardModal', dialog, releaseWakeLock);
}
