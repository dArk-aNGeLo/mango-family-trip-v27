/**
 * Unified Settings Hub Modal ([⚙️ 설정]):
 * 1. App URL copy boxes (Normal & Senior), native Web Share, Kakao summary copy, & Offline SVG QR Code
 * 2. My Departure Team profile (전체 / 부산팀 / 서울팀)
 * 3. Display & Map preferences (font scale, senior mode, default map mode, pin labels)
 * 4. Exchange rate & Alarm shortcuts + Vietnamese Phrasebook
 * 5. PWA install & manual data.json sync status
 * 6. Security lock (now reachable on mobile!) & personal local data reset
 */

import { el, clear } from '../core/dom.js';
import { createQrSvg } from '../core/qr-svg.js';
import { sanitizeRate } from '../core/accounting.js';
import { DEFAULT_RATE } from '../data/public-shell.js';
import {
  getState,
  updateRate,
  persistState,
  setTeamProfile,
  setFontScale,
  setMapPrefs,
  resetPersonalData
} from '../state/store.js';
import { isVaultUnlocked, lockVault } from '../state/vault-session.js';
import { lockFamilyAndForget } from '../state/family-session.js';
import { buildKakaoSummaryText } from './share.js';
import { openAlarmModal, unlockAlertAudio } from './alarms.js';
import { openPhrasebookModal } from './phrases.js';
import { copyText, openModal, showToast } from './ui-helpers.js';

function getAppBaseUrl() {
  try {
    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      return window.location.origin + window.location.pathname;
    }
  } catch {}
  return 'https://dark-angelo.github.io/mango-family-trip-v27/season4/';
}

