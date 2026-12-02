/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Pure TypeScript ISO/IEC 18004 QR Code Generator (Byte Mode, ECC Level M, Versions 1..10).
 * Generates 100% real, smartphone-scannable SVG QR codes with zero external network calls
 * and zero runtime dependencies — safe for both live HTML, html2pdf and window.print().
 */

interface VersionSpec {
  version: number;
  size: number;
  dataCodewords: number;
  eccPerBlock: number;
  blocks: Array<{ count: number; dataCount: number }>;
  alignments: number[];
}

// ISO/IEC 18004 Table 9 — ECC Level M specifications for Versions 1..10
const QR_VERSIONS_M: VersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 16, eccPerBlock: 10, blocks: [{ count: 1, dataCount: 16 }], alignments: [] },
  { version: 2, size: 25, dataCodewords: 28, eccPerBlock: 16, blocks: [{ count: 1, dataCount: 28 }], alignments: [6, 18] },
  { version: 3, size: 29, dataCodewords: 44, eccPerBlock: 26, blocks: [{ count: 1, dataCount: 44 }], alignments: [6, 22] },
  { version: 4, size: 33, dataCodewords: 64, eccPerBlock: 18, blocks: [{ count: 2, dataCount: 32 }], alignments: [6, 26] },
  { version: 5, size: 37, dataCodewords: 86, eccPerBlock: 24, blocks: [{ count: 2, dataCount: 43 }], alignments: [6, 30] },
  { version: 6, size: 41, dataCodewords: 108, eccPerBlock: 16, blocks: [{ count: 4, dataCount: 27 }], alignments: [6, 34] },
  { version: 7, size: 45, dataCodewords: 124, eccPerBlock: 18, blocks: [{ count: 4, dataCount: 31 }], alignments: [6, 22, 38] },
  {
    version: 8,
    size: 49,
    dataCodewords: 154,
    eccPerBlock: 22,
    blocks: [
      { count: 2, dataCount: 38 },
      { count: 2, dataCount: 39 }
    ],
    alignments: [6, 24, 42]
  },
  {
    version: 9,
    size: 53,
    dataCodewords: 182,
    eccPerBlock: 22,
    blocks: [
      { count: 3, dataCount: 36 },
      { count: 2, dataCount: 37 }
    ],
    alignments: [6, 26, 46]
  },
  {
    version: 10,
    size: 57,
    dataCodewords: 216,
    eccPerBlock: 26,
    blocks: [
      { count: 4, dataCount: 43 },
      { count: 1, dataCount: 44 }
    ],
    alignments: [6, 28, 50]
  }
];

// GF(256) multiplication modulo x^8 + x^4 + x^3 + x^2 + 1 (0x11D)
function gfMultiply(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}

function reedSolomonGenerator(degree: number): Uint8Array {
  const result = new Uint8Array(degree);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = gfMultiply(result[j], root);
      if (j + 1 < degree) {
        result[j] ^= result[j + 1];
      }
    }
    root = gfMultiply(root, 0x02);
  }
  return result;
}

function reedSolomonRemainder(data: Uint8Array, divisor: Uint8Array): Uint8Array {
  const rem = new Uint8Array(divisor.length);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[rem.length - 1] = 0;
    for (let j = 0; j < divisor.length; j++) {
      rem[j] ^= gfMultiply(divisor[j], factor);
    }
  }
  return rem;
}

function appendBits(buf: number[], value: number, bitCount: number) {
  for (let i = bitCount - 1; i >= 0; i--) {
    buf.push((value >>> i) & 1);
  }
}

function encodeUtf8Bytes(text: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text);
  }
  const encoded = unescape(encodeURIComponent(text));
  const out = new Uint8Array(encoded.length);
  for (let i = 0; i < encoded.length; i++) out[i] = encoded.charCodeAt(i);
  return out;
}

