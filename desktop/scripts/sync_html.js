'use strict';
const fs = require('fs');
const path = require('path');

const src = path.resolve(__dirname, '..', '..', 'dist', 'fanuc-roboguide.html');
const dstDir = path.resolve(__dirname, '..', 'app');
const dst = path.join(dstDir, 'index.html');

if (!fs.existsSync(src)) {
  throw new Error(`Built HTML not found: ${src}. Run scripts/build_v10.js first.`);
}
fs.mkdirSync(dstDir, { recursive: true });
fs.copyFileSync(src, dst);
console.log(`[sync_html] Synced ${src} -> ${dst}`);
