import test from 'node:test';
import assert from 'node:assert/strict';
import {
  encryptJson,
  decryptJson,
  decryptJsonReturningKey,
  encryptJsonWithKey,
  decryptJsonWithKey,
  exportKeyJwk,
  importKeyJwk,
  validatePassphrase,
  KDF_ITERATIONS,
  AAD_FAMILY,
  AAD_VAULT,
  AAD_LOCAL_VAULT
} from '../../season4/js/core/crypto.js';

test('validatePassphrase enforces 8+ alphanumeric and rejects weak patterns', () => {
  assert.equal(validatePassphrase('Abc1234').ok, false);
  assert.equal(validatePassphrase('abcdefgh').ok, false);
  assert.equal(validatePassphrase('12345678').ok, false);
  assert.equal(validatePassphrase('password123').ok, false);
  assert.equal(validatePassphrase('MangoFam74').ok, true);
  assert.equal(validatePassphrase('VaultKey89').ok, true);
});

test('PBKDF2-600k + AES-256-GCM roundtrip, wrong password, tamper, and AAD mismatch', async () => {
  const payload = { support: 10000000, note: '한글 테스트' };
  const env = await encryptJson(payload, 'VaultKey89', AAD_VAULT);
  assert.equal(env.iterations, KDF_ITERATIONS);
  assert.equal(env.alg, 'AES-256-GCM');
  assert.equal(env.kdf, 'PBKDF2-SHA256');
  assert.equal(Buffer.from(env.salt, 'base64').length, 16);
  assert.equal(Buffer.from(env.iv, 'base64').length, 12);

  // Correct password
  const out = await decryptJson(env, 'VaultKey89', AAD_VAULT);
  assert.deepEqual(out, payload);

  // Wrong password rejected
  await assert.rejects(() => decryptJson(env, 'WrongKey99', AAD_VAULT));

  // AAD mismatch rejected
  await assert.rejects(() => decryptJson(env, 'VaultKey89', AAD_FAMILY));

  // 1-byte ciphertext tamper rejected
  const ctBuf = Buffer.from(env.ct, 'base64');
  ctBuf[0] ^= 0xff;
  const tampered = { ...env, ct: ctBuf.toString('base64') };
  await assert.rejects(() => decryptJson(tampered, 'VaultKey89', AAD_VAULT));

  // Re-encryption produces fresh salt and IV
  const env2 = await encryptJson(payload, 'VaultKey89', AAD_VAULT);
  assert.notEqual(env.salt, env2.salt);
  assert.notEqual(env.iv, env2.iv);
});

test('Family Tier JWK export/import and local override fresh IV encryption', async () => {
  const env = await encryptJson({ hello: '가족' }, 'MangoFam74', AAD_FAMILY);
  const { data, key, saltB64 } = await decryptJsonReturningKey(env, 'MangoFam74', AAD_FAMILY, true);
  assert.equal(data.hello, '가족');

  const jwk = await exportKeyJwk(key);
  const restoredKey = await importKeyJwk(jwk);
  const decrypted = await decryptJsonWithKey(env, restoredKey, AAD_FAMILY);
  assert.deepEqual(decrypted, { hello: '가족' });

  // Local override encryption with fresh IVs
  const ov1 = await encryptJsonWithKey({ a: 1 }, restoredKey, AAD_LOCAL_VAULT, saltB64);
  const ov2 = await encryptJsonWithKey({ a: 2 }, restoredKey, AAD_LOCAL_VAULT, saltB64);
  assert.notEqual(ov1.iv, ov2.iv);
  assert.deepEqual(await decryptJsonWithKey(ov2, restoredKey, AAD_LOCAL_VAULT), { a: 2 });
});
