/**
 * Non-sensitive public shell metadata (safe for unauthenticated Public GitHub Pages).
 * ZERO budget numbers, ZERO PNR/booking codes, ZERO phone numbers, ZERO real names.
 */

export const APP_VERSION = 'v27';
export const TRIP_TITLE = '망고패밀리가 떴다 시즌4 · 푸꾸옥 남부';
export const TRIP_SUBTITLE = '2027.02.14(일) ~ 02.20(토) · 10인 3대 대가족';
export const DEFAULT_RATE = 5.07;

export const GITHUB_REPO_OWNER = 'dArk-aNGeLo';
export const GITHUB_REPO_NAME = 'mango-family-trip-v27';
export const GITHUB_DATA_PATH = 'season4/data.json';

export const PUBLIC_EMERGENCY_CONTACTS = Object.freeze([
  { title: '24시간 외교부 영사콜센터', val: '+82-2-3210-0404', tel: '+82-2-3210-0404', sub: '해외 긴급상황 통역·영사 지원' },
  { title: '베트남 경찰', val: '113', tel: '113', sub: '범죄·분실 신고' },
  { title: '베트남 소방', val: '114', tel: '114', sub: '화재 신고' },
  { title: '베트남 구급', val: '115', tel: '115', sub: '응급 의료 요청' }
]);

export const PLACE_CATEGORIES = Object.freeze([
  { value: '식당', label: '식당', isDining: true },
  { value: '카페', label: '카페·디저트', isDining: true },
  { value: '관광·장소', label: '관광·장소', isDining: false },
  { value: '스파·마사지', label: '스파·마사지', isDining: false },
  { value: '쇼핑', label: '쇼핑·마트', isDining: false },
  { value: '숙소', label: '숙소', isDining: false },
  { value: '기타', label: '기타', isDining: false }
]);

export const PLACE_REGIONS = Object.freeze([
  '소나시', '선셋타운', '혼똔섬', '켐비치', '남부', '여행자거리', '기타'
]);

/**
 * Fallback illustrated map (x%, y%) and WGS-84 coordinates when a user pastes
 * a shortened maps.app.goo.gl URL without explicit coordinates.
 */
export const REGION_DEFAULTS = Object.freeze({
  '소나시': { x: 52, y: 42, lat: 10.1296, lng: 103.9819 },
  '선셋타운': { x: 35, y: 66, lat: 10.0290, lng: 104.0063 },
  '혼똔섬': { x: 25, y: 84, lat: 9.9547, lng: 104.0165 },
  '켐비치': { x: 70, y: 74, lat: 10.0369, lng: 104.0341 },
  '남부': { x: 55, y: 76, lat: 10.0320, lng: 104.0200 },
  '여행자거리': { x: 46, y: 24, lat: 10.2070, lng: 103.9635 },
  '기타': { x: 50, y: 50, lat: 10.1000, lng: 103.9950 }
});

export const CAT_BADGE_MAP = Object.freeze({
  '숙소': 'bg-sky-50 text-sky-900 border-sky-200',
  '식당': 'bg-orange-50 text-orange-900 border-orange-200',
  '카페': 'bg-amber-50 text-amber-900 border-amber-200',
  '카페·디저트': 'bg-amber-50 text-amber-900 border-amber-200',
  '관광·장소': 'bg-emerald-50 text-emerald-900 border-emerald-200',
  '관광': 'bg-emerald-50 text-emerald-900 border-emerald-200',
  '야경·쇼': 'bg-purple-50 text-purple-800 border-purple-200',
  '스파·마사지': 'bg-rose-50 text-rose-800 border-rose-200',
  '스파': 'bg-rose-50 text-rose-800 border-rose-200',
  '쇼핑': 'bg-indigo-50 text-indigo-800 border-indigo-200',
  '쇼핑·체험': 'bg-indigo-50 text-indigo-800 border-indigo-200',
  '체험': 'bg-teal-50 text-teal-800 border-teal-200',
  '기타': 'bg-slate-100 text-slate-700 border-slate-200'
});

export const DAY_OPTIONS = Object.freeze([
  { value: '1', label: '1일차 · 2/14(일) 입국·소나시' },
  { value: '2', label: '2일차 · 2/15(월) 소나시→내륙→선셋타운' },
  { value: '3', label: '3일차 · 2/16(화) 혼똔섬·키스브릿지' },
  { value: '4', label: '4일차 · 2/17(수) 선셋타운→뉴월드' },
  { value: '5', label: '5일차 · 2/18(목) 호캉스·씨엘로·쇼' },
  { value: '6', label: '6일차 · 2/19(금) 여행자거리·출국' },
  { value: '0', label: '후보 보관함 (일차 미배정)' }
]);

export const DEFAULT_NOTICE_FALLBACK = Object.freeze({
  version: 'v27',
  updatedAt: '2026-12-22',
  notices: [],
  addedPlaces: []
});
