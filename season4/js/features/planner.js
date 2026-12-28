/**
 * Interactive Map Planner tab (Illustrated map + Local Leaflet real map with auto offline fallback).
 * - Uses Leaflet 1.9.4 L.divIcon({ html: HTMLElement }) (100% CSP style-src 'self' compliant!)
 * - Auto-falls back to illustrated map if !navigator.onLine or >= 4 tile errors in 3s
 * - Invalidates Leaflet map size on tab re-entry
 * - Integrates Place Adder modal for editing/adding custom places
 */

import { el, svgEl, clear, safeUrl } from '../core/dom.js';
import { CAT_BADGE_MAP } from '../data/public-shell.js';
import { getFamilyData, getState, getPlace, getAllPlaces, getActivePlan, updateAdminDayPlan, resetDayPlanToOfficial, persistState } from '../state/store.js';
import { isVaultUnlocked } from '../state/vault-session.js';
import { openPlaceAdderModal } from './place-adder.js';
import { openDriverCard } from './driver-card.js';
import { showToast } from './ui-helpers.js';

let leafletMap = null;
let leafletMarkers = null;
let leafletPolyline = null;
let tileLayer = null;
let tileErrorTimes = [];
let tileLoadedCount = 0;
let offlineBannerMsg = '';

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

export function resolveIllustratedPinPos(place, day, idx, total, allPlacesMap = {}) {
  const dayKey = String(day);
  const mp = place?.mapPos?.[dayKey] || place?.mapPos?.[day];
  if (Array.isArray(mp) && mp.length >= 2 && Number.isFinite(Number(mp[0])) && Number.isFinite(Number(mp[1]))) {
    return { x: Number(mp[0]), y: Number(mp[1]), approximate: false };
  }

  const anchors = Object.values(allPlacesMap || {}).filter((a) => {
    const amp = a?.mapPos?.[dayKey] || a?.mapPos?.[day];
    return Array.isArray(amp) && amp.length >= 2 && Number.isFinite(Number(amp[0])) && Number.isFinite(Number(amp[1]));
  }).map((a) => {
    const amp = a.mapPos[dayKey] || a.mapPos[day];
    return { ...a, ax: Number(amp[0]), ay: Number(amp[1]) };
  });

  if (Number.isFinite(Number(place?.lat)) && Number.isFinite(Number(place?.lng))) {
    const pLat = Number(place.lat);
    const pLng = Number(place.lng);
    const gpsAnchors = anchors.filter((a) => Number.isFinite(Number(a.lat)) && Number.isFinite(Number(a.lng)));
    if (gpsAnchors.length >= 2) {
      let wSum = 0;
      let xSum = 0;
      let ySum = 0;
      for (const a of gpsAnchors) {
        const dLat = pLat - Number(a.lat);
        const dLng = pLng - Number(a.lng);
        const w = 1 / (dLat * dLat + dLng * dLng + 1e-7);
        wSum += w;
        xSum += a.ax * w;
        ySum += a.ay * w;
      }
      if (wSum > 0) {
        return {
          x: Math.round(clamp(xSum / wSum, 10, 90) * 10) / 10,
          y: Math.round(clamp(ySum / wSum, 12, 88) * 10) / 10,
          approximate: true
        };
      }
    }
  }

  if (place?.region) {
    const regionAnchors = anchors.filter((a) => a.region === place.region);
    if (regionAnchors.length >= 1) {
      const avgX = regionAnchors.reduce((s, a) => s + a.ax, 0) / regionAnchors.length;
      const avgY = regionAnchors.reduce((s, a) => s + a.ay, 0) / regionAnchors.length;
      return {
        x: Math.round(clamp(avgX, 10, 90) * 10) / 10,
        y: Math.round(clamp(avgY, 12, 88) * 10) / 10,
        approximate: true
      };
    }
  }

  if (Number.isFinite(place?.x) && Number.isFinite(place?.y)) {
    return { x: Number(place.x), y: Number(place.y), approximate: true };
  }

  const cols = Math.max(2, total);
  return {
    x: Math.round((18 + ((idx * 64) / (cols - 1 || 1))) * 10) / 10,
    y: 36 + ((idx % 2) * 24),
    approximate: true
  };
}

