/**
 * Offline Vietnamese phrasebook modal & high-contrast flashcard modal.
 * Zero external APIs, zero innerHTML, Wake Lock enabled while showing a phrase card.
 */

import { el } from '../core/dom.js';
import { PHRASE_CATEGORIES, VIET_PHRASES } from '../data/viet-phrases.js';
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

export function openPhraseFlashcard(phrase, onBackToList = null) {
  if (!phrase) return;
  acquireWakeLock();
  let closeFn = null;

  const dialog = el('div', {
    className: 'w-full sm:max-w-lg bg-white text-black rounded-t-3xl sm:rounded-3xl p-6 sm:p-7 shadow-2xl border-2 border-black space-y-5 max-h-[90dvh] overflow-y-auto'
  }, [
    el('div', { className: 'flex items-center justify-between gap-2' }, [
      el('span', {
        className: 'px-3 py-1 rounded-full bg-slate-900 text-white text-xs font-extrabold shrink-0',
        text: '🗣️ 현지 보여주기 카드'
      }),
      el('span', {
        className: 'text-xs font-bold text-slate-600 text-right break-keep',
        text: phrase.note || ''
      })
    ]),
    el('div', { className: 'driver-card-vi space-y-4 border-y-2 border-black py-6', lang: 'vi' }, [
      el('h2', {
        className: 'text-3xl font-black leading-tight break-words text-black',
        text: phrase.vi
      }),
      el('p', {
        className: 'text-lg font-extrabold text-slate-800 break-keep',
        text: `(${phrase.pron})`
      })
    ]),
    el('div', { className: 'rounded-2xl bg-ocean-50 border border-ocean-200 px-4 py-3 text-base font-extrabold text-ocean-950 break-keep' }, [
      `뜻: ${phrase.ko}`
    ]),
    el('div', { className: 'grid grid-cols-1 sm:grid-cols-2 gap-2.5' }, [
      el('button', {
        type: 'button',
        className: 'py-3.5 px-4 rounded-2xl bg-ocean-700 hover:bg-ocean-800 text-white text-base font-extrabold min-h-[52px]',
        text: '📋 베트남어 복사',
        onClick: () => copyText(phrase.vi, '베트남어 문장')
      }),
      el('button', {
        type: 'button',
        className: 'py-3.5 px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-base font-extrabold min-h-[52px]',
        text: onBackToList ? '← 목록으로' : '닫기',
        onClick: () => {
          if (closeFn) closeFn();
          if (onBackToList) onBackToList();
        }
      })
    ])
  ]);

  closeFn = openModal('phraseFlashModal', dialog, releaseWakeLock);
}

export function openPhrasebookModal(initialCat = 'restaurant') {
  let activeCat = PHRASE_CATEGORIES.some(c => c.id === initialCat) ? initialCat : 'restaurant';
  let closeFn = null;

  const renderBody = () => {
    const list = VIET_PHRASES.filter(p => p.cat === activeCat);
    const catBar = el('div', { className: 'flex gap-1.5 overflow-x-auto no-scrollbar pb-1' },
      PHRASE_CATEGORIES.map(c => el('button', {
        type: 'button',
        dataset: { phraseCat: c.id },
        className: `px-3 py-2 rounded-full text-xs font-extrabold whitespace-nowrap min-h-[40px] shrink-0 transition ${activeCat === c.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`,
        text: c.label,
        onClick: () => {
          activeCat = c.id;
          closeFn = openModal('phrasebookModal', renderBody());
        }
      }))
    );

    const rows = list.map(p => el('button', {
      type: 'button',
      className: 'w-full text-left p-4 rounded-2xl bg-slate-50 hover:bg-ocean-50 border border-slate-200 space-y-1 transition min-h-[56px]',
      onClick: () => openPhraseFlashcard(p, () => openPhrasebookModal(activeCat))
    }, [
      el('div', { className: 'flex items-start justify-between gap-2' }, [
        el('div', { className: 'text-sm sm:text-base font-extrabold text-slate-900 break-keep', text: p.ko }),
        el('span', { className: 'text-xs font-extrabold text-ocean-700 shrink-0', text: '크게 ›' })
      ]),
      el('div', { className: 'driver-card-vi text-sm font-bold text-ocean-800 break-words', lang: 'vi', text: p.vi }),
      el('div', { className: 'text-xs text-slate-600', text: `발음: ${p.pron}${p.note ? ` · ${p.note}` : ''}` })
    ]));

    return el('div', {
      className: 'w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl border border-slate-200 space-y-4 max-h-[86dvh] overflow-y-auto'
    }, [
      el('div', { className: 'flex items-center justify-between gap-2 border-b border-slate-200 pb-3' }, [
        el('div', {}, [
          el('h2', { className: 'text-lg font-extrabold text-slate-900', text: '🗣️ 오프라인 베트남어 회화 카드' }),
          el('p', { className: 'text-xs text-slate-600', text: '항목을 누르면 직원·기사님용 큰글씨 카드가 열립니다.' })
        ]),
        el('button', {
          type: 'button',
          className: 'px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-extrabold min-h-[44px] min-w-[44px] shrink-0',
          text: '닫기',
          onClick: () => closeFn && closeFn()
        })
      ]),
      catBar,
      el('div', { className: 'space-y-2.5' }, rows)
    ]);
  };

  closeFn = openModal('phrasebookModal', renderBody());
}
