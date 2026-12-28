import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { encodeQrMatrix } from '../../season4/js/core/qr-svg.js';
import { getDualClockInfo, formatCountdownKorean, getLiveScheduleStatus } from '../../season4/js/core/trip-time.js';
import { resolveCardItemDetailSpec, buildPlaceDetailSpec, CARD_TEMPLATE_META } from '../../season4/js/data/card-detail-map.js';
import { createLocalStorageStateAdapter, STATE_KEY } from '../../season4/js/adapters/local-storage.js';

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

test('qr-svg encodeQrMatrix handles Normal URL (60B), Senior URL (72B), and V6 URL (119B) with valid finder patterns', () => {
  const samples = [
    'https://dark-angelo.github.io/mango-family-trip-v27/season4/',
    'https://dark-angelo.github.io/mango-family-trip-v27/season4/?mode=senior',
    'https://dark-angelo.github.io/mango-family-trip-v27/season4/?mode=senior&utm_source=family_qr_test_12345678901234567890'
  ];

  for (const s of samples) {
    const q = encodeQrMatrix(s);
    assert.ok(q.version >= 1 && q.version <= 6, `Unexpected version ${q.version}`);
    assert.equal(q.size, 17 + 4 * q.version);
    assert.equal(q.modules.length, q.size);
    // Verify 3 finder corners have 7x7 outer ring dark and center 3x3 dark
    const checkFinder = (r0, c0) => {
      for (let dr = 0; dr < 7; dr++) {
        for (let dc = 0; dc < 7; dc++) {
          const expected = dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
          assert.equal(q.modules[r0 + dr][c0 + dc], expected, `Finder mismatch at (${r0 + dr},${c0 + dc})`);
        }
      }
    };
    checkFinder(0, 0);
    checkFinder(0, q.size - 7);
    checkFinder(q.size - 7, 0);
    // Dark module at (4*version + 9, 8)
    assert.equal(q.modules[4 * q.version + 9][8], true);
  }
  assert.equal(encodeQrMatrix(samples[2]).version, 6);
  assert.throws(() => encodeQrMatrix('x'.repeat(140)));
});

test('trip-time dual clock and team-aware live schedule countdown work across midnight', () => {
  // 2027-02-14T16:30:00Z -> ICT (UTC+7) 23:30, KST (UTC+9) 01:30 (+1 day)
  const info = getDualClockInfo(Date.parse('2027-02-14T16:30:00Z'));
  assert.equal(info.vnTime, '23:30');
  assert.equal(info.krTime, '01:30');
  assert.equal(info.diffLabel, '한국 -2시간');

  assert.equal(formatCountdownKorean(45 * 60_000), '45분 후');
  assert.equal(formatCountdownKorean(125 * 60_000), '2시간 5분 후');
  assert.equal(formatCountdownKorean(0), '진행 중');

  const events = [
    { key: 'seoul-dep', day: 1, team: 'seoul', startIso: '2027-02-14T18:00:00+09:00', endIso: '2027-02-15T00:15:00+09:00', displayTime: '18:00', title: '서울 출발' },
    { key: 'busan-dep', day: 1, team: 'busan', startIso: '2027-02-14T19:35:00+09:00', endIso: '2027-02-15T01:30:00+09:00', displayTime: '19:35', title: '부산 출발' }
  ];
  const busanLive = getLiveScheduleStatus(events, Date.parse('2027-02-14T17:30:00+09:00'), 1, 'busan');
  assert.equal(busanLive.nextEv.key, 'busan-dep');
  assert.equal(busanLive.countdownLabel, '2시간 5분 후');

  const seoulLive = getLiveScheduleStatus(events, Date.parse('2027-02-14T18:30:00+09:00'), 1, 'seoul');
  assert.equal(seoulLive.currentEv.key, 'seoul-dep');
});