function deconflictPinPositions(positions) {
  const out = positions.map((p) => ({ ...p }));
  for (let i = 1; i < out.length; i++) {
    let nudged = 0;
    for (let attempt = 0; attempt < 10; attempt++) {
      let clash = false;
      for (let j = 0; j < i; j++) {
        const dx = out[i].x - out[j].x;
        const dy = out[i].y - out[j].y;
        if (Math.hypot(dx, dy) < 4.2) {
          clash = true;
          break;
        }
      }
      if (!clash) break;
      nudged += 1;
      const angle = ((i * 53 + nudged * 36) % 360) * (Math.PI / 180);
      out[i].x = Math.round(clamp(out[i].x + Math.cos(angle) * 3.8, 8, 92) * 10) / 10;
      out[i].y = Math.round(clamp(out[i].y + Math.sin(angle) * 3.8, 10, 90) * 10) / 10;
    }
  }
  return out;
}

function escapeXml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function exportKmlForDay(day, stops, meta) {
  const valid = stops.filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng));
  if (!valid.length) { showToast('내보낼 좌표가 없습니다.'); return; }
  const placemarks = valid.map((p, i) =>
    `<Placemark><name>${escapeXml(`${i + 1}. ${p.name}`)}</name><description>${escapeXml(p.familyFit || p.hours || '')}</description><Point><coordinates>${p.lng},${p.lat},0</coordinates></Point></Placemark>`
  ).join('');
  const coords = valid.map(p => `${p.lng},${p.lat},0`).join(' ');
  const kml = `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${escapeXml(meta?.label || `Day ${day}`)}</name>${placemarks}<Placemark><name>동선 경로</name><LineString><coordinates>${coords}</coordinates></LineString></Placemark></Document></kml>`;
  const blob = new Blob([kml], { type: 'application/vnd.google-earth.kml+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: `mango-s4-day${day}.kml`, className: 'hidden' });
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => { try { URL.revokeObjectURL(url); } catch {} }, 60_000);
  showToast(`Day ${day} KML 파일을 저장했습니다.`);
}

