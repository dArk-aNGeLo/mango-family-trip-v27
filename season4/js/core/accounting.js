/**
 * Integer-safe 4-pool accounting engine with immutable exchange-rate snapshots,
 * CSV formula-injection defense, and strict atomic JSON backup validation.
 */

import { buildCsv } from './format.js';

export const MAX_AMOUNT = 1_000_000_000;
export const MAX_BACKUP_BYTES = 2 * 1024 * 1024;
export const PAYMENT_METHODS = Object.freeze(['toss_vnd', 'cash_vnd', 'card_krw', 'family_pool']);
export const VARIABLE_CATEGORIES = Object.freeze(['food', 'tour', 'transport']);

export const PAYMENT_METHOD_LABELS = Object.freeze({
  toss_vnd: '토스 VND',
  cash_vnd: '현금 VND',
  card_krw: '카드 KRW',
  family_pool: '가족 곗돈'
});

export const CATEGORY_LABELS = Object.freeze({
  food: '식비',
  tour: '투어·스파',
  transport: '교통'
});

export function sanitizeRate(rate, fallback = 5.07) {
  const r = Number(rate);
  if (!Number.isFinite(r) || r <= 0 || r >= 100) return fallback;
  return Math.round(r * 100) / 100;
}

export function clampSafeInt(val) {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(MAX_AMOUNT, n);
}

/**
 * Pure integer scaling conversion: 100 VND = ratePer100 KRW.
 */
export function vndToKrwInt(vnd, ratePer100 = 5.07) {
  const v = clampSafeInt(vnd);
  const rateScaled = Math.round(sanitizeRate(ratePer100) * 100);
  return Math.floor((v * rateScaled + 5000) / 10000);
}

export function krwToVndInt(krw, ratePer100 = 5.07) {
  const k = clampSafeInt(krw);
  const rateScaled = Math.round(sanitizeRate(ratePer100) * 100);
  return Math.round((k * 10000) / rateScaled);
}

export function normalizeVariableItem(raw, idx = 0) {
  if (!raw || typeof raw !== 'object') throw new Error('Invalid variable item');
  const cat = VARIABLE_CATEGORIES.includes(raw.cat) ? raw.cat : 'food';
  const id = String(raw.id || `var_${idx}_${Date.now()}`).slice(0, 48);
  return {
    id,
    cat,
    day: String(raw.day || '공통').trim().slice(0, 20),
    title: String(raw.title || '항목').trim().slice(0, 80),
    note: String(raw.note || '').trim().slice(0, 160),
    krw: clampSafeInt(raw.krw)
  };
}

/**
 * Captures immutable appliedRatePer100 snapshot at recording time so future
 * rate changes never retroactively distort past expenses or pool balances.
 */
export function normalizeExpense(raw, currentRate = 5.07) {
  if (!raw || typeof raw !== 'object') throw new Error('Invalid expense record');
  const title = String(raw.title || '').trim().slice(0, 80);
  if (!title) throw new Error('지출 항목명을 입력해 주세요.');

  const paymentMethod = PAYMENT_METHODS.includes(raw.paymentMethod) ? raw.paymentMethod : 'toss_vnd';
  const currency = raw.currency === 'KRW' ? 'KRW' : 'VND';
  const appliedRatePer100 = sanitizeRate(raw.appliedRatePer100 ?? currentRate);

  let amountVnd = 0;
  let amountKrw = 0;
  if (currency === 'VND') {
    amountVnd = clampSafeInt(raw.amountVnd ?? raw.amount);
    amountKrw = raw.amountKrw !== undefined && Number.isFinite(Number(raw.amountKrw)) && raw.appliedRatePer100 !== undefined
      ? clampSafeInt(raw.amountKrw)
      : vndToKrwInt(amountVnd, appliedRatePer100);
  } else {
    amountKrw = clampSafeInt(raw.amountKrw ?? raw.amount);
    amountVnd = raw.amountVnd !== undefined && Number.isFinite(Number(raw.amountVnd)) && raw.appliedRatePer100 !== undefined
      ? clampSafeInt(raw.amountVnd)
      : krwToVndInt(amountKrw, appliedRatePer100);
  }

  return {
    id: String(raw.id || `exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`).slice(0, 48),
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.date || '')) ? String(raw.date) : '2027-02-15',
    day: String(raw.day || '2일차').trim().slice(0, 20),
    category: VARIABLE_CATEGORIES.includes(raw.category) ? raw.category : 'food',
    title,
    paymentMethod,
    currency,
    amountVnd,
    amountKrw,
    appliedRatePer100,
    memo: String(raw.memo || '').trim().slice(0, 160),
    createdAt: Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : Date.now()
  };
}

