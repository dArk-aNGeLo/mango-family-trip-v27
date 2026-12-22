import test from 'node:test';
import assert from 'node:assert/strict';
import {
  vndToKrwInt,
  krwToVndInt,
  normalizeExpense,
  computeBudgetSummary,
  exportLedgerCsv,
  exportBackupJson,
  validateAndParseBackupJson
} from '../../season4/js/core/accounting.js';

const MOCK_VAULT = {
  support: 10000000,
  toss: { vnd: 19230424, evalKrw: 981309, principalKrw: 998279 },
  fixedItems: [
    { cat: 'air', krw: 5450200 },
    { cat: 'accom', krw: 2798422 },
    { cat: 'car', krw: 85400 }
  ]
};

test('integer currency conversion avoids floating-point drift', () => {
  assert.equal(vndToKrwInt(100000, 5.07), 5070);
  assert.equal(vndToKrwInt(4522000, 5.07), 229265);
  assert.equal(vndToKrwInt(2200000, 5.07), 111540);
  assert.equal(krwToVndInt(5070, 5.07), 100000);
});

test('immutable exchange-rate snapshot protects past expenses when rate changes', () => {
  const exp = normalizeExpense({ title: '저녁식사', paymentMethod: 'toss_vnd', currency: 'VND', amount: 1000000 }, 5.07);
  assert.equal(exp.amountKrw, 50700);
  assert.equal(exp.appliedRatePer100, 5.07);

  // Re-evaluating with changed currentRate=6.00 must keep recorded snapshot intact
  const re = normalizeExpense(exp, 6.00);
  assert.equal(re.amountKrw, 50700);
  assert.equal(re.appliedRatePer100, 5.07);

  const summaryAt6 = computeBudgetSummary(MOCK_VAULT, [], [re], 6.00);
  assert.equal(summaryAt6.spentTossKrw, 50700);
});

test('4-pool deduction prevents double deduction and overflows KRW pool to family pool', () => {
  const ex1 = normalizeExpense({ title: '토스결제', paymentMethod: 'toss_vnd', currency: 'VND', amount: 230424 }, 5.07);
  const ex2 = normalizeExpense({ title: '현금결제', paymentMethod: 'cash_vnd', currency: 'KRW', amount: 700000 }, 5.07);
  const ex3 = normalizeExpense({ title: '곗돈결제', paymentMethod: 'family_pool', currency: 'KRW', amount: 100000 }, 5.07);

  const s = computeBudgetSummary(MOCK_VAULT, [{ cat: 'food', krw: 1815000 }], [ex1, ex2, ex3], 5.07);
  assert.equal(s.fixedTotal, 8334022);
  assert.equal(s.remainAvailKrw, 1665978);
  assert.equal(s.remainKrwInitPrincipal, 667699);
  // Toss deducted ONLY from Toss pool
  assert.equal(s.tossVndRemaining, 19000000);
  // KRW pool: 667,699 - 700,000 = -32,301 (overflows 32,301 to family pool)
  assert.equal(s.krwPoolRemaining, -32301);
  assert.equal(s.krwPoolOverflowToFamilyPool, 32301);
  assert.equal(s.totalFamilyPoolNeededKrw, 132301);
});

test('CSV export includes UTF-8 BOM and neutralizes formula injection', () => {
  const ex = normalizeExpense({ title: '=CMD("calc")', paymentMethod: 'card_krw', currency: 'KRW', amount: 5000, memo: '+1+1' }, 5.07);
  const csv = exportLedgerCsv([ex], []);
  assert.equal(csv.startsWith('\uFEFF'), true);
  assert.match(csv, /"'=CMD\(""calc""\)"/);
  assert.match(csv, /'\+1\+1/);
});

test('JSON backup roundtrip and prototype pollution rejection', () => {
  const ex = normalizeExpense({ title: '커피', paymentMethod: 'toss_vnd', currency: 'VND', amount: 50000 }, 5.07);
  const json = exportBackupJson([{ id: 'v1', cat: 'food', day: '1일차', title: '식사', krw: 100000 }], [ex]);
  const parsed = validateAndParseBackupJson(json);
  assert.equal(parsed.variableItems.length, 1);
  assert.equal(parsed.expenses.length, 1);

  assert.throws(() => validateAndParseBackupJson('{"__proto__":{"polluted":true}}'));
  assert.throws(() => validateAndParseBackupJson('{"schema":"bad","version":1}'));
});
