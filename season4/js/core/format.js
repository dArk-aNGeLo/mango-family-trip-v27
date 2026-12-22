/**
 * Formatting helpers enforcing Korean thousand-comma conventions and CSV safety.
 */

export function fmtComma(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return '0';
  return Math.round(num).toLocaleString('ko-KR');
}

export function fmtKrw(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return '0원';
  const rounded = Math.round(num);
  return rounded.toLocaleString('ko-KR') + '원';
}

export function fmtVnd(n, suffix = ' VND') {
  const num = Number(n);
  if (!Number.isFinite(num)) return '0' + suffix;
  return Math.round(num).toLocaleString('ko-KR') + suffix;
}

export function parseCommaInt(str, max = 1_000_000_000) {
  const digits = String(str ?? '').replace(/[^0-9]/g, '');
  if (!digits) return 0;
  const val = Number(digits);
  if (!Number.isSafeInteger(val) || val < 0) return 0;
  return Math.min(max, val);
}

export function sanitizeCsvCell(val) {
  let s = String(val ?? '');
  s = s.replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(s)) {
    s = "'" + s;
  }
  if (/[",]/.test(s)) {
    return '"' + s.replaceAll('"', '""') + '"';
  }
  return s;
}

export function buildCsv(headers, rows) {
  const lines = [headers.map(sanitizeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(sanitizeCsvCell).join(','));
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}