/**
 * Computes complete 4-pool budget summary strictly with integer math.
 * - toss_vnd: deducts ONLY from Toss VND balance (zero double deduction from KRW pool)
 * - cash_vnd / card_krw: deducts from remaining KRW pool (negative overflows to extraFamilyPoolNeededKrw)
 * - family_pool: leaves support fund untouched, adds to familyPoolSpentKrw
 */
export function computeBudgetSummary(vault, variableItems = [], expenses = [], currentRate = 5.07) {
  const support = clampSafeInt(vault?.support ?? 0);
  const fixedItems = Array.isArray(vault?.fixedItems) ? vault.fixedItems : [];
  const airTotal = fixedItems.filter(i => i.cat === 'air').reduce((s, i) => s + clampSafeInt(i.krw), 0);
  const accomTotal = fixedItems.filter(i => i.cat === 'accom').reduce((s, i) => s + clampSafeInt(i.krw), 0);
  const carTotal = fixedItems.filter(i => i.cat === 'car').reduce((s, i) => s + clampSafeInt(i.krw), 0);
  const fixedTotal = airTotal + accomTotal + carTotal;
  const remainAvailKrw = support - fixedTotal;

  const tossVndInit = clampSafeInt(vault?.toss?.vnd ?? 0);
  const tossEvalKrw = clampSafeInt(vault?.toss?.evalKrw ?? 0);
  const tossPrincipalKrw = clampSafeInt(vault?.toss?.principalKrw ?? 0);
  const tossReturnPct = tossPrincipalKrw > 0
    ? (((tossEvalKrw - tossPrincipalKrw) / tossPrincipalKrw) * 100).toFixed(2)
    : '0.00';

  const remainKrwInitPrincipal = remainAvailKrw - tossPrincipalKrw;
  const remainKrwInitEval = remainAvailKrw - tossEvalKrw;

  // Variable estimated budget (Table 3)
  const varFoodKrw = variableItems.filter(x => x.cat === 'food').reduce((s, x) => s + clampSafeInt(x.krw), 0);
  const varTourKrw = variableItems.filter(x => x.cat === 'tour').reduce((s, x) => s + clampSafeInt(x.krw), 0);
  const varTransportKrw = variableItems.filter(x => x.cat === 'transport').reduce((s, x) => s + clampSafeInt(x.krw), 0);
  const varTotalKrw = varFoodKrw + varTourKrw + varTransportKrw;
  const varTotalVnd = krwToVndInt(varTotalKrw, currentRate);

  const projectedGrandTotalKrw = fixedTotal + varTotalKrw;
  const projectedOverKrw = Math.max(0, varTotalKrw - remainAvailKrw);

  // Actual 4-pool expenses (Table 4)
  let spentTossVnd = 0;
  let spentTossKrw = 0;
  let spentCashVndKrw = 0;
  let spentCardKrw = 0;
  let spentFamilyPoolKrw = 0;

  for (const exp of expenses) {
    if (exp.paymentMethod === 'toss_vnd') {
      spentTossVnd += clampSafeInt(exp.amountVnd);
      spentTossKrw += clampSafeInt(exp.amountKrw);
    } else if (exp.paymentMethod === 'cash_vnd') {
      spentCashVndKrw += clampSafeInt(exp.amountKrw);
    } else if (exp.paymentMethod === 'card_krw') {
      spentCardKrw += clampSafeInt(exp.amountKrw);
    } else if (exp.paymentMethod === 'family_pool') {
      spentFamilyPoolKrw += clampSafeInt(exp.amountKrw);
    }
  }

  const tossVndRemaining = tossVndInit - spentTossVnd;
  const tossVndOverrun = tossVndRemaining < 0 ? Math.abs(tossVndRemaining) : 0;

  const krwPoolSpent = spentCashVndKrw + spentCardKrw;
  const krwPoolRemaining = remainKrwInitPrincipal - krwPoolSpent;
  const krwPoolOverflowToFamilyPool = krwPoolRemaining < 0 ? Math.abs(krwPoolRemaining) : 0;

  const totalSpentKrw = spentTossKrw + krwPoolSpent + spentFamilyPoolKrw;
  const totalFamilyPoolNeededKrw = spentFamilyPoolKrw + krwPoolOverflowToFamilyPool;

  return {
    support,
    airTotal,
    accomTotal,
    carTotal,
    fixedTotal,
    remainAvailKrw,
    tossVndInit,
    tossEvalKrw,
    tossPrincipalKrw,
    tossReturnPct,
    remainKrwInitPrincipal,
    remainKrwInitEval,
    varFoodKrw,
    varTourKrw,
    varTransportKrw,
    varTotalKrw,
    varTotalVnd,
    projectedGrandTotalKrw,
    projectedOverKrw,
    spentTossVnd,
    spentTossKrw,
    spentCashVndKrw,
    spentCardKrw,
    spentFamilyPoolKrw,
    tossVndRemaining,
    tossVndOverrun,
    krwPoolSpent,
    krwPoolRemaining,
    krwPoolOverflowToFamilyPool,
    totalSpentKrw,
    totalFamilyPoolNeededKrw
  };
}

