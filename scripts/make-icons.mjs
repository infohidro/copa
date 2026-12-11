// Gera icons/*.png sem dependências (rasterizador simples + codificador PNG).
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'icons');
const NAVY = [11, 16, 32], GOLD = [242, 183, 5], LIGHT = [255, 217, 90], WHITE = [255, 255, 255];

// Coordenadas 0..512 (mesmo desenho do icon.svg).
function inShield(x, y, margin = 0) {
  const cx = 256, m = margin;
  if (y < 62 + m || y > 450) return false;
  if (y <= 250) return Math.abs(x - cx) <= 160 - m;
  const t = (y - 250) / 200; // 0..1 curva até a ponta
  return Math.abs(x - cx) <= (160 - m) * Math.sqrt(Math.max(0, 1 - t * t)) * (1 - 0.0 * t);
}
function inPoly(x, y, pts) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
const dist = (x, y, cx, cy) => Math.hypot(x - cx, y - cy);
const PENT = [[256, 204], [292, 230], [278, 272], [234, 272], [220, 230]];
const SPOTS = [[256, 162], [332, 226], [180, 226], [303, 313], [209, 313]];

function colorAt(x, y) {
  if (dist(x, y, 256, 244) <= 96) {
    if (inPoly(x, y, PENT) || SPOTS.some(([sx, sy]) => dist(x, y, sx, sy) <= 14)) return NAVY;
    return WHITE;
  }
  if (inShield(x, y, 0)) return inShield(x, y, 8) ? GOLD : LIGHT;
  return NAVY;
}

function render(size, art = 1) {
  const SS = 3, k = 512 / size;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let py = 0; py < size; py++) {
    raw[py * (size * 4 + 1)] = 0;
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const X = (px + (sx + 0.5) / SS) * k, Y = (py + (sy + 0.5) / SS) * k;
        const c = colorAt(256 + (X - 256) / art, 256 + (Y - 256) / art);
        r += c[0]; g += c[1]; b += c[2];
      }
      const n = SS * SS, o = py * (size * 4 + 1) + 1 + px * 4;
      raw[o] = Math.round(r / n); raw[o + 1] = Math.round(g / n); raw[o + 2] = Math.round(b / n); raw[o + 3] = 255;
    }
  }
  return raw;
}

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, art = 1) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8 bits, RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(render(size, art), { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(OUT, { recursive: true });
// maskable: arte reduzida (ponto mais distante a ≤40% do lado) para caber no círculo seguro de 80%.
for (const [name, size, art] of [['icon-192.png', 192, 1], ['icon-512.png', 512, 1], ['apple-touch-icon.png', 180, 1], ['icon-maskable-512.png', 512, 0.81]]) {
  writeFileSync(join(OUT, name), png(size, art));
  console.log('gerado', name, size + 'x' + size);
}
