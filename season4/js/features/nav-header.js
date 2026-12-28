/**
 * Layer 4 Header, Tab Navigation, PWA Install Prompt UX, and Kakao In-App Banner.
 * Slim mobile header with [🔍] · [🔔] · [👴 큰글씨] · [⚙️], desktop preserves [🔒 잠금].
 */

import { el, clear } from '../core/dom.js';
import { getDDayStatus } from '../core/trip-time.js';
import { getState, getFamilyData, emit } from '../state/store.js';
import { isVaultUnlocked, lockVault } from '../state/vault-session.js';
import { lockFamilyAndForget } from '../state/family-session.js';
import { openNoticesModal, updateNoticeBadge } from './notices.js';
import { openSettingsModal } from './settings.js';
import { openSearchModal } from './search.js';
import { openDriverCard } from './driver-card.js';
import { openModal, showToast } from './ui-helpers.js';
import { buildKakaoBanner } from './family-gate.js';

export const NAV_TABS = Object.freeze([
  { id: 'cards', label: '📰 카드뉴스' },
  { id: 'planner', label: '🗺️ 지도 플래너' },
  { id: 'home', label: '🏠 개요·항공·환율' },
  { id: 'accom', label: '🏨 숙소 가이드' },
  { id: 'sunset', label: '🌇 선셋타운 가이드' },
  { id: 'honthom', label: '🏝️ 혼똔섬 가이드' },
  { id: 'bookings', label: '🚐 차량·예약' },
  { id: 'dining', label: '🍽️ 맛집·메뉴선택' },
  { id: 'shopping', label: '🛍️ 쇼핑·상비약' },
  { id: 'checklist', label: '✅ 체크리스트', badgeId: 'navCheckBadge' },
  { id: 'budget', label: '🔒 총무 예산' }
]);

let deferredInstallPrompt = null;

export function setupPwaInstallCapture(onChange) {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (typeof onChange === 'function') onChange();
  });
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    if (typeof onChange === 'function') onChange();
    showToast('📲 홈 화면에 망고 시즌4 앱이 설치되었습니다!');
  });
}

function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
}

function isIos() {
  const ua = navigator.userAgent || '';
  return /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function openInstallGuideModal() {
  let closeFn = null;
  const ios = isIos();
  const dialog = el('div', {
    className: 'w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl border border-slate-200 space-y-4'
  }, [
    el('div', { className: 'flex items-center justify-between gap-2 border-b border-slate-200 pb-3' }, [
      el('h2', { className: 'text-lg font-extrabold text-slate-900', text: '📲 홈 화면에 앱 설치' }),
      el('button', { type: 'button', className: 'px-3 py-1.5 rounded-xl bg-slate-100 font-extrabold text-sm min-h-[44px]', text: '닫기', onClick: () => closeFn && closeFn() })
    ]),
    ios ? el('ol', { className: 'space-y-2.5 text-sm text-slate-800 font-semibold list-decimal pl-5 leading-relaxed' }, [
      el('li', { text: '하단 Safari 공유 버튼(□↑)을 터치하세요.' }),
      el('li', { text: "'홈 화면에 추가'를 선택하세요." }),
      el('li', { text: "우측 상단 '추가'를 누르면 앱 아이콘이 생깁니다." })
    ]) : el('ol', { className: 'space-y-2.5 text-sm text-slate-800 font-semibold list-decimal pl-5 leading-relaxed' }, [
      el('li', { text: '브라우저 우측 상단(또는 하단) 메뉴(⋮)를 터치하세요.' }),
      el('li', { text: "'앱 설치' 또는 '홈 화면에 추가'를 선택하세요." }),
      el('li', { text: '비행기 모드에서도 모든 지도와 일정이 그대로 열립니다.' })
    ])
  ]);
  closeFn = openModal('installGuideModal', dialog);
}

export async function triggerPwaInstall(onAfterPrompt) {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    try { await deferredInstallPrompt.userChoice; } catch {}
    deferredInstallPrompt = null;
    if (typeof onAfterPrompt === 'function') onAfterPrompt();
  } else {
    openInstallGuideModal();
  }
}

