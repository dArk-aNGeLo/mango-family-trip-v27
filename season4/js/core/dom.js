/**
 * Safe DOM builder and URL / Google Maps link parser.
 * Zero innerHTML, zero setAttribute('style', ...), strict URL allowlisting.
 */

const ALLOWED_EMERGENCY_TELS = new Set(['+82-2-3210-0404', '113', '114', '115']);
const GMAPS_ALLOWED_HOSTS = new Set([
  'maps.app.goo.gl',
  'goo.gl',
  'google.com',
  'www.google.com',
  'maps.google.com',
  'google.co.kr',
  'www.google.co.kr'
]);

export function clear(node) {
  if (!node) return node;
  if (typeof node.replaceChildren === 'function') {
    node.replaceChildren();
  } else {
    while (node.firstChild) node.removeChild(node.firstChild);
  }
  return node;
}

export function appendChildren(parent, children) {
  if (children == null || children === false) return parent;
  if (Array.isArray(children)) {
    for (const c of children) appendChildren(parent, c);
    return parent;
  }
  if (typeof children === 'object' && typeof children.nodeType === 'number') {
    parent.appendChild(children);
    return parent;
  }
  parent.appendChild(document.createTextNode(String(children)));
  return parent;
}

export function el(tag, attrs = null, children = null) {
  const node = document.createElement(tag);
  if (attrs && typeof attrs === 'object') {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'className' || k === 'class') {
        node.className = String(v);
      } else if (k === 'text') {
        node.textContent = String(v);
      } else if (k === 'dataset' && typeof v === 'object') {
        for (const [dk, dv] of Object.entries(v)) {
          if (dv !== undefined && dv !== null) node.dataset[dk] = String(dv);
        }
      } else if (k === 'style' && typeof v === 'object') {
        // CSSOM assignment only (compliant with CSP style-src 'self')
        for (const [sk, sv] of Object.entries(v)) {
          if (sv === undefined || sv === null) continue;
          if (sk.startsWith('--')) {
            node.style.setProperty(sk, String(sv));
          } else {
            node.style[sk] = String(sv);
          }
        }
      } else if (k.startsWith('on') && typeof v === 'function') {
        node.addEventListener(k.slice(2).toLowerCase(), v);
      } else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'readOnly' || k === 'required' || k === 'multiple' || k === 'hidden') {
        node[k] = Boolean(v);
      } else if (k === 'value') {
        node.value = String(v);
      } else if (k === 'htmlFor') {
        node.htmlFor = String(v);
      } else if (k === 'href' || k === 'src') {
        node.setAttribute(k, String(v));
      } else if (v === true) {
        node.setAttribute(k, '');
      } else {
        node.setAttribute(k, String(v));
      }
    }
  }
  if (children !== null && children !== undefined) {
    appendChildren(node, children);
  }
  return node;
}

export function svgEl(tag, attrs = null, children = null) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  if (attrs && typeof attrs === 'object') {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'className' || k === 'class') {
        node.setAttribute('class', String(v));
      } else {
        node.setAttribute(k, String(v));
      }
    }
  }
  if (children !== null && children !== undefined) {
    const arr = Array.isArray(children) ? children : [children];
    for (const c of arr) {
      if (c && typeof c.nodeType === 'number') node.appendChild(c);
    }
  }
  return node;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
    .replaceAll('`', '&#96;');
}

export function safeUrl(url, fallback = '#') {
  if (typeof url !== 'string') return fallback;
  const trimmed = url.trim();
  if (!trimmed) return fallback;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') return parsed.href;
  } catch {
    return fallback;
  }
  return fallback;
}

export function safeEmergencyTel(raw) {
  const cleaned = String(raw || '').trim();
  if (ALLOWED_EMERGENCY_TELS.has(cleaned)) return 'tel:' + cleaned;
  return null;
}

export function isPhuQuocCoord(lat, lng) {
  return Number.isFinite(lat) && Number.isFinite(lng) &&
    lat >= 9.8 && lat <= 10.6 && lng >= 103.7 && lng <= 104.3;
}

/**
 * Parses pasted Google Maps share text, full URL, short URL, or raw lat,lng.
 * Handles mobile share format like: "Place Name\nhttps://maps.app.goo.gl/xxxxx"
 */