export function exportLedgerCsv(expenses = [], variableItems = []) {
  const headers = [
    '구분', '일자/일차', '카테고리', '항목', '결제수단', '통화',
    '금액(VND)', '금액(KRW)', '적용환율(100동당원)', '메모'
  ];
  const rows = [];
  for (const e of expenses) {
    rows.push([
      '실지출',
      `${e.date} (${e.day})`,
      CATEGORY_LABELS[e.category] || e.category,
      e.title,
      PAYMENT_METHOD_LABELS[e.paymentMethod] || e.paymentMethod,
      e.currency,
      e.amountVnd,
      e.amountKrw,
      e.appliedRatePer100,
      e.memo || ''
    ]);
  }
  for (const v of variableItems) {
    rows.push([
      '예상변동비',
      v.day,
      CATEGORY_LABELS[v.cat] || v.cat,
      v.title,
      '예산',
      'KRW',
      '',
      v.krw,
      '',
      v.note || ''
    ]);
  }
  return buildCsv(headers, rows);
}

export function exportBackupJson(variableItems = [], expenses = [], exportedAt = new Date().toISOString()) {
  return JSON.stringify({
    schema: 'mango-s4-budget-backup',
    version: 1,
    exportedAt,
    variableItems,
    expenses
  }, null, 2);
}

function rejectForbiddenKeys(rawText) {
  let rejected = false;
  JSON.parse(rawText, (k, v) => {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') {
      rejected = true;
    }
    return v;
  });
  if (rejected) {
    throw new Error('보안 오류: 허용되지 않는 키가 포함된 백업 파일입니다.');
  }
}

export function validateAndParseBackupJson(rawText) {
  if (typeof rawText !== 'string') throw new Error('백업 파일 내용이 올바르지 않습니다.');
  const bytes = new TextEncoder().encode(rawText).length;
  if (bytes > MAX_BACKUP_BYTES) throw new Error('백업 파일 용량은 2MB 이하여야 합니다.');

  rejectForbiddenKeys(rawText);
  const parsed = JSON.parse(rawText);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('백업 JSON 최상위 객체가 올바르지 않습니다.');
  }
  if (parsed.schema !== 'mango-s4-budget-backup' || parsed.version !== 1) {
    throw new Error('지원하지 않는 백업 스키마입니다.');
  }
  if (!Array.isArray(parsed.variableItems) || !Array.isArray(parsed.expenses)) {
    throw new Error('variableItems 또는 expenses 배열이 누락되었습니다.');
  }
  if (parsed.variableItems.length > 200 || parsed.expenses.length > 1000) {
    throw new Error('백업 항목 수가 허용 상한을 초과했습니다.');
  }

  const variableItems = parsed.variableItems.map((it, idx) => normalizeVariableItem(it, idx));
  const expenses = parsed.expenses.map((ex) => {
    if (!PAYMENT_METHODS.includes(ex?.paymentMethod)) {
      throw new Error('허용되지 않는 결제수단 값이 포함되어 있습니다.');
    }
    return normalizeExpense(ex, ex.appliedRatePer100);
  });

  return { variableItems, expenses };
}
