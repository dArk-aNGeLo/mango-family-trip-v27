import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildIcsCalendar, foldIcsLine } from '../../season4/js/core/ics.js';

const SAMPLE_EVENTS = [
  { key: 'seoul-depart', day: 1, team: 'seoul', tzid: 'Asia/Seoul', startIso: '2027-02-14T18:00:00+09:00', endIso: '2027-02-15T00:15:00+09:00', title: '[서울팀] 인천 출발 7C2315', location: '인천국제공항 T1', description: '제주항공 무료 위탁 15kg' },
  { key: 'busan-depart', day: 1, team: 'busan', tzid: 'Asia/Seoul', startIso: '2027-02-14T19:35:00+09:00', endIso: '2027-02-15T01:30:00+09:00', title: '[부산팀] 김해 출발 ZE981', location: '김해국제공항', description: '이스타항공 HDBNPH' },
  { key: 'cablecar-go', day: 3, team: 'all', tzid: 'Asia/Ho_Chi_Minh', startIso: '2027-02-16T09:30:00+07:00', endIso: '2027-02-16T10:00:00+07:00', title: '혼똔섬 케이블카 탑승', location: 'Ga An Thới', description: '오픈런 탑승, 아쿠아토피아 중앙 그늘 썬베드 베이스캠프 확보; 롯데리아 간편식!' },
  { key: 'lunasol-checkout', day: 4, team: 'all', tzid: 'Asia/Ho_Chi_Minh', startIso: '2027-02-17T11:00:00+07:00', endIso: '2027-02-17T11:30:00+07:00', title: '루나솔 체크아웃', location: 'Luna Sol', description: '588호 1순위' },
  { key: 'cielo-shuttle', day: 5, team: 'all', tzid: 'Asia/Ho_Chi_Minh', startIso: '2027-02-18T17:00:00+07:00', endIso: '2027-02-18T17:40:00+07:00', title: '씨엘로 셔틀 출발', location: 'New World', description: '18:00 예약' },
  { key: 'airport-drop', day: 6, team: 'all', tzid: 'Asia/Ho_Chi_Minh', startIso: '2027-02-19T20:30:00+07:00', endIso: '2027-02-19T20:50:00+07:00', title: '공항 드랍 출발', location: 'Phu Quoc Airport', description: '출국 이동' }
];

test('foldIcsLine never exceeds 75 UTF-8 bytes and never splits Korean codepoints', () => {
  const longLine = 'DESCRIPTION:망고패밀리가 떴다 시즌4 푸꾸옥 남부 3대 대가족 여행 핵심 알람 일정입니다! 한글 멀티바이트 절단 금지 테스트 1234567890';
  const folded = foldIcsLine(longLine);
  const parts = folded.split('\r\n');
  assert.ok(parts.length >= 2);
  for (const part of parts) {
    assert.ok(Buffer.byteLength(part, 'utf8') <= 75, `Line exceeded 75 bytes: ${Buffer.byteLength(part, 'utf8')}`);
    assert.equal(part.includes('\uFFFD'), false);
  }
  const unfolded = parts.map((p, i) => (i > 0 ? p.slice(1) : p)).join('');
  assert.equal(unfolded, longLine);
});

test('buildIcsCalendar enforces CRLF, dual VTIMEZONE, team filtering, UID/SEQUENCE, VALARM x2, A11 times', () => {
  const busanIcs = buildIcsCalendar(SAMPLE_EVENTS, 'busan', Date.parse('2026-12-22T00:00:00Z'));
  assert.equal(busanIcs.startsWith('BEGIN:VCALENDAR\r\n'), true);
  assert.equal(busanIcs.endsWith('END:VCALENDAR\r\n'), true);
  assert.equal(/(?<!\r)\n/.test(busanIcs), false, 'Found bare LF without CR');
  assert.ok(busanIcs.includes('TZID:Asia/Seoul\r\n'));
  assert.ok(busanIcs.includes('TZID:Asia/Ho_Chi_Minh\r\n'));
  assert.ok(busanIcs.includes('UID:mango-s4-busan-depart@mango-family-trip.local'));
  assert.equal(busanIcs.includes('UID:mango-s4-seoul-depart@mango-family-trip.local'), false);
  assert.ok(busanIcs.includes('SEQUENCE:1\r\n'));
  assert.ok(busanIcs.includes('TRIGGER:-PT30M\r\n'));
  assert.ok(busanIcs.includes('TRIGGER:-PT15M\r\n'));
  // A11 verified timestamps
  assert.ok(busanIcs.includes('20270216T093000'));
  assert.ok(busanIcs.includes('20270217T110000'));
  assert.ok(busanIcs.includes('20270218T170000'));
  assert.ok(busanIcs.includes('20270219T203000'));

  const seoulIcs = buildIcsCalendar(SAMPLE_EVENTS, 'seoul');
  assert.ok(seoulIcs.includes('mango-s4-seoul-depart'));
  assert.equal(seoulIcs.includes('mango-s4-busan-depart'), false);
});
