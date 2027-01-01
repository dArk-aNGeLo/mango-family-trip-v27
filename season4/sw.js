const CACHE_NAME = 'mango-s4-v27-r10';
const PRECACHE_ASSETS = [
  "./",
  "./assets/apple-touch-icon.png",
  "./assets/banner.jpg",
  "./assets/hillside_lunasol_map.jpg",
  "./assets/hon_thom_map.jpg",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/lunasol_appliance_en.jpg",
  "./assets/lunasol_house_guide_ko.jpg",
  "./assets/lunasol_stay_en.jpg",
  "./assets/lunasol_tower_access_ko.jpg",
  "./assets/map_day1.jpg",
  "./assets/map_day2.jpg",
  "./assets/map_day3.jpg",
  "./assets/map_day4.jpg",
  "./assets/map_day5.jpg",
  "./assets/map_day6.jpg",
  "./assets/newworld_drone_ref.jpg",
  "./assets/newworld_floorplan_ref.jpg",
  "./assets/newworld_map_ref.jpg",
  "./assets/newworld_resort_map_ko.jpg",
  "./assets/newworld_villa_layout_ko.jpg",
  "./assets/resort_khem.jpg",
  "./assets/sunset_main_map.jpg",
  "./assets/sunset_wide_map.jpg",
  "./index.html",
  "./js/adapters/firebase-stub.js",
  "./js/adapters/github-publish.js",
  "./js/adapters/interfaces.js",
  "./js/adapters/local-storage.js",
  "./js/adapters/static-notice.js",
  "./js/app.js",
  "./js/core/accounting.js",
  "./js/core/crypto.js",
  "./js/core/dom.js",
  "./js/core/format.js",
  "./js/core/ics.js",
  "./js/core/qr-svg.js",
  "./js/core/trip-time.js",
  "./js/data/card-detail-map.js",
  "./js/data/public-shell.js",
  "./js/data/viet-phrases.js",
  "./js/features/accom.js",
  "./js/features/alarms.js",
  "./js/features/bookings.js",
  "./js/features/budget-admin.js",
  "./js/features/card-detail.js",
  "./js/features/cards.js",
  "./js/features/checklist.js",
  "./js/features/dining.js",
  "./js/features/driver-card.js",
  "./js/features/family-gate.js",
  "./js/features/home.js",
  "./js/features/honthom-guide.js",
  "./js/features/house-guide.js",
  "./js/features/nav-header.js",
  "./js/features/notices.js",
  "./js/features/phrases.js",
  "./js/features/place-adder.js",
  "./js/features/planner.js",
  "./js/features/search.js",
  "./js/features/senior.js",
  "./js/features/settings.js",
  "./js/features/share.js",
  "./js/features/shopping.js",
  "./js/features/sunset-guide.js",
  "./js/features/ui-helpers.js",
  "./js/state/family-session.js",
  "./js/state/store.js",
  "./js/state/vault-session.js",
  "./manifest.json",
  "./styles/app.css",
  "./vendor/leaflet/images/layers-2x.png",
  "./vendor/leaflet/images/layers.png",
  "./vendor/leaflet/images/marker-icon-2x.png",
  "./vendor/leaflet/images/marker-icon.png",
  "./vendor/leaflet/images/marker-shadow.png",
  "./vendor/leaflet/leaflet.css",
  "./vendor/leaflet/leaflet.js"
];
const DYNAMIC_JSON_PATHS = new Set(['data.json', 'data/family.enc.json', 'data/vault.enc.json']);

function canonicalRelPath(url) {
  const scopePath = new URL(self.registration.scope).pathname;
  if (!url.pathname.startsWith(scopePath)) return null;
  return url.pathname.slice(scopePath.length);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS.map((u) => new Request(u, { cache: 'reload' }))))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('mango-s4-v27') && k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function fetchWithTimeout(request, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(request, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function handleDynamicJson(relPath) {
  const canonicalUrl = new URL('./' + relPath, self.registration.scope).href;
  try {
    const res = await fetchWithTimeout(new Request(canonicalUrl, { cache: 'no-store' }), 3500);
    if (res && res.ok && res.type === 'basic') {
      const clone = res.clone();
      const cache = await caches.open(CACHE_NAME);
      await cache.put(canonicalUrl, clone);
      return res;
    }
  } catch {
    // Fall back to canonical cached response when offline
  }
  const cached = await caches.match(canonicalUrl);
  if (cached) return cached;
  return new Response(JSON.stringify({ offline: true }), {
    status: 503,
    headers: { 'Content-Type': 'application/json' }
  });
}

async function handleNavigation(request) {
  const indexUrl = new URL('./index.html', self.registration.scope).href;
  try {
    const res = await fetchWithTimeout(request, 3000);
    if (res && res.ok && res.type === 'basic') {
      const clone = res.clone();
      const cache = await caches.open(CACHE_NAME);
      await cache.put(indexUrl, clone);
      return res;
    }
  } catch {}
  const cached = await caches.match(indexUrl);
  if (cached) return cached;
  return new Response('오프라인 상태입니다.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}

async function handleCacheFirst(request) {
  const cached = await caches.match(request, { ignoreSearch: true });
  if (cached) return cached;
  try {
    const res = await fetch(request);
    if (res && res.ok && res.type === 'basic') {
      const clone = res.clone();
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, clone);
    }
    return res;
  } catch {
    return new Response('', { status: 504 });
  }
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  if (event.request.headers.has('Authorization')) return;

  const url = new URL(event.request.url);
  // Strictly skip all cross-origin requests (api.github.com, ArcGIS tiles, etc.)
  if (url.origin !== self.location.origin) return;

  const relPath = canonicalRelPath(url);
  if (relPath && DYNAMIC_JSON_PATHS.has(relPath)) {
    event.respondWith(handleDynamicJson(relPath));
    return;
  }

  if (event.request.mode === 'navigate') {
    event.respondWith(handleNavigation(event.request));
    return;
  }

  event.respondWith(handleCacheFirst(event.request));
});
