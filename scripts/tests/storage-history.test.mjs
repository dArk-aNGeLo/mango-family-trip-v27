import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import { createLocalStorageStateAdapter, STATE_KEY, LEGACY_KEYS } from '../../season4/js/adapters/local-storage.js';

function makeMockStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    _map: map
  };
}

test('localStorage adapter migrates legacy v11/v8 non-destructively while dropping plaintext budgetItems', () => {
  const mock = makeMockStorage({
    mango_s4_planner_v11: JSON.stringify({
      checked: { c1: true, c2: true },
      rate: 5.12,
      budgetItems: [{ id: 'secret', krw: 999999 }],
      seniorMode: true
    }),
    mango_s4_planner_v8: JSON.stringify({ checked: { c9: true } })
  });
  const adapter = createLocalStorageStateAdapter(mock);
  const loaded = adapter.loadState();
  assert.equal(loaded.checked.c1, true);
  assert.equal(loaded.rate, 5.12);
  assert.equal(loaded.seniorMode, true);
  assert.equal('budgetItems' in loaded, false);
  // Both legacy keys remain preserved for parallel v26 coexistence
  for (const lk of LEGACY_KEYS) assert.notEqual(mock.getItem(lk), null);
  assert.ok(mock.getItem(STATE_KEY));
  assert.equal(mock.getItem(STATE_KEY).includes('999999'), false);
});

test('localStorage adapter recovers cleanly from corrupt JSON', () => {
  const mock = makeMockStorage({ [STATE_KEY]: '{broken-json' });
  const adapter = createLocalStorageStateAdapter(mock);
  const loaded = adapter.loadState();
  assert.equal(loaded.rate, 5.07);
  assert.ok(mock.getItem('mango_s4_corrupt_backup_v27'));
});

test('history-crypto.mjs roundtrips /tmp/mango_history_pre_v27.bundle losslessly', { skip: !fs.existsSync('/tmp/mango_history_pre_v27.bundle') }, () => {
  const srcBundle = '/tmp/mango_history_pre_v27.bundle';
  const encPath = '/tmp/test_mango_history.bundle.enc';
  const decPath = '/tmp/test_mango_history_restored.bundle';
  try {
    execFileSync('node', ['scripts/history-crypto.mjs', '--encrypt', srcBundle, encPath], {
      env: { ...process.env, HISTORY_PASSPHRASE: 'HistBackup77' }
    });
    execFileSync('node', ['scripts/history-crypto.mjs', '--decrypt', encPath, decPath], {
      env: { ...process.env, HISTORY_PASSPHRASE: 'HistBackup77' }
    });
    const h1 = crypto.createHash('sha256').update(fs.readFileSync(srcBundle)).digest('hex');
    const h2 = crypto.createHash('sha256').update(fs.readFileSync(decPath)).digest('hex');
    assert.equal(h1, h2);
    const verifyOut = execFileSync('git', ['bundle', 'verify', decPath], { encoding: 'utf8' });
    assert.match(verifyOut, /complete history/);
  } finally {
    for (const f of [encPath, decPath]) {
      if (fs.existsSync(f)) fs.unlinkSync(f);
    }
  }
});
