import test from 'node:test';
import assert from 'node:assert/strict';
import { parseGoogleMapsUrl, safeUrl } from '../../season4/js/core/dom.js';
import { resolveIllustratedPinPos } from '../../season4/js/features/planner.js';
import { sanitizeNoticeFeed } from '../../season4/js/adapters/static-notice.js';
import { validatePublishPayload } from '../../season4/js/adapters/github-publish.js';

test('parseGoogleMapsUrl parses full URLs, !3d!4d, @lat,lng, short links, and raw coords', () => {
  const r1 = parseGoogleMapsUrl('https://www.google.com/maps/place/Kingkong+Mart/@10.1296,103.9819,17z/data=!3m1!4b1!4m6!3d10.129612!4d103.981945');
  assert.equal(r1.ok, true);
  assert.equal(r1.lat, 10.129612);
  assert.equal(r1.lng, 103.981945);
  assert.equal(r1.inPhuQuoc, true);
  assert.equal(r1.inferredName, 'Kingkong Mart');

  const r2 = parseGoogleMapsUrl('https://www.google.com/maps/search/?api=1&query=10.0290,104.0063');
  assert.equal(r2.ok, true);
  assert.equal(r2.lat, 10.029);
  assert.equal(r2.lng, 104.0063);

  const r3 = parseGoogleMapsUrl('껌디디 맛집\nhttps://maps.app.goo.gl/abcDEF123');
  assert.equal(r3.ok, true);
  assert.equal(r3.kind, 'short_url');
  assert.equal(r3.url, 'https://maps.app.goo.gl/abcDEF123');
  assert.equal(r3.inferredName, '껌디디 맛집');

  const r4 = parseGoogleMapsUrl('10.1295, 103.9817');
  assert.equal(r4.ok, true);
  assert.equal(r4.kind, 'coords');
  assert.equal(r4.inPhuQuoc, true);
});

test('parseGoogleMapsUrl and safeUrl reject dangerous schemes and non-Google domains', () => {
  assert.equal(parseGoogleMapsUrl('javascript:alert(1)').ok, false);
  assert.equal(parseGoogleMapsUrl('http://maps.google.com/?q=10,104').ok, false);
  assert.equal(parseGoogleMapsUrl('https://evil.example.com/maps/@10,104').ok, false);
  assert.equal(safeUrl('javascript:alert(1)'), '#');
  assert.equal(safeUrl('http://qr.kakao.com/talk/abc'), '#');
  assert.equal(safeUrl('https://qr.kakao.com/talk/abc'), 'https://qr.kakao.com/talk/abc');
});

test('resolveIllustratedPinPos honors per-day mapPos, IDW GPS interpolation, and region centroid', () => {
  const allPlaces = {
    pqc_airport: { id: 'pqc_airport', region: '중부', lat: 10.1698, lng: 103.9931, mapPos: { '1': [36, 24], '6': [63, 27] } },
    ara_hotel: { id: 'ara_hotel', region: '소나시', lat: 10.128, lng: 103.981, mapPos: { '1': [56, 70], '2': [35, 19] } }
  };

  // Tier 1: exact per-day mapPos differs by day
  const d1 = resolveIllustratedPinPos(allPlaces.pqc_airport, 1, 0, 2, allPlaces);
  assert.deepEqual(d1, { x: 36, y: 24, approximate: false });
  const d6 = resolveIllustratedPinPos(allPlaces.pqc_airport, 6, 1, 2, allPlaces);
  assert.deepEqual(d6, { x: 63, y: 27, approximate: false });

  // Tier 2a: custom place near Sonasea snaps close to ara_hotel on Day 1 via IDW GPS
  const customNearSonasea = { id: 'custom1', region: '소나시', lat: 10.129, lng: 103.9815 };
  const interp = resolveIllustratedPinPos(customNearSonasea, 1, 0, 3, allPlaces);
  assert.equal(interp.approximate, true);
  assert.ok(Math.abs(interp.x - 56) < 3, `Expected x near 56, got ${interp.x}`);
  assert.ok(Math.abs(interp.y - 70) < 3, `Expected y near 70, got ${interp.y}`);

  // Tier 2b: region centroid fallback when GPS is missing
  const noGps = { id: 'custom2', region: '소나시' };
  const reg = resolveIllustratedPinPos(noGps, 1, 0, 3, allPlaces);
  assert.deepEqual(reg, { x: 56, y: 70, approximate: true });
});

