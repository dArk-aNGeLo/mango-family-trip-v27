/**
 * Layer 5: App bootstrapper, adapter wiring, routing, 1-page Card Detail history/scroll stack,
 * ResizeObserver header sync, live clock tick, Service Worker registration, and session/tab lifecycle.
 */

import { el, clear, scrollPageToTop } from './core/dom.js';
import { getDualClockInfo } from './core/trip-time.js';
import { createLocalStorageStateAdapter, createLocalEncryptedVaultAdapter } from './adapters/local-storage.js';
import { createStaticJsonNoticeAdapter } from './adapters/static-notice.js';
import { initStore, getState, setFamilyData, setNoticeFeed, persistState, subscribe } from './state/store.js';
import { initFamilySession, tryAutoUnlockFamily } from './state/family-session.js';
import { initVaultSession, lockVault } from './state/vault-session.js';
import { renderFamilyGate } from './features/family-gate.js';
import { renderHeader, renderMobileBottomNav, setupPwaInstallCapture } from './features/nav-header.js';
import { renderCards } from './features/cards.js';
import { renderCardDetail } from './features/card-detail.js';
import { renderPlanner, invalidatePlannerMap } from './features/planner.js';
import { renderHome } from './features/home.js';
import { renderAccomGuide } from './features/accom.js';
import { renderSunsetGuide, setSunsetMapMode } from './features/sunset-guide.js';
import { renderHonThom } from './features/honthom-guide.js';
import { renderBookings } from './features/bookings.js';
import { renderDining } from './features/dining.js';
import { renderShopping } from './features/shopping.js';
import { renderChecklist, updateChecklistBadge } from './features/checklist.js';
import { renderSeniorView } from './features/senior.js';
import { renderBudgetAdmin } from './features/budget-admin.js';
import { maybeAutoPopupNotices, updateNoticeBadge } from './features/notices.js';
import { openSearchModal } from './features/search.js';
import { startForegroundAlarmChecker } from './features/alarms.js';
import { showToast } from './features/ui-helpers.js';

const stateAdapter = createLocalStorageStateAdapter();
const vaultAdapter = createLocalEncryptedVaultAdapter();
const noticeAdapter = createStaticJsonNoticeAdapter('./data.json', 4000);

let mounted = false;
let detailSession = null; // { ctx, returnCtx }
let clockTimer = null;

function syncHeaderHeightVar() {
  const header = document.getElementById('appHeader');
  if (!header) return;
  const h = Math.ceil(header.getBoundingClientRect().height);
  document.documentElement.style.setProperty('--header-h', `${h}px`);
}

function getPanel(id) {
  return document.getElementById(`panel-${id}`);
}

function applyFontScaleClass() {
  const st = getState();
  document.documentElement.classList.toggle('font-scale-large', st.fontScale === 'large' && !st.seniorMode);
}

function updateLiveClocks() {
  const c = getDualClockInfo();
  const vn1 = document.getElementById('dualClockVn');
  const kr1 = document.getElementById('dualClockKr');
  const vn2 = document.getElementById('seniorClockVn');
  const kr2 = document.getElementById('seniorClockKr');
  if (vn1) vn1.textContent = c.vnTime;
  if (kr1) kr1.textContent = c.krTime;
  if (vn2) vn2.textContent = c.vnTime;
  if (kr2) kr2.textContent = c.krTime;
}

function startClockTicker() {
  if (clockTimer) clearInterval(clockTimer);
  clockTimer = setInterval(updateLiveClocks, 30_000);
}

async function refreshNoticeFeed(showFeedback = false) {
  const feed = await noticeAdapter.fetchFeed();
  if (showFeedback && feed.offline) {
    showToast('오프라인 상태라 캐시된 기존 일정을 유지합니다.');
    return feed;
  }
  setNoticeFeed(feed);
  updateNoticeBadge();
  renderCards(getPanel('cards'), switchTab, openCardDetail);
  renderPlanner(getPanel('planner'));
  renderDining(getPanel('dining'));
  if (getState().seniorMode) {
    renderSeniorView(document.getElementById('seniorView'), openCardDetail);
  }
  if (showFeedback) {
    showToast('최신 공식 일정과 공지사항을 확인했습니다.');
  } else {
    maybeAutoPopupNotices();
  }
  return feed;
}

