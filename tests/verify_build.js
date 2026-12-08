'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const HTML_PATH = path.resolve(__dirname, '..', 'dist', 'fanuc-roboguide.html');
const html = fs.readFileSync(HTML_PATH, 'utf8');

// 1. Zero external script CDNs
assert(!/<script[^>]+src\s*=\s*["']https?:/i.test(html), 'Found external HTTP script tag in offline HTML');

// 2. Three.js r128 inlined
assert(html.includes('"128"') || html.includes("'128'"), 'Three.js r128 revision not found');

// 3. Every <script> block parses with zero syntax errors
const re = /<script[^>]*>([\s\S]*?)<\/script>/gi;
let m, count = 0;
while ((m = re.exec(html)) !== null) {
  const code = m[1].trim();
  if (!code) continue;
  count++;
  try {
    new Function(code);
  } catch (err) {
    console.error(`Syntax error in script block #${count}:`, err.message);
    process.exit(1);
  }
}
assert(count >= 2, `Expected >=2 script blocks, found ${count}`);

// 4. All V9 critical DOM IDs preserved
const requiredIds = [
  'tb-cell-toggle', 'tb-tp-toggle', 'tb-zoom', 'tb-only', 'tb-teachball',
  'tb-robot-model', 'op-mode', 'op-estop', 'cycle-timer', 'sim-speed-mult',
  'chk-loop', 'tb-trace', 'tb-frames', 'tb-env', 'tb-wc-edit', 'tb-plc', 'tb-lab',
  'left-panel', 'viewport-wrap', 'canvas-container', 'tp-dock', 'lcd-inner'
];
for (const id of requiredIds) {
  assert(html.includes(`id="${id}"`), `Missing preserved DOM ID: ${id}`);
}

console.log(`PASS verify_build: ${count} script blocks parsed cleanly, zero CDN links, ${requiredIds.length} V9 IDs verified.`);
