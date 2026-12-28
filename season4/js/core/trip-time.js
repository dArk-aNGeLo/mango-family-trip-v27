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

const KST_OFFSET_MS = 9 * 3600 * 1000;
const KO_WEEKDAYS = Object.freeze(['일', '월', '화', '수', '목', '금', '토']);

function formatTzClock(nowMs, offsetMs) {
  const d = new Date(nowMs + offsetMs);
  return {
    time: `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`,
    dateLabel: `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${KO_WEEKDAYS[d.getUTCDay()]})`
  };
}

export function getDualClockInfo(nowMs = Date.now()) {
  const vn = formatTzClock(nowMs, ICT_OFFSET_MS);
  const kr = formatTzClock(nowMs, KST_OFFSET_MS);
  return {
    vnTime: vn.time,
    krTime: kr.time,
    vnDateLabel: vn.dateLabel,
    krDateLabel: kr.dateLabel,
    diffLabel: '한국 -2시간'
  };
}

export function formatCountdownKorean(diffMs) {
  if (!Number.isFinite(diffMs)) return '';
  if (diffMs <= 0) return '진행 중';
  if (diffMs < 60_000) return '1분 이내';
  const totalMin = Math.ceil(diffMs / 60_000);
  if (totalMin < 60) return `${totalMin}분 후`;
  const totalHours = Math.floor(totalMin / 60);
  const remMin = totalMin % 60;
  if (totalHours < 24) return remMin > 0 ? `${totalHours}시간 ${remMin}분 후` : `${totalHours}시간 후`;
  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  return remHours > 0 ? `${days}일 ${remHours}시간 후` : `${days}일 후`;
}

export function getLiveScheduleStatus(alarmEvents = [], nowMs = Date.now(), filterDay = 0, teamProfile = 'all') {
  const eligible = (alarmEvents || [])
    .filter(ev => (!filterDay || ev.day === filterDay))
    .filter(ev => (teamProfile === 'all' || !ev.team || ev.team === 'all' || ev.team === teamProfile))
    .map(ev => {
      const startMs = Date.parse(ev.startIso);
      const parsedEnd = ev.endIso ? Date.parse(ev.endIso) : NaN;
      const endMs = Number.isFinite(parsedEnd) && parsedEnd > startMs ? parsedEnd : startMs + 45 * 60_000;
      return { ev, startMs, endMs };
    })
    .filter(x => Number.isFinite(x.startMs))
    .sort((a, b) => a.startMs - b.startMs);

  const currentHit = eligible.find(x => x.startMs <= nowMs && x.endMs > nowMs) || null;
  const nextHit = eligible.find(x => x.startMs > nowMs) || null;
  const diffMs = nextHit ? (nextHit.startMs - nowMs) : NaN;

  return {
    currentEv: currentHit ? currentHit.ev : null,
    nextEv: nextHit ? nextHit.ev : null,
    minsUntilNext: Number.isFinite(diffMs) ? Math.ceil(diffMs / 60_000) : null,
    countdownLabel: Number.isFinite(diffMs) ? formatCountdownKorean(diffMs) : ''
  };
}