function headerExtraHandlers() {
  return { onRefreshFeed: refreshNoticeFeed, onOpenDetail: openCardDetail };
}

function renderTopHeader() {
  renderHeader(
    document.getElementById('appHeader'),
    switchTab,
    toggleSeniorMode,
    handleFamilyLoggedOut,
    headerExtraHandlers()
  );
  updateChecklistBadge();
  syncHeaderHeightVar();
}

function openCardDetail(ctx, pushHistory = true) {
  const st = getState();
  const detailView = document.getElementById('cardDetailView');
  const normalMain = document.getElementById('normalMain');
  const seniorView = document.getElementById('seniorView');
  const bottomNav = document.getElementById('mobileBottomNav');
  if (!detailView) return;

  const returnCtx = detailSession?.returnCtx || {
    fromSenior: Boolean(st.seniorMode),
    fromTab: st.activeTab || 'cards',
    cardIndex: st.cardIndex || 0,
    activeDay: st.activeDay || 1,
    scrollY: window.scrollY || 0
  };

  detailSession = { ctx, returnCtx };

  try {
    if (pushHistory && !(window.history.state && window.history.state.mangoDetail)) {
      window.history.pushState({ mangoDetail: true }, '');
    }
  } catch {}

  normalMain?.classList.add('hidden');
  seniorView?.classList.add('hidden');
  bottomNav?.classList.add('hidden');
  detailView.classList.remove('hidden');

  renderCardDetail(detailView, ctx, {
    onBack: () => closeCardDetail(false),
    onSelectSibling: (nextIdx) => openCardDetail({ ...ctx, flatIndex: nextIdx }, false),
    onNavigateTab: (tabId) => {
      closeCardDetail(true);
      if (getState().seniorMode) toggleSeniorMode();
      switchTab(tabId);
    }
  });
  scrollPageToTop();
}

function closeCardDetail(skipHistoryBack = false) {
  if (!detailSession) return;
  try {
    if (!skipHistoryBack && window.history.state && window.history.state.mangoDetail) {
      window.history.back();
      return;
    }
  } catch {}

  const saved = detailSession.returnCtx;
  detailSession = null;

  const detailView = document.getElementById('cardDetailView');
  const normalMain = document.getElementById('normalMain');
  const seniorView = document.getElementById('seniorView');
  const bottomNav = document.getElementById('mobileBottomNav');

  if (detailView) {
    clear(detailView);
    detailView.classList.add('hidden');
  }

  const st = getState();
  const isSenior = Boolean(st.seniorMode);
  normalMain?.classList.toggle('hidden', isSenior);
  seniorView?.classList.toggle('hidden', !isSenior);
  if (!isSenior) {
    bottomNav?.classList.remove('hidden');
  }

  if (saved) {
    st.activeDay = saved.activeDay || st.activeDay;
    st.cardIndex = typeof saved.cardIndex === 'number' ? saved.cardIndex : st.cardIndex;
    const restoreY = Number(saved.scrollY) || 0;
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => {
        try { window.scrollTo({ top: restoreY, left: 0, behavior: 'auto' }); } catch {}
      });
    }
  }
}

function renderAllPublicPanels() {
  const st = getState();
  renderCards(getPanel('cards'), switchTab, openCardDetail);
  renderPlanner(getPanel('planner'));
  renderHome(getPanel('home'));
  renderAccomGuide(getPanel('accom'), (mode) => {
    setSunsetMapMode(mode);
    switchTab('sunset');
  });
  renderSunsetGuide(getPanel('sunset'));
  renderHonThom(getPanel('honthom'));
  renderBookings(getPanel('bookings'), switchTab);
  renderDining(getPanel('dining'));
  renderShopping(getPanel('shopping'));
  renderChecklist(getPanel('checklist'));
  updateChecklistBadge();
  if (st.seniorMode) {
    renderSeniorView(document.getElementById('seniorView'), openCardDetail);
  }
}

