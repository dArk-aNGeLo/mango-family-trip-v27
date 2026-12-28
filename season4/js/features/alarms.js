/**
 * ICS team-filtered calendar alarm exporter + defensive foreground 15-min alarm checker.
 * - Blob URL lifetime >= 60s (prevents iOS Safari cancellation mid-prompt)
 * - Web Share API file fallback for iOS standalone PWA
 * - Android Chrome uses ServiceWorkerRegistration.showNotification()
 * - Web AudioContext unlocked only on explicit user gesture
 */

import { el } from '../core/dom.js';
import { buildIcsCalendar } from '../core/ics.js';
import { getImminentAlarmEvents } from '../core/trip-time.js';
import { getFamilyData, getState, persistState } from '../state/store.js';
import { openModal, showToast } from './ui-helpers.js';
import { isKakaoInApp } from './family-gate.js';

let audioCtx = null;
let alarmTimer = null;
const alertedKeys = new Set();

export function unlockAlertAudio() {
  try {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    if (!audioCtx) audioCtx = new AudioCtor();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  } catch {}
}

function playGentleChime() {
  try {
    if (!audioCtx || audioCtx.state !== 'running') return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.45);
  } catch {}
}

async function showDefensiveNotification(title, body) {
  try {
    if (navigator.serviceWorker && navigator.serviceWorker.ready) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function' && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        await reg.showNotification(title, { body, icon: './assets/icon-192.png', tag: 'mango-s4-alarm' });
        return;
      }
    }
  } catch {}
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification(title, { body });
    }
  } catch {}
}

export async function downloadIcsForTeam(teamFilter = 'all') {
  const family = getFamilyData();
  const events = family?.alarmEvents || [];
  if (!events.length) {
    showToast('알람 일정 데이터가 아직 준비되지 않았습니다.');
    return;
  }

  const icsText = buildIcsCalendar(events, teamFilter, Date.now());
  const fileName = teamFilter === 'busan'
    ? 'mango-s4-busan-alarms.ics'
    : (teamFilter === 'seoul' ? 'mango-s4-seoul-alarms.ics' : 'mango-s4-all-alarms.ics');

  const blob = new Blob([icsText], { type: 'text/calendar;charset=utf-8' });

  // Try Web Share API files on iOS standalone PWA when available
  try {
    const file = new File([blob], fileName, { type: 'text/calendar' });
    const isStandalone = window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
    if (isStandalone && navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: '망고패밀리 시즌4 알람' });
      showToast('캘린더 파일 공유 창을 열었습니다.');
      return;
    }
  } catch {}

  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: fileName, className: 'hidden' });
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Keep Blob URL alive >= 60s for iOS Safari confirmation dialogs
  setTimeout(() => {
    try { URL.revokeObjectURL(url); } catch {}
  }, 60_000);
  showToast(`⏰ ${fileName} 다운로드 완료! 열어 캘린더에 등록하세요.`);
}

