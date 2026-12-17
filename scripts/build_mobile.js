'use strict';
// The committed, offline V10 build is a read-only engine input. This target
// never invokes build_v10.js and never writes to either desktop location.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const part = p => read('src/mobile/' + p);
const main = read('dist/fanuc-roboguide.html');
let html = main;

// Fail closed when an upstream change makes an integration point ambiguous.
function patch(anchor, replacement) {
  if (html.split(anchor).length !== 2) throw new Error('Review mobile adapter: ' + anchor);
  html = html.replace(anchor, () => replacement);
}

// The register-export module remains a desktop-only feature. Remove the
// exact generated module and menu entries from the two mobile builds.
function desktopBlock(start, end) {
  const from = html.indexOf(start), to = html.indexOf(end, from);
  if (from < 0 || to <= from) throw new Error('Review desktop section: ' + start);
  patch(html.slice(from, to), '');
}
desktopBlock('\n/* Register export:', '\n/* Shared classic layout.');
desktopBlock('\n/* ==================== v10-register-export.js', '\n/* ==================== v10-layout.js');
const registerMenus = html.match(/^ +<[^\n]+onclick="RegisterExport\.open\(\)"[^\n]+\n/gm);
if (registerMenus?.length !== 2) throw new Error('Review register export menu');
for (const entry of registerMenus) patch(entry, '');

patch('<title>FANUC ROBOGUIDE V10 Studio</title>',
  '<title>RoboGuide Mobile · 로봇 시뮬레이터</title><meta name="apple-mobile-web-app-title" content="RoboGuide">');
// Storage separation also matters when both HTMLs are served on one origin.
html = html.replaceAll("'fanuc_rg_", "'fanuc_rg_mobile_");
patch("window.addEventListener('DOMContentLoaded', () => App.init());",
  part('demo.js') + "\nwindow.addEventListener('DOMContentLoaded', () => App.init());");
patch('R-30iB 컨트롤러 / ROBOGUIDE에서 사용하는 .LS ASCII 형식입니다. [⚡ .TP 변환/저장]으로 실기 팬던트용 .TP 바이너리를 바로 뽑을 수 있습니다.',
  '시뮬레이션용 .LS ASCII 파일입니다. .TP 변환 결과를 포함해 실제 장비에서 검증되지 않았습니다.');
patch('⚡ 실기 .TP 변환 저장 완료:', '시뮬레이션용 .TP 다운로드 요청:');
// One classic layout for desktop and mobile. Keep the mobile storage keys,
// first-run sample and performance budget on the mobile entry point.
function emit(name, content) {
  const target = path.join(root, name);
  if (process.argv.includes('--check')) {
    if (read(name) !== content) throw new Error('Rebuild ' + name);
  } else {
    fs.mkdirSync(path.dirname(target), {recursive:true});
    fs.writeFileSync(target, content);
  }
  console.log(name + ' · ' + Buffer.byteLength(content) + ' bytes');
}
const shared = html;
patch("window.addEventListener('DOMContentLoaded', () => App.init());", `
window.addEventListener('DOMContentLoaded', () => {
  let firstRun = false;
  try { firstRun = localStorage.getItem('fanuc_rg_mobile_sim_v2') == null; } catch (_) {}
  App.init();
  if (firstRun && !Object.keys(RobotCtrl.programs).length) MobileDemo.loadExample();
});
`);
patch('renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));',
  'renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.8, Math.sqrt(2400000 / Math.max(1, innerWidth * innerHeight))));');
patch('dirLightRef.shadow.mapSize.set(2048, 2048);', 'dirLightRef.shadow.mapSize.set(1024, 1024);');
emit('mobile/index.html', html);

// Preserve the previous touch-first edition as an alternate, not the main UI.
html = shared;
patch('</head>', '<style>\n' + part('mobile.css') + '</style>\n</head>');
patch('<body>', '<body>\n' + part('shell.html'));
patch("let deviceMode = 'auto';", "let deviceMode = 'tablet';");
patch("if (savedDm && ['auto', 'pc', 'tablet', 'mobile'].includes(savedDm)) deviceMode = savedDm;",
  "deviceMode = 'tablet'; // The mobile shell handles the visual breakpoints.");
