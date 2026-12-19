'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CORE_PATH = path.join(ROOT, 'src', 'base', 'fanuc-roboguide-core.html');
const THREE_PATH = path.join(ROOT, 'vendor', 'three.min.js');
const V10_DIR = path.join(ROOT, 'src', 'v10');
const OUT_DIST = path.join(ROOT, 'dist', 'fanuc-roboguide.html');
const OUT_ROOT = path.join(ROOT, 'fanuc-roboguide.html');

const JS_ORDER = [
  'v10-robot.js',
  'v10-equipment.js',
  'v10-shell.js',
  'v10-path-tools.js',
  'v10-register-export.js',
  'v10-vr-export.js',
  'v10-vr-direct.js',
  'v10-vr-import.js',
  'v10-export-center.js',
  'v10-layout.js'
];

function safeInlineScript(code) {
  return code.replace(/<\/script>/gi, '<\\/script>');
}

function build() {
  if (!fs.existsSync(CORE_PATH)) throw new Error(`Missing core HTML: ${CORE_PATH}`);
  if (!fs.existsSync(THREE_PATH)) throw new Error(`Missing offline Three.js: ${THREE_PATH}`);

  let html = fs.readFileSync(CORE_PATH, 'utf8');
  const threeCode = safeInlineScript(fs.readFileSync(THREE_PATH, 'utf8'));

  const v10Css = ['v10-styles.css', 'v10-layout.css', 'v10-panels.css', 'v10-pendant.css']
    .map(name => fs.readFileSync(path.join(V10_DIR, name), 'utf8')).join('\n');

  const drawersPath = path.join(V10_DIR, 'v10-drawers.html');
  const v10Drawers = fs.existsSync(drawersPath) ? fs.readFileSync(drawersPath, 'utf8') : '';

  const jsChunks = [];
  for (const name of JS_ORDER) {
    const p = path.join(V10_DIR, name);
    jsChunks.push(`\n/* ==================== ${name} ==================== */\n` + safeInlineScript(fs.readFileSync(p, 'utf8')));
  }
  const v10Js = jsChunks.join('\n');

  html = html.replace('<!-- V10_THREE_INLINE -->', () => `<script>\n${threeCode}\n</script>`);
  html = html.replace('/* V10_STYLES */', () => v10Css);
  html = html.replace('<!-- V10_DRAWERS -->', () => v10Drawers);
  html = html.replace('/* V10_SCRIPTS */', () => v10Js);

  fs.mkdirSync(path.dirname(OUT_DIST), { recursive: true });
  fs.writeFileSync(OUT_DIST, html, 'utf8');
  fs.writeFileSync(OUT_ROOT, html, 'utf8');

  const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
  console.log(`[build_v10] Built offline HTML (${kb} KB) -> dist/fanuc-roboguide.html & fanuc-roboguide.html`);
}

build();