test('sanitizeNoticeFeed and validatePublishPayload sanitize official plan and block secret leaks', () => {
  const raw = {
    version: 'v27',
    updatedAt: '2026-12-27',
    notices: [{ id: 'notice-20261227-01', title: '공지', body: '일정 업데이트', date: '2026-12-27', priority: 'info', active: true }],
    addedPlaces: [
      { id: 'prototype', name: 'bad', mapUrl: 'https://maps.app.goo.gl/bad' },
      { id: 'custom_123', name: '테스트식당', cat: '식당', region: '선셋타운', day: '2', mapUrl: 'https://maps.app.goo.gl/good123' }
    ],
    plan: {
      '1': ['ara_hotel', 'ara_hotel', '__proto__', 'bad id!'],
      '2': ['ara_hotel', 'custom_123', 'constructor', 'prototype']
    }
  };
  const cleaned = sanitizeNoticeFeed(raw);
  assert.equal(cleaned.addedPlaces.length, 1);
  assert.equal(cleaned.addedPlaces[0].day, '2');
  assert.deepEqual(cleaned.plan, { '1': ['ara_hotel'], '2': ['ara_hotel', 'custom_123'] });

  const okRes = validatePublishPayload(raw);
  assert.equal(okRes.ok, true);
  assert.deepEqual(okRes.data.plan, { '1': ['ara_hotel'], '2': ['ara_hotel', 'custom_123'] });

  const badPhone = validatePublishPayload({
    ...raw,
    notices: [{ id: 'notice-20261227-02', title: '연락처', body: '010-1234-5678', date: '2026-12-27', priority: 'normal', active: true }]
  });
  assert.equal(badPhone.ok, false);
});

test('Sec #2: parseGoogleMapsUrl rejects non-/maps Google paths and accepts official /maps paths', () => {
  assert.equal(parseGoogleMapsUrl('https://www.google.com/url?q=https://evil.example').ok, false);
  assert.equal(parseGoogleMapsUrl('https://google.co.kr/search?q=maps').ok, false);
  assert.equal(parseGoogleMapsUrl('https://goo.gl/evil123').ok, false);

  assert.equal(parseGoogleMapsUrl('https://www.google.com/maps/place/Test/@10.1,103.9,15z').ok, true);
  assert.equal(parseGoogleMapsUrl('https://google.co.kr/maps/@10.1,103.9,15z').ok, true);
  assert.equal(parseGoogleMapsUrl('https://goo.gl/maps/abc123').ok, true);
  assert.equal(parseGoogleMapsUrl('https://maps.google.com/?q=10.1,103.9').ok, true);
  assert.equal(parseGoogleMapsUrl('https://maps.app.goo.gl/abcDEF123').ok, true);
});

test('Sec #3: sanitizeNoticeFeed validates addedPlaces id, day allowlist, lat/lng range, and clamps x/y', () => {
  const cleaned = sanitizeNoticeFeed({
    version: 'v27',
    addedPlaces: [
      { id: 'bad id!', name: '거부됨', mapUrl: 'https://maps.app.goo.gl/bad' },
      { id: 'place_ok_1', name: '경계테스트', day: '99', lat: 999, lng: -999, x: -20, y: 150, mapUrl: 'https://www.google.com/maps/search/?api=1&query=10.12,103.98' }
    ]
  });
  assert.equal(cleaned.addedPlaces.length, 1);
  assert.equal(cleaned.addedPlaces[0].id, 'place_ok_1');
  assert.equal(cleaned.addedPlaces[0].day, '0');
  assert.equal(cleaned.addedPlaces[0].lat, 10.12);
  assert.equal(cleaned.addedPlaces[0].lng, 103.98);
  assert.equal(cleaned.addedPlaces[0].x, 0);
  assert.equal(cleaned.addedPlaces[0].y, 100);
});

test('Sec #1: validatePublishPayload blocks generic secrets, intl phones, emails, and extraBlockedTerms', () => {
  const base = {
    version: 'v27',
    notices: [{ id: 'notice-20261227-01', title: '안내', body: '정상 공지입니다.', date: '2026-12-27', priority: 'normal', active: true }],
    addedPlaces: []
  };
  assert.equal(validatePublishPayload(base).ok, true);

  for (const body of [
    '키 sk-1234567890abcdefghij',
    '문의 test@example.com',
    '번호 +84-912-345-678',
    '예약번호 TESTPNR99 입니다'
  ]) {
    const res = validatePublishPayload(
      { ...base, notices: [{ ...base.notices[0], body }] },
      { extraBlockedTerms: ['TESTPNR99'] }
    );
    assert.equal(res.ok, false, `Expected blocked payload for: ${body}`);
  }
});

