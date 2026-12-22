/**
 * CLI tool to encrypt/decrypt Git history bundles with PBKDF2-SHA256 (600,000) + AES-256-GCM.
 * Passphrase is read from HISTORY_PASSPHRASE env var or non-echo TTY prompt (never CLI argv).
 */

import fs from 'node:fs';
import readline from 'node:readline';
import { encryptBytes, decryptBytes, validatePassphrase, AAD_HISTORY } from '../season4/js/core/crypto.js';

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

async function getPassphrase(label) {
  if (process.env.HISTORY_PASSPHRASE) return process.env.HISTORY_PASSPHRASE;
  return readPassphraseInteractive(label);
}

async function main() {
  const [mode, inPath, outPath] = process.argv.slice(2);
  if (!mode || !inPath || !outPath || !['--encrypt', '--decrypt'].includes(mode)) {
    console.error('Usage: node scripts/history-crypto.mjs <--encrypt|--decrypt> <inFile> <outFile>');
    process.exit(1);
  }

  if (mode === '--encrypt') {
    const pw = await getPassphrase('히스토리 백업 암호(영문+숫자 8자+): ');
    const check = validatePassphrase(pw);
    if (!check.ok) {
      console.error('ERROR:', check.error);
      process.exit(1);
    }
    const raw = fs.readFileSync(inPath);
    const envelope = await encryptBytes(new Uint8Array(raw), pw, AAD_HISTORY);
    fs.writeFileSync(outPath, JSON.stringify(envelope), 'utf8');
    console.log(`Encrypted ${inPath} (${raw.length}B) -> ${outPath} (${fs.statSync(outPath).size}B)`);
  } else {
    const pw = await getPassphrase('히스토리 백업 복호화 암호: ');
    const envelope = JSON.parse(fs.readFileSync(inPath, 'utf8'));
    const plain = await decryptBytes(envelope, pw, AAD_HISTORY);
    fs.writeFileSync(outPath, Buffer.from(plain));
    console.log(`Decrypted ${inPath} -> ${outPath} (${plain.length}B)`);
  }
}

main().catch((err) => {
  console.error('history-crypto failed:', err.message);
  process.exit(1);
});
