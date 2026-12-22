/**
 * Tier 1 Family Access Gate UI (8-char alphanumeric shared passcode).
 * Parent-friendly large touch targets, password manager autocomplete,
 * KakaoTalk in-app browser warning banner.
 */

import { el, clear } from '../core/dom.js';
import { unlockFamilyWithPassphrase } from '../state/family-session.js';
import { TRIP_TITLE, TRIP_SUBTITLE } from '../data/public-shell.js';

export function isKakaoInApp() {
  return typeof navigator !== 'undefined' && /KAKAOTALK/i.test(navigator.userAgent || '');
}

export function buildKakaoBanner() {
  if (!isKakaoInApp()) return null;
  const openExternal = () => {
    try {
      const target = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(window.location.href);
      window.location.href = target;
    } catch {}
  };
  return el('div', {
    className: 'bg-amber-50 border-b border-amber-300 px-3 py-2 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2'
  }, [
    el('span', {
      className: 'font-bold break-keep',
      text: '⚠️ 카카오톡 인앱 브라우저에서는 앱 설치·알람(.ics) 저장이 제한될 수 있습니다.'
    }),
    el('button', {
      type: 'button',
      className: 'px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-extrabold min-h-[36px]',
      text: '외부 브라우저로 열기',
      onClick: openExternal
    })
  ]);
}

export function renderFamilyGate(container, onUnlocked) {
  clear(container);
  container.classList.remove('hidden');

  const kakaoBanner = buildKakaoBanner();
  const errorBox = el('p', {
    id: 'familyGateError',
    className: 'hidden text-sm font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5 text-center',
    role: 'alert'
  });

  const pwInput = el('input', {
    id: 'familyPassInput',
    type: 'password',
    name: 'password',
    autocomplete: 'current-password',
    enterkeyhint: 'done',
    placeholder: '가족 접속 암호 입력 (영문+숫자 8자+)',
    className: 'w-full px-4 py-3.5 rounded-2xl border-2 border-slate-300 bg-white text-base font-bold text-slate-900 focus:outline-none focus:border-ocean-700 min-h-[52px]'
  });

  const rememberChk = el('input', {
    id: 'familyRememberChk',
    type: 'checkbox',
    checked: true,
    className: 'w-5 h-5 rounded accent-teal-700 shrink-0'
  });

  const submitBtn = el('button', {
    id: 'familyUnlockBtn',
    type: 'submit',
    className: 'w-full py-3.5 px-4 rounded-2xl bg-ocean-700 hover:bg-ocean-800 text-white text-base font-extrabold shadow-md min-h-[52px] transition-colors',
    text: '🔓 가이드북 열기'
  });

  const form = el('form', {
    className: 'space-y-4',
    autocomplete: 'on',
    onSubmit: async (e) => {
      e.preventDefault();
      errorBox.classList.add('hidden');
      const pw = pwInput.value;
      submitBtn.disabled = true;
      submitBtn.textContent = '암호 확인 중...';
      try {
        const res = await unlockFamilyWithPassphrase(pw, rememberChk.checked);
        if (res.ok) {
          pwInput.value = '';
          container.classList.add('hidden');
          clear(container);
          onUnlocked(res.data);
        } else {
          errorBox.textContent = res.error || '암호가 올바르지 않습니다.';
          errorBox.classList.remove('hidden');
        }
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = '🔓 가이드북 열기';
      }
    }
  }, [
    // Fixed hidden username for password manager autofill (iOS Keychain / Samsung Pass / Chrome)
    el('input', {
      type: 'text',
      name: 'username',
      autocomplete: 'username',
      value: 'mango-s4-family',
      readOnly: true,
      tabIndex: '-1',
      className: 'sr-only',
      'aria-hidden': 'true'
    }),
    el('div', { className: 'space-y-1.5' }, [
      el('label', {
        htmlFor: 'familyPassInput',
        className: 'block text-sm font-extrabold text-slate-800',
        text: '가족 공용 접속 암호'
      }),
      pwInput
    ]),
    el('label', {
      className: 'flex items-center gap-2.5 text-sm font-semibold text-slate-700 cursor-pointer py-1'
    }, [
      rememberChk,
      el('span', { text: '이 기기에서 다음부터 자동 입장 (부모님 추천)' })
    ]),
    errorBox,
    submitBtn
  ]);

  const card = el('div', {
    className: 'w-full max-w-md bg-white rounded-3xl border border-slate-200 shadow-xl p-6 sm:p-7 space-y-5'
  }, [
    el('div', { className: 'text-center space-y-2' }, [
      el('img', {
        src: './assets/icon-192.png',
        alt: '망고패밀리 시즌4 아이콘',
        className: 'w-16 h-16 rounded-2xl mx-auto shadow-md'
      }),
      el('h1', { className: 'text-xl font-extrabold text-slate-900', text: TRIP_TITLE }),
      el('p', { className: 'text-sm text-slate-600 font-medium', text: TRIP_SUBTITLE })
    ]),
    el('div', {
      className: 'rounded-2xl bg-ocean-50 border border-ocean-200 px-4 py-3 text-xs sm:text-sm text-ocean-900 font-semibold leading-relaxed break-keep',
      text: '우리 가족 10명 전용 가이드북입니다. 단톡방에 공유된 8자리 접속 암호를 1회 입력하시면 일정·예약번호·지도를 바로 보실 수 있습니다.'
    }),
    form,
    el('p', {
      className: 'text-center text-xs text-slate-600 break-keep',
      text: '※ 총무 예산 탭은 별도의 총무 암호로 2중 보호됩니다.'
    })
  ]);

  const wrap = el('div', {
    className: 'min-h-dvh flex flex-col bg-sand'
  }, [
    kakaoBanner,
    el('div', { className: 'flex-1 flex items-center justify-center p-4' }, [card])
  ]);

  container.appendChild(wrap);
}