export function renderHeader(headerEl, onSelectTab, onToggleSenior, onFamilyLocked, extraHandlers = {}) {
  if (!headerEl) return;
  clear(headerEl);

  const { onRefreshFeed, onOpenDetail } = extraHandlers || {};
  const st = getState();
  const dday = getDDayStatus();
  const kakaoBanner = buildKakaoBanner();

  const handleInstall = () => triggerPwaInstall(() => {
    renderHeader(headerEl, onSelectTab, onToggleSenior, onFamilyLocked, extraHandlers);
  });

  const handleOpenSearch = () => openSearchModal({
    onOpenScheduleItem: (ctx) => onOpenDetail && onOpenDetail(ctx),
    onOpenPlace: (ctx) => onOpenDetail && onOpenDetail(ctx),
    onNavigateTab: (tabId) => {
      if (st.seniorMode && typeof onToggleSenior === 'function') onToggleSenior();
      onSelectTab(tabId);
    }
  });

  const handleOpenSettings = () => openSettingsModal({
    onSelectTab,
    onToggleSenior,
    onFamilyLocked,
    onRefreshFeed,
    onInstallPwa: handleInstall,
    canInstallPwa: Boolean(deferredInstallPrompt)
  });

  const installBanner = (!isStandalone() && (deferredInstallPrompt || isIos()))
    ? el('div', {
        id: 'pwaInstallBanner',
        className: 'bg-ocean-50 border-b border-ocean-200 px-3 py-1.5 flex items-center justify-between gap-2 text-xs'
      }, [
        el('span', { className: 'font-bold text-ocean-900 truncate', text: '📲 홈 화면에 설치해 오프라인에서도 바로 열기' }),
        el('button', {
          type: 'button',
          className: 'px-3 py-1.5 rounded-lg bg-ocean-700 hover:bg-ocean-800 text-white text-xs font-extrabold shrink-0 min-h-[34px]',
          text: '앱 설치',
          onClick: handleInstall
        })
      ])
    : null;

  const storageWarn = st.storageWarning
    ? el('div', {
        className: 'bg-rose-50 border-b border-rose-200 px-3 py-1.5 text-xs font-bold text-rose-800',
        text: '⚠️ ' + st.storageWarning
      })
    : null;

  const teamTag = st.teamProfile === 'busan' ? ' · 부산팀' : (st.teamProfile === 'seoul' ? ' · 서울팀' : '');

  const topBar = el('div', { className: 'max-w-7xl mx-auto px-2.5 sm:px-4 pt-2.5 pb-2 space-y-2' }, [
    el('div', { className: 'flex items-center justify-between gap-1.5 sm:gap-2' }, [
      el('div', { className: 'flex items-center gap-2 min-w-0' }, [
        el('img', { src: './assets/icon-192.png', alt: '망고', className: 'w-8 h-8 sm:w-9 sm:h-9 rounded-xl shadow-sm shrink-0' }),
        el('div', { className: 'min-w-0' }, [
          el('h1', { className: 'text-xs sm:text-base font-extrabold text-slate-900 truncate', text: '망고패밀리 시즌4 · 푸꾸옥' }),
          el('p', { className: 'text-[11px] text-slate-600 truncate', text: `27.02.14~20 · ${dday.label}${teamTag}` })
        ])
      ]),
      el('div', { className: 'flex items-center gap-1 sm:gap-1.5 shrink-0' }, [
        (!st.seniorMode && isVaultUnlocked()) ? el('button', {
          id: 'headerAdminBadge',
          type: 'button',
          title: '관리자 편집 모드 활성 (총무 예산·발행 탭 이동)',
          className: 'inline-flex items-center gap-1 px-2 sm:px-2.5 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 text-xs font-extrabold min-h-[42px] shrink-0 whitespace-nowrap',
          onClick: () => onSelectTab('budget')
        }, [
          '🛠️',
          el('span', { className: 'hidden sm:inline', text: '관리자' })
        ]) : null,
        el('button', {
          id: 'headerSearchBtn',
          type: 'button',
          'aria-label': '통합 빠른 검색',
          title: '통합 빠른 검색 (단축키 /)',
          className: 'inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-extrabold min-h-[42px] min-w-[40px] sm:min-w-[42px] shrink-0 whitespace-nowrap',
          onClick: handleOpenSearch
        }, [
          '🔍',
          el('span', { className: 'hidden lg:inline', text: '검색' })
        ]),
        el('button', {
          id: 'headerNoticeBtn',
          type: 'button',
          className: 'relative px-2 sm:px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-extrabold min-h-[42px] min-w-[40px] sm:min-w-[42px] flex items-center justify-center shrink-0',
          'aria-label': '공지사항',
          onClick: () => openNoticesModal(false)
        }, [
          '🔔',
          el('span', {
            id: 'noticeUnreadBadge',
            className: 'hidden ml-1 px-1.5 py-0.5 rounded-full bg-rose-700 text-white text-[10px] font-extrabold leading-none',
            text: '0'
          })
        ]),
        el('button', {
          id: 'seniorModeToggleBtn',
          type: 'button',
          className: `px-2.5 sm:px-3 py-2 rounded-xl text-xs sm:text-sm font-extrabold min-h-[42px] shrink-0 whitespace-nowrap shadow-sm transition ${st.seniorMode ? 'bg-ocean-700 hover:bg-ocean-800 text-white' : 'bg-slate-900 hover:bg-slate-800 text-white'}`,
          text: st.seniorMode ? '🔍 기본' : '👴 큰글씨',
          onClick: onToggleSenior
        }),
        el('button', {
          id: 'headerSettingsBtn',
          type: 'button',
          'aria-label': '설정 및 앱 주소 복사',
          title: '설정 · 앱 주소 복사 · QR 초대',
          className: 'inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-ocean-50 hover:bg-ocean-100 border border-ocean-200 text-ocean-900 text-xs font-extrabold min-h-[42px] min-w-[40px] sm:min-w-[42px] shrink-0 whitespace-nowrap',
          onClick: handleOpenSettings
        }, [
          '⚙️',
          el('span', { className: 'hidden sm:inline', text: '설정' })
        ]),
        !st.seniorMode ? el('button', {
          id: 'headerLockBtn',
          type: 'button',
          'aria-label': '가족 암호 다시 잠그기',
          title: '가족 암호 로그아웃',
          className: 'hidden lg:inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-xs font-extrabold min-h-[42px] shrink-0 whitespace-nowrap',
          text: '🔒 잠금',
          onClick: () => {
            lockVault('family_logout');
            lockFamilyAndForget();
            if (typeof onFamilyLocked === 'function') onFamilyLocked();
          }
        }) : null
      ])
    ]),
    !st.seniorMode ? el('div', { className: 'relative' }, [
      el('nav', {
        id: 'mainNav',
        role: 'tablist',
        'aria-label': '메인 메뉴',
        className: 'flex gap-1.5 xl:gap-1 overflow-x-auto no-scrollbar pb-0.5 pr-6 lg:pr-0 lg:flex-wrap xl:flex-nowrap lg:overflow-visible'
      }, NAV_TABS.map(tab => {
        const active = st.activeTab === tab.id;
        return el('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': active ? 'true' : 'false',
          dataset: { tab: tab.id },
          className: `nav-btn px-3 lg:px-2.5 xl:px-2 py-2 lg:py-1.5 rounded-xl text-xs sm:text-sm lg:text-xs xl:text-[11px] font-extrabold whitespace-nowrap min-h-[40px] lg:min-h-[36px] shrink-0 transition ${active ? 'bg-ocean-700 text-white shadow-sm' : 'bg-slate-100 text-slate-800 hover:bg-slate-200'}`,
          onClick: () => onSelectTab(tab.id)
        }, [
          tab.label,
          tab.badgeId ? el('span', {
            id: tab.badgeId,
            className: 'ml-1 px-1.5 py-0.5 text-[10px] rounded-full bg-white/90 text-slate-800 font-extrabold',
            text: '0/0'
          }) : null
        ]);
      })),
      el('div', {
        'aria-hidden': 'true',
        className: 'pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-white/95 to-transparent lg:hidden'
      })
    ]) : null
  ]);

  headerEl.append(kakaoBanner || '', installBanner || '', storageWarn || '', topBar);
  updateNoticeBadge();
  emit('headerRendered');
}

