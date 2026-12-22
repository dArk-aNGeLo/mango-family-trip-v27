/**
 * Vietnam (ICT, fixed UTC+7 without DST) date/day mapping and event timing helpers.
 * Fully independent of device timezone, locale, or DST settings.
 */

const ICT_OFFSET_MS = 7 * 3600 * 1000;
const TRIP_START_DATE = '2027-02-14';
const DAY_DATE_MAP = Object.freeze({
  '2027-02-14': 1,
  '2027-02-15': 2,
  '2027-02-16': 3,
  '2027-02-17': 4,
  '2027-02-18': 5,
  '2027-02-19': 6,
  '2027-02-20': 6
});

function pad2(n) {
  return String(n).padStart(2, '0');
}

export function getIctParts(nowMs = Date.now()) {
  const d = new Date(nowMs + ICT_OFFSET_MS);
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  const hour = d.getUTCHours();
  const minute = d.getUTCMinutes();
  const dateStr = `${year}-${pad2(month)}-${pad2(day)}`;
  return { year, month, day, hour, minute, dateStr };
}

export function getTripDayIndex(nowMs = Date.now()) {
  const { dateStr } = getIctParts(nowMs);
  return DAY_DATE_MAP[dateStr] ?? 0;
}

export function getDDayStatus(nowMs = Date.now()) {
  const tripDay = getTripDayIndex(nowMs);
  if (tripDay >= 1 && tripDay <= 6) {
    return { code: 'during', day: tripDay, label: `Day ${tripDay} 진행 중` };
  }
  const { dateStr } = getIctParts(nowMs);
  const todayUtc = Date.parse(dateStr + 'T00:00:00Z');
  const startUtc = Date.parse(TRIP_START_DATE + 'T00:00:00Z');
  const diffDays = Math.round((startUtc - todayUtc) / 86_400_000);
  if (diffDays > 0) {
    return { code: 'before', daysLeft: diffDays, label: `D-${diffDays}` };
  }
  if (diffDays === 0) {
    return { code: 'during', day: 1, label: 'D-Day 출발!' };
  }
  return { code: 'after', daysAgo: Math.abs(diffDays), label: '여행 완료' };
}

export function getNextUpcomingEvent(alarmEvents = [], nowMs = Date.now(), filterDay = 0) {
  const list = alarmEvents
    .filter(ev => (!filterDay || ev.day === filterDay))
    .map(ev => ({ ev, startMs: Date.parse(ev.startIso) }))
    .filter(x => Number.isFinite(x.startMs) && x.startMs >= nowMs - 10 * 60_000)
    .sort((a, b) => a.startMs - b.startMs);
  return list.length ? list[0].ev : null;
}

export function getImminentAlarmEvents(alarmEvents = [], nowMs = Date.now(), windowMin = 15) {
  const windowMs = windowMin * 60_000;
  return alarmEvents.filter(ev => {
    const startMs = Date.parse(ev.startIso);
    if (!Number.isFinite(startMs)) return false;
    const diff = startMs - nowMs;
    return diff >= 0 && diff <= windowMs;
  });
}

export function formatEventTimeBadge(ev) {
  if (!ev || typeof ev.displayTime !== 'string') return '';
  return ev.displayTime;
}