export function openAlarmModal() {
  unlockAlertAudio();
  const st = getState();
  let closeFn = null;

  const soundChk = el('input', {
    id: 'alarmSoundChk',
    type: 'checkbox',
    checked: Boolean(st.soundAlertEnabled),
    className: 'w-5 h-5 rounded accent-teal-700',
    onChange: async (e) => {
      st.soundAlertEnabled = e.target.checked;
      persistState();
      if (e.target.checked) {
        unlockAlertAudio();
        try {
          if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
            await Notification.requestPermission();
          }
        } catch {}
        playGentleChime();
        showToast('앱 실행 중 15분 전 알림음이 활성화되었습니다.');
      }
    }
  });

  const makeTeamBtn = (team, title, sub, cls) => {
    const isMyTeam = st.teamProfile === team && (team === 'busan' || team === 'seoul');
    return el('button', {
      type: 'button',
      className: `w-full text-left p-4 rounded-2xl border shadow-sm min-h-[56px] transition ${cls} ${isMyTeam ? 'ring-2 ring-amber-300' : ''}`,
      onClick: () => {
        downloadIcsForTeam(team);
        if (closeFn) closeFn();
      }
    }, [
      el('div', { className: 'flex items-center justify-between gap-2' }, [
        el('div', { className: 'text-base font-extrabold', text: title }),
        isMyTeam ? el('span', { className: 'px-2 py-0.5 rounded-full bg-amber-300 text-slate-950 text-[11px] font-black shrink-0', text: '★ 내 팀' }) : null
      ]),
      el('div', { className: 'text-xs opacity-90 mt-0.5', text: sub })
    ]);
  };

  const dialog = el('div', {
    className: 'w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl border border-slate-200 space-y-4 max-h-[85dvh] overflow-y-auto'
  }, [
    el('div', { className: 'flex items-center justify-between gap-2 border-b border-slate-200 pb-3' }, [
      el('h2', { className: 'text-lg font-extrabold text-slate-900', text: '⏰ 핵심 일정 폰 알람 등록 (.ics)' }),
      el('button', {
        type: 'button',
        className: 'px-3 py-1.5 rounded-xl bg-slate-100 text-slate-800 text-sm font-extrabold min-h-[44px] min-w-[44px]',
        text: '닫기',
        onClick: () => closeFn && closeFn()
      })
    ]),
    isKakaoInApp() ? el('div', {
      className: 'rounded-xl bg-amber-50 border border-amber-300 px-3 py-2.5 text-xs font-bold text-amber-950 break-keep',
      text: '⚠️ 카카오톡 내부에서는 파일 저장이 차단될 수 있습니다. Chrome/Safari 외부 브라우저에서 열어 주세요.'
    }) : null,
    el('p', {
      className: 'text-xs sm:text-sm text-slate-700 leading-relaxed break-keep',
      text: '화면을 끄거나 비행기 모드여도 100% 울리도록 기본 캘린더에 30분 전·15분 전 알람을 일괄 등록합니다. 고정 UID 적용으로 다시 받아도 중복되지 않습니다.'
    }),
    el('div', { className: 'space-y-2.5' }, [
      makeTeamBtn('busan', '✈️ 부산팀 (6인) 전용 알람 받기', '김해 19:35 출발 / 00:30 귀국 + 공통 현지 일정', 'bg-ocean-700 hover:bg-ocean-800 text-white border-ocean-700'),
      makeTeamBtn('seoul', '✈️ 서울팀 (4인) 전용 알람 받기', '인천 18:00 출발 / 23:15 귀국 + 공통 현지 일정', 'bg-sunset-700 hover:bg-sunset-800 text-white border-sunset-700'),
      makeTeamBtn('all', '👨‍👩‍👧‍👦 전체 통합 알람 받기', '양팀 항공편 + 공통 현지 핵심 일정 모두 포함', 'bg-slate-50 hover:bg-slate-100 text-slate-900 border-slate-300')
    ]),
    el('label', {
      className: 'flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer'
    }, [
      soundChk,
      el('span', { className: 'text-xs sm:text-sm font-bold text-slate-800', text: '앱 실행 중 일정 15분 전 알림음·진동 켜기' })
    ])
  ]);

  closeFn = openModal('alarmModal', dialog);
}

export function startForegroundAlarmChecker() {
  if (alarmTimer) clearInterval(alarmTimer);
  const check = () => {
    const family = getFamilyData();
    const events = family?.alarmEvents || [];
    const imminent = getImminentAlarmEvents(events, Date.now(), 15);
    const st = getState();
    for (const ev of imminent) {
      if (alertedKeys.has(ev.key)) continue;
      alertedKeys.add(ev.key);
      const msg = `⏰ 15분 전 알림: [${ev.displayTime}] ${ev.title}`;
      showToast(msg, 6000);
      if (st.soundAlertEnabled) {
        playGentleChime();
        try {
          if (typeof navigator.vibrate === 'function') navigator.vibrate([200, 100, 200]);
        } catch {}
        showDefensiveNotification('망고패밀리 일정 알림', `${ev.displayTime} · ${ev.title}`);
      }
    }
  };
  check();
  alarmTimer = setInterval(check, 60_000);
}
