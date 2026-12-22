import test from 'node:test';
import assert from 'node:assert/strict';
import { getTripDayIndex, getDDayStatus, getNextUpcomingEvent } from '../../season4/js/core/trip-time.js';

test('getTripDayIndex evaluates strictly on fixed UTC+7 boundaries', () => {
  // 2027-02-13 23:59:59 ICT == 16:59:59Z -> 0
  assert.equal(getTripDayIndex(Date.parse('2027-02-13T16:59:59Z')), 0);
  // 2027-02-14 00:00:00 ICT == 2027-02-13T17:00:00Z -> Day 1
  assert.equal(getTripDayIndex(Date.parse('2027-02-13T17:00:00Z')), 1);
  // 2027-02-14 23:30 ICT (2027-02-15 01:30 KST!) -> still Day 1!
  assert.equal(getTripDayIndex(Date.parse('2027-02-14T16:30:00Z')), 1);
  // 2027-02-15 00:00 ICT -> Day 2
  assert.equal(getTripDayIndex(Date.parse('2027-02-14T17:00:00Z')), 2);
  assert.equal(getTripDayIndex(Date.parse('2027-02-16T03:00:00Z')), 3);
  assert.equal(getTripDayIndex(Date.parse('2027-02-17T03:00:00Z')), 4);
  assert.equal(getTripDayIndex(Date.parse('2027-02-18T03:00:00Z')), 5);
  assert.equal(getTripDayIndex(Date.parse('2027-02-19T03:00:00Z')), 6);
  assert.equal(getTripDayIndex(Date.parse('2027-02-20T03:00:00Z')), 6);
  // 2027-02-21 00:00 ICT == 2027-02-20T17:00:00Z -> 0
  assert.equal(getTripDayIndex(Date.parse('2027-02-20T17:00:00Z')), 0);
});

test('getDDayStatus distinguishes before, during, and after trip', () => {
  assert.equal(getDDayStatus(Date.parse('2027-02-10T00:00:00Z')).label, 'D-4');
  assert.equal(getDDayStatus(Date.parse('2027-02-16T03:00:00Z')).label, 'Day 3 진행 중');
  assert.equal(getDDayStatus(Date.parse('2027-02-25T00:00:00Z')).code, 'after');
});

test('getNextUpcomingEvent honors explicit ISO timezone offsets', () => {
  const events = [
    { key: 'a', day: 1, startIso: '2027-02-14T18:00:00+09:00', title: '서울 출발' },
    { key: 'b', day: 1, startIso: '2027-02-14T19:35:00+09:00', title: '부산 출발' }
  ];
  // 18:30 KST = 09:30Z -> next is 부산 출발
  const next = getNextUpcomingEvent(events, Date.parse('2027-02-14T09:30:00Z'), 1);
  assert.equal(next?.key, 'b');
});