function openGmapsRoute(stops) {
  const valid = stops.filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng));
  if (!valid.length) return;
  const coords = valid.map(p => `${p.lat},${p.lng}`);
  const url = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(coords[0])}&destination=${encodeURIComponent(coords[coords.length - 1])}${coords.length > 2 ? '&waypoints=' + coords.slice(1, -1).map(encodeURIComponent).join('|') : ''}&travelmode=driving`;
  window.open(safeUrl(url), '_blank', 'noopener,noreferrer');
}

export function invalidatePlannerMap() {
  if (leafletMap) {
    setTimeout(() => {
      try { leafletMap.invalidateSize(); } catch {}
    }, 60);
  }
}

function destroyLeaflet() {
  if (leafletMap) {
    try { leafletMap.remove(); } catch {}
    leafletMap = null;
    leafletMarkers = null;
    leafletPolyline = null;
    tileLayer = null;
  }
}

function mountRealMap(mapHost, stops, onFallbackOffline, onSelectSpot) {
  if (!globalThis.L) {
    onFallbackOffline('지도 라이브러리를 불러오지 못해 일러스트 지도로 표시합니다.');
    return;
  }
  if (!navigator.onLine) {
    onFallbackOffline('오프라인 상태 감지: 캐시된 일러스트 지도로 자동 전환했습니다.');
    return;
  }

  // Explicitly bind vendored image path (zero CDN)
  globalThis.L.Icon.Default.imagePath = './vendor/leaflet/images/';

  destroyLeaflet();
  clear(mapHost);
  tileErrorTimes = [];
  tileLoadedCount = 0;

  leafletMap = globalThis.L.map(mapHost, { zoomControl: true }).setView([10.05, 104.01], 12);
  tileLayer = globalThis.L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    { attribution: 'Tiles © Esri', maxZoom: 18 }
  );

  tileLayer.on('tileload', () => {
    if (tileLoadedCount === 0) offlineBannerMsg = '';
    tileLoadedCount += 1;
  });
  tileLayer.on('tileerror', () => {
    const now = Date.now();
    tileErrorTimes = tileErrorTimes.filter(t => now - t < 3000);
    tileErrorTimes.push(now);
    if (tileLoadedCount === 0 && tileErrorTimes.length >= 4) {
      onFallbackOffline('외부 지도 서버 응답 지연/오프라인: 일러스트 지도로 자동 전환했습니다.');
    }
  });
  tileLayer.addTo(leafletMap);

  leafletMarkers = globalThis.L.layerGroup().addTo(leafletMap);
  const validStops = stops.filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng));
  const latLngs = [];

  validStops.forEach((p, idx) => {
    const ll = [p.lat, p.lng];
    latLngs.push(ll);
    // Safe HTMLElement passed to L.divIcon (zero HTML string / zero inline style attr!)
    const markerEl = el('div', { className: 'leaflet-mango-pin', text: String(idx + 1) });
    const icon = globalThis.L.divIcon({
      className: 'leaflet-mango-pin-wrap',
      html: markerEl,
      iconSize: [30, 30],
      iconAnchor: [15, 15]
    });
    const m = globalThis.L.marker(ll, { icon, title: p.name }).addTo(leafletMarkers);
    m.on('click', () => onSelectSpot(p.id));
  });

  if (latLngs.length > 1) {
    leafletPolyline = globalThis.L.polyline(latLngs, { color: '#0f766e', weight: 3, dashArray: '6,6' }).addTo(leafletMap);
  }
  if (latLngs.length) {
    leafletMap.fitBounds(globalThis.L.latLngBounds(latLngs), { padding: [36, 36], maxZoom: 15 });
  }
}

export function renderPlanner(container) {
  const family = getFamilyData();
  if (!container || !family) return;

  const st = getState();
  const isAdmin = isVaultUnlocked();
  const day = st.activeDay || 1;
  const dayKey = String(day);
  const meta = family.dayMaps?.[dayKey] || {};
  const planIds = getActivePlan()[dayKey] || [];
  const stops = planIds.map(getPlace).filter(Boolean);
  if (st.selectedSpotId && !stops.some(p => p.id === st.selectedSpotId)) {
    st.selectedSpotId = stops[0]?.id || null;
  } else if (!st.selectedSpotId && stops.length) {
    st.selectedSpotId = stops[0].id;
  }

  destroyLeaflet();
  clear(container);

  const bannerSlot = el('div', { id: 'plannerOfflineNotice' });

  const showOfflineBanner = (msg) => {
    offlineBannerMsg = msg;
    st.mapMode = 'illust';
    renderPlanner(container);
    showToast(msg, 4500);
  };

  // Day tabs & actions
  const topCard = el('div', { className: 'bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200 shadow-sm space-y-3' }, [
    el('div', { className: 'flex flex-wrap items-center justify-between gap-2' }, [
      el('div', { className: 'flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5' },
        [1, 2, 3, 4, 5, 6].map(dn => el('button', {
          type: 'button',
          className: `px-3 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap min-h-[40px] ${dn === day ? 'bg-ocean-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`,
          text: `${dn}일차`,
          onClick: () => {
            st.activeDay = dn;
            st.selectedSpotId = null;
            persistState();
            renderPlanner(container);
          }
        }))
      ),
      el('div', { className: 'flex flex-wrap gap-1.5' }, [
        isAdmin ? el('button', {
          id: 'plannerAddPlaceBtn',
          type: 'button',
          className: 'px-3 py-2 rounded-xl bg-sunset-700 hover:bg-sunset-800 text-white text-xs font-extrabold min-h-[40px]',
          text: '➕ 장소·식당 추가',
          onClick: () => openPlaceAdderModal(null, day)
        }) : null,
        el('button', {
          type: 'button',
          className: 'px-3 py-2 rounded-xl bg-ocean-700 hover:bg-ocean-800 text-white text-xs font-extrabold min-h-[40px]',
          text: '🧭 구글지도 경로',
          onClick: () => openGmapsRoute(stops)
        }),
        el('button', {
          type: 'button',
          className: 'px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-extrabold min-h-[40px]',
          text: '📥 KML',
          onClick: () => exportKmlForDay(day, stops, meta)
        })
      ])
    ]),
    el('div', { className: 'flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700 bg-slate-50 rounded-xl px-3.5 py-2 border border-slate-200' }, [
      el('span', { className: 'font-extrabold text-slate-900', text: `${meta.label || ''} · ${meta.theme || ''}` }),
      el('span', { className: 'font-semibold text-ocean-800', text: `🛏️ ${meta.stay || ''}` })
    ]),
    bannerSlot
  ]);

  if (offlineBannerMsg) {
    bannerSlot.appendChild(el('div', {
      className: 'rounded-xl bg-amber-50 border border-amber-300 px-3 py-2 text-xs font-bold text-amber-950',
      text: offlineBannerMsg
    }));
  }

  // Map container
  let zoom = 1;
  const mapStage = el('div', { className: 'relative w-full h-full origin-top-left' });
  const zoomText = el('span', { className: 'text-[11px] font-bold text-slate-700 w-10 text-center tabular-nums', text: '100%' });

  const applyZoom = (next) => {
    zoom = Math.min(3, Math.max(1, next));
    mapStage.style.transform = `scale(${zoom})`;
    zoomText.textContent = `${Math.round(zoom * 100)}%`;
    // 1x permits vertical page scrolling (pan-y); zoomed enables pan
    mapViewport.classList.toggle('touch-pan-y', zoom === 1);
  };

  const mapViewport = el('div', {
    id: 'mapViewport',
    className: 'relative w-full aspect-[16/9] bg-sky-100 overflow-auto touch-pan-y'
  });

  let hasApproximatePin = false;
  if (st.mapMode === 'illust') {
    const allPlacesMap = getAllPlaces();
    const rawPositions = stops.map((p, i) => resolveIllustratedPinPos(p, day, i, stops.length, allPlacesMap));
    const pinPositions = deconflictPinPositions(rawPositions);
    hasApproximatePin = pinPositions.some((pos) => pos.approximate);
    mapStage.classList.toggle('planner-labels-hidden', !st.showPinLabels);

    const svg = svgEl('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', className: 'absolute inset-0 w-full h-full pointer-events-none' });
    if (stops.length > 1) {
      const pts = pinPositions.map((pos) => `${pos.x},${pos.y}`).join(' ');
      svg.appendChild(svgEl('polyline', {
        points: pts,
        fill: 'none',
        stroke: '#0f766e',
        'stroke-width': '0.9',
        'stroke-dasharray': '2,1.5'
      }));
    }
    const pinsLayer = el('div', { className: 'absolute inset-0' },
      stops.map((p, idx) => {
        const pos = pinPositions[idx];
        const sel = p.id === st.selectedSpotId;
        const shortName = (p.name || '').split(' (')[0].slice(0, 10);
        return el('button', {
          type: 'button',
          dataset: { pinNum: String(idx + 1) },
          className: `map-pin absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center rounded-full text-xs font-extrabold border-2 border-white shadow-md ${sel ? 'selected bg-sunset-700 text-white z-20' : 'bg-ocean-700 text-white z-10'}`,
          style: { left: `${pos.x}%`, top: `${pos.y}%` },
          'aria-label': `${idx + 1}. ${p.name}`,
          onClick: () => {
            st.selectedSpotId = p.id;
            renderPlanner(container);
          }
        }, [
          String(idx + 1),
          el('span', { className: 'planner-pin-label', text: shortName })
        ]);
      })
    );
    mapStage.append(
      el('img', {
        src: meta.img || `./assets/map_day${day}.jpg`,
        alt: meta.label || `Day ${day} 일러스트 지도`,
        className: 'w-full h-full object-cover block'
      }),
      svg,
      pinsLayer
    );
    mapViewport.appendChild(mapStage);
  } else {
    const leafletHost = el('div', { id: 'leafletMap', className: 'w-full h-full z-10' });
    mapViewport.appendChild(leafletHost);
    setTimeout(() => {
      mountRealMap(leafletHost, stops, showOfflineBanner, (id) => {
        st.selectedSpotId = id;
        renderPlanner(container);
      });
    }, 0);
  }

  const mapCard = el('div', { className: 'bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden' }, [
    el('div', { className: 'px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2' }, [
      el('div', { className: 'inline-flex rounded-xl bg-slate-200 p-0.5' }, [
        el('button', {
          type: 'button',
          className: `px-3 py-1.5 rounded-lg text-xs font-extrabold min-h-[36px] ${st.mapMode === 'illust' ? 'bg-white text-ocean-900 shadow-sm' : 'text-slate-700'}`,
          text: '🎨 일러스트',
          onClick: () => { offlineBannerMsg = ''; st.mapMode = 'illust'; renderPlanner(container); }
        }),
        el('button', {
          type: 'button',
          id: 'modeRealBtn',
          className: `px-3 py-1.5 rounded-lg text-xs font-extrabold min-h-[36px] ${st.mapMode === 'real' ? 'bg-white text-ocean-900 shadow-sm' : 'text-slate-700'}`,
          text: '🗺️ 실제 지도',
          onClick: () => {
            if (!navigator.onLine) {
              showOfflineBanner('오프라인 상태: 일러스트 지도로 자동 유지합니다.');
              return;
            }
            offlineBannerMsg = '';
            st.mapMode = 'real';
            renderPlanner(container);
          }
        })
      ]),
      st.mapMode === 'illust' ? el('div', { className: 'flex flex-wrap items-center gap-1' }, [
        el('button', {
          id: 'plannerLabelToggleBtn',
          type: 'button',
          className: 'px-2.5 h-9 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-800 whitespace-nowrap',
          text: st.showPinLabels ? '🏷️ 라벨 숨기기' : '🏷️ 라벨 보이기',
          onClick: () => {
            st.showPinLabels = !st.showPinLabels;
            persistState();
            renderPlanner(container);
          }
        }),
        el('button', { type: 'button', className: 'w-9 h-9 rounded-lg bg-white border border-slate-300 font-bold text-slate-800', text: '−', 'aria-label': '축소', onClick: () => applyZoom(zoom - 0.5) }),
        zoomText,
        el('button', { type: 'button', className: 'w-9 h-9 rounded-lg bg-white border border-slate-300 font-bold text-slate-800', text: '+', 'aria-label': '확대', onClick: () => applyZoom(zoom + 0.5) }),
        el('button', { type: 'button', className: 'px-2.5 h-9 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-800', text: '초기화', onClick: () => applyZoom(1) })
      ]) : el('span', { className: 'text-[11px] font-bold text-slate-600', text: '오프라인 시 자동 전환' })
    ]),
    mapViewport,
    (st.mapMode === 'illust' && hasApproximatePin) ? el('p', {
      className: 'px-3.5 py-2 bg-amber-50 border-t border-amber-200 text-[11px] font-semibold text-amber-950 break-keep',
      text: "※ 직접 추가했거나 다른 일차에서 가져온 장소는 근사 위치로 표시됩니다. 정확한 위치는 '실제 지도' 탭에서 확인하세요."
    }) : null
  ]);

  // Selected spot detail card (null-safe reviews!)
  const selected = stops.find(p => p.id === st.selectedSpotId) || null;
  const selectedIsAdded = Boolean(selected && (selected.isCustom || selected.isSharedAdded));
  const detailCard = selected ? el('div', { className: 'bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2.5' }, [
    el('div', { className: 'flex items-start justify-between gap-2' }, [
      el('div', { className: 'space-y-1' }, [
        el('div', { className: 'flex flex-wrap gap-1.5 items-center' }, [
          el('span', { className: `px-2 py-0.5 rounded-full text-[11px] font-bold border ${CAT_BADGE_MAP[selected.cat] || 'bg-slate-100 text-slate-700'}`, text: selected.cat || '장소' }),
          el('span', { className: 'text-xs font-bold text-slate-600', text: selected.region || '' }),
          selectedIsAdded ? el('span', {
            className: 'px-2 py-0.5 rounded-full bg-ocean-50 text-ocean-800 text-[10px] font-extrabold',
            text: selected.isSharedAdded && !selected.isCustom ? '공유 추가' : '관리자 초안'
          }) : null
        ]),
        el('h3', { className: 'text-base font-extrabold text-slate-900', text: selected.name }),
        el('div', { className: 'text-xs text-slate-600', text: `🕒 ${selected.hours || '운영시간 현지 확인'}${selected.rating ? ` · ★${selected.rating}` : ''}${Number.isFinite(selected.reviews) ? ` (${selected.reviews.toLocaleString('ko-KR')})` : ''}` })
      ])
    ]),
    selected.familyFit ? el('p', { className: 'text-xs text-slate-800 bg-slate-50 rounded-xl p-2.5 break-keep', text: selected.familyFit }) : null,
    selected.tip ? el('p', { className: 'text-xs text-sunset-800 font-semibold break-keep', text: `💡 ${selected.tip}` }) : null,
    el('div', { className: 'flex flex-wrap gap-2' }, [
      el('a', {
        href: safeUrl(selected.mapUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(selected.name + ' Phu Quoc')}`),
        target: '_blank',
        rel: 'noopener noreferrer',
        className: 'px-3 py-2 rounded-xl bg-ocean-700 text-white text-xs font-extrabold min-h-[40px] inline-flex items-center',
        text: '📍 구글 지도'
      }),
      el('button', {
        type: 'button',
        className: 'px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-extrabold min-h-[40px]',
        text: '🚖 기사님 주소',
        onClick: () => openDriverCard({ koName: selected.name, vietName: selected.vietName || selected.name, vietAddress: selected.vietAddress || selected.name + ', Phu Quoc' })
      }),
      (isAdmin && selectedIsAdded) ? el('button', {
        id: 'plannerEditPlaceBtn',
        type: 'button',
        className: 'px-3 py-2 rounded-xl bg-slate-100 text-slate-800 text-xs font-extrabold min-h-[40px]',
        text: '✏️ 장소 수정',
        onClick: () => openPlaceAdderModal(selected)
      }) : null
    ])
  ]) : el('div', { className: 'bg-white rounded-2xl p-4 border border-slate-200 text-xs text-slate-600 font-semibold text-center', text: '경유지를 선택하면 상세 정보가 표시됩니다.' });

  // Route list (read-only for general family, editable for admin)
  const routeList = el('div', { className: 'bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2.5' }, [
    el('div', { className: 'flex items-center justify-between gap-2' }, [
      el('h3', { className: 'text-sm font-extrabold text-slate-900', text: `📍 ${day}일차 동선 (${stops.length}곳)` }),
      isAdmin ? el('button', {
        id: 'plannerResetDayBtn',
        type: 'button',
        className: 'px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-extrabold text-slate-700 min-h-[36px]',
        text: '기본 동선 복원',
        onClick: () => {
          resetDayPlanToOfficial(dayKey);
          renderPlanner(container);
          showToast(`Day ${day} 공식 동선으로 복원했습니다.`);
        }
      }) : el('span', {
        id: 'plannerReadOnlyBadge',
        className: 'px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-600 shrink-0',
        text: '👀 열람 전용'
      })
    ]),
    isAdmin ? el('div', {
      className: 'rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] font-bold text-amber-950 break-keep',
      text: '🛠️ 관리자 편집 중 · 변경 후 [🔒 총무 예산 → data.json 발행]으로 가족 전체에 반영하세요.'
    }) : null,
    el('div', { className: 'space-y-2' },
      stops.map((p, idx) => el('div', {
        className: `rounded-xl p-2.5 border flex items-center justify-between gap-2 ${p.id === st.selectedSpotId ? 'bg-ocean-50 border-ocean-300' : 'bg-slate-50 border-slate-200'}`
      }, [
        el('button', {
          type: 'button',
          className: 'flex items-center gap-2.5 min-w-0 flex-1 text-left min-h-[40px]',
          onClick: () => { st.selectedSpotId = p.id; renderPlanner(container); }
        }, [
          el('span', { className: 'w-6 h-6 rounded-full bg-ocean-700 text-white text-xs font-extrabold flex items-center justify-center shrink-0', text: String(idx + 1) }),
          el('div', { className: 'min-w-0 flex-1' }, [
            el('div', { className: 'text-xs font-extrabold text-slate-900 truncate', text: p.name }),
            el('div', { className: 'text-[11px] text-slate-600 truncate', text: `${p.cat || ''} · ${p.region || ''}` })
          ])
        ]),
        isAdmin ? el('div', { className: 'flex items-center gap-1 shrink-0' }, [
          el('button', {
            type: 'button',
            disabled: idx === 0,
            'aria-label': '위로 이동',
            className: 'w-9 h-9 rounded-lg bg-white border border-slate-300 text-xs font-bold disabled:opacity-30',
            text: '↑',
            onClick: () => {
              const arr = planIds.slice();
              [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
              updateAdminDayPlan(dayKey, arr);
              renderPlanner(container);
            }
          }),
          el('button', {
            type: 'button',
            disabled: idx === stops.length - 1,
            'aria-label': '아래로 이동',
            className: 'w-9 h-9 rounded-lg bg-white border border-slate-300 text-xs font-bold disabled:opacity-30',
            text: '↓',
            onClick: () => {
              const arr = planIds.slice();
              [arr[idx], arr[idx + 1]] = [arr[idx + 1], arr[idx]];
              updateAdminDayPlan(dayKey, arr);
              renderPlanner(container);
            }
          }),
          el('button', {
            type: 'button',
            'aria-label': '일정에서 제거',
            className: 'w-9 h-9 rounded-lg bg-white border border-slate-300 text-rose-700 text-xs font-extrabold',
            text: '×',
            onClick: () => {
              const arr = planIds.filter((_, i) => i !== idx);
              if (st.selectedSpotId === p.id) st.selectedSpotId = null;
              updateAdminDayPlan(dayKey, arr);
              renderPlanner(container);
            }
          })
        ]) : null
      ]))
    ),
    // Quick dropdown to add any DB/candidate place to this day (admin only)
    isAdmin ? (() => {
      const candidates = Object.values(getAllPlaces()).filter(p => !planIds.includes(p.id));
      if (!candidates.length) return null;
      const sel = el('select', {
        className: 'flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 bg-white text-base sm:text-xs font-semibold min-h-[44px]'
      }, candidates.map(c => el('option', { value: c.id, text: `[${c.region || '기타'}] ${c.name}` })));
      return el('div', { className: 'flex gap-2 pt-2 border-t border-slate-100' }, [
        sel,
        el('button', {
          type: 'button',
          className: 'px-3.5 py-2 rounded-xl bg-ocean-700 text-white text-xs font-extrabold shrink-0 min-h-[44px]',
          text: '일차 추가',
          onClick: () => {
            if (!sel.value) return;
            updateAdminDayPlan(dayKey, [...planIds, sel.value]);
            renderPlanner(container);
          }
        })
      ]);
    })() : null
  ]);

  const grid = el('div', { className: 'grid grid-cols-1 lg:grid-cols-12 gap-4 items-start' }, [
    el('div', { className: 'lg:col-span-7 space-y-3' }, [mapCard, detailCard]),
    el('div', { className: 'lg:col-span-5 space-y-3' }, [routeList])
  ]);

  container.append(topCard, grid);
}
