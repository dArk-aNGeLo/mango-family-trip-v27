/**
 * Layer 5: App bootstrapper, adapter wiring, routing, ResizeObserver header sync,
 * Service Worker registration (window.isSecureContext), and session/tab lifecycle.
 */

import { el, clear, scrollPageToTop } from './core/dom.js';
import { createLocalStorageStateAdapter, createLocalEncryptedVaultAdapter } from './adapters/local-storage.js';
import { createStaticJsonNoticeAdapter } from './adapters/static-notice.js';
import { initStore, getState, setFamilyData, setNoticeFeed, persistState, subscribe } from './state/store.js';
import { initFamilySession, tryAutoUnlockFamily } from './state/family-session.js';
import { initVaultSession, lockVault } from './state/vault-session.js';
import { renderFamilyGate } from './features/family-gate.js';
import { renderHeader, renderMobileBottomNav, setupPwaInstallCapture } from './features/nav-header.js';
import { renderCards } from './features/cards.js';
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
import { startForegroundAlarmChecker } from './features/alarms.js';
import { showToast } from './features/ui-helpers.js';

const stateAdapter = createLocalStorageStateAdapter();
const vaultAdapter = createLocalEncryptedVaultAdapter();
const noticeAdapter = createStaticJsonNoticeAdapter('./data.json', 4000);

let mounted = false;

function syncHeaderHeightVar() {
  const header = document.getElementById('appHeader');
  if (!header) return;
  const h = Math.ceil(header.getBoundingClientRect().height);
  document.documentElement.style.setProperty('--header-h', `${h}px`);
}

function getPanel(id) {
  return document.getElementById(`panel-${id}`);
}

function renderAllPublicPanels() {
  const st = getState();
  renderCards(getPanel('cards'), switchTab);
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
    renderSeniorView(document.getElementById('seniorView'));
  }
}

function rerenderSessionSensitiveTabs() {
  if (!mounted) return;
  renderHeader(
    document.getElementById('appHeader'),
    switchTab,
    toggleSeniorMode,
    handleFamilyLoggedOut
  );
  renderMobileBottomNav(document.getElementById('mobileBottomNav'), switchTab, toggleSeniorMode);
  updateChecklistBadge();
  syncHeaderHeightVar();
  renderCards(getPanel('cards'), switchTab);
  renderPlanner(getPanel('planner'));
  renderDining(getPanel('dining'));
  renderHome(getPanel('home'));
  renderAccomGuide(getPanel('accom'), (mode) => {
    setSunsetMapMode(mode);
    switchTab('sunset');
  });
  renderBookings(getPanel('bookings'), switchTab);
}

function switchTab(tabId) {
  const st = getState();
  st.activeTab = tabId;

  document.querySelectorAll('.tab-panel').forEach(p => {
    p.classList.toggle('active', p.id === `panel-${tabId}`);
  });
  renderHeader(
    document.getElementById('appHeader'),
    switchTab,
    toggleSeniorMode,
    handleFamilyLoggedOut
  );
  renderMobileBottomNav(document.getElementById('mobileBottomNav'), switchTab, toggleSeniorMode);
  updateChecklistBadge();
  syncHeaderHeightVar();

  if (tabId === 'planner') {
    invalidatePlannerMap();
  } else if (tabId === 'budget') {
    renderBudgetAdmin(getPanel('budget'), rerenderSessionSensitiveTabs);
  }
  scrollPageToTop();
}

function applySeniorVisibility() {
  const st = getState();
  const isSenior = Boolean(st.seniorMode);
  const normalMain = document.getElementById('normalMain');
  const seniorView = document.getElementById('seniorView');

  // Strict A9 rule: entering Senior Mode immediately locks Treasurer Vault & clears any revealed prices!
  if (isSenior) {
    lockVault('senior_mode');
  }

  normalMain?.classList.toggle('hidden', isSenior);
  seniorView?.classList.toggle('hidden', !isSenior);

  renderHeader(
    document.getElementById('appHeader'),
    switchTab,
    toggleSeniorMode,
    handleFamilyLoggedOut
  );
  renderMobileBottomNav(document.getElementById('mobileBottomNav'), switchTab, toggleSeniorMode);
  updateChecklistBadge();
  if (isSenior) {
    renderSeniorView(seniorView);
  } else {
    switchTab(st.activeTab || 'cards');
  }
  syncHeaderHeightVar();
  scrollPageToTop();
}

function toggleSeniorMode() {
  const st = getState();
  st.seniorMode = !st.seniorMode;
  persistState();
  applySeniorVisibility();
}

function handleFamilyLoggedOut() {
  mounted = false;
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

  renderAllPublicPanels();
  renderBudgetAdmin(getPanel('budget'), rerenderSessionSensitiveTabs);
  applySeniorVisibility();
  startForegroundAlarmChecker();

  // Fetch non-sensitive notices, official plan & shared places feed
  noticeAdapter.fetchFeed().then((feed) => {
    setNoticeFeed(feed);
    updateNoticeBadge();
    renderCards(getPanel('cards'), switchTab);
    renderPlanner(getPanel('planner'));
    renderDining(getPanel('dining'));
    if (getState().seniorMode) {
      renderSeniorView(document.getElementById('seniorView'));
    }
    maybeAutoPopupNotices();
  });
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
    if (mounted) {
      renderHeader(document.getElementById('appHeader'), switchTab, toggleSeniorMode, handleFamilyLoggedOut);
      updateChecklistBadge();
      syncHeaderHeightVar();
    }
  });

  subscribe((topic) => {
    if (topic === 'toast') {
      const msg = getState().toastMessage;
      if (msg) showToast(msg);
      return;
    }
    if (!mounted) return;
    if (topic === 'places') {
      renderCards(getPanel('cards'), switchTab);
      renderPlanner(getPanel('planner'));
      renderDining(getPanel('dining'));
    } else if (topic === 'rate') {
      renderHome(getPanel('home'));
      renderDining(getPanel('dining'));
      renderShopping(getPanel('shopping'));
      if (getState().seniorMode) renderSeniorView(document.getElementById('seniorView'));
      renderBudgetAdmin(getPanel('budget'), rerenderSessionSensitiveTabs);
    } else if (topic === 'checklist') {
      updateChecklistBadge();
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