patch('const restored = RC.load();', 'const restored = RC.load(); MobileEdition.loaded(restored);');
// CSS places the LCD; remove the two scale-to-chassis algorithms on this target.
for (const [name, next] of [['layoutPendant','autoScalePendant'], ['fitLcd','setView']]) {
  const start = html.indexOf('  function ' + name + '() {');
  const end = html.indexOf('  function ' + next + '(', start);
  if (start < 0 || end < 0) throw new Error('Review mobile adapter: ' + name);
  const block = html.slice(start, end);
  if (block.split('  function ').length !== 2) throw new Error('Unexpected block: ' + name);
  patch(block, '  function ' + name + '() { /* mobile CSS */ }\n');
}
patch("f: () => App.setView('only', true)", 'f: () => MobileEdition.expandPendant()');
patch("if (act === 'magnify') { App.toggleZoom(); return; }", "if (act === 'magnify') { MobileEdition.expandPendant(); return; }");
// Expose the CAD picker's keyboard-only Ctrl modifier as a durable touch
// switch; keep using the same surface-raycast, targets and geometry math.
patch('const snapOn = !!(e.ctrlKey || pickHover.ctrlHeld);',
  'const snapOn = !!(MobileEdition.snap || e.ctrlKey || pickHover.ctrlHeld);');
patch('function closeAllDrawers() {', 'function closeAllDrawers() { if (activeDrawer === "path") PathTools.toggleCadPickMode(false);');
patch('스마트 표면 클릭 피킹', '표면 피킹');
patch('기본: <b>마우스 위치 자유 피킹</b> · <b>Ctrl 누름: 면 중심·코너 / 원기둥 중심 스냅</b> · Z에',
  '원하는 위치를 터치하세요. 스냅을 켜면 면 중심·코너 또는 원기둥 중심을 선택합니다. Z에');
const startPicking = "3D 표면 선택 시작'}</button>";
patch(startPicking, startPicking +
  '<button class="v10-btn" data-action="snap" aria-pressed="${MobileEdition.snap}">면 중심·코너 스냅</button>');
patch('마우스 휠로 선택 후 3D 표면 클릭', '목록에서 선택한 뒤 3D 표면을 터치하세요.');
patch('마우스 자유 피킹 · Ctrl 누름: 면 중심·코너 / 원기둥 중심 스냅', '대상 위치를 터치하세요.');
patch('🎯 표면 피킹 대기중 — 마우스 자유 피킹 (Ctrl: 면 중심·코너 / 원기둥 중심 스냅)', '표면 선택');
patch(' [Ctrl: 중심·코너 스냅]', '');
html = html.replaceAll('마우스 자유', '자유 선택').replaceAll(' · 휠↕', '');
patch("'빠른 셀 배치 라이브러리', 'DRAG & DROP'", "'빠른 셀 배치', ''");
patch('항목을 클릭하거나 3D 화면으로 드래그앤드롭하면 즉시 워크셀에 배치됩니다. 배치된 설비를 3D 화면에서 더블클릭하면 mm 단위 정밀 편집이 열립니다.',
  '배치를 누르면 작업 셀에 추가됩니다. 3D 화면에서 설비를 두 번 터치하면 위치와 치수를 조정할 수 있습니다.');
// Use actual line heights for reveal; the touch LCD has larger scrollable rows.
patch('const top = c.offsetTop, h = 17;', 'const top = c.offsetTop, h = c.offsetHeight || 17;');
patch('if (top < sc.scrollTop + 17) sc.scrollTop = Math.max(0, top - 17);',
  'if (top < sc.scrollTop + h) sc.scrollTop = Math.max(0, top - h);');
// Bound GPU work, not the controller tick or timing. UI and motion invalidate
// the view immediately, with an occasional refresh for asynchronous CAD loads.
patch('renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));',
  'renderer.setPixelRatio(MobileEdition.pixelRatio());');
patch('dirLightRef.shadow.mapSize.set(2048, 2048);', 'dirLightRef.shadow.mapSize.set(1024, 1024);');
patch('camera.zoom = Math.min(1, camera.aspect / 0.76);',
  'camera.zoom = MobileEdition.zoom(camera.aspect); MobileEdition.invalidate();');
patch('renderer.render(scene, camera);', 'if (MobileEdition.shouldRender(now)) renderer.render(scene, camera);');
patch("window.addEventListener('DOMContentLoaded', () => App.init());",
  part('mobile.js').replace(/<\/script>/gi, '<\\/script>'));
emit('mobile/touch.html', html);