export function renderMobileBottomNav(navEl, onSelectTab, onToggleSenior) {
  if (!navEl) return;
  clear(navEl);
  const st = getState();
  if (st.seniorMode) {
    navEl.classList.add('hidden');
    return;
  }
  navEl.classList.remove('hidden');

  const btnCls = (active) =>
    `flex flex-col items-center justify-center gap-0.5 rounded-xl min-h-[48px] text-[11px] font-extrabold transition ${active ? 'bg-ocean-50 text-ocean-800' : 'text-slate-700 hover:bg-slate-100'}`;

  const row = el('div', { className: 'grid grid-cols-5 max-w-lg mx-auto px-1 py-1 gap-0.5' }, [
    el('button', {
      type: 'button',
      dataset: { quickTab: 'cards' },
      className: btnCls(st.activeTab === 'cards'),
      onClick: () => onSelectTab('cards')
    }, [el('span', { className: 'text-base leading-none', text: '📰' }), el('span', { text: '오늘' })]),
    el('button', {
      type: 'button',
      dataset: { quickTab: 'planner' },
      className: btnCls(st.activeTab === 'planner'),
      onClick: () => onSelectTab('planner')
    }, [el('span', { className: 'text-base leading-none', text: '🗺️' }), el('span', { text: '지도' })]),
    el('button', {
      type: 'button',
      dataset: { quickTab: 'dining' },
      className: btnCls(st.activeTab === 'dining'),
      onClick: () => onSelectTab('dining')
    }, [el('span', { className: 'text-base leading-none', text: '🍽️' }), el('span', { text: '맛집' })]),
    el('button', {
      id: 'quickDriverBtn',
      type: 'button',
      className: btnCls(false),
      onClick: () => {
        const family = getFamilyData();
        const stays = family?.accomData || [];
        const dayNum = st.activeDay || 1;
        const stay = dayNum <= 1 ? stays[0] : (dayNum <= 3 ? stays[1] : stays[2]) || stays[0];
        if (stay) openDriverCard({ koName: stay.name, vietName: stay.vietName, vietAddress: stay.vietAddress, note: stay.time });
      }
    }, [el('span', { className: 'text-base leading-none', text: '🚖' }), el('span', { text: '기사님' })]),
    el('button', {
      id: 'quickSeniorBtn',
      type: 'button',
      className: btnCls(false),
      onClick: onToggleSenior
    }, [el('span', { className: 'text-base leading-none', text: '👴' }), el('span', { text: '큰글씨' })])
  ]);
  navEl.appendChild(row);
}