export function parseGoogleMapsUrl(rawInput) {
  const input = String(rawInput ?? '').trim();
  if (!input) {
    return { ok: false, kind: 'invalid', url: '', lat: null, lng: null, inferredName: '', inPhuQuoc: false, error: '구글맵 주소 또는 좌표를 입력해 주세요.' };
  }

  // Reject dangerous schemes immediately
  if (/\b(?:javascript|data|vbscript|file):/i.test(input)) {
    return { ok: false, kind: 'invalid', url: '', lat: null, lng: null, inferredName: '', inPhuQuoc: false, error: '허용되지 않는 링크 형식입니다. https:// 구글맵 링크만 붙여넣어 주세요.' };
  }

  // 1) Raw coordinates input: "10.0290, 104.0063" or "10.0290 104.0063"
  const rawCoord = input.match(/^(-?\d{1,2}\.\d{3,})\s*[,\s]\s*(-?\d{1,3}\.\d{3,})$/);
  if (rawCoord) {
    const lat = Number(rawCoord[1]);
    const lng = Number(rawCoord[2]);
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return {
        ok: true,
        kind: 'coords',
        url: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        inferredName: '',
        inPhuQuoc: isPhuQuocCoord(lat, lng),
        error: ''
      };
    }
  }

  // 2) Extract first https:// URL inside possibly multiline share text
  const urlMatch = input.match(/https:\/\/[^\s<>"']+/i);
  if (!urlMatch) {
    if (/^http:\/\//i.test(input) || /\bhttp:\/\//i.test(input)) {
      return { ok: false, kind: 'invalid', url: '', lat: null, lng: null, inferredName: '', inPhuQuoc: false, error: '보안을 위해 https:// 구글맵 링크만 허용됩니다.' };
    }
    return { ok: false, kind: 'invalid', url: '', lat: null, lng: null, inferredName: '', inPhuQuoc: false, error: '유효한 구글맵 링크(https://...)를 찾지 못했습니다.' };
  }

  const candidate = urlMatch[0].replace(/[),.;]+$/, '');
  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    return { ok: false, kind: 'invalid', url: '', lat: null, lng: null, inferredName: '', inPhuQuoc: false, error: '올바른 URL 형식이 아닙니다.' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, kind: 'invalid', url: '', lat: null, lng: null, inferredName: '', inPhuQuoc: false, error: 'https:// 링크만 허용됩니다.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (!GMAPS_ALLOWED_HOSTS.has(host)) {
    return { ok: false, kind: 'invalid', url: '', lat: null, lng: null, inferredName: '', inPhuQuoc: false, error: '구글맵 공식 도메인(maps.app.goo.gl, google.com/maps 등)만 입력할 수 있습니다.' };
  }
  const pathCheck = parsed.pathname || '';
  if ((host === 'google.com' || host === 'www.google.com' || host === 'google.co.kr' || host === 'www.google.co.kr') &&
      !(pathCheck === '/maps' || pathCheck.startsWith('/maps/'))) {
    return { ok: false, kind: 'invalid', url: '', lat: null, lng: null, inferredName: '', inPhuQuoc: false, error: '구글맵 공식 경로(maps.app.goo.gl, google.com/maps/...)만 입력할 수 있습니다.' };
  }
  if (host === 'goo.gl' && !pathCheck.startsWith('/maps/')) {
    return { ok: false, kind: 'invalid', url: '', lat: null, lng: null, inferredName: '', inPhuQuoc: false, error: '구글맵 공식 경로(maps.app.goo.gl, google.com/maps/...)만 입력할 수 있습니다.' };
  }

  // Infer name from text before URL if multiline/share text was pasted
  let inferredName = '';
  const beforeUrl = input.slice(0, input.indexOf(urlMatch[0])).trim();
  if (beforeUrl) {
    const firstLine = beforeUrl.split(/\r?\n/)[0].replace(/[-–—|·]+$/, '').trim();
    if (firstLine && firstLine.length <= 40) inferredName = firstLine;
  }
  if (!inferredName) {
    const placeMatch = parsed.pathname.match(/\/maps\/place\/([^/]+)/);
    if (placeMatch) {
      try {
        const decoded = decodeURIComponent(placeMatch[1].replaceAll('+', ' ')).trim();
        if (decoded && decoded.length <= 50) inferredName = decoded;
      } catch {}
    }
  }

  // Extract coordinates in priority order: !3d!4d -> /@lat,lng -> ?q/ll/query/destination=
  const decodedHref = (() => {
    try { return decodeURIComponent(parsed.href); } catch { return parsed.href; }
  })();

  let lat = null;
  let lng = null;

  const p3d = decodedHref.match(/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/);
  const pAt = decodedHref.match(/@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/);
  const pQuery = decodedHref.match(/[?&](?:q|ll|query|destination)=(-?\d{1,2}\.\d+)\s*[,\s]+\s*(-?\d{1,3}\.\d+)/);

  const m = p3d || pAt || pQuery;
  if (m) {
    const la = Number(m[1]);
    const ln = Number(m[2]);
    if (Number.isFinite(la) && Number.isFinite(ln) && la >= -90 && la <= 90 && ln >= -180 && ln <= 180) {
      lat = Number(la.toFixed(6));
      lng = Number(ln.toFixed(6));
    }
  }

  const isShort = host === 'maps.app.goo.gl' || (host === 'goo.gl' && parsed.pathname.startsWith('/maps'));
  return {
    ok: true,
    kind: lat !== null ? 'full_url' : (isShort ? 'short_url' : 'full_url'),
    url: parsed.href,
    lat,
    lng,
    inferredName,
    inPhuQuoc: lat !== null ? isPhuQuocCoord(lat, lng) : false,
    error: ''
  };
}

export function sanitizePlainObject(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  const clean = Object.create(null);
  for (const key of Object.keys(obj)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      throw new Error('Forbidden object key detected');
    }
    clean[key] = obj[key];
  }
  return clean;
}

export function scrollPageToTop() {
  if (typeof window === 'undefined') return;
  const apply = () => {
    try { window.scrollTo({ top: 0, left: 0, behavior: 'auto' }); } catch { try { window.scrollTo(0, 0); } catch {} }
    try { if (document.documentElement) document.documentElement.scrollTop = 0; } catch {}
    try { if (document.body) document.body.scrollTop = 0; } catch {}
  };
  apply();
  if (typeof window.requestAnimationFrame === 'function') {
    window.requestAnimationFrame(() => {
      apply();
      window.requestAnimationFrame(apply);
    });
  }
}
