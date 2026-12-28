/**
 * 5-Layer Standard S/W Verification Runner (scripts/verify.mjs)
 * Layer 1: Syntax, ESM graph (no cycles, unidirectional layers), zero inline HTML/JS/style, CSS drift, JSON schemas
 * Layer 2: Security / PII / plaintext budget / CDN / http:// / sessionStorage = 0 scan, robots/noindex/CSP, vault metadata
 * Layer 3: Assets (12 original + 3 opaque PWA icons), official map SHA-256 lock, SW PRECACHE 1:1 parity
 * Layer 4: Node unit tests (crypto, accounting, ics, trip-date, place-parser, storage/history)
 * Layer 5: Playwright mobile E2E (412x915 & 390x844, offline SW, 7 screenshots)
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const OFFICIAL_MAP_SHA256 = {
  'season4/assets/hon_thom_map.jpg': '8878682a55b27978bf96fed701f54eb5e2c49a5f3c4c42f9569aebde755dd5f3',
  'season4/assets/sunset_main_map.jpg': 'c80a094460f386f4dd7243a426efee91eb5a8efc48acd55e3960084ef70e2ce7',
  'season4/assets/sunset_wide_map.jpg': '3bcae2c66b61bbcb19fd699c4cd805ae4622ec1d12b93891db231de3d3c94977',
  'season4/assets/hillside_lunasol_map.jpg': '9cc30730d66c06b8ad03872fcbdd2afbddb96adc1789090c7b18ac5f6cadbd28'
};

function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === '.git') continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function rel(p) {
  return path.relative(ROOT, p).replaceAll(path.sep, '/');
}

function fail(layer, msg) {
  console.error(`❌ [${layer}] ${msg}`);
  process.exit(1);
}

function sha256(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function layer1() {
  console.log('▶ Layer 1: Syntax, ESM architecture, zero inline/innerHTML, CSS drift, schemas');
  const allFiles = walk(ROOT);
  const jsFiles = allFiles.filter(f => /\.(js|mjs)$/.test(f) && !rel(f).startsWith('season4/vendor/'));
  for (const jf of jsFiles) {
    execFileSync('node', ['--check', jf]);
  }

  // Legacy forbidden files
  for (const bad of ['scripts/sync_sheet.py', 'scripts/apps_script_sync.gs', '.github/workflows/sync-sheet.yml']) {
    if (fs.existsSync(path.join(ROOT, bad))) fail('L1', `Legacy file still exists: ${bad}`);
  }

  // Zero inline JS/CSS/onclick/innerHTML in app files
  const appFiles = allFiles.filter(f => {
    const r = rel(f);
    return (r === 'index.html' || r === 'season4/index.html' || r.startsWith('season4/js/'));
  });
  for (const f of appFiles) {
    const txt = fs.readFileSync(f, 'utf8');
    const r = rel(f);
    if (r.endsWith('.html')) {
      if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(txt)) fail('L1', `Inline <script> in ${r}`);
      if (/<style\b/i.test(txt)) fail('L1', `Inline <style> in ${r}`);
      if (/\son[a-z]+\s*=/i.test(txt)) fail('L1', `Inline event handler in ${r}`);
      if (/\sstyle\s*=/i.test(txt)) fail('L1', `Inline style="" attr in ${r}`);
    } else {
      if (/\.innerHTML\s*=|\.outerHTML\s*=|insertAdjacentHTML|document\.write|\beval\(|new\s+Function/.test(txt)) {
        fail('L1', `Forbidden DOM sink in ${r}`);
      }
      if (/artifacts\/|\/tmp\//.test(txt)) fail('L1', `Temp path leak in ${r}`);
    }
  }

  // Validate JSON schemas
  JSON.parse(fs.readFileSync(path.join(ROOT, 'season4/manifest.json'), 'utf8'));
  const dj = JSON.parse(fs.readFileSync(path.join(ROOT, 'season4/data.json'), 'utf8'));
  for (const k of Object.keys(dj)) {
    if (!['version', 'updatedAt', 'notices', 'addedPlaces', 'plan'].includes(k)) {
      fail('L1', `Unexpected key in season4/data.json: ${k}`);
    }
  }

  // ESM import check & unidirectional layer rules & cycle detection
  const layerOrder = { core: 0, data: 1, adapters: 2, state: 3, features: 4 };
  const graph = new Map();
  const s4Js = allFiles.filter(f => rel(f).startsWith('season4/js/') && f.endsWith('.js'));
  for (const f of s4Js) {
    const r = rel(f);
    const txt = fs.readFileSync(f, 'utf8');
    const deps = [];
    const re = /import\s+(?:[^'"]*from\s+)?['"](\.[^'"]+)['"]/g;
    let m;
    while ((m = re.exec(txt)) !== null) {
      const target = path.resolve(path.dirname(f), m[1]);
      if (!fs.existsSync(target)) fail('L1', `Broken import ${m[1]} in ${r}`);
      const tr = rel(target);
      deps.push(tr);

      const srcLayer = r.split('/')[2];
      const dstLayer = tr.split('/')[2];
      if (srcLayer in layerOrder && dstLayer in layerOrder) {
        if (layerOrder[dstLayer] > layerOrder[srcLayer]) {
          fail('L1', `Layer violation: ${r} imports higher layer ${tr}`);
        }
        if (srcLayer === 'features' && dstLayer === 'features') {
          // Allow small shared UI helper modals only; verify no cycle
        }
      }
    }
    graph.set(r, deps);
  }

  // Cycle check (DFS)
  const visited = new Set();
  const inStack = new Set();
  function dfs(u) {
    visited.add(u);
    inStack.add(u);
    for (const v of graph.get(u) || []) {
      if (inStack.has(v)) fail('L1', `Circular ESM import detected: ${u} -> ${v}`);
      if (!visited.has(v)) dfs(v);
    }
    inStack.delete(u);
  }
  for (const node of graph.keys()) {
    if (!visited.has(node)) dfs(node);
  }

  // CSS build drift check
  const cssPath = path.join(ROOT, 'season4/styles/app.css');
  const before = sha256(cssPath);
  execFileSync('npm', ['run', 'build:css'], { cwd: ROOT, stdio: 'ignore' });
  const after = sha256(cssPath);
  if (before !== after) fail('L1', 'Tailwind CSS build drift detected (commit updated season4/styles/app.css)');
  console.log('  ✅ Layer 1 PASS');
}

function layer2() {
  console.log('▶ Layer 2: Security, PII, plaintext budget, CDN, http://, sessionStorage = 0 scan');
  const scanFiles = walk(ROOT).filter(f => {
    const r = rel(f);
    if (r.startsWith('scripts/tests/') || r.startsWith('scripts/verify') || r.startsWith('season4/vendor/')) return false;
    if (r.endsWith('.enc.json') || r.endsWith('.jpg') || r.endsWith('.png') || r === 'package-lock.json') return false;
    return /\.(html|js|mjs|css|json|txt)$/.test(r);
  });

  const checks = [
    ['Personal phone', /\b01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}\b/],
    ['Third-party host phone', /\+84[\s-]?939[\s-]?386[\s-]?998/],
    ['Personal real names', /오정준|정준·아내|Tran\s+Mai/],
    ['Birth years', /\b(1950|1954|1980|1981|1983)년생|\b(50|54|80|81|83)년생/],
    ['Google Sheet ID/URL', /docs\.google\.com\/spreadsheets\/d\/|12T4YmnlnpttPnC_OCmSaDmOm3tJtI2DQqOuNqePY4PY/],
    ['Plaintext budget figures', /10,000,000|8,334,022|5,450,200|3,468,200|1,982,000|2,798,422|1,693,022|860,400|245,000|16,963,496|19,230,424|981,309|998,279|667,699|1,665,978|409,800|346\.8만|198\.2만|545만|280만|168만/],
    ['Plaintext PNR outside vault', /\b(HDBNPH|HA2636185310|2F89D5204E|1774463478|1066905|068202039F|ET2FRS|EXP-\d{8}-\d{8})\b/],
    ['Tokens / secrets', /\b(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AIza[0-9A-Za-z\-_]{20,})\b/],
    ['External CDN', /cdn\.tailwindcss\.com|unpkg\.com|jsdelivr\.net|cdnjs\.cloudflare\.com/],
    ['Insecure http://', /href=["']http:\/\/|src=["']http:\/\/|http:\/\/qr\.kakao\.com/],
    ['sessionStorage usage', /\bsessionStorage\b/]
  ];

  for (const f of scanFiles) {
    const r = rel(f);
    if (r === 'season4/js/adapters/github-publish.js') continue; // contains preflight regex listing PNR patterns
    const txt = fs.readFileSync(f, 'utf8');
    for (const [label, re] of checks) {
      if (re.test(txt)) fail('L2', `${label} detected in ${r}`);
    }
  }

  // Verify robots.txt, noindex, CSP, rel="noopener noreferrer"
  if (!fs.existsSync(path.join(ROOT, 'robots.txt'))) fail('L2', 'robots.txt missing');
  for (const hp of ['index.html', 'season4/index.html']) {
    const html = fs.readFileSync(path.join(ROOT, hp), 'utf8');
    if (!html.includes('noindex')) fail('L2', `noindex missing in ${hp}`);
    if (!html.includes('Content-Security-Policy')) fail('L2', `CSP meta missing in ${hp}`);
    if (html.includes('upgrade-insecure-requests')) fail('L2', `upgrade-insecure-requests breaks local HTTP E2E in ${hp}`);
  }

  // Verify encrypted envelopes metadata
  for (const ep of ['season4/data/family.enc.json', 'season4/data/vault.enc.json']) {
    const env = JSON.parse(fs.readFileSync(path.join(ROOT, ep), 'utf8'));
    if (env.v !== 1 || env.alg !== 'AES-256-GCM' || env.kdf !== 'PBKDF2-SHA256') fail('L2', `Bad envelope header in ${ep}`);
    if (env.iterations < 600000) fail('L2', `Weak KDF iterations in ${ep}`);
    if (Buffer.from(env.salt, 'base64').length !== 16) fail('L2', `Invalid salt length in ${ep}`);
    if (Buffer.from(env.iv, 'base64').length !== 12) fail('L2', `Invalid IV length in ${ep}`);
  }
  console.log('  ✅ Layer 2 PASS');
}

function layer3() {
  console.log('▶ Layer 3: Official maps SHA-256, PWA icons 3x, SW PRECACHE 1:1 parity');
  for (const [fp, expected] of Object.entries(OFFICIAL_MAP_SHA256)) {
    const actual = sha256(path.join(ROOT, fp));
    if (actual !== expected) fail('L3', `SHA-256 mismatch on ${fp}`);
  }

  // Verify PWA icons via Python PIL
  execFileSync('python3', ['-c', `
from PIL import Image
expected = {
  'season4/assets/icon-192.png': (192, 192),
  'season4/assets/icon-512.png': (512, 512),
  'season4/assets/apple-touch-icon.png': (180, 180),
}
for p, sz in expected.items():
  im = Image.open(p)
  assert im.size == sz, f'{p}: {im.size} != {sz}'
  assert im.mode == 'RGB', f'{p}: mode {im.mode} must be opaque RGB'
`], { cwd: ROOT });

  // Verify sw.js PRECACHE_ASSETS matches season4/ disk 1:1
  const swTxt = fs.readFileSync(path.join(ROOT, 'season4/sw.js'), 'utf8');
  const m = swTxt.match(/const PRECACHE_ASSETS\s*=\s*(\[[\s\S]*?\]);/);
  if (!m) fail('L3', 'PRECACHE_ASSETS array missing in sw.js');
  const precache = JSON.parse(m[1]).filter(x => x !== './');
  const disk = walk(path.join(ROOT, 'season4'))
    .map(f => './' + path.relative(path.join(ROOT, 'season4'), f).replaceAll(path.sep, '/'))
    .filter(r => !['./styles/input.css', './sw.js', './data.json', './data/family.enc.json', './data/vault.enc.json'].includes(r))
    .sort();
  const sortedPre = [...precache].sort();
  if (JSON.stringify(sortedPre) !== JSON.stringify(disk)) {
    fail('L3', `SW PRECACHE mismatch!\n  SW only: ${sortedPre.filter(x => !disk.includes(x)).join(', ')}\n  Disk only: ${disk.filter(x => !sortedPre.includes(x)).join(', ')}`);
  }
  console.log('  ✅ Layer 3 PASS');
}

function layer4() {
  console.log('▶ Layer 4: Node unit test suite (node --test)');
  execFileSync('node', ['--test', ...fs.readdirSync(path.join(ROOT, 'scripts/tests')).filter(f => f.endsWith('.test.mjs')).map(f => `scripts/tests/${f}`)], {
    cwd: ROOT,
    stdio: 'inherit'
  });
  console.log('  ✅ Layer 4 PASS');
}

function layer5() {
  console.log('▶ Layer 5: Playwright mobile E2E (412x915 & 390x844, offline SW, 7 screenshots)');
  execFileSync('node', ['scripts/tests/e2e.mobile.spec.mjs'], {
    cwd: ROOT,
    stdio: 'inherit'
  });
  console.log('  ✅ Layer 5 PASS');
}

layer1();
layer2();
layer3();
layer4();
layer5();
console.log('\n🎉 ALL 5 VERIFICATION LAYERS PASSED!');