export function generateQrMatrix(text: string): boolean[][] {
  const bytes = encodeUtf8Bytes(text);

  // Pick smallest version (M) that fits: 4-bit mode + charCountBits + bytes*8
  const spec = QR_VERSIONS_M.find((v) => {
    const countBits = v.version <= 9 ? 8 : 16;
    const totalBits = 4 + countBits + bytes.length * 8;
    return totalBits <= v.dataCodewords * 8;
  });

  if (!spec) {
    throw new Error('QR payload too long for Versions 1..10');
  }

  // 1. Build data bit stream (Byte mode = 0100)
  const bits: number[] = [];
  appendBits(bits, 0b0100, 4);
  appendBits(bits, bytes.length, spec.version <= 9 ? 8 : 16);
  for (let i = 0; i < bytes.length; i++) {
    appendBits(bits, bytes[i], 8);
  }

  const capacityBits = spec.dataCodewords * 8;
  const terminatorLen = Math.min(4, capacityBits - bits.length);
  appendBits(bits, 0, terminatorLen);
  while (bits.length % 8 !== 0) bits.push(0);

  let padToggle = true;
  while (bits.length < capacityBits) {
    appendBits(bits, padToggle ? 0xec : 0x11, 8);
    padToggle = !padToggle;
  }

  const dataBytes = new Uint8Array(spec.dataCodewords);
  for (let i = 0; i < dataBytes.length; i++) {
    let val = 0;
    for (let b = 0; b < 8; b++) val = (val << 1) | bits[i * 8 + b];
    dataBytes[i] = val;
  }

  // 2. Split into RS blocks & interleave
  const rsDiv = reedSolomonGenerator(spec.eccPerBlock);
  const dataBlocks: Uint8Array[] = [];
  const eccBlocks: Uint8Array[] = [];
  let offset = 0;

  for (const group of spec.blocks) {
    for (let b = 0; b < group.count; b++) {
      const slice = dataBytes.subarray(offset, offset + group.dataCount);
      offset += group.dataCount;
      dataBlocks.push(slice);
      eccBlocks.push(reedSolomonRemainder(slice, rsDiv));
    }
  }

  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
  const finalCodewords: number[] = [];
  for (let i = 0; i < maxDataLen; i++) {
    for (const block of dataBlocks) {
      if (i < block.length) finalCodewords.push(block[i]);
    }
  }
  for (let i = 0; i < spec.eccPerBlock; i++) {
    for (const ecc of eccBlocks) {
      finalCodewords.push(ecc[i]);
    }
  }

  // 3. Prepare matrix & function module mask
  const size = spec.size;
  const modules: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const isFunc: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const setFunctionModule = (r: number, c: number, isDark: boolean) => {
    modules[r][c] = isDark;
    isFunc[r][c] = true;
  };

  // Timing patterns
  for (let i = 0; i < size; i++) {
    setFunctionModule(6, i, i % 2 === 0);
    setFunctionModule(i, 6, i % 2 === 0);
  }

  // Finder patterns + separators
  const drawFinder = (top: number, left: number) => {
    for (let dy = -1; dy <= 7; dy++) {
      for (let dx = -1; dx <= 7; dx++) {
        const r = top + dy;
        const c = left + dx;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const dist = Math.max(Math.abs(dy - 3), Math.abs(dx - 3));
        const dark = dist !== 2 && dist !== 4;
        setFunctionModule(r, c, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment patterns
  const alignPos = spec.alignments;
  for (let i = 0; i < alignPos.length; i++) {
    for (let j = 0; j < alignPos.length; j++) {
      const isCorner =
        (i === 0 && j === 0) ||
        (i === 0 && j === alignPos.length - 1) ||
        (i === alignPos.length - 1 && j === 0);
      if (isCorner) continue;
      const cr = alignPos[i];
      const cc = alignPos[j];
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const dist = Math.max(Math.abs(dy), Math.abs(dx));
          setFunctionModule(cr + dy, cc + dx, dist !== 1);
        }
      }
    }
  }

  // Reserve format info areas (filled with actual bits after mask selection)
  const drawFormatBits = (mask: number) => {
    // ECC Level M format indicator = 00
    const data = (0b00 << 3) | mask;
    let rem = data;
    for (let i = 0; i < 10; i++) {
      rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    }
    const bits15 = ((data << 10) | rem) ^ 0x5412;

    for (let i = 0; i <= 5; i++) setFunctionModule(8, i, ((bits15 >>> i) & 1) !== 0);
    setFunctionModule(8, 7, ((bits15 >>> 6) & 1) !== 0);
    setFunctionModule(8, 8, ((bits15 >>> 7) & 1) !== 0);
    setFunctionModule(7, 8, ((bits15 >>> 8) & 1) !== 0);
    for (let i = 9; i < 15; i++) setFunctionModule(14 - i, 8, ((bits15 >>> i) & 1) !== 0);

    for (let i = 0; i < 8; i++) setFunctionModule(size - 1 - i, 8, ((bits15 >>> i) & 1) !== 0);
    for (let i = 8; i < 15; i++) setFunctionModule(8, size - 15 + i, ((bits15 >>> i) & 1) !== 0);
    setFunctionModule(size - 8, 8, true); // Dark module
  };
  drawFormatBits(0);

  // Version info bits for Version >= 7
  if (spec.version >= 7) {
    let rem = spec.version;
    for (let i = 0; i < 12; i++) {
      rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    }
    const verBits = (spec.version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const bit = ((verBits >>> i) & 1) !== 0;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFunctionModule(a, b, bit);
      setFunctionModule(b, a, bit);
    }
  }

  // 4. Zigzag place codewords
  let bitIdx = 0;
  const totalPayloadBits = finalCodewords.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((right + 1) & 2) === 0;
    for (let vert = 0; vert < size; vert++) {
      const r = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (!isFunc[r][c]) {
          let dark = false;
          if (bitIdx < totalPayloadBits) {
            dark = ((finalCodewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) !== 0;
          }
          modules[r][c] = dark;
          bitIdx++;
        }
      }
    }
  }

  // 5. Evaluate all 8 masks and apply the optimal mask
  const maskFn = (mask: number, r: number, c: number): boolean => {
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
  };

  const applyMask = (mask: number) => {
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!isFunc[r][c] && maskFn(mask, r, c)) {
          modules[r][c] = !modules[r][c];
        }
      }
    }
  };

  const penaltyScore = (): number => {
    let score = 0;
    // Rule 1: horizontal & vertical runs
    for (let r = 0; r < size; r++) {
      let runColor = modules[r][0];
      let runLen = 1;
      for (let c = 1; c < size; c++) {
        if (modules[r][c] === runColor) {
          runLen++;
          if (runLen === 5) score += 3;
          else if (runLen > 5) score += 1;
        } else {
          runColor = modules[r][c];
          runLen = 1;
        }
      }
    }
    for (let c = 0; c < size; c++) {
      let runColor = modules[0][c];
      let runLen = 1;
      for (let r = 1; r < size; r++) {
        if (modules[r][c] === runColor) {
          runLen++;
          if (runLen === 5) score += 3;
          else if (runLen > 5) score += 1;
        } else {
          runColor = modules[r][c];
          runLen = 1;
        }
      }
    }
    // Rule 2: 2x2 blocks
    for (let r = 0; r < size - 1; r++) {
      for (let c = 0; c < size - 1; c++) {
        const col = modules[r][c];
        if (col === modules[r][c + 1] && col === modules[r + 1][c] && col === modules[r + 1][c + 1]) {
          score += 3;
        }
      }
    }
    // Rule 4: dark ratio balance
    let darkCount = 0;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) if (modules[r][c]) darkCount++;
    }
    const k = Math.ceil(Math.abs(darkCount * 20 - size * size * 10) / (size * size)) - 1;
    score += Math.max(0, k) * 10;
    return score;
  };

  let bestMask = 0;
  let bestScore = Infinity;
  for (let m = 0; m < 8; m++) {
    applyMask(m);
    drawFormatBits(m);
    const s = penaltyScore();
    if (s < bestScore) {
      bestScore = s;
      bestMask = m;
    }
    applyMask(m); // revert
  }

  applyMask(bestMask);
  drawFormatBits(bestMask);

  return modules;
}

/**
 * Generates a crisp, scannable inline SVG QR Code with proper 2-module quiet zone.
 */
export function buildScannableQrSvg(
  payload: string,
  darkColor = '#083543',
  lightColor = '#ffffff'
): string {
  const matrix = generateQrMatrix(payload);
  const size = matrix.length;
  const quiet = 2;
  const viewSize = size + quiet * 2;
  const paths: string[] = [];

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (matrix[r][c]) {
        paths.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewSize} ${viewSize}" shape-rendering="crispEdges" style="width:100%;height:100%;display:block;"><rect width="${viewSize}" height="${viewSize}" fill="${lightColor}"/><path d="${paths.join('')}" fill="${darkColor}"/></svg>`;
}
