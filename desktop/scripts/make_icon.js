'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// Pure Node.js 256x256 PNG + Windows ICO generator (FANUC V10 Studio emblem)
const W = 256, H = 256;
const rgba = Buffer.alloc(W * H * 4);

function setPx(x, y, r, g, b, a = 255) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const o = (y * W + x) * 4;
  rgba[o] = r; rgba[o + 1] = g; rgba[o + 2] = b; rgba[o + 3] = a;
}

function fillRect(x0, y0, w, h, r, g, b) {
  for (let y = Math.max(0, y0); y < Math.min(H, y0 + h); y++) {
    for (let x = Math.max(0, x0); x < Math.min(W, x0 + w); x++) setPx(x, y, r, g, b, 255);
  }
}

// Rounded yellow badge on dark obsidian border
const rad = 38;
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const dx = Math.max(rad - x, 0, x - (W - 1 - rad));
    const dy = Math.max(rad - y, 0, y - (H - 1 - rad));
    const d = Math.hypot(dx, dy);
    if (d <= rad) {
      if (d > rad - 12) setPx(x, y, 17, 22, 29, 255);       // #11161D dark frame
      else setPx(x, y, 245, 196, 0, 255);                   // #F5C400 FANUC yellow
    } else {
      setPx(x, y, 0, 0, 0, 0);
    }
  }
}

// Bold geometric "F" letter in dark obsidian (#11161D)
fillRect(72, 54, 34, 148, 17, 22, 29);   // vertical stem
fillRect(72, 54, 114, 32, 17, 22, 29);   // top bar
fillRect(72, 114, 92, 30, 17, 22, 29);   // middle bar
// Accent precision blue corner indicator (#2563EB)
fillRect(156, 170, 36, 32, 37, 99, 235);

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function encodePng() {
  const raw = Buffer.alloc(H * (1 + W * 4));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 4)] = 0; // filter None
    rgba.copy(raw, y * (1 + W * 4) + 1, y * W * 4, (y + 1) * W * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

function encodeIcoFromPng(pngBuf) {
  // ICONDIR (6 bytes) + ICONDIRENTRY (16 bytes) + PNG payload (Vista+ standard 256x256 ICO)
  const hdr = Buffer.alloc(6);
  hdr.writeUInt16LE(0, 0); // reserved
  hdr.writeUInt16LE(1, 2); // type = icon
  hdr.writeUInt16LE(1, 4); // count = 1
  const entry = Buffer.alloc(16);
  entry[0] = 0; // 256px
  entry[1] = 0; // 256px
  entry[2] = 0; entry[3] = 0;
  entry.writeUInt16LE(1, 4);  // planes
  entry.writeUInt16LE(32, 6); // bpp
  entry.writeUInt32LE(pngBuf.length, 8);
  entry.writeUInt32LE(22, 12); // offset
  return Buffer.concat([hdr, entry, pngBuf]);
}

const assetsDir = path.resolve(__dirname, '..', 'assets');
fs.mkdirSync(assetsDir, { recursive: true });
const png = encodePng();
fs.writeFileSync(path.join(assetsDir, 'icon.png'), png);
fs.writeFileSync(path.join(assetsDir, 'icon.ico'), encodeIcoFromPng(png));
console.log(`[make_icon] Generated icon.png (${png.length} B) & icon.ico`);