function rerenderSessionSensitiveTabs() {
  if (!mounted) return;
  renderTopHeader();
  renderMobileBottomNav(document.getElementById('mobileBottomNav'), switchTab, toggleSeniorMode);
  renderCards(getPanel('cards'), switchTab, openCardDetail);
  renderPlanner(getPanel('planner'));
  renderDining(getPanel('dining'));
  renderHome(getPanel('home'));
  renderAccomGuide(getPanel('accom'), (mode) => {
    setSunsetMapMode(mode);
    switchTab('sunset');
  });
  renderBookings(getPanel('bookings'), switchTab);
  if (getState().seniorMode) {
    renderSeniorView(document.getElementById('seniorView'), openCardDetail);
  }
}

function switchTab(tabId) {
  if (detailSession) closeCardDetail(true);
  const st = getState();
  st.activeTab = tabId;

  document.querySelectorAll('.tab-panel').forEach(p => {
    p.classList.toggle('active', p.id === `panel-${tabId}`);
  });
  renderTopHeader();
  renderMobileBottomNav(document.getElementById('mobileBottomNav'), switchTab, toggleSeniorMode);

  if (tabId === 'planner') {
    invalidatePlannerMap();
  } else if (tabId === 'budget') {
    renderBudgetAdmin(getPanel('budget'), rerenderSessionSensitiveTabs);
  }
  scrollPageToTop();
}

function applySeniorVisibility() {
  if (detailSession) closeCardDetail(true);
  const st = getState();
  const isSenior = Boolean(st.seniorMode);
  const normalMain = document.getElementById('normalMain');
  const seniorView = document.getElementById('seniorView');

  // Strict A9 rule: entering Senior Mode immediately locks Treasurer Vault & clears any revealed prices!
  if (isSenior) {
    lockVault('senior_mode');
  }

  applyFontScaleClass();
  normalMain?.classList.toggle('hidden', isSenior);
  seniorView?.classList.toggle('hidden', !isSenior);

  renderTopHeader();
  renderMobileBottomNav(document.getElementById('mobileBottomNav'), switchTab, toggleSeniorMode);
  if (isSenior) {
    renderSeniorView(seniorView, openCardDetail);
  } else {
    switchTab(st.activeTab || 'cards');
  }
  syncHeaderHeightVar();
  scrollPageToTop();
}

function toggleSeniorMode() {
  if (detailSession) closeCardDetail(true);
  const st = getState();
  st.seniorMode = !st.seniorMode;
  persistState();
  applySeniorVisibility();
}

function handleFamilyLoggedOut() {
  if (detailSession) closeCardDetail(true);
  mounted = false;
  if (clockTimer) { clearInterval(clockTimer); clockTimer = null; }
  document.documentElement.classList.remove('font-scale-large');
  document.getElementById('mobileBottomNav')?.classList.add('hidden');
  document.getElementById('appShell')?.classList.add('hidden');
  renderFamilyGate(document.getElementById('familyGate'), mountApp);
}

function mountApp(familyData) {
  mounted = true;
  setFamilyData(familyData);

  const gateEl = document.getElementById('familyGate');
  const shellEl = document.getElementById('appShell');
  clear(gateEl);
  gateEl?.classList.add('hidden');
  shellEl?.classList.remove('hidden');

  const header = document.getElementById('appHeader');
  if (header && typeof ResizeObserver === 'function') {
    new ResizeObserver(syncHeaderHeightVar).observe(header);
  }

  applyFontScaleClass();
  renderAllPublicPanels();
  renderBudgetAdmin(getPanel('budget'), rerenderSessionSensitiveTabs);
  applySeniorVisibility();
  startForegroundAlarmChecker();
  startClockTicker();

  // Fetch non-sensitive notices, official plan & shared places feed
  refreshNoticeFeed(false);
}