test('card-detail-map resolves all 6 templates and all 50 real trip items when local plain fixture exists', () => {
  const sampleFamily = {
    places: {
      pqc_airport: { id: 'pqc_airport', name: '공항' },
      ara_hotel: { id: 'ara_hotel', name: '아라호텔' },
      cielo: { id: 'cielo', name: '씨엘로' },
      kingkong_mart: { id: 'kingkong_mart', name: '킹콩마트' },
      hon_thom: { id: 'hon_thom', name: '혼똔섬' }
    }
  };
  assert.equal(resolveCardItemDetailSpec('1', { kind: 'flight', title: '출발' }, sampleFamily).template, 'flight');
  assert.equal(resolveCardItemDetailSpec('1', { kind: 'van', title: '공항 픽업' }, sampleFamily).template, 'van');
  assert.equal(resolveCardItemDetailSpec('1', { kind: 'stay', title: '아라 호텔' }, sampleFamily).template, 'stay');
  assert.equal(resolveCardItemDetailSpec('5', { kind: 'meal', title: '라페스타 힐튼 씨엘로' }, sampleFamily).template, 'meal');
  assert.equal(resolveCardItemDetailSpec('6', { kind: 'shop', title: '킹콩마트 쇼핑' }, sampleFamily).template, 'voucher');
  assert.equal(resolveCardItemDetailSpec('3', { kind: 'cablecar', title: '혼똔섬 케이블카' }, sampleFamily).template, 'brochure');
  assert.equal(buildPlaceDetailSpec({ id: 'x1', name: '식당X', cat: '식당', region: '남부' }, '2').template, 'meal');

  if (fs.existsSync('/tmp/family.plain.json')) {
    const real = JSON.parse(fs.readFileSync('/tmp/family.plain.json', 'utf8'));
    let count = 0;
    for (let d = 1; d <= 6; d++) {
      for (const slot of real.cardSchedules[String(d)] || []) {
        for (const it of slot.items || []) {
          count += 1;
          const spec = resolveCardItemDetailSpec(String(d), it, real);
          assert.ok(CARD_TEMPLATE_META[spec.template], `Invalid template for ${it.title}`);
          for (const pid of spec.placeIds) {
            assert.ok(real.places[pid], `Missing placeId ${pid} for ${it.title}`);
          }
        }
      }
    }
    assert.equal(count, 50);
  }
});

test('local-storage adapter sanitizes and roundtrips v28 preferences, customChecklist, and dayMemos', () => {
  const storage = makeMemoryStorage();
  const adapter = createLocalStorageStateAdapter(storage);
  adapter.saveState({
    teamProfile: 'busan',
    fontScale: 'large',
    defaultMapMode: 'real',
    showPinLabels: false,
    customChecklist: [
      { id: 'u_abc123', text: '부모님 돋보기', team: 'busan' },
      { id: 'bad id!', text: '무시되어야 함', team: 'evil' }
    ],
    dayMemos: {
      '2': '킹콩마트 생수 2팩 구매',
      '99': '허용 안됨',
      __proto__: 'evil'
    }
  });

  const loaded = adapter.loadState();
  assert.equal(loaded.teamProfile, 'busan');
  assert.equal(loaded.fontScale, 'large');
  assert.equal(loaded.defaultMapMode, 'real');
  assert.equal(loaded.showPinLabels, false);
  assert.deepEqual(loaded.customChecklist, [{ id: 'u_abc123', text: '부모님 돋보기', team: 'busan' }]);
  assert.deepEqual(loaded.dayMemos, { '2': '킹콩마트 생수 2팩 구매' });

  // Invalid enum values fall back safely
  storage.setItem(STATE_KEY, JSON.stringify({ teamProfile: 'mars', fontScale: 'huge', defaultMapMode: '3d' }));
  const fallback = adapter.loadState();
  assert.equal(fallback.teamProfile, 'all');
  assert.equal(fallback.fontScale, 'normal');
  assert.equal(fallback.defaultMapMode, 'illust');
});
