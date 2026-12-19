'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const HTML_PATH = path.resolve(__dirname, '..', 'dist', 'fanuc-roboguide.html');
const html = fs.readFileSync(HTML_PATH, 'utf8');

// The standalone files must be equivalent even when opened without a server.
assert(html === fs.readFileSync(path.resolve(__dirname, '..', 'fanuc-roboguide.html'), 'utf8'),
  'Desktop and dist HTML are out of sync');
assert(!/<script\b[^>]*\bsrc\s*=/i.test(html), 'Found non-inline script in offline HTML');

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

// Check the real shell markup, excluding IDs in runtime templates and strings.
const markup = html.replace(re, '');
const ids = [...markup.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
const requiredIds = [
  'tb-cell-toggle', 'tb-tp-toggle', 'tb-zoom', 'tb-only', 'tb-teachball',
  'tb-robot-model', 'op-mode', 'op-estop', 'cycle-timer', 'sim-speed-mult',
  'chk-loop', 'tb-trace', 'tb-frames', 'tb-env', 'tb-wc-edit', 'tb-plc', 'tb-quickdrop',
  'left-panel', 'viewport-wrap', 'canvas-container', 'tp-dock', 'lcd-inner',
  'tp-scroll', 'tp-splitter', 'lcd-splitter', 'ls-main', 'ls-sk',
  'wc-panel', 'wc-body', 'wc-actions', 'plc-panel', 'plc-body', 'plc-run-badge',
  'v10-drawer', 'v10-drw-title', 'v10-drw-body', 'v10-preview-btn', 'v10-trace-mode'
];
for (const id of requiredIds) {
  assert.strictEqual(ids.filter(value => value === id).length, 1, `Missing or duplicate DOM ID: ${id}`);
}
for (const key of ['DISP', 'EDIT', 'SELECT', 'DATA', 'STATUS', 'IO']) {
  assert(markup.includes(`data-key="${key}"`), `Missing iPendant key: ${key}`);
}

console.log(`PASS verify_build: ${count} inline scripts parsed, ${requiredIds.length} unique shell IDs and iPendant keys verified.`);