function registerServiceWorker() {
  try {
    if (!window.isSecureContext || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('./sw.js', { scope: './' })
      .then((reg) => {
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              showToast('새 버전이 준비되었습니다. 새로고침해 업데이트하세요.', 5000);
            }
          });
        });
      })
      .catch(() => {});
  } catch {}
}

async function bootstrap() {
  initStore(stateAdapter);
  initFamilySession(stateAdapter);
  initVaultSession(vaultAdapter, () => {
    rerenderSessionSensitiveTabs();
    const bp = getPanel('budget');
    if (bp) renderBudgetAdmin(bp, rerenderSessionSensitiveTabs);
  });

  setupPwaInstallCapture(() => {
    if (mounted) renderTopHeader();
  });

  window.addEventListener('popstate', () => {
    if (detailSession) closeCardDetail(true);
  });

  window.addEventListener('keydown', (e) => {
    if (!mounted || e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (document.activeElement?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (document.querySelector('[role="dialog"].flex')) return;
    e.preventDefault();
    openSearchModal({
      onOpenScheduleItem: openCardDetail,
      onOpenPlace: openCardDetail,
      onNavigateTab: (tabId) => {
        if (getState().seniorMode) toggleSeniorMode();
        switchTab(tabId);
      }
    });
  });

  subscribe((topic) => {
    if (topic === 'toast') {
      const msg = getState().toastMessage;
      if (msg) showToast(msg);
      return;
    }
    if (!mounted) return;
    if (topic === 'places') {
      renderCards(getPanel('cards'), switchTab, openCardDetail);
      renderPlanner(getPanel('planner'));
      renderDining(getPanel('dining'));
    } else if (topic === 'prefs') {
      applyFontScaleClass();
      rerenderSessionSensitiveTabs();
      renderChecklist(getPanel('checklist'));
    } else if (topic === 'rate') {
      renderHome(getPanel('home'));
      renderDining(getPanel('dining'));
      renderShopping(getPanel('shopping'));
      if (getState().seniorMode) renderSeniorView(document.getElementById('seniorView'), openCardDetail);
      renderBudgetAdmin(getPanel('budget'), rerenderSessionSensitiveTabs);
    } else if (topic === 'checklist') {
      updateChecklistBadge();
      if (getState().activeTab !== 'checklist') {
        renderChecklist(getPanel('checklist'));
      }
    } else if (topic === 'notices') {
      updateNoticeBadge();
    }
  });

  window.addEventListener('online', () => { getState().isOnline = true; showToast('인터넷 연결이 복구되었습니다.'); });
  window.addEventListener('offline', () => { getState().isOnline = false; showToast('오프라인 모드: 저장된 지도·일정으로 동작합니다.'); });

  registerServiceWorker();

  // Attempt auto-unlock with remembered Family Tier JWK
  const auto = await tryAutoUnlockFamily();
  if (auto.ok) {
    mountApp(auto.data);
  } else if (auto.reason === 'insecure') {
    const gate = document.getElementById('familyGate');
    clear(gate);
    gate?.appendChild(el('div', { className: 'min-h-dvh flex items-center justify-center p-4 bg-sand' }, [
      el('div', { className: 'max-w-md bg-white rounded-3xl p-6 border border-rose-200 shadow-lg text-center space-y-2' }, [
        el('h1', { className: 'text-lg font-extrabold text-rose-800', text: '보안 연결이 필요합니다' }),
        el('p', { className: 'text-sm text-slate-700', text: 'Web Crypto 암호화 보호를 위해 HTTPS 주소(GitHub Pages) 또는 localhost로 접속해 주세요.' })
      ])
    ]));
  } else {
    renderFamilyGate(document.getElementById('familyGate'), mountApp);
  }
}

document.addEventListener('DOMContentLoaded', bootstrap);
