/**
 * RFC 5545 iCalendar (.ics) generator with:
 * - CRLF line endings
 * - UTF-8 codepoint-safe 75-byte line folding (never splits Korean/emoji bytes)
 * - VTIMEZONE blocks for Asia/Seoul (+0900) and Asia/Ho_Chi_Minh (+0700)
 * - Stable UID & SEQUENCE for duplicate-free re-imports
 * - Two VALARM reminders (-PT30M, -PT15M) with non-empty DESCRIPTION
 * - Team filtering: 'busan' | 'seoul' | 'all'
 */

const textEnc = new TextEncoder();

export function escapeIcsText(str) {
  return String(str ?? '')
    .replaceAll('\\', '\\\\')
    .replaceAll(';', '\\;')
    .replaceAll(',', '\\,')
    .replace(/\r?\n/g, '\\n');
}

export function foldIcsLine(line) {
  const s = String(line ?? '');
  const parts = [];
  let current = '';
  let currentBytes = 0;
  let limit = 75;

  for (const ch of s) {
    const chBytes = textEnc.encode(ch).length;
    if (currentBytes + chBytes > limit && current.length > 0) {
      parts.push(current);
      current = ' ' + ch;
      currentBytes = 1 + chBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0 || parts.length === 0) {
    parts.push(current);
  }
  return parts.join('\r\n');
}

function formatUtcStamp(ms) {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}T${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
}

function isoToLocalIcsStamp(isoWithOffset) {
  const m = String(isoWithOffset).match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) throw new Error(`Invalid ISO timestamp for ICS: ${isoWithOffset}`);
  return `${m[1]}${m[2]}${m[3]}T${m[4]}${m[5]}${m[6] || '00'}`;
}

const VTIMEZONE_SEOUL = [
  'BEGIN:VTIMEZONE',
  'TZID:Asia/Seoul',
  'BEGIN:STANDARD',
  'DTSTART:19881009T030000',
  'TZOFFSETFROM:+0900',
  'TZOFFSETTO:+0900',
  'TZNAME:KST',
  'END:STANDARD',
  'END:VTIMEZONE'
];

const VTIMEZONE_HO_CHI_MINH = [
  'BEGIN:VTIMEZONE',
  'TZID:Asia/Ho_Chi_Minh',
  'BEGIN:STANDARD',
  'DTSTART:19750613T000000',
  'TZOFFSETFROM:+0700',
  'TZOFFSETTO:+0700',
  'TZNAME:ICT',
  'END:STANDARD',
  'END:VTIMEZONE'
];

export function filterEventsForTeam(events, teamFilter = 'all') {
  if (teamFilter === 'busan') {
    return events.filter(ev => ev.team === 'all' || ev.team === 'busan');
  }
  if (teamFilter === 'seoul') {
    return events.filter(ev => ev.team === 'all' || ev.team === 'seoul');
  }
  return events.slice();
}

export function buildIcsCalendar(events = [], teamFilter = 'all', nowMs = Date.now()) {
  const filtered = filterEventsForTeam(events, teamFilter);
  const dtStamp = formatUtcStamp(nowMs);
  const teamLabel = teamFilter === 'busan' ? '부산팀' : (teamFilter === 'seoul' ? '서울팀' : '전체');

  const rawLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MangoFamilyTrip//Season4 PhuQuoc v27//KO',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:망고패밀리 시즌4 (${teamLabel})`,
    ...VTIMEZONE_SEOUL,
    ...VTIMEZONE_HO_CHI_MINH
  ];

  for (const ev of filtered) {
    const tzid = ev.tzid === 'Asia/Seoul' ? 'Asia/Seoul' : 'Asia/Ho_Chi_Minh';
    const dtStart = isoToLocalIcsStamp(ev.startIso);
    const dtEnd = isoToLocalIcsStamp(ev.endIso || ev.startIso);
    const uid = `mango-s4-${ev.key}@mango-family-trip.local`;
    const summary = escapeIcsText(ev.title);
    const desc = escapeIcsText(ev.description || ev.title);
    const loc = escapeIcsText(ev.location || 'Phu Quoc, Vietnam');

    rawLines.push(
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${dtStamp}`,
      'SEQUENCE:1',
      `DTSTART;TZID=${tzid}:${dtStart}`,
      `DTEND;TZID=${tzid}:${dtEnd}`,
      `SUMMARY:${summary}`,
      `DESCRIPTION:${desc}`,
      `LOCATION:${loc}`,
      'STATUS:CONFIRMED',
      'BEGIN:VALARM',
      'TRIGGER:-PT30M',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText('30분 전 알림: ' + ev.title)}`,
      'END:VALARM',
      'BEGIN:VALARM',
      'TRIGGER:-PT15M',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText('15분 전 알림: ' + ev.title)}`,
      'END:VALARM',
      'END:VEVENT'
    );
  }

  rawLines.push('END:VCALENDAR');
  return rawLines.map(foldIcsLine).join('\r\n') + '\r\n';
}