export function openSettingsModal(handlers = {}) {
  const {
    onSelectTab,
    onToggleSenior,
    onFamilyLocked,
    onRefreshFeed,
    onInstallPwa,
    canInstallPwa
  } = handlers;

  let closeFn = null;
  let qrMode = 'normal';

  const renderDialog = () => {
    const st = getState();
    const baseUrl = getAppBaseUrl();
    const seniorUrl = `${baseUrl}?mode=senior`;

    const normalUrlInp = el('input', {
      id: 'settingsNormalUrl',
      type: 'text',
      readOnly: true,
      value: baseUrl,
      className: 'flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 font-mono text-xs text-slate-800 min-h-[42px]'
    });
    normalUrlInp.addEventListener('focus', () => { try { normalUrlInp.select(); } catch {} });

    const seniorUrlInp = el('input', {
      id: 'settingsSeniorUrl',
      type: 'text',
      readOnly: true,
      value: seniorUrl,
      className: 'flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 font-mono text-xs text-slate-800 min-h-[42px]'
    });
    seniorUrlInp.addEventListener('focus', () => { try { seniorUrlInp.select(); } catch {} });

    // Offline QR Card
    const qrSlot = el('div', { id: 'settingsQrContainer', className: 'flex flex-col items-center gap-2 py-2' });
    const renderQr = () => {
      clear(qrSlot);
      const targetUrl = qrMode === 'senior' ? seniorUrl : baseUrl;
      const label = qrMode === 'senior' ? '부모님 큰글씨 모드 QR' : '망고 시즌4 가이드북 QR';
      try {
        qrSlot.append(
          createQrSvg(targetUrl, { className: 'w-40 h-40 border border-slate-200 shadow-sm', label }),
          el('div', { className: 'text-xs font-extrabold text-slate-700', text: `${label} (카메라로 바로 스캔 · 오프라인 생성)` })
        );
      } catch {
        qrSlot.append(el('p', { className: 'text-xs text-slate-500', text: 'QR 코드를 표시할 수 없는 URL 길이입니다.' }));
      }
    };
    renderQr();

    const qrSection = el('div', { className: 'rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-2' }, [
      el('div', { className: 'flex items-center justify-between gap-2' }, [
        el('span', { className: 'text-xs font-extrabold text-slate-800', text: '📱 오프라인 초대 QR 코드' }),
        el('div', { className: 'inline-flex rounded-xl bg-slate-200 p-0.5' }, [
          el('button', {
            type: 'button',
            className: `px-2.5 py-1 rounded-lg text-xs font-extrabold ${qrMode === 'normal' ? 'bg-white text-ocean-900 shadow-sm' : 'text-slate-700'}`,
            text: '일반용',
            onClick: () => { qrMode = 'normal'; closeFn = openModal('settingsModal', renderDialog()); }
          }),
          el('button', {
            type: 'button',
            className: `px-2.5 py-1 rounded-lg text-xs font-extrabold ${qrMode === 'senior' ? 'bg-white text-ocean-900 shadow-sm' : 'text-slate-700'}`,
            text: '👴 큰글씨',
            onClick: () => { qrMode = 'senior'; closeFn = openModal('settingsModal', renderDialog()); }
          })
        ])
      ]),
      qrSlot
    ]);

    const sec1 = el('section', { className: 'rounded-2xl bg-ocean-50/70 border border-ocean-200 p-4 space-y-3' }, [
      el('h3', { className: 'text-sm font-extrabold text-ocean-950', text: '🔗 1. 앱 주소 복붙 & 가족 공유' }),
      el('div', { className: 'space-y-2' }, [
        el('div', { className: 'text-[11px] font-bold text-slate-700', text: '일반 가족용 앱 주소' }),
        el('div', { className: 'flex gap-1.5' }, [
          normalUrlInp,
          el('button', {
            id: 'settingsCopyNormalBtn',
            type: 'button',
            className: 'px-3.5 py-2 rounded-xl bg-ocean-700 hover:bg-ocean-800 text-white text-xs font-extrabold min-h-[42px] shrink-0',
            text: '📋 복사',
            onClick: () => copyText(baseUrl, '가족용 앱 주소')
          })
        ]),
        el('div', { className: 'text-[11px] font-bold text-slate-700', text: '부모님 큰글씨 전용 주소' }),
        el('div', { className: 'flex gap-1.5' }, [
          seniorUrlInp,
          el('button', {
            id: 'settingsCopySeniorBtn',
            type: 'button',
            className: 'px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold min-h-[42px] shrink-0',
            text: '📋 복사',
            onClick: () => copyText(seniorUrl, '부모님 큰글씨 주소')
          })
        ])
      ]),
      el('div', { className: 'flex flex-wrap gap-2' }, [
        el('button', {
          type: 'button',
          className: 'flex-1 px-3 py-2.5 rounded-xl bg-sunset-700 hover:bg-sunset-800 text-white text-xs font-extrabold min-h-[42px]',
          text: '📋 카톡방 일정 요약 복사',
          onClick: () => copyText(buildKakaoSummaryText(), '카톡 공유 요약')
        }),
        typeof navigator !== 'undefined' && typeof navigator.share === 'function' ? el('button', {
          type: 'button',
          className: 'px-3 py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-900 text-xs font-extrabold min-h-[42px]',
          text: '📤 바로 공유',
          onClick: async () => {
            try {
              await navigator.share({ title: '망고패밀리가 떴다 시즌4 · 푸꾸옥', text: '가족여행 오프라인 가이드북', url: baseUrl });
            } catch {}
          }
        }) : null
      ]),
      qrSection
    ]);

    // Section 2: Team Profile
    const teams = [
      { id: 'all', label: '👨‍👩‍👧‍👦 전체' },
      { id: 'busan', label: '✈️ 부산팀 (김해)' },
      { id: 'seoul', label: '✈️ 서울팀 (인천)' }
    ];
    const sec2 = el('section', { className: 'rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5' }, [
      el('div', {}, [
        el('h3', { className: 'text-sm font-extrabold text-slate-900', text: '👤 2. 내 출발 팀 설정 (개인 기기 저장)' }),
        el('p', { className: 'text-xs text-slate-600', text: '항공 카드·실시간 카운트다운·폰 알람(.ics)에서 내 팀을 우선 강조합니다.' })
      ]),
      el('div', { className: 'grid grid-cols-3 gap-1.5' },
        teams.map(t => el('button', {
          type: 'button',
          dataset: { teamOpt: t.id },
          className: `py-2.5 px-2 rounded-xl text-xs font-extrabold min-h-[42px] transition ${st.teamProfile === t.id ? 'bg-ocean-700 text-white shadow-sm' : 'bg-slate-100 text-slate-800 hover:bg-slate-200'}`,
          text: t.label,
          onClick: () => {
            setTeamProfile(t.id);
            closeFn = openModal('settingsModal', renderDialog());
            showToast(`출발 팀 설정: ${t.label}`);
          }
        }))
      )
    ]);

    // Section 3: Display & Map Preferences
    const sec3 = el('section', { className: 'rounded-2xl bg-white border border-slate-200 p-4 space-y-3' }, [
      el('h3', { className: 'text-sm font-extrabold text-slate-900', text: '👁️ 3. 화면 · 지도 기본 설정' }),
      el('div', { className: 'flex flex-wrap items-center justify-between gap-2' }, [
        el('span', { className: 'text-xs font-bold text-slate-700', text: '일반 화면 글자 크기' }),
        el('div', { className: 'inline-flex rounded-xl bg-slate-100 p-0.5' }, [
          el('button', {
            type: 'button',
            className: `px-3 py-1.5 rounded-lg text-xs font-extrabold min-h-[36px] ${st.fontScale !== 'large' ? 'bg-white text-ocean-900 shadow-sm' : 'text-slate-700'}`,
            text: '보통',
            onClick: () => { setFontScale('normal'); closeFn = openModal('settingsModal', renderDialog()); }
          }),
          el('button', {
            type: 'button',
            className: `px-3 py-1.5 rounded-lg text-xs font-extrabold min-h-[36px] ${st.fontScale === 'large' ? 'bg-white text-ocean-900 shadow-sm' : 'text-slate-700'}`,
            text: '크게 (112%)',
            onClick: () => { setFontScale('large'); closeFn = openModal('settingsModal', renderDialog()); }
          })
        ])
      ]),
      el('div', { className: 'flex flex-wrap items-center justify-between gap-2' }, [
        el('span', { className: 'text-xs font-bold text-slate-700', text: '지도 플래너 기본 보기' }),
        el('div', { className: 'inline-flex rounded-xl bg-slate-100 p-0.5' }, [
          el('button', {
            type: 'button',
            className: `px-3 py-1.5 rounded-lg text-xs font-extrabold min-h-[36px] ${st.defaultMapMode !== 'real' ? 'bg-white text-ocean-900 shadow-sm' : 'text-slate-700'}`,
            text: '🎨 일러스트',
            onClick: () => { setMapPrefs({ defaultMapMode: 'illust' }); closeFn = openModal('settingsModal', renderDialog()); }
          }),
          el('button', {
            type: 'button',
            className: `px-3 py-1.5 rounded-lg text-xs font-extrabold min-h-[36px] ${st.defaultMapMode === 'real' ? 'bg-white text-ocean-900 shadow-sm' : 'text-slate-700'}`,
            text: '🗺️ 실제 지도',
            onClick: () => { setMapPrefs({ defaultMapMode: 'real' }); closeFn = openModal('settingsModal', renderDialog()); }
          })
        ])
      ]),
      el('label', { className: 'flex items-center justify-between gap-2 cursor-pointer py-1' }, [
        el('span', { className: 'text-xs font-bold text-slate-700', text: '일러스트 지도 핀 이름 라벨 기본 표시' }),
        el('input', {
          type: 'checkbox',
          checked: st.showPinLabels !== false,
          className: 'w-5 h-5 rounded accent-teal-700',
          onChange: (e) => setMapPrefs({ showPinLabels: e.target.checked })
        })
      ]),
      el('button', {
        type: 'button',
        className: 'w-full py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold min-h-[42px]',
        text: st.seniorMode ? '🔍 일반 화면으로 돌아가기' : '👴 70대 부모님 큰글씨 모드 켜기',
        onClick: () => {
          if (closeFn) closeFn();
          if (typeof onToggleSenior === 'function') onToggleSenior();
        }
      })
    ]);

    // Section 4: Rate, Alarms, Phrasebook
    const rateInp = el('input', {
      type: 'text',
      inputmode: 'decimal',
      value: String(st.rate),
      className: 'w-20 text-right px-2.5 py-1.5 rounded-xl border border-slate-300 text-sm font-extrabold tabular-nums min-h-[40px]'
    });
    const sec4 = el('section', { className: 'rounded-2xl bg-white border border-slate-200 p-4 space-y-3' }, [
      el('h3', { className: 'text-sm font-extrabold text-slate-900', text: '💱 4. 환율 · 알림 · 현지 회화' }),
      el('div', { className: 'flex flex-wrap items-center gap-2' }, [
        el('span', { className: 'text-xs font-bold text-slate-700', text: '기준 환율 100동 =' }),
        rateInp,
        el('span', { className: 'text-xs font-bold text-slate-700', text: '원' }),
        el('button', {
          type: 'button',
          className: 'px-3 py-1.5 rounded-xl bg-ocean-700 text-white text-xs font-extrabold min-h-[38px]',
          text: '적용',
          onClick: () => {
            const clean = sanitizeRate(parseFloat(rateInp.value), st.rate);
            updateRate(clean);
            rateInp.value = String(clean);
            showToast(`기준 환율을 100동 = ${clean}원으로 반영했습니다.`);
          }
        }),
        el('button', {
          type: 'button',
          className: 'px-2.5 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold min-h-[38px]',
          text: `기본(${DEFAULT_RATE})`,
          onClick: () => {
            updateRate(DEFAULT_RATE);
            rateInp.value = String(DEFAULT_RATE);
            showToast(`기본 환율(${DEFAULT_RATE}원)으로 복원했습니다.`);
          }
        })
      ]),
      el('label', { className: 'flex items-center justify-between gap-2 cursor-pointer py-1' }, [
        el('span', { className: 'text-xs font-bold text-slate-700', text: '앱 실행 중 일정 15분 전 알림음·진동' }),
        el('input', {
          type: 'checkbox',
          checked: Boolean(st.soundAlertEnabled),
          className: 'w-5 h-5 rounded accent-teal-700',
          onChange: (e) => {
            st.soundAlertEnabled = e.target.checked;
            persistState();
            if (e.target.checked) unlockAlertAudio();
            showToast(e.target.checked ? '15분 전 알림음을 켰습니다.' : '알림음을 껐습니다.');
          }
        })
      ]),
      el('div', { className: 'grid grid-cols-1 sm:grid-cols-2 gap-2' }, [
        el('button', {
          type: 'button',
          className: 'px-3 py-2.5 rounded-xl bg-sunset-50 hover:bg-sunset-100 border border-sunset-200 text-sunset-900 text-xs font-extrabold min-h-[42px]',
          text: '⏰ 폰 캘린더 알람(.ics)',
          onClick: () => { if (closeFn) closeFn(); openAlarmModal(); }
        }),
        el('button', {
          type: 'button',
          className: 'px-3 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-950 text-xs font-extrabold min-h-[42px]',
          text: '🗣️ 베트남어 회화 카드',
          onClick: () => { if (closeFn) closeFn(); openPhrasebookModal('restaurant'); }
        })
      ])
    ]);

    // Section 5: PWA Install & Sync
    const sec5 = el('section', { className: 'rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5' }, [
      el('div', { className: 'flex items-center justify-between gap-2' }, [
        el('h3', { className: 'text-sm font-extrabold text-slate-900', text: '📲 5. 오프라인 앱 설치 & 동기화' }),
        el('span', {
          className: `px-2 py-0.5 rounded-full text-[11px] font-extrabold ${st.isOnline ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-amber-50 text-amber-900 border border-amber-200'}`,
          text: st.isOnline ? '🟢 온라인 · v27-r7' : '🟠 오프라인 · v27-r7'
        })
      ]),
      el('div', { className: 'grid grid-cols-1 sm:grid-cols-2 gap-2' }, [
        el('button', {
          type: 'button',
          className: 'px-3 py-2.5 rounded-xl bg-ocean-700 hover:bg-ocean-800 text-white text-xs font-extrabold min-h-[42px]',
          text: canInstallPwa ? '📲 홈 화면에 앱 설치' : '📲 홈 화면 설치 방법 보기',
          onClick: () => {
            if (closeFn) closeFn();
            if (typeof onInstallPwa === 'function') onInstallPwa();
          }
        }),
        el('button', {
          type: 'button',
          className: 'px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-extrabold min-h-[42px]',
          text: '🔄 최신 공식 일정·공지 불러오기',
          onClick: async () => {
            if (typeof onRefreshFeed === 'function') await onRefreshFeed(true);
          }
        })
      ])
    ]);

    // Section 6: Security & Personal Data
    let confirmClear = false;
    const clearPersonalBtn = el('button', {
      type: 'button',
      className: 'px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-800 text-slate-800 text-xs font-extrabold min-h-[42px]',
      text: '🗑️ 개인 체크·메뉴·메모 초기화',
      onClick: () => {
        if (!confirmClear) {
          confirmClear = true;
          clearPersonalBtn.textContent = '정말 초기화? (한 번 더 클릭)';
          clearPersonalBtn.className = 'px-3 py-2.5 rounded-xl bg-rose-700 text-white text-xs font-extrabold min-h-[42px]';
          setTimeout(() => {
            confirmClear = false;
            clearPersonalBtn.textContent = '🗑️ 개인 체크·메뉴·메모 초기화';
            clearPersonalBtn.className = 'px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-800 text-slate-800 text-xs font-extrabold min-h-[42px]';
          }, 4000);
          return;
        }
        resetPersonalData();
        showToast('이 기기의 개인 체크리스트·메뉴·메모를 초기화했습니다.');
        if (closeFn) closeFn();
      }
    });

    const sec6 = el('section', { className: 'rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2.5' }, [
      el('h3', { className: 'text-sm font-extrabold text-slate-900', text: '🔒 6. 보안 & 관리자' }),
      el('div', { className: 'grid grid-cols-1 sm:grid-cols-2 gap-2' }, [
        el('button', {
          id: 'settingsLockBtn',
          type: 'button',
          className: 'px-3 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold min-h-[42px]',
          text: '🔒 가족 암호 다시 잠그기',
          onClick: () => {
            if (closeFn) closeFn();
            lockVault('family_logout');
            lockFamilyAndForget();
            if (typeof onFamilyLocked === 'function') onFamilyLocked();
          }
        }),
        clearPersonalBtn
      ]),
      !st.seniorMode && typeof onSelectTab === 'function' ? el('button', {
        type: 'button',
        className: 'w-full px-3 py-2.5 rounded-xl bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 text-xs font-extrabold min-h-[42px]',
        text: isVaultUnlocked() ? '🛠️ 총무 예산 · 관리자 발행 탭으로 이동 (활성 중)' : '🔒 총무 예산 · 관리자 잠금 해제 탭 열기',
        onClick: () => {
          if (closeFn) closeFn();
          onSelectTab('budget');
        }
      }) : null
    ]);

    return el('div', {
      className: 'w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl border border-slate-200 space-y-4 max-h-[88dvh] overflow-y-auto'
    }, [
      el('div', { className: 'flex items-center justify-between gap-2 border-b border-slate-200 pb-3' }, [
        el('div', {}, [
          el('h2', { className: 'text-lg font-extrabold text-slate-900', text: '⚙️ 설정 · 앱 주소 공유' }),
          el('p', { className: 'text-xs text-slate-600', text: '앱 링크 복붙·QR·내 팀·화면·오프라인 동기화' })
        ]),
        el('button', {
          type: 'button',
          className: 'px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-extrabold min-h-[44px] min-w-[44px] shrink-0',
          text: '닫기',
          onClick: () => closeFn && closeFn()
        })
      ]),
      sec1,
      sec2,
      sec3,
      sec4,
      sec5,
      sec6
    ]);
  };

  closeFn = openModal('settingsModal', renderDialog());
}
