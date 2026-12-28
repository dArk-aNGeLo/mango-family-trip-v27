/**
 * Offline ISO/IEC 18004 QR Code Byte-Mode (0100) ECC-L encoder (Versions 1-6, up to 134 UTF-8 bytes)
 * rendered as a CSP-safe inline SVG (<path> only, zero inline style="", zero external API).
 */

import { svgEl } from './dom.js';

const VERSION_TABLE = Object.freeze([
  null,
  { size: 21, totalData: 19, blocks: 1, ecPerBlock: 7, dataPerBlock: 19, align: [], remBits: 0, maxBytes: 17 },
  { size: 25, totalData: 34, blocks: 1, ecPerBlock: 10, dataPerBlock: 34, align: [6, 18], remBits: 7, maxBytes: 32 },
  { size: 29, totalData: 55, blocks: 1, ecPerBlock: 15, dataPerBlock: 55, align: [6, 22], remBits: 7, maxBytes: 53 },
  { size: 33, totalData: 80, blocks: 1, ecPerBlock: 20, dataPerBlock: 80, align: [6, 26], remBits: 7, maxBytes: 78 },
  { size: 37, totalData: 108, blocks: 1, ecPerBlock: 26, dataPerBlock: 108, align: [6, 30], remBits: 7, maxBytes: 106 },
  { size: 41, totalData: 136, blocks: 2, ecPerBlock: 18, dataPerBlock: 68, align: [6, 34], remBits: 7, maxBytes: 134 }
]);

// GF(256) with primitive polynomial 0x11D
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11D;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEc(data, ecLen) {
  const gen = rsGeneratorPoly(ecLen);
  const rem = new Uint8Array(ecLen);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecLen - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecLen; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

function appendBits(bitArr, value, len) {
  for (let i = len - 1; i >= 0; i--) {
    bitArr.push((value >>> i) & 1);
  }
}

function buildCodewords(bytes, spec) {
  const bits = [];
  // Byte mode indicator (0100) + 8-bit character count (V1-V6)
  appendBits(bits, 0b0100, 4);
  appendBits(bits, bytes.length, 8);
  for (let i = 0; i < bytes.length; i++) {
    appendBits(bits, bytes[i], 8);
  }

  const totalDataBits = spec.totalData * 8;
  const termLen = Math.min(4, totalDataBits - bits.length);
  appendBits(bits, 0, termLen);
  while (bits.length % 8 !== 0) bits.push(0);

  const data = new Uint8Array(spec.totalData);
  let idx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    data[idx++] = b;
  }
  const padBytes = [0xEC, 0x11];
  let padIdx = 0;
  while (idx < spec.totalData) {
    data[idx++] = padBytes[padIdx];
    padIdx ^= 1;
  }

  const dataBlocks = [];
  const ecBlocks = [];
  for (let b = 0; b < spec.blocks; b++) {
    const start = b * spec.dataPerBlock;
    const block = data.slice(start, start + spec.dataPerBlock);
    dataBlocks.push(block);
    ecBlocks.push(rsComputeEc(block, spec.ecPerBlock));
  }

  const out = [];
  for (let i = 0; i < spec.dataPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) {
      out.push(dataBlocks[b][i]);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) {
      out.push(ecBlocks[b][i]);
    }
  }
  return out;
}

function makeFormatBits(mask) {
  // ECC Level L = 0b01
  const data = (0b01 << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) {
    rem = (rem << 1) ^ (((rem >>> 9) & 1) * 0x537);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function applyMaskFn(mask, r, c) {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return false;
  }
}

function drawFormatBits(modules, size, mask) {
  const bits = makeFormatBits(mask);
  const bit = (pos) => ((bits >>> pos) & 1) === 1;

  // First copy around top-left finder (bit 14 MSB at (8,0) -> bit 0 LSB at (0,8))
  const c1 = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]
  ];
  for (let i = 0; i < 15; i++) {
    const [r, c] = c1[i];
    modules[r][c] = bit(14 - i);
  }

  // Second copy (bit 14 MSB at (size-1,8) -> bit 0 LSB at (8,size-1))
  const c2 = [
    [size - 1, 8], [size - 2, 8], [size - 3, 8], [size - 4, 8], [size - 5, 8], [size - 6, 8], [size - 7, 8],
    [8, size - 8], [8, size - 7], [8, size - 6], [8, size - 5], [8, size - 4], [8, size - 3], [8, size - 2], [8, size - 1]
  ];
  for (let i = 0; i < 15; i++) {
    const [r, c] = c2[i];
    modules[r][c] = bit(14 - i);
  }
}

