// Generates the NOVA PWA icons (public/icons/*.png) with zero dependencies.
// Run: node scripts/generate-icons.mjs
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const outDir = resolve(dirname(fileURLToPath(import.meta.url)), '../public/icons');
mkdirSync(outDir, { recursive: true });

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) c = crcTable[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuffer = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const mix = (a, b, t) => a + (b - a) * t;
const mixColor = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

const VIOLET = [139, 92, 246];
const FUCHSIA = [217, 70, 239];
const SKY = [56, 189, 248];
const WHITE = [255, 250, 252];
const AMBER = [253, 230, 138];

function gradient(u, v) {
  const t = clamp((u + v) / 2);
  return t < 0.5 ? mixColor(VIOLET, FUCHSIA, t / 0.5) : mixColor(FUCHSIA, SKY, (t - 0.5) / 0.5);
}

function roundedRectDistance(x, y, half, radius) {
  const qx = Math.abs(x - 0.5) - half + radius;
  const qy = Math.abs(y - 0.5) - half + radius;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
}

function segmentDistance(px, py, ax, ay, bx, by) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = clamp((pax * bax + pay * bay) / (bax * bax + bay * bay));
  return Math.hypot(pax - bax * h, pay - bay * h);
}

function logoLayer(u, v) {
  // Same "N + dot" mark as src/components/ui/Logo.tsx, mapped to 0..1.
  const halfStroke = 0.0525;
  const d = Math.min(
    segmentDistance(u, v, 0.2875, 0.2875, 0.2875, 0.725),
    segmentDistance(u, v, 0.7125, 0.2875, 0.7125, 0.725),
    segmentDistance(u, v, 0.2875, 0.2875, 0.7125, 0.725),
  );
  if (d <= halfStroke) return WHITE;
  const dot = Math.hypot(u - 0.7375, v - 0.2625);
  if (dot <= 0.058) return AMBER;
  return null;
}

function render(size, variant) {
  const rgba = Buffer.alloc(size * size * 4);
  const samples = 4;
  const rounded = variant === 'any';
  const logoScale = variant === 'maskable' ? 0.74 : 1;
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < samples; sy += 1) {
        for (let sx = 0; sx < samples; sx += 1) {
          const x = (px + (sx + 0.5) / samples) / size;
          const y = (py + (sy + 0.5) / samples) / size;
          if (rounded && roundedRectDistance(x, y, 0.48, 0.22) > 0) continue;
          const u = (x - 0.5) / logoScale + 0.5;
          const v = (y - 0.5) / logoScale + 0.5;
          const logo = logoLayer(u, v);
          const color = logo ?? gradient(x, y);
          r += color[0];
          g += color[1];
          b += color[2];
          a += 255;
        }
      }
      const count = samples * samples;
      const index = (py * size + px) * 4;
      const coverage = a / 255;
      if (coverage > 0) {
        rgba[index] = Math.round(r / coverage);
        rgba[index + 1] = Math.round(g / coverage);
        rgba[index + 2] = Math.round(b / coverage);
        rgba[index + 3] = Math.round(a / count);
      }
    }
  }
  return encodePng(size, size, rgba);
}

const outputs = [
  ['icon-192.png', render(192, 'any')],
  ['icon-512.png', render(512, 'any')],
  ['maskable-512.png', render(512, 'maskable')],
  ['apple-touch-icon.png', render(180, 'solid')],
];
for (const [name, data] of outputs) {
  writeFileSync(resolve(outDir, name), data);
  console.log(`wrote public/icons/${name} (${data.length} bytes)`);
}
