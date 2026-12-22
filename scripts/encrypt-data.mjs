/**
 * CLI tool to encrypt family.plain.json -> season4/data/family.enc.json
 * and vault.plain.json -> season4/data/vault.enc.json.
 * Passphrases are read strictly from env vars (FAMILY_PASSPHRASE / VAULT_PASSPHRASE)
 * or interactive non-echo TTY prompts. Never stored in code or CLI arguments.
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import {
  encryptJson,
  validatePassphrase,
  AAD_FAMILY,
  AAD_VAULT
} from '../season4/js/core/crypto.js';

function readPassphraseInteractive(promptText) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const origWrite = rl._writeToOutput;
    rl._writeToOutput = function (str) {
      if (str.includes('\n') || str.includes('\r')) origWrite.call(rl, str);
      else origWrite.call(rl, '*');
    };
    rl.question(promptText, (ans) => {
      rl.close();
      process.stdout.write('\n');
      resolve(ans);
    });
  });
}

async function encryptTarget(target, inFile, outFile, envKey, aad, label) {
  if (!fs.existsSync(inFile)) {
    throw new Error(`Input file not found: ${inFile}`);
  }
  const pw = process.env[envKey] || await readPassphraseInteractive(`${label} 암호(영문+숫자 8자+): `);
  const check = validatePassphrase(pw);
  if (!check.ok) {
    throw new Error(`[${target}] ${check.error}`);
  }
  const plainObj = JSON.parse(fs.readFileSync(inFile, 'utf8'));
  const envelope = await encryptJson(plainObj, pw, aad);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify(envelope, null, 2) + '\n', 'utf8');
  console.log(`Encrypted [${target}] -> ${outFile} (${fs.statSync(outFile).size} bytes, iter=${envelope.iterations})`);
}

async function main() {
  const args = process.argv.slice(2);
  const mode = args[0];
  const inFile = args[1];
  const outFile = args[2];

  if (mode === 'family' && inFile && outFile) {
    await encryptTarget('family', inFile, outFile, 'FAMILY_PASSPHRASE', AAD_FAMILY, '가족 접속');
  } else if (mode === 'vault' && inFile && outFile) {
    await encryptTarget('vault', inFile, outFile, 'VAULT_PASSPHRASE', AAD_VAULT, '총무 예산');
  } else {
    console.error('Usage: node scripts/encrypt-data.mjs <family|vault> <plain.json> <out.enc.json>');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('encrypt-data failed:', err.message);
  process.exit(1);
});