function scorePenalty(modules, size) {
  let penalty = 0;

  // Rule 1: 5+ consecutive same-color modules in row/col
  const checkLine = (getCell) => {
    let runVal = getCell(0);
    let runLen = 1;
    for (let i = 1; i < size; i++) {
      const v = getCell(i);
      if (v === runVal) {
        runLen += 1;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runVal = v;
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  };

  for (let r = 0; r < size; r++) checkLine((c) => modules[r][c]);
  for (let c = 0; c < size; c++) checkLine((r) => modules[r][c]);

  // Rule 2: 2x2 solid blocks
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = modules[r][c];
      if (v === modules[r][c + 1] && v === modules[r + 1][c] && v === modules[r + 1][c + 1]) {
        penalty += 3;
      }
    }
  }

  // Rule 3: 1:1:3:1:1 finder-like pattern with 4 light modules on either side
  const pA = [true, false, true, true, true, false, true, false, false, false, false];
  const pB = [false, false, false, false, true, false, true, true, true, false, true];
  const matchPat = (getCell, start, pat) => {
    for (let k = 0; k < 11; k++) {
      if (getCell(start + k) !== pat[k]) return false;
    }
    return true;
  };
  for (let r = 0; r < size; r++) {
    for (let c = 0; c <= size - 11; c++) {
      if (matchPat((k) => modules[r][k], c, pA) || matchPat((k) => modules[r][k], c, pB)) penalty += 40;
    }
  }
  for (let c = 0; c < size; c++) {
    for (let r = 0; r <= size - 11; r++) {
      if (matchPat((k) => modules[k][c], r, pA) || matchPat((k) => modules[k][c], r, pB)) penalty += 40;
    }
  }

  // Rule 4: Dark balance
  let dark = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) if (modules[r][c]) dark += 1;
  }
  const pct = (dark * 100) / (size * size);
  const k = Math.floor(Math.abs(pct - 50) / 5);
  penalty += k * 10;

  return penalty;
}

export function encodeQrMatrix(text) {
  const bytes = new TextEncoder().encode(String(text ?? ''));
  let version = 0;
  for (let v = 1; v < VERSION_TABLE.length; v++) {
    if (bytes.length <= VERSION_TABLE[v].maxBytes) {
      version = v;
      break;
    }
  }
  if (!version) {
    throw new Error(`QR payload too long (${bytes.length} bytes, max 134 bytes)`);
  }

  const spec = VERSION_TABLE[version];
  const size = spec.size;
  const modules = Array.from({ length: size }, () => Array(size).fill(false));
  const isFunc = Array.from({ length: size }, () => Array(size).fill(false));

  const setFunc = (r, c, val) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    modules[r][c] = Boolean(val);
    isFunc[r][c] = true;
  };

  // Finder patterns + 1-module white separators
  const drawFinder = (topR, leftC) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = topR + dr;
        const c = leftC + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark = inOuter && (
          dr === 0 || dr === 6 || dc === 0 || dc === 6 ||
          (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4)
        );
        setFunc(r, c, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment patterns (skipping overlaps with finder zones)
  for (const ar of spec.align) {
    for (const ac of spec.align) {
      if ((ar === 6 && ac === 6) || (ar === 6 && ac === size - 7) || (ar === size - 7 && ac === 6)) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(ar + dr, ac + dc, dist === 0 || dist === 2);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Dark module
  setFunc(4 * version + 9, 8, true);

  // Reserve format info strips
  for (let i = 0; i <= 8; i++) {
    if (!isFunc[8][i]) setFunc(8, i, false);
    if (!isFunc[i][8]) setFunc(i, 8, false);
  }
  for (let i = 0; i < 8; i++) {
    setFunc(8, size - 1 - i, false);
    if (i < 7) setFunc(size - 1 - i, 8, false);
  }

  // Build data + ECC stream
  const codewords = buildCodewords(bytes, spec);
  const dataBits = [];
  for (const cw of codewords) appendBits(dataBits, cw, 8);
  appendBits(dataBits, 0, spec.remBits);

  // Place data bits in zig-zag columns right-to-left (skipping col 6)
  let bitIdx = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      const r = upward ? (size - 1 - step) : step;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (!isFunc[r][c]) {
          modules[r][c] = bitIdx < dataBits.length ? dataBits[bitIdx++] === 1 : false;
        }
      }
    }
    upward = !upward;
  }

  // Select mask with lowest penalty score
  let bestMask = 0;
  let bestPenalty = Infinity;
  let bestModules = null;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = modules.map(row => row.slice());
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!isFunc[r][c] && applyMaskFn(mask, r, c)) {
          candidate[r][c] = !candidate[r][c];
        }
      }
    }
    drawFormatBits(candidate, size, mask);
    const p = scorePenalty(candidate, size);
    if (p < bestPenalty) {
      bestPenalty = p;
      bestMask = mask;
      bestModules = candidate;
    }
  }

  return { version, size, mask: bestMask, modules: bestModules };
}

export function createQrSvg(text, { className = 'w-40 h-40', label = 'QR 코드', quiet = 4 } = {}) {
  const { size, modules } = encodeQrMatrix(text);
  const full = size + quiet * 2;
  const parts = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r][c]) {
        parts.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
      }
    }
  }
  return svgEl('svg', {
    viewBox: `0 0 ${full} ${full}`,
    role: 'img',
    'aria-label': label,
    className: `${className} rounded-xl bg-white`,
    'shape-rendering': 'crispEdges'
  }, [
    svgEl('rect', { x: '0', y: '0', width: String(full), height: String(full), fill: '#ffffff' }),
    svgEl('path', { d: parts.join(''), fill: '#0f172a' })
  ]);
}
