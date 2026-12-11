#!/usr/bin/env node
/**
 * Generates the local placeholder PNGs (favicon-32, apple-touch-icon, og-default) with zero dependencies:
 * a tiny anti-aliased rasteriser + zlib PNG encoder. Run once: `node tools/make-icons.mjs` (outputs are committed).
 * Social crawlers do not accept SVG for og:image, hence PNG. Replace with real artwork before launch.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const outDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'img');

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const COLORS = { teal: hex('#1b5e60'), tealDark: hex('#134447'), cream: hex('#fbf7f0'), apricot: hex('#f0a45b'), sand: hex('#f2e8d9') };

/* shapes: { type: 'circle'|'ellipse'|'rrect', ... , color } tested in order, later shapes paint over earlier ones */
const inShape = (s, x, y) => {
  if (s.type === 'circle') return (x - s.cx) ** 2 + (y - s.cy) ** 2 <= s.r ** 2;
  if (s.type === 'ellipse') return ((x - s.cx) / s.rx) ** 2 + ((y - s.cy) / s.ry) ** 2 <= 1;
  if (s.type === 'rect') return x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h;
  if (s.type === 'rrect') {
    const qx = Math.abs(x - (s.x + s.w / 2)) - (s.w / 2 - s.r);
    const qy = Math.abs(y - (s.y + s.h / 2)) - (s.h / 2 - s.r);
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) <= s.r && Math.max(qx, qy) <= s.r;
  }
  return false;
};

function paw(cx, cy, size, color) {
  const u = size / 24;
  const at = (x, y) => [cx + (x - 12) * u, cy + (y - 12) * u];
  const [px, py] = at(12, 16.2);
  const toes = [at(5.3, 10.2), at(9.2, 5.8), at(14.8, 5.8), at(18.7, 10.2)];
  return [
    { type: 'ellipse', cx: px, cy: py, rx: 5.6 * u, ry: 4.7 * u, color },
    ...toes.map(([x, y]) => ({ type: 'circle', cx: x, cy: y, r: 2.2 * u, color })),
  ];
}

function render(width, height, shapes, background) {
  const SS = 3;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    for (let x = 0; x < width; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const px = x + (sx + 0.5) / SS;
          const py = y + (sy + 0.5) / SS;
          let color = background;
          for (const s of shapes) if (inShape(s, px, py)) color = s.color;
          if (color) {
            r += color[0]; g += color[1]; b += color[2]; a += 255;
          }
        }
      }
      const n = SS * SS;
      const o = y * (width * 4 + 1) + 1 + x * 4;
      const cov = a / 255;
      raw[o] = cov ? Math.round(r / cov) : 0;
      raw[o + 1] = cov ? Math.round(g / cov) : 0;
      raw[o + 2] = cov ? Math.round(b / cov) : 0;
      raw[o + 3] = Math.round(a / n);
    }
  }
  return encodePng(width, height, raw);
}

function crc32(buf) {
  let c = ~0;
  for (const byte of buf) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function encodePng(width, height, rawScanlines) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(rawScanlines, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* favicon / touch icon: rounded teal tile with a cream paw */
const tile = (size, radiusRatio, pawRatio) => [
  { type: 'rrect', x: 0, y: 0, w: size, h: size, r: size * radiusRatio, color: COLORS.teal },
  ...paw(size / 2, size / 2 + size * 0.03, size * pawRatio, COLORS.cream),
];
fs.writeFileSync(path.join(outDir, 'favicon-32.png'), render(32, 32, tile(32, 0.22, 0.78), null));
fs.writeFileSync(path.join(outDir, 'apple-touch-icon.png'), render(180, 180, tile(180, 0, 0.62), null));

/* Open Graph image 1200x630: deep teal field, big cream paw, apricot accent paws (no text on purpose) */
const og = [
  ...paw(840, 330, 440, COLORS.cream),
  ...paw(300, 200, 120, COLORS.apricot),
  ...paw(210, 440, 80, COLORS.teal),
  { type: 'rrect', x: 120, y: 330, w: 330, h: 18, r: 9, color: COLORS.apricot },
  { type: 'rrect', x: 120, y: 370, w: 240, h: 18, r: 9, color: COLORS.sand },
];
fs.writeFileSync(path.join(outDir, 'og-default.png'), render(1200, 630, og, COLORS.tealDark));
console.log('Wrote favicon-32.png, apple-touch-icon.png, og-default.png to', path.relative(process.cwd(), outDir));
