import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { deflateSync } from 'node:zlib';

const SIZES = [16, 32, 48, 128];
const OUT_DIR = resolve('assets/icons');

// CRC32 lookup table for valid PNG chunks.
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([typeBuf, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function sdRoundedBox(px, py, cx, cy, hx, hy, r) {
  const dx = Math.abs(px - cx) - hx + r;
  const dy = Math.abs(py - cy) - hy + r;
  const ox = Math.max(dx, 0);
  const oy = Math.max(dy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(dx, dy), 0) - r;
}

function blendOver(dst, sr, sg, sb, sa) {
  const a = sa / 255;
  const da = dst[3] / 255;
  const outA = a + da * (1 - a);
  if (outA <= 0) return [0, 0, 0, 0];
  const r = (sr * a + dst[0] * da * (1 - a)) / outA;
  const g = (sg * a + dst[1] * da * (1 - a)) / outA;
  const b = (sb * a + dst[2] * da * (1 - a)) / outA;
  return [r, g, b, outA * 255];
}

// Sample TeleGloss mark at normalized coordinates u, v in [0, 1].
function samplePixel(u, v) {
  let px = [0, 0, 0, 0];

  // Rounded squircle base in calm deep teal (#0f766e -> #0d5c56).
  const baseDist = sdRoundedBox(u, v, 0.5, 0.5, 0.45, 0.45, 0.21);
  if (baseDist <= 0) {
    const t = Math.min(1, Math.max(0, v));
    const r = Math.round(15 + (11 - 15) * t);
    const g = Math.round(126 + (93 - 126) * t);
    const b = Math.round(117 + (88 - 117) * t);
    px = [r, g, b, 255];

    // Subtle inner highlight border for crisp silhouette on dark & light toolbars.
    if (baseDist > -0.032) {
      px = blendOver(px, 255, 255, 255, 36);
    }

    // Crisp chat bubble silhouette (white) slightly upper-left.
    const bubbleDist = sdRoundedBox(u, v, 0.48, 0.46, 0.27, 0.22, 0.085);
    // Small triangular tail at bottom-left of bubble.
    const inTail =
      u >= 0.26 && u <= 0.39 &&
      v >= 0.65 && v <= 0.77 &&
      (v - 0.65) <= (0.39 - u) * 0.95 &&
      (u - 0.26) >= (v - 0.65) * 0.22;

    if (bubbleDist <= 0 || inTail) {
      px = blendOver(px, 248, 250, 252, 255);

      // Clean geometric 'C' glyph carved in deep teal inside bubble for ChatGloss.
      const dx = u - 0.485;
      const dy = v - 0.465;
      const distC = Math.hypot(dx, dy);
      const inRing = distC <= 0.145 && distC >= 0.072;
      const inOpening = dx > 0.01 && Math.abs(dy) < 0.055;
      if (inRing && !inOpening) {
        px = [13, 102, 95, 255];
      }
    }

    // Warm amber accent pill at bottom-right symbolizing language translation gloss.
    const glossDist = sdRoundedBox(u, v, 0.72, 0.69, 0.115, 0.075, 0.065);
    if (glossDist <= 0) {
      px = blendOver(px, 245, 158, 11, 255);
    }
  }

  return px;
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const samples = 4; // 4x4 supersampling for clean edges at 16px and 32px
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const u = (x + (sx + 0.5) / samples) / size;
          const v = (y + (sy + 0.5) / samples) / size;
          const s = samplePixel(u, v);
          r += s[0] * (s[3] / 255);
          g += s[1] * (s[3] / 255);
          b += s[2] * (s[3] / 255);
          a += s[3];
        }
      }
      const total = samples * samples;
      const avgA = a / total;
      const idx = (y * size + x) * 4;
      if (avgA > 0.5) {
        const premulDiv = avgA / 255;
        rgba[idx] = Math.min(255, Math.round(r / total / premulDiv));
        rgba[idx + 1] = Math.min(255, Math.round(g / total / premulDiv));
        rgba[idx + 2] = Math.min(255, Math.round(b / total / premulDiv));
        rgba[idx + 3] = Math.min(255, Math.round(avgA));
      }
    }
  }
  return encodePng(size, size, rgba);
}

mkdirSync(OUT_DIR, { recursive: true });
for (const size of SIZES) {
  const png = renderIcon(size);
  writeFileSync(resolve(OUT_DIR, `icon-${size}.png`), png);
}
console.log(`Generated ${SIZES.length} PNG icons in ${OUT_DIR}`);
