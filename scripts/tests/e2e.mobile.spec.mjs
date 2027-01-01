/**
 * Layer 5 Mobile E2E Verification Suite (Playwright Chromium — 412x915 & 390x844).
 * Zero secrets: intercepts ./data/family.enc.json & ./data/vault.enc.json or uses
 * local test dev passphrases strictly via env (default MangoFam74 / VaultKey89).
 */

import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { createStaticServer } from '../dev-server.mjs';
import { encryptJson, AAD_FAMILY, AAD_VAULT } from '../../season4/js/core/crypto.js';

const ARTIFACT_SHOT_DIR = process.env.SHOT_DIR || '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/db7a624b-02f4-43c3-a9fd-dac0af2a75be/screenshots';
const HAS_REAL_PWS = Boolean(process.env.E2E_FAMILY_PW && process.env.E2E_VAULT_PW);
const USE_FIXTURE = process.env.E2E_USE_FIXTURE === '1' || !HAS_REAL_PWS;
const FAMILY_PW = HAS_REAL_PWS ? process.env.E2E_FAMILY_PW : 'CiFamPass74';
const VAULT_PW = HAS_REAL_PWS ? process.env.E2E_VAULT_PW : 'CiVaultKey89';

async function buildCiFixtures() {
  const family = {
    version: 'v27',
    tripMeta: { title: '망고패밀리 시즌4', dates: '2027.02.14(일) ~ 02.20(토)', duration: '5박 7일', membersSummary: '10인', visaNote: '무비자' },
    flights: [
      { team: 'busan', badge: '부산팀 (6명 · 이스타항공)', members: '어른4·청소년2', outbound: { code: '출국 ZE981', text: '2/14 19:35 김해' }, inbound: { code: '귀국 ZE982', text: '2/20 00:30 푸꾸옥' }, note: 'HDBNPH', copyCode: 'HDBNPH', copyLabel: '예약번호', priceKey: 'busan_flight', priceStatus: '결제 완료' },
      { team: 'seoul', badge: '서울팀 (4명 · 제주항공)', members: '어른2·어린이2', outbound: { code: '출국 7C2315', text: '2/14 18:00 인천' }, inbound: { code: '귀국 7C2316', text: '2/19 23:15 푸꾸옥' }, note: '2/19 20:30 공항 출발', copyCode: '', copyLabel: '', priceKey: 'seoul_flight', priceStatus: '결제 완료' }
    ],
    dayMaps: Object.fromEntries([1,2,3,4,5,6].map(d => [String(d), { img: `./assets/map_day${d}.jpg`, label: `Day ${d} · 2/${13+d}`, theme: `일정 ${d}`, stay: '테스트 숙소' }])),
    places: {
      com_di_di: { id: 'com_di_di', name: '껌디디 (phu quoc Cơm Đi Đi)', region: '소나시', cat: '식당', hours: '08:00~22:00', rating: 4.8, reviews: 514, lat: 10.1295, lng: 103.9817, x: 53, y: 42, mapUrl: 'https://www.google.com/maps/search/?api=1&query=Com+Di+Di', menus: [{ id: 'm_cdd1', name: '랍스터 쌀국수', vnd: 160000 }] },
      banh_xeo_cuoi2: { id: 'banh_xeo_cuoi2', name: '반쎄오 꾸어이2', region: '남부', cat: '식당', hours: '10:00~22:00', lat: 10.032, lng: 104.02, x: 55, y: 76, mapUrl: 'https://www.google.com/maps/search/?api=1&query=Banh+Xeo+Cuoi+2', menus: [{ id: 'm_bx1', name: '반쎄오', vnd: 120000 }] },
      ara_hotel: { id: 'ara_hotel', name: '소나시 아라 호텔', region: '소나시', cat: '숙소', hours: '24시간', lat: 10.128, lng: 103.981, x: 52, y: 40, vietName: 'Phu Quoc Ara Hotel', vietAddress: 'Sonasea, Phu Quoc' }
    },
    defaultPlan: { '1': ['ara_hotel'], '2': ['ara_hotel', 'com_di_di'], '3': ['ara_hotel'], '4': ['ara_hotel'], '5': ['ara_hotel'], '6': ['ara_hotel'] },
    accomData: [
      { id: 'ara', badge: '#1', name: '소나시 아라 호텔', sub: '소나시', platform: '트립온', code: 'ARA-CI', room: '5실', time: '14:00', priceStatus: '결제 완료', priceKey: 'ara', vietName: 'Phu Quoc Ara Hotel', vietAddress: 'Sonasea, Phu Quoc' },
      { id: 'lunasol', badge: '#2', name: '루나 솔 선셋', sub: '선셋타운', platform: '아고다', code: 'LS-CI', room: '2BR x 2', time: '14:00', priceStatus: '예약 확정', priceKey: 'lunasol', vietName: 'Luna Sol', vietAddress: 'Sunset Town, Phu Quoc' },
      { id: 'newworld', badge: '#3', name: '뉴월드 풀빌라', sub: '켐비치', platform: '트립온', code: 'NW-CI', room: '단층 167㎡', time: '15:00', priceStatus: '결제 완료', priceKey: 'newworld', vietName: 'New World Phu Quoc', vietAddress: 'Khem Beach, Phu Quoc' }
    ],
    accomGuideDetails: [
      { id: 'ara', badge: '#1', name: '소나시 아라 호텔', sub: '테스트', platform: '트립온', code: 'ARA-CI', room: '5실', time: '14:00', priceStatus: '결제 완료', priceKey: 'ara', vietName: 'Phu Quoc Ara Hotel', vietAddress: 'Sonasea, Phu Quoc' },
      {
        id: 'lunasol', badge: '#2', name: '루나 솔 선셋', sub: '선셋타운', platform: '아고다', code: 'LS-CI', room: '2BR x 2', checkin: '14:00 / 12:00', priceStatus: '예약 확정', priceKey: 'lunasol', vietName: 'Luna Sol', vietAddress: 'Sunset Town, Phu Quoc',
        houseGuide: {
          id: 'lunasol',
          storageKey: 'mango_s4_lunasol_checkout_v1',
          modalTitle: '🖼️ 루나 솔 공식 매뉴얼 · 타워 동선 안내',
          title: '루나 솔 가전 사용법 · 타워 동선 · 이용수칙',
          summary: '테스트 안내문',
          appliances: [
            { id: 'water_heater', tone: 'warn', badge: '필수', name: '지멘스 22A 온수기 스위치', summary: '빨간불', steps: ['10~20분 전 켜기'], note: '사용 후 끄기' },
            { id: 'aircon', tone: 'cool', badge: '냉방', name: '다이킨 에어컨 리모컨', summary: 'Cool 22도', steps: ['전원 켜기'], note: '문 닫기' }
          ],
          rules: ['실내 절대 금연'],
          fireAlarmPenalty: '화재경보 오작동 위약금: 3,000,000 VND',
          checkoutTime: '12:00 이전 완료',
          checkoutSteps: ['전자기기 끄기', '수도 잠그기', '문 닫기', '소지품 확인', '카드키 반납'],
          housekeeping: { cycle: '2일마다 무료', supportHours: '08:00–20:00', cleaningCutoff: '17:00 마감', notice: '하루 전 요청' },
          linenCare: { avoid: ['선크림'], fees: [{ item: '배스 타월', fee: '200,000 VND' }] },
          seniorTitle: '🔌 루나 솔 객실·동선 필수 안내',
          seniorBadge: '2~3일차',
          seniorTone: 'rose',
          seniorButtonText: '🖼️ 한글 매뉴얼·타워 동선 크게 보기',
          seniorHighlights: ['온수기(지멘스): 샤워 10~20분 전 켜고 꼭 끄기'],
          images: [
            { src: './assets/lunasol_house_guide_ko.jpg', label: '한글 ① 가전·수칙', alt: '한글 매뉴얼', primary: true },
            { src: './assets/lunasol_tower_access_ko.jpg', label: '한글 ② 타워·동선', alt: '타워 동선', primary: true },
            { src: './assets/lunasol_appliance_en.jpg', label: '영문 ① 가전', alt: '영문 가전' },
            { src: './assets/lunasol_stay_en.jpg', label: '영문 ② 수칙', alt: '영문 수칙' }
          ]
        }
      },
      {
        id: 'newworld', badge: '#3', name: '푸꾸옥 뉴월드 리조트', sub: '켐비치', platform: '트립온', code: 'NW-CI', room: '단층 167㎡ · 킹3+트윈1', checkin: '15:00 / 12:00', priceStatus: '결제 완료', priceKey: 'newworld', vietName: 'New World Phu Quoc', vietAddress: 'Khem Beach, Phu Quoc',
        houseGuide: {
          id: 'newworld',
          storageKey: 'mango_s4_newworld_check_v1',
          modalTitle: '🖼️ 뉴월드 풀빌라 도면 · 2026 리조트 지도',
          title: '뉴월드 디럭스 4베드룸 풀빌라 구조 & 14개 시설 가이드',
          summary: '단층 167㎡ 구조 안내',
          appliances: [
            { id: 'villa_structure', tone: 'emerald', badge: '단층 167㎡', name: '침실 4개 객관 구조', summary: '킹3 + 트윈1', steps: ['트윈 붙이기 불가'], note: '계단 없음' },
            { id: 'resort_14', tone: 'info', badge: '14개 시설', name: '단지 위치', summary: '파란 지붕 17채', steps: ['더 허브·워터파크'], note: '무료 셔틀' }
          ],
          rules: ['야외 통로 이동 시 우산 지참'],
          infoPanels: [
            { title: '🍽️ 조식 · 셔틀', items: ['더 베이 키친 07:00~10:00'] },
            { title: '🏊 수영장', items: ['120m 인피니티 풀'] }
          ],
          checklistTitle: '📋 체크인 · 이용 5단계 점검',
          checkoutTime: '15:00 / 12:00',
          checkoutSteps: ['반전 확인', '천 매트 요청', '조명 확인', '셔틀 확인', '카드키 반납'],
          seniorTitle: '🏡 뉴월드 풀빌라 구조·시설 안내',
          seniorBadge: '4~6일차',
          seniorTone: 'emerald',
          seniorButtonText: '🖼️ 한글 도면·리조트 지도 크게 보기',
          seniorHighlights: ['1층 단층 풀빌라(계단 없음): 킹 3실 + 트윈 1실'],
          images: [
            { src: './assets/newworld_villa_layout_ko.jpg', label: '한글 ① 빌라 도면', alt: '빌라 도면', primary: true },
            { src: './assets/newworld_resort_map_ko.jpg', label: '한글 ② 14개 시설 지도', alt: '리조트 지도', primary: true },
            { src: './assets/newworld_floorplan_ref.jpg', label: '원본 ① 공식 도면', alt: '공식 도면' },
            { src: './assets/newworld_drone_ref.jpg', label: '원본 ② 항공 전경', alt: '항공 전경' },
            { src: './assets/newworld_map_ref.jpg', label: '원본 ③ 2026 리조트 맵', alt: '2026 리조트 맵' }
          ]
        }
      }
    ],
    roomAlloc: [
      { title: '① 아라', badge: '1박 · 2/14', items: ['룸 1 (트윈): 어른 2명', '룸 2 (더블): 어른 1 · 아동 1'] },
      { title: '② 루나솔', badge: '2박 · 2/15~17', items: ['1번 객실 (4명): 킹 + 싱글 2', '2번 객실 (6명): 킹 + 싱글 2'] },
      { title: '③ 뉴월드', badge: '2박 · 2/17~19', items: ['4개 침실 조: 현장 배정 확인'] }
    ],
    vehicleData: [{ badge: '1', name: '차량1', platform: 'MRT', code: 'V1', detail: '16인승', contact: '카톡', priceStatus: '결제 완료', priceKey: 'busan_pickup', codePending: false }],
    shoppingData: [], medsData: [], contactsData: [],
    checklistGroups: [{ group: '필수', items: [{ id: 'c1', text: '여권 확인' }] }],
    htPins: Array.from({ length: 11 }, (_, i) => ({ id: `ht${i}`, num: i+1, name: `핀${i+1}`, short: `P${i+1}`, cat: 'water', x: 10 + i*7, y: 50, hours: '09:30~16:45' })),
    htCats: { water: { label: '워터파크', dot: 'bg-ocean-700', badge: 'bg-ocean-50 text-ocean-800 border-ocean-200' } },
    stCats: { spot: { label: '명소', dot: 'bg-sunset-700', badge: 'bg-orange-50 text-orange-800 border-orange-200' } },
    stMaps: {
      main: { title: '메인', img: './assets/sunset_main_map.jpg', pins: Array.from({ length: 10 }, (_, i) => ({ id: `m${i}`, num: i+1, name: `M${i+1}`, short: `M${i+1}`, cat: 'spot', x: 10+i*8, y: 40 })) },
      hillside: { title: '루나솔', img: './assets/hillside_lunasol_map.jpg', pins: Array.from({ length: 7 }, (_, i) => ({ id: `h${i}`, num: i+1, name: `H${i+1}`, short: `H${i+1}`, cat: 'spot', x: 15+i*10, y: 40 })) },
      wide: { title: '광역', img: './assets/sunset_wide_map.jpg', pins: Array.from({ length: 6 }, (_, i) => ({ id: `w${i}`, num: i+1, name: `W${i+1}`, short: `W${i+1}`, cat: 'spot', x: 15+i*12, y: 40 })) }
    },
    cardLabels: ['전체 요약', '1일차', '2일차', '3일차', '4일차', '5일차', '6일차', '꿀팁·체크'],
    cardSchedules: Object.fromEntries([1,2,3,4,5,6].map(d => [String(d), [{ slot: '오전', items: [{ kind: 'activity', time: '09:30', title: `일정 ${d}`, sub: '세부 내용' }] }]])),
    alarmEvents: [
      { key: 'seoul-depart', day: 1, team: 'seoul', tzid: 'Asia/Seoul', startIso: '2027-02-14T18:00:00+09:00', endIso: '2027-02-15T00:15:00+09:00', displayTime: '18:00', title: '[서울팀] 인천 출발 7C2315', location: '인천', description: '제주항공' },
      { key: 'busan-depart', day: 1, team: 'busan', tzid: 'Asia/Seoul', startIso: '2027-02-14T19:35:00+09:00', endIso: '2027-02-15T01:30:00+09:00', displayTime: '19:35', title: '[부산팀] 김해 출발 ZE981', location: '김해', description: '이스타항공' }
    ]
  };
  const vault = {
    version: 'v27',
    support: 10000000,
    toss: { vnd: 19230424, evalKrw: 981309, principalKrw: 998279, updatedLabel: 'CI 테스트' },
    fixedItems: [
      { id: 'a1', cat: 'air', label: '항공', title: '항공 확정', ref: 'HDBNPH', krw: 5450200, status: '결제완료' },
      { id: 'h1', cat: 'accom', label: '숙소', title: '숙소 확정', ref: '1066905', krw: 2798422, status: '결제완료' },
      { id: 'c1', cat: 'car', label: '차량', title: '차량 확정', ref: 'EXP', krw: 85400, status: '결제완료' }
    ],
    defaultVariableItems: [{ id: 'v1', cat: 'food', day: '1일차', title: '식사', note: '테스트', krw: 1815000 }],
    revealedPrices: { flight: { busan_flight: '3,468,200원', seoul_flight: '1,982,000원' }, accom: { total: '2,798,422원', ara: '245,000원', newworld: '1,693,022원' }, vehicle: { busan_pickup: '15,100원' } }
  };
  return {
    familyEnv: await encryptJson(family, FAMILY_PW, AAD_FAMILY),
    vaultEnv: await encryptJson(vault, VAULT_PW, AAD_VAULT)
  };
}

function findChromeExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    '/opt/ms-playwright/chromium-1255/chrome-linux64/chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser'
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return undefined;
}

function assert(cond, msg) {
  if (!cond) throw new Error('E2E ASSERTION FAILED: ' + msg);
}

async function run() {
  fs.mkdirSync(ARTIFACT_SHOT_DIR, { recursive: true });
  const serverOverrides = {};
  const server = createStaticServer(serverOverrides);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/mango-family-trip-v27/season4/`;

  const execPath = findChromeExecutable();
  const browser = await chromium.launch({
    headless: true,
    executablePath: execPath,
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });

  const errors = [];
  const cspViolations = [];
  const externalRequests = [];

  try {
    const context = await browser.newContext({
      viewport: { width: 412, height: 915 },
      deviceScaleFactor: 2,
      acceptDownloads: true,
      serviceWorkers: 'allow'
    });
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        // Ignore offline intentional tile abort when testing offline fallback
        if (!text.includes('arcgisonline')) errors.push('console.error: ' + text);
      }
    });
    page.on('pageerror', (err) => errors.push('pageerror: ' + err.message));
    page.on('request', (req) => {
      const url = req.url();
      if (url.startsWith('http://') || url.startsWith('https://')) {
        if (!url.startsWith(`http://127.0.0.1:${port}`)) {
          externalRequests.push(url);
        }
      }
    });
    // Block external tile calls cleanly so offline test stays deterministic
    await page.route('https://server.arcgisonline.com/**', (route) => route.abort());

    if (USE_FIXTURE) {
      // First verify real deployed encrypted JSON files return HTTP 200 and valid schema
      const realFamRes = await fetch(baseUrl + 'data/family.enc.json');
      const realVltRes = await fetch(baseUrl + 'data/vault.enc.json');
      assert(realFamRes.ok && realVltRes.ok, 'Real encrypted JSON endpoints failed HTTP 200');
      const realFamJson = await realFamRes.json();
      const realVltJson = await realVltRes.json();
      assert(realFamJson.alg === 'AES-256-GCM' && realVltJson.alg === 'AES-256-GCM', 'Real envelopes invalid');

      const { familyEnv, vaultEnv } = await buildCiFixtures();
      serverOverrides['season4/data/family.enc.json'] = JSON.stringify(familyEnv);
      serverOverrides['season4/data/vault.enc.json'] = JSON.stringify(vaultEnv);
    }

    await page.addInitScript(() => {
      window.__cspViolations = [];
      document.addEventListener('securitypolicyviolation', (e) => {
        window.__cspViolations.push(`${e.violatedDirective} :: ${e.blockedURI}`);
      });
    });

    // 1) Initial Family Gate Check (unauthenticated)
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.waitForSelector('#familyPassInput');
    const gateText = await page.innerText('body');
    assert(!gateText.includes('HDBNPH') && !gateText.includes('ET2FRS') && !gateText.includes('8,334,022'), 'Sensitive data leaked before Family Gate unlock');
    await page.screenshot({ path: path.join(ARTIFACT_SHOT_DIR, '01_family_gate.png') });

    // Wrong password rejected
    await page.fill('#familyPassInput', 'WrongPwd99');
    await page.click('#familyUnlockBtn');
    await page.waitForSelector('#familyGateError:not(.hidden)');

    // Correct 8+ char family passcode unlocks app
    await page.fill('#familyPassInput', FAMILY_PW);
    await page.click('#familyUnlockBtn');
    await page.waitForSelector('#appShell:not(.hidden)', { timeout: 15000 });
    await page.waitForSelector('#noticesModal', { timeout: 5000 });
    // Wait for images on Card 0 to load
    await page.waitForTimeout(300);

    // Screenshot 2: Today's schedule + Notice popup
    await page.screenshot({ path: path.join(ARTIFACT_SHOT_DIR, '02_today_notice.png') });

    // Dismiss notice modal
    await page.click('#noticesModal button:has-text("모두 확인 완료")');
    await page.waitForTimeout(150);

    // Card News scroll-to-top assertions (Next -> Day 2 chip -> Prev -> back to Summary)
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(80);
    const yBeforeNext = await page.evaluate(() => window.scrollY);
    if (!USE_FIXTURE) assert(yBeforeNext > 50, `Expected Card 0 scrollable before Next, got scrollY=${yBeforeNext}`);
    await page.click('#cardNextBtn');
    await page.waitForTimeout(150);
    const yAfterNext = await page.evaluate(() => window.scrollY);
    assert(yAfterNext === 0, `Expected scrollY===0 after #cardNextBtn, got ${yAfterNext}`);

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(80);
    await page.click('#cardNewsStickyBar button[data-card-idx="2"]');
    await page.waitForTimeout(150);
    const yAfterChip = await page.evaluate(() => window.scrollY);
    assert(yAfterChip === 0, `Expected scrollY===0 after Day 2 chip, got ${yAfterChip}`);

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(80);
    await page.click('#cardPrevBtn');
    await page.waitForTimeout(150);
    const yAfterPrev = await page.evaluate(() => window.scrollY);
    assert(yAfterPrev === 0, `Expected scrollY===0 after #cardPrevBtn, got ${yAfterPrev}`);

    await page.click('#cardNewsStickyBar button[data-card-idx="0"]');
    await page.waitForTimeout(120);

    // Preview Day 3 & verify today highlight banner
    await page.selectOption('#previewDaySelect', '3');
    await page.waitForSelector('#todayHighlightBanner');
    const bannerTxt = await page.innerText('#todayHighlightBanner');
    assert(bannerTxt.includes('미리보기(Day 3)'), 'Preview day banner missing');

    // Verify zero budget amounts on public tabs
    await page.click('button[data-tab="home"]');
    await page.waitForTimeout(150);
    const homeTxt = await page.innerText('#panel-home');
    assert(homeTxt.includes('HDBNPH'), 'Family flight PNR missing after unlock');
    assert(homeTxt.includes('20:30 공항 출발'), 'A11 20:30 departure time not reflected on Home');
    assert(!homeTxt.includes('3,468,200') && !homeTxt.includes('1,982,000'), 'Flight prices leaked while locked');
    assert(homeTxt.includes('결제 완료'), 'Price hidden badge missing on Home');

    // Verify reload persists Family unlock (remember device JWK) + Checklist persistence
    await page.click('button[data-tab="checklist"]');
    const firstChk = page.locator('#panel-checklist input[type="checkbox"]').first();
    await firstChk.check();
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('#appShell:not(.hidden)', { timeout: 15000 });
    await page.click('button[data-tab="checklist"]');
    assert(await page.locator('#panel-checklist input[type="checkbox"]').first().isChecked(), 'Checklist state did not persist across reload');

    // 2) Locked Family Read-Only + Personal Conveniences (Option C)
    await page.click('button[data-tab="cards"]');
    await page.waitForTimeout(120);
    assert((await page.locator('#cardAddPlaceBtn').count()) === 0, 'cardAddPlaceBtn must be hidden while locked');
    assert((await page.locator('#headerAdminBadge').count()) === 0, 'headerAdminBadge must be hidden while locked');
    await page.click('#cardNewsStickyBar button[data-card-idx="2"]');
    await page.waitForTimeout(100);
    const day2CardTxt = await page.innerText('#panel-cards');
    assert(day2CardTxt.includes('지도 플래너에서 보기') && !day2CardTxt.includes('지도 플래너에서 편집'), 'Locked Day 2 card must show read-only planner button label');

    // v28 Check 1: Dual Clock Bar + 1-page Card Detail view + Next/Back + Day Memo persistence
    assert(await page.locator('#dualClockBar').isVisible(), 'Dual clock bar missing');
    assert((await page.locator('#dualClockVn').innerText()).includes(':'), 'dualClockVn time invalid');
    await page.locator('#panel-cards button[data-card-item-idx="0"]').click();
    await page.waitForSelector('#cardDetailView:not(.hidden)');
    const detailNextBtn = page.locator('#cardDetailNextBtn');
    if (await detailNextBtn.count() && !(await detailNextBtn.isDisabled())) {
      await detailNextBtn.click();
      await page.waitForTimeout(100);
    }
    await page.click('#cardDetailBackBtn');
    await page.waitForSelector('#cardDetailView', { state: 'hidden' });
    assert(await page.locator('#panel-cards.active').isVisible(), 'Did not return to Card News after closing detail');

    // v28 Check 2: Per-day personal memo persists
    await page.fill('#cardDayMemoInput', 'v28 메모 테스트');
    await page.waitForTimeout(100);
    const savedMemo = await page.evaluate(() => JSON.parse(localStorage.getItem('mango_s4_state_v27') || '{}').dayMemos?.['2']);
    assert(savedMemo === 'v28 메모 테스트', `Expected saved day 2 memo, got ${savedMemo}`);

    // v28 Check 3: Settings Hub (URL copy, offline SVG QR, team profile)
    await page.click('#headerSettingsBtn');
    await page.waitForSelector('#settingsModal');
    const normUrl = await page.locator('#settingsNormalUrl').inputValue();
    assert(normUrl.includes('/season4/'), `Unexpected normal URL: ${normUrl}`);
    assert((await page.locator('#settingsQrContainer svg path').count()) >= 1, 'Offline QR SVG path missing');
    await page.click('#settingsModal button[data-team-opt="busan"]');
    await page.waitForTimeout(100);
    await page.click('#settingsModal button:has-text("닫기")');

    // v28 Check 4: Global Quick Search -> opens 1-page detail card
    await page.click('#headerSearchBtn');
    await page.waitForSelector('#searchModal');
    await page.fill('#globalSearchInput', '껌디디');
    await page.waitForTimeout(120);
    await page.locator('#searchResultsBox button:has-text("껌디디")').first().click();
    await page.waitForSelector('#cardDetailView:not(.hidden)');
    await page.click('#cardDetailBackBtn');
    await page.waitForSelector('#cardDetailView', { state: 'hidden' });

    // v28 Check 5: Offline Vietnamese Phrasebook + Flashcard
    await page.click('#cardPhraseBtn');
    await page.waitForSelector('#phrasebookModal');
    await page.locator('#phrasebookModal button[data-phrase-cat="restaurant"]').waitFor();
    await page.locator('#phrasebookModal button:has-text("크게")').first().click();
    await page.waitForSelector('#phraseFlashModal [lang="vi"]');
    await page.click('#phraseFlashModal button:has-text("목록으로")');
    await page.waitForSelector('#phrasebookModal');
    await page.click('#phrasebookModal button:has-text("닫기")');

    // v28 Check 6: Personal custom checklist item add & delete
    await page.click('button[data-tab="checklist"]');
    await page.fill('#customCheckInput', '부모님 돋보기');
    await page.click('#customCheckAddBtn');
    await page.waitForTimeout(100);
    assert((await page.innerText('#panel-checklist')).includes('부모님 돋보기'), 'Custom checklist item missing');
    await page.click('#panel-checklist button[aria-label="부모님 돋보기 삭제"]');
    await page.waitForTimeout(100);
    assert(!(await page.innerText('#panel-checklist')).includes('부모님 돋보기'), 'Custom checklist item not deleted');

    await page.click('button[data-tab="planner"]');
    await page.waitForSelector('#plannerReadOnlyBadge');
    assert((await page.locator('#plannerAddPlaceBtn').count()) === 0, 'plannerAddPlaceBtn must be hidden while locked');
    assert((await page.locator('#plannerResetDayBtn').count()) === 0, 'plannerResetDayBtn must be hidden while locked');
    assert((await page.locator('#panel-planner button[aria-label="위로 이동"]').count()) === 0, 'Move-up buttons must be hidden while locked');
    assert((await page.locator('#panel-planner button:has-text("일차 추가")').count()) === 0, 'Add-to-day button must be hidden while locked');

    await page.click('button[data-tab="dining"]');
    await page.waitForTimeout(100);
    assert((await page.locator('#diningAddPlaceBtn').count()) === 0, 'diningAddPlaceBtn must be hidden while locked');
    assert((await page.locator('#panel-dining button:has-text("수정")').count()) === 0, 'Dining edit buttons must be hidden while locked');
    // Personal menu +/- convenience remains usable while locked
    await page.locator('#panel-dining button:has-text("+")').first().click();
    await page.waitForTimeout(100);
    assert((await page.innerText('#panel-dining')).includes('선택 메뉴: 1개'), 'Personal dining menu + must work while locked');

    // 3) Budget Admin Tab (locked -> wrong -> unlock -> tables -> toggle -> ledger -> CSV/JSON -> admin edits & data.json preview -> lock)
    await page.click('button[data-tab="budget"]');
    await page.waitForSelector('#budgetPassInput');
    await page.waitForTimeout(300);
    assert((await page.locator('#budgetProtectedBody').count()) === 0, 'Protected budget body present while locked');
    await page.screenshot({ path: path.join(ARTIFACT_SHOT_DIR, '04_budget_locked.png') });

    // Wrong vault password
    await page.fill('#budgetPassInput', 'WrongVault9');
    await page.click('#budgetUnlockBtn');
    await page.waitForSelector('#budgetLockError:not(.hidden)');

    // Correct vault password -> unlocks Treasurer Vault AND Admin edit mode
    await page.fill('#budgetPassInput', VAULT_PW);
    await page.click('#budgetUnlockBtn');
    await page.waitForSelector('#budgetProtectedBody', { timeout: 15000 });
    assert(await page.locator('#headerAdminBadge').isVisible(), 'headerAdminBadge must be visible when unlocked');
    const budgetTxt = await page.innerText('#budgetProtectedBody');
    assert(budgetTxt.includes('10,000,000원') && budgetTxt.includes('8,334,022원') && budgetTxt.includes('1,665,978원'), 'Budget table 1 numbers mismatch');
    assert(budgetTxt.includes('19,230,424 VND'), 'Toss VND balance missing');

    // Add an actual expense (toss_vnd) and verify deduction
    await page.fill('#expAmtInp', '230424');
    await page.fill('#expTitleInp', '테스트식사');
    await page.click('#addExpenseBtn');
    await page.waitForTimeout(200);
    assert((await page.innerText('#poolTossRemaining')).includes('19,000,000'), 'Toss VND 4-pool deduction failed');

    // Verify CSV (UTF-8 BOM) & JSON backup downloads
    const [csvDl] = await Promise.all([
      page.waitForEvent('download'),
      page.click('#exportCsvBtn')
    ]);
    const csvBuf = fs.readFileSync(await csvDl.path());
    assert(csvBuf[0] === 0xef && csvBuf[1] === 0xbb && csvBuf[2] === 0xbf, 'CSV missing UTF-8 BOM');

    const [jsonDl] = await Promise.all([
      page.waitForEvent('download'),
      page.click('#exportJsonBtn')
    ]);
    const jsonObj = JSON.parse(fs.readFileSync(await jsonDl.path(), 'utf8'));
    assert(jsonObj.schema === 'mango-s4-budget-backup' && jsonObj.expenses.length === 1, 'JSON backup invalid');

    // Selective RAM visibility toggle ON -> verify Home reveals flight price
    await page.check('input[data-vis-key="flight"]');
    await page.click('button[data-tab="home"]');
    assert((await page.innerText('#panel-home')).includes('3,468,200원'), 'RAM selective flight price reveal failed');

    // Screenshot 5: Unlocked budget tables & ledger
    await page.click('button[data-tab="budget"]');
    await page.waitForTimeout(350);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(ARTIFACT_SHOT_DIR, '05_budget_tables_ledger.png'), fullPage: false });

    // Place/Restaurant Adder test (Admin Unlocked) — Full URL + Short link + Edit/Delete
    await page.click('button[data-tab="cards"]');
    await page.waitForSelector('#cardAddPlaceBtn');
    await page.click('#cardAddPlaceBtn');
    await page.waitForSelector('#placeAdderModal');
    await page.selectOption('#paDaySelect', '2');
    await page.selectOption('#paCatSelect', '식당');
    await page.selectOption('#paRegionSelect', '선셋타운');
    await page.fill('#paNameInput', '테스트망고식당');
    await page.fill('#paUrlInput', 'https://www.google.com/maps/place/Test+Mango/@10.0295,104.0061,17z');
    await page.waitForTimeout(150);
    const parseTxt = await page.innerText('#paParseStatus');
    assert(parseTxt.includes('좌표 자동 추출 완료'), 'Google Maps URL auto coord extraction failed');
    await page.screenshot({ path: path.join(ARTIFACT_SHOT_DIR, '03_place_adder.png') });
    await page.click('#paSaveBtn');
    await page.waitForTimeout(200);

    // Add shortened maps.app.goo.gl restaurant & then delete it via edit modal
    await page.click('#cardAddPlaceBtn');
    await page.waitForSelector('#placeAdderModal');
    await page.selectOption('#paDaySelect', '3');
    await page.selectOption('#paCatSelect', '식당');
    await page.selectOption('#paRegionSelect', '소나시');
    await page.fill('#paNameInput', '단축링크맛집');
    await page.fill('#paUrlInput', 'https://maps.app.goo.gl/testShort123');
    await page.waitForTimeout(150);
    assert((await page.innerText('#paParseStatus')).includes('짧은 구글맵 링크 확인'), 'Short URL detection failed');
    await page.click('#paSaveBtn');
    await page.waitForTimeout(200);

    // Check added places appear in Dining tab alongside Com Di Di & 반쎄오 꾸어이2 ('남부')
    await page.click('button[data-tab="dining"]');
    const diningTxt = await page.innerText('#panel-dining');
    assert(diningTxt.includes('테스트망고식당'), 'Added restaurant not visible in Dining tab');
    assert(diningTxt.includes('단축링크맛집'), 'Short URL restaurant not visible in Dining tab');
    assert(diningTxt.includes('껌디디'), 'Com Di Di missing from Dining tab');
    assert(diningTxt.includes('남부'), '남부 region filter missing from Dining tab');

    // Delete short-link restaurant via Edit modal
    const shortCard = page.locator('#panel-dining article', { hasText: '단축링크맛집' });
    await shortCard.locator('button:has-text("수정")').click();
    await page.waitForSelector('#placeAdderModal');
    await page.click('#placeAdderModal button:has-text("삭제")');
    await page.waitForTimeout(150);
    assert(!(await page.innerText('#panel-dining')).includes('단축링크맛집'), 'Deleted custom restaurant still shown');

    await page.click('#panel-dining button:has-text("남부")');
    assert((await page.innerText('#panel-dining')).includes('반쎄오'), '반쎄오 꾸어이2 unreachable via 남부 filter');

    // Planner Day 2 admin edit controls & reorder
    await page.click('button[data-tab="planner"]');
    await page.waitForSelector('#plannerAddPlaceBtn');
    assert(await page.locator('#plannerResetDayBtn').isVisible(), 'plannerResetDayBtn should be visible when unlocked');
    assert(await page.locator('#panel-planner button:has-text("일차 추가")').isVisible(), 'Add-to-day button should be visible when unlocked');
    await page.click('#panel-planner button:has-text("2일차")');
    await page.waitForTimeout(150);
    const upBtns = page.locator('#panel-planner button[aria-label="위로 이동"]:not([disabled])');
    assert((await upBtns.count()) >= 1, 'Expected enabled move-up buttons on Day 2 while unlocked');
    await upBtns.last().click();
    await page.waitForTimeout(120);

    // Budget publish preview contains unpublished badge, plan, and addedPlaces[].day
    await page.click('button[data-tab="budget"]');
    await page.waitForSelector('#adminDraftStatusBadge');
    assert((await page.innerText('#adminDraftStatusBadge')).includes('미발행'), 'Expected unpublished draft badge');
    await page.click('#previewFeedJsonBtn');
    await page.waitForTimeout(120);
    const previewJson = JSON.parse(await page.locator('#noticeJsonArea').inputValue());
    const addedMango = (previewJson.addedPlaces || []).find(p => p.name === '테스트망고식당');
    assert(addedMango && addedMango.day === '2', `Expected 테스트망고식당 with day==='2' in data.json preview, got ${JSON.stringify(addedMango)}`);
    assert(Array.isArray(previewJson.plan?.['2']) && previewJson.plan['2'].includes(addedMango.id), 'Expected plan["2"] to include custom place ID');

    // Lock vault -> verify DOM purged, admin badge gone, Home hidden, and edit UI hidden immediately
    await page.click('#budgetLockBtn');
    await page.waitForSelector('#budgetPassInput');
    assert((await page.locator('#budgetProtectedBody').count()) === 0, 'Protected body not purged on lock');
    assert((await page.locator('#headerAdminBadge').count()) === 0, 'headerAdminBadge still visible after lock');
    await page.click('button[data-tab="home"]');
    assert(!(await page.innerText('#panel-home')).includes('3,468,200원'), 'Flight price remained visible after vault lock');
    await page.click('button[data-tab="cards"]');
    assert((await page.locator('#cardAddPlaceBtn').count()) === 0, 'cardAddPlaceBtn remained visible after lock');
    await page.click('button[data-tab="planner"]');
    await page.waitForSelector('#plannerReadOnlyBadge');
    assert((await page.locator('#panel-planner button[aria-label="위로 이동"]').count()) === 0, 'Planner edit buttons remained visible after lock');
    await page.click('button[data-tab="dining"]');
    assert((await page.locator('#diningAddPlaceBtn').count()) === 0, 'diningAddPlaceBtn remained visible after lock');

    // 4) Sunset Town 3-map switcher (10/7/6 pins) + 1.6x zoom NO horizontal overflow!
    await page.click('button[data-tab="sunset"]');
    await page.waitForTimeout(200);
    assert((await page.locator('[data-stpin]').count()) === 10, 'Sunset main map expected 10 pins');
    await page.click('[data-stmode="hillside"]');
    await page.waitForTimeout(150);
    assert((await page.locator('[data-stpin]').count()) === 7, 'Sunset hillside map expected 7 pins');
    await page.click('#stZoomBtn');
    await page.waitForTimeout(150);
    const overflowSunset = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert(overflowSunset <= 1, `Horizontal overflow on Sunset 1.6x zoom: ${overflowSunset}px`);
    await page.click('[data-stmode="wide"]');
    await page.waitForTimeout(150);
    assert((await page.locator('[data-stpin]').count()) === 6, 'Sunset wide map expected 6 pins');
    await page.click('[data-stmode="main"]');
    await page.click('#stZoomBtn'); // back to 1x

    // Hon Thom 11 pins + images loaded
    await page.click('button[data-tab="honthom"]');
    await page.waitForTimeout(200);
    assert((await page.locator('[data-htpin]').count()) === 11, 'Hon Thom expected 11 pins');

    // Verify all visible images loaded cleanly across Accom + Sunset
    await page.click('button[data-tab="accom"]');
    await page.waitForTimeout(200);
    const accomTxt = await page.innerText('#panel-accom');
    assert(accomTxt.includes('뉴월드') && accomTxt.includes('단층 167㎡') && accomTxt.includes('14개 시설'), 'Accom guide missing New World single-story houseGuide');
    assert(accomTxt.includes('온수기') && accomTxt.includes('화재경보'), 'Accom guide missing Luna Sol houseGuide');
    // Independent checklists: check step 0 on Luna Sol, confirm New World stays 0/5, then check New World
    const lsSection = page.locator('[data-house-guide-section="true"][data-house-guide-id="lunasol"]');
    const nwSection = page.locator('[data-house-guide-section="true"][data-house-guide-id="newworld"]');
    await lsSection.locator('input[data-checkout-step="0"]').click();
    assert((await lsSection.innerText()).includes('1/5 완료'), 'Luna Sol checklist did not update to 1/5');
    assert((await nwSection.innerText()).includes('0/5 완료'), 'New World checklist should remain independent at 0/5');
    await nwSection.locator('input[data-checkout-step="0"]').click();
    assert((await nwSection.innerText()).includes('1/5 완료'), 'New World checklist did not update to 1/5');
    // Expand BOTH collapsible offline image viewers so all 9 images load and verify naturalWidth > 0
    const lsDetails = page.locator('details[data-house-guide-images="true"][data-house-guide-id="lunasol"]');
    const nwDetails = page.locator('details[data-house-guide-images="true"][data-house-guide-id="newworld"]');
    await lsDetails.locator('summary').click();
    await nwDetails.locator('summary').click();
    await page.waitForTimeout(300);
    // Open New World lightbox, verify dynamic title and tab switching, then close
    await nwDetails.locator('button').first().click();
    await page.waitForSelector('#houseGuideImgModal:not(.hidden)');
    const lbTitle = await page.innerText('#houseGuideImgModal h3');
    assert(lbTitle.includes('뉴월드'), `Expected New World lightbox title, got ${lbTitle}`);
    await page.locator('#houseGuideImgModal button[data-hg-tab-idx="1"]').click();
    await page.locator('#houseGuideImgModal button[data-hg-close="true"]').click();
    await page.waitForSelector('#houseGuideImgModal', { state: 'hidden' });
    // Open driver card screenshot
    await page.click('#panel-accom button:has-text("기사님께 주소 보여주기") >> nth=0');
    await page.waitForSelector('#driverCardModal');
    await page.screenshot({ path: path.join(ARTIFACT_SHOT_DIR, '06_sunset_maps_accom.png') });
    await page.click('#driverCardModal button:has-text("닫기")');

    // Check all images in DOM
    const brokenImgs = await page.evaluate(() => {
      return [...document.querySelectorAll('img')]
        .filter(img => img.getAttribute('src'))
        .filter(img => !img.complete || img.naturalWidth === 0)
        .map(img => img.getAttribute('src'));
    });
    assert(brokenImgs.length === 0, 'Broken images found: ' + brokenImgs.join(', '));

    // 5) Bookings tab check (no budget/savings text, 3 vehicles)
    if (!USE_FIXTURE) {
      await page.click('button[data-tab="bookings"]');
      const bookingsTxt = await page.innerText('#panel-bookings');
      assert(bookingsTxt.includes('차량 3건') && !bookingsTxt.includes('409,800') && !bookingsTxt.includes('1,000만'), 'Bookings tab budget/count mismatch');
    }

    // 6) ICS download check (Busan team)
    await page.click('button[data-tab="cards"]');
    await page.click('#cardAlarmBtn');
    await page.waitForSelector('#alarmModal');
    const [dl] = await Promise.all([
      page.waitForEvent('download'),
      page.click('#alarmModal button:has-text("부산팀 (6인) 전용")')
    ]);
    const dlPath = await dl.path();
    const icsContent = fs.readFileSync(dlPath, 'utf8');
    assert(icsContent.includes('BEGIN:VCALENDAR') && icsContent.includes('ZE981') && !icsContent.includes('7C2315'), 'Busan ICS content invalid');

    // 7) Senior mode check (no budget, no personal phone, persists on reload via ?mode=senior)
    await page.goto(baseUrl + '?mode=senior', { waitUntil: 'networkidle' });
    await page.waitForSelector('#seniorView:not(.hidden)');
    await page.waitForTimeout(200);
    assert(await page.locator('#mobileBottomNav').isHidden(), 'mobileBottomNav should be hidden in senior mode');
    const seniorTxt = await page.innerText('#seniorView');
    assert(!seniorTxt.includes('010-3587') && !seniorTxt.includes('3,468,200') && !seniorTxt.includes('8,334,022'), 'Senior mode leaked personal phone or budget');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(80);
    await page.click('#seniorView button:has-text("2일차")');
    await page.waitForTimeout(150);
    assert((await page.evaluate(() => window.scrollY)) === 0, 'Senior mode day switch did not scroll to top');
    const seniorLs = page.locator('[data-senior-house-guide="true"][data-house-guide-id="lunasol"]');
    assert(await seniorLs.isVisible(), 'Senior Day 2 missing Luna Sol houseGuide card');
    assert((await seniorLs.innerText()).includes('온수기'), 'Senior Luna Sol houseGuide missing water heater guidance');
    await page.screenshot({ path: path.join(ARTIFACT_SHOT_DIR, '07_senior_mode.png') });
    await seniorLs.locator('button').click();
    await page.waitForSelector('#houseGuideImgModal:not(.hidden)');
    await page.locator('#houseGuideImgModal button[data-hg-close="true"]').click();
    await page.waitForSelector('#houseGuideImgModal', { state: 'hidden' });

    // Switch to Day 4 and verify New World Senior card + lightbox
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(80);
    await page.click('#seniorView button:has-text("4일차")');
    await page.waitForTimeout(150);
    assert((await page.evaluate(() => window.scrollY)) === 0, 'Senior mode Day 4 switch did not scroll to top');
    const seniorNw = page.locator('[data-senior-house-guide="true"][data-house-guide-id="newworld"]');
    assert(await seniorNw.isVisible(), 'Senior Day 4 missing New World houseGuide card');
    assert((await seniorNw.innerText()).includes('단층'), 'Senior New World houseGuide missing single-story guidance');
    await seniorNw.locator('button').click();
    await page.waitForSelector('#houseGuideImgModal:not(.hidden)');
    await page.locator('#houseGuideImgModal button[data-hg-close="true"]').click();
    await page.waitForSelector('#houseGuideImgModal', { state: 'hidden' });
    await page.locator('#seniorView button[data-senior-item-idx="0"]').click();
    await page.waitForSelector('#cardDetailView:not(.hidden)');
    await page.click('#cardDetailBackBtn');
    await page.waitForSelector('#cardDetailView', { state: 'hidden' });
    assert(await page.locator('#seniorView:not(.hidden)').isVisible(), 'Did not return to Senior View after closing detail');

    // Verify Senior Mode flight/stay tab renders all 3 roomAlloc cards and both guide buttons
    await page.click('#seniorView button:has-text("비행기·숙소")');
    await page.waitForTimeout(150);
    assert((await page.locator('[data-senior-room-alloc="true"]').count()) === 3, 'Expected 3 roomAlloc cards in Senior Mode flight/stay tab');
    assert((await page.locator('#seniorView button:has-text("한글 매뉴얼")').count()) >= 1, 'Luna Sol lightbox button missing on Senior flight/stay tab');
    assert((await page.locator('#seniorView button:has-text("한글 도면")').count()) >= 1, 'New World lightbox button missing on Senior flight/stay tab');

    // Confirm SW registered & test Offline reload + Offline real-map auto-fallback
    const swReady = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return false;
      const reg = await navigator.serviceWorker.ready;
      return Boolean(reg.active);
    });
    assert(swReady, 'Service Worker did not activate');

    await context.setOffline(true);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#appShell:not(.hidden)', { timeout: 10000 });
    await page.goto(baseUrl + '?mode=normal', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#appShell:not(.hidden)', { timeout: 10000 });
    await page.click('button[data-tab="planner"]');
    await page.waitForSelector('#modeRealBtn');
    await page.click('#modeRealBtn');
    await page.waitForTimeout(250);
    assert((await page.locator('#leafletMap').count()) === 0, 'Offline real-map did not auto-fallback to illustrated map');
    await context.setOffline(false);

    // Check 390x844 iPhone viewport horizontal overflow + mobileBottomNav quick jump
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(baseUrl + '?mode=normal', { waitUntil: 'networkidle' });
    await page.waitForSelector('#appShell:not(.hidden)');
    const overflow390 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert(overflow390 <= 1, `Horizontal overflow at 390x844: ${overflow390}px`);
    assert(await page.locator('#mobileBottomNav').isVisible(), 'mobileBottomNav should be visible on mobile 390x844');
    await page.click('#mobileBottomNav button[data-quick-tab="dining"]');
    assert(await page.locator('#panel-dining.active').isVisible(), 'mobileBottomNav dining quick jump failed');

    // 8) Desktop 1280x720 Verification Suite (single-row 11 tabs, lock button, banner, map labels, Day 2 coords)
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(baseUrl + '?mode=normal', { waitUntil: 'networkidle' });
    await page.waitForSelector('#appShell:not(.hidden)');
    await page.waitForTimeout(250);
    const overflow1280 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert(overflow1280 <= 1, `Horizontal overflow at 1280x720: ${overflow1280}px`);
    assert(await page.locator('#mobileBottomNav').isHidden(), 'mobileBottomNav should be hidden on desktop 1280x720');

    const lockBox = await page.locator('#headerLockBtn').boundingBox();
    const lockTxt = await page.locator('#headerLockBtn').innerText();
    assert(lockBox && lockBox.width >= 50 && lockTxt.includes('잠금'), `headerLockBtn layout invalid: ${JSON.stringify(lockBox)} ${lockTxt}`);

    const navStats = await page.evaluate(() => {
      const btns = [...document.querySelectorAll('#mainNav .nav-btn')];
      const rects = btns.map(b => b.getBoundingClientRect());
      return {
        count: btns.length,
        minTop: Math.min(...rects.map(r => r.top)),
        maxTop: Math.max(...rects.map(r => r.top)),
        maxRight: Math.max(...rects.map(r => r.right))
      };
    });
    assert(navStats.count === 11, `Expected 11 main nav tabs, got ${navStats.count}`);
    assert(navStats.maxRight <= 1280, `Desktop tabs overflow viewport right edge: ${navStats.maxRight}`);
    assert(navStats.maxTop - navStats.minTop <= 4, `Desktop tabs wrapped onto multiple rows: minTop=${navStats.minTop}, maxTop=${navStats.maxTop}`);

    const bannerCheck = await page.evaluate(() => {
      const img = document.querySelector('#panel-cards img[src*="banner.jpg"]');
      const h2 = document.querySelector('#panel-cards h2');
      if (!img || !h2) return { ok: false, reason: 'missing' };
      const ir = img.getBoundingClientRect();
      const hr = h2.getBoundingClientRect();
      return { ok: hr.top >= ir.bottom - 2, imgBottom: ir.bottom, h2Top: hr.top };
    });
    assert(bannerCheck.ok, `Hero banner title overlaps image: ${JSON.stringify(bannerCheck)}`);

    // Switch to Planner Day 2 & verify label toggle + coordinates
    await page.click('button[data-tab="planner"]');
    await page.waitForSelector('#panel-planner button:has-text("2일차")');
    await page.click('#panel-planner button:has-text("2일차")');
    await page.waitForTimeout(250);
    await page.waitForSelector('#plannerLabelToggleBtn');
    const lblCountInitial = await page.locator('#panel-planner .planner-pin-label:visible').count();
    assert(lblCountInitial >= 2, `Expected visible pin labels initially, got ${lblCountInitial}`);
    await page.click('#plannerLabelToggleBtn');
    await page.waitForTimeout(100);
    const lblCountHidden = await page.locator('#panel-planner .planner-pin-label:visible').count();
    assert(lblCountHidden <= 1, `Expected at most 1 selected label when hidden, got ${lblCountHidden}`);
    await page.click('#plannerLabelToggleBtn');
    await page.waitForTimeout(150);

    if (!USE_FIXTURE) {
      const d2Check = await page.evaluate(() => {
        const getCenter = (num) => {
          const el = document.querySelector(`#panel-planner .map-pin[data-pin-num="${num}"]`);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        };
        const p3 = getCenter(3);
        const p4 = getCenter(4);
        const p5 = getCenter(5);
        const p6 = getCenter(6);
        return {
          p3, p4, p5, p6,
          dist34: p3 && p4 ? Math.hypot(p3.x - p4.x, p3.y - p4.y) : 0
        };
      });
      assert(d2Check.p5 && d2Check.p6 && d2Check.p5.y < d2Check.p6.y, `Expected Pin 5 (Agarwood) north of Pin 6 (Bee Farm): ${JSON.stringify(d2Check)}`);
      assert(d2Check.dist34 >= 25, `Expected Pin 3 and Pin 4 separated >=25px, got ${d2Check.dist34.toFixed(1)}px`);
    }

    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(ARTIFACT_SHOT_DIR, '08_desktop_1280.png') });

    const violations = await page.evaluate(() => window.__cspViolations || []);
    cspViolations.push(...violations);

    assert(errors.length === 0, 'Runtime/console errors: ' + errors.join(' | '));
    assert(cspViolations.length === 0, 'CSP violations: ' + cspViolations.join(' | '));
    console.log(`E2E PASS! 0 console errors, 0 CSP violations, 8 screenshots saved to ${ARTIFACT_SHOT_DIR}`);
    console.log(`(External blocked tile requests count: ${externalRequests.length})`);
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
