'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const HTML_PATH = path.resolve(__dirname, '..', 'dist', 'fanuc-roboguide.html');
const html = fs.readFileSync(HTML_PATH, 'utf8');

// 1. Offline & structural checks
assert(!/<script[^>]+src\s*=\s*["']https?:/i.test(html), 'External HTTP script found');
assert(html.includes('FANUC ROBOGUIDE V10 Studio'), 'Missing V10 title');
assert(html.includes('V10Shell') && html.includes('ProcessPlugins') && html.includes('VisionSim') && html.includes('PathTools') && html.includes('ZdtMonitor') && html.includes('DeployWizard'), 'Missing V10 modules');

// 2. Extract and syntax-check all script blocks
const scriptRe = /<script[^>]*>([\s\S]*?)<\/script>/gi;
const scripts = [];
let m;
while ((m = scriptRe.exec(html)) !== null) {
  if (m[1].trim()) scripts.push(m[1]);
}
assert(scripts.length >= 2, `Expected >=2 scripts, got ${scripts.length}`);
scripts.forEach((s, i) => {
  try { new Function(s); } catch (e) { throw new Error(`Script #${i + 1} syntax error: ${e.message}`); }
});

// 3. Spin up lightweight DOM/WebGL-free VM harness to unit-test core + V10 logic + FanucTpCodec round-trips!
function makeStubEl(id = '') {
  const cls = new Set();
  const children = [];
  const el = {
    id, tagName: 'DIV', style: {}, dataset: {}, value: '1', checked: false,
    innerHTML: '', textContent: '', innerText: '', clientWidth: 1280, clientHeight: 720,
    offsetWidth: 416, offsetHeight: 760,
    classList: {
      add: (...a) => a.forEach(x => cls.add(x)),
      remove: (...a) => a.forEach(x => cls.delete(x)),
      toggle: (x, f) => { if (f === undefined) { if (cls.has(x)) cls.delete(x); else cls.add(x); } else if (f) cls.add(x); else cls.delete(x); },
      contains: x => cls.has(x)
    },
    addEventListener: () => {}, removeEventListener: () => {},
    appendChild: c => { children.push(c); return c; },
    remove: () => {},
    querySelector: () => null,
    querySelectorAll: () => [],
    setAttribute: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600 }),
    getContext: () => ({
      fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '',
      fillRect: () => {}, strokeRect: () => {}, beginPath: () => {}, moveTo: () => {}, lineTo: () => {},
      stroke: () => {}, fillText: () => {}, setLineDash: () => {}, save: () => {}, restore: () => {},
      translate: () => {}, rotate: () => {}
    })
  };
  return el;
}

const elCache = new Map();
const getEl = id => {
  if (!elCache.has(id)) elCache.set(id, makeStubEl(id));
  return elCache.get(id);
};

const store = new Map();
const sandbox = {
  console, Math, Date, JSON, Array, Object, Number, String, Boolean, RegExp, Map, Set, Error, Promise,
  Uint8Array, Int8Array, Uint16Array, Int32Array, Uint32Array, Float32Array, ArrayBuffer, DataView,
  TextEncoder, TextDecoder, parseInt, parseFloat, isNaN, isFinite,
  setTimeout: (fn) => 0, clearTimeout: () => {},
  requestAnimationFrame: () => 0,
  performance: { now: () => Date.now() },
  localStorage: {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k)
  },
  alert: () => {}, confirm: () => true,
  ResizeObserver: class { observe() {} },
  Blob: class { constructor(a) { this.a = a; } },
  URL: { createObjectURL: () => 'blob:test', revokeObjectURL: () => {} },
  document: {
    body: makeStubEl('body'),
    documentElement: makeStubEl('html'),
    getElementById: getEl,
    querySelector: () => makeStubEl('q'),
    querySelectorAll: () => [],
    createElement: tag => makeStubEl(tag),
    addEventListener: () => {}
  },
  window: null,
  navigator: { clipboard: { writeText: () => Promise.resolve() } }
};
sandbox.window = sandbox;
sandbox.window.innerWidth = 1440;
sandbox.window.innerHeight = 900;
sandbox.window.devicePixelRatio = 1;
sandbox.window.addEventListener = () => {};
sandbox.window.matchMedia = () => ({ matches: false });

const ctx = vm.createContext(sandbox);
// Execute Three.js + Main App script (skip Scene3D WebGL init by calling modules directly after defining)
vm.runInContext(scripts[0], ctx);
// Strip DOMContentLoaded auto-init so we control init without WebGLRenderer
const mainScript = scripts[1].replace("window.addEventListener('DOMContentLoaded', () => App.init());", '');
vm.runInContext(mainScript, ctx);
// Expose const globals inside VM
vm.runInContext('Object.assign(window, { Kinematics, Scene3D, RobotCtrl, TP, App, Lab, PlcSim, FanucTpCodec, LSParser, V10Icons, V10Shell, ProcessPlugins, VisionSim, PathTools, ZdtMonitor, DeployWizard });', ctx);

// Stub Scene3D methods that require WebGL so we can test all pure simulation/codegen/codec paths in Node
vm.runInContext(`
  Scene3D.applyWorkcell = () => {};
  Scene3D.rebuildObjects = () => {};
  Scene3D.rebuildGripper = () => {};
  Scene3D.rebuildRobot = () => {};
  Scene3D.updateFrames = () => {};
  Scene3D.updateRobotPose = () => null;
  Scene3D.renderWaypoints = () => {};
  Scene3D.clearTrace = () => {};
  Scene3D.resetParts = () => {};
  Scene3D.selectObject = () => {};
  Scene3D.setSurfacePickCallback = () => {};
  Scene3D.getObjAABB = (o) => ({ minX: o.x - (o.w||100)/2, maxX: o.x + (o.w||100)/2, minY: o.y - (o.d||100)/2, maxY: o.y + (o.d||100)/2, minZ: o.zBase||0, maxZ: (o.zBase||0)+(o.h||100), cx: o.x, cy: o.y, cz: (o.zBase||0)+(o.h||100)/2 });
  const _testWG = new THREE.Group();
  Scene3D.getInternals = () => ({ worldGroup: _testWG, disposeGroup: g => { while (g && g.children && g.children.length) g.remove(g.children[0]); }, makeLabelTexture: () => null, camState: { yaw:0, pitch:0, dist:2, target: new THREE.Vector3() }, updateCamera: () => {} });
  RobotCtrl.factoryReset(true);
`, ctx);

// TEST A: Record V9 default PR[10] & PR[11] and custom workcell count before V10 operations
const pr10Before = JSON.stringify(sandbox.RobotCtrl.pregs[10]);
const pr11Before = JSON.stringify(sandbox.RobotCtrl.pregs[11]);
const wcCountBefore = sandbox.RobotCtrl.workcell.objects.length;

// TEST B: Switching plugins must NOT overwrite workcell
sandbox.ProcessPlugins.open('weld');
sandbox.ProcessPlugins.open('pallet');
sandbox.ProcessPlugins.open('paint');
assert.strictEqual(sandbox.RobotCtrl.workcell.objects.length, wcCountBefore, 'Plugin open unexpectedly modified workcell objects!');

// TEST C: Generate ALL 6 Process Plugin TP programs + 2 Vision TP programs + CAD-to-Path TP program
// and verify 100% pass RobotCtrl.validateProgram() AND FanucTpCodec.lsToTp() -> tpToLs() round-trip!
const pluginIds = ['handling', 'weld', 'spot', 'pallet', 'paint', 'chamfer'];
const generatedNames = [];
for (const pid of pluginIds) {
  const res = sandbox.ProcessPlugins.generateProgram(pid);
  assert(res && res.name && res.lineCount > 3, `Failed to generate ${pid} program`);
  generatedNames.push(res.name);
}

// VisionSim 2D & 3DV
sandbox.VisionSim.snap2D();
const vr2dProg = sandbox.VisionSim.generate2DPickProg();
generatedNames.push(vr2dProg.name);
sandbox.VisionSim.setupBin3DV();
sandbox.VisionSim.scan3DV();
const vr3dProg = sandbox.VisionSim.generateBinPickProg();
generatedNames.push(vr3dProg.name);

// Verify PR[10] & PR[11] untouched, while PR[50], PR[51] & R[50] written!
assert.strictEqual(JSON.stringify(sandbox.RobotCtrl.pregs[10]), pr10Before, 'VisionSim clobbered V9 PR[10]!');
assert.strictEqual(JSON.stringify(sandbox.RobotCtrl.pregs[11]), pr11Before, 'VisionSim clobbered V9 PR[11]!');
assert.strictEqual(sandbox.RobotCtrl.pregs[50].init, true, 'PR[50] should be initialized by VisionSim 2D');
assert.strictEqual(sandbox.RobotCtrl.pregs[51].init, true, 'PR[51] should be initialized by VisionSim 3DV');
assert.strictEqual(sandbox.RobotCtrl.regs[50].v, 1, 'R[50] should be set to 1 by VisionSim 2D');

// CAD-to-Path
sandbox.PathTools.autoExtractObjectEdges();
const cadProg = sandbox.PathTools.generateCadPathProg();
generatedNames.push(cadProg.name);

// Validate + Compile EVERY generated program to real .TP binary and decompile back!
for (const nm of generatedNames) {
  const prog = sandbox.RobotCtrl.programs[nm];
  const vErr = sandbox.RobotCtrl.validateProgram(prog);
  assert.strictEqual(vErr, null, `validateProgram failed for ${nm}: ${vErr && vErr.msg}`);
  const ls = sandbox.App.exportLS(nm);
  const { bytes } = sandbox.FanucTpCodec.lsToTp(ls);
  assert(bytes && bytes.length > 80, `${nm}.TP compiled size too small`);
  const { ls: roundTrip } = sandbox.FanucTpCodec.tpToLs(bytes);
  assert(roundTrip.includes(`/PROG  ${nm}`) || roundTrip.includes(`/PROG ${nm}`), `${nm} round-trip header missing`);
}

// TEST D: MotionPRO reduces estimated cycle time & reverts cleanly
sandbox.RobotCtrl.setSelProg('HANDLING_DEMO');
const mpBeforeLines = JSON.stringify(sandbox.RobotCtrl.programs['HANDLING_DEMO'].lines);
const mpRes = sandbox.PathTools.analyzeMotionPro('standard');
assert(mpRes && mpRes.afterSec < mpRes.beforeSec && mpRes.pct > 0, `MotionPRO failed to reduce cycle time: ${JSON.stringify(mpRes)}`);
assert.strictEqual(sandbox.PathTools.applyMotionPro(), true);
assert.strictEqual(sandbox.PathTools.revertMotionPro(), true);
assert.strictEqual(JSON.stringify(sandbox.RobotCtrl.programs['HANDLING_DEMO'].lines), mpBeforeLines, 'MotionPRO revert mismatch');

// TEST E: Reach Check detects unreachable point
sandbox.RobotCtrl.programs['HANDLING_DEMO'].points[99] = { uf: 0, ut: 1, rep: 'C', x: 5000, y: 0, z: 0, w: 180, p: 0, r: 0, cfg: 'N U T, 0, 0, 0' };
const reach = sandbox.PathTools.runReachCheck();
const p99 = reach.find(r => r.id === 99);
assert(p99 && p99.status === 'FAIL', 'Reach Check failed to flag out-of-reach P[99]');
delete sandbox.RobotCtrl.programs['HANDLING_DEMO'].points[99];

// TEST F: DCS Safety Interlock OFF (default) vs ON (SRVO-402 / SRVO-405)
assert.strictEqual(sandbox.ZdtMonitor.checkDcsInterlock({ tcp: { x: 9999, y: 0, z: 0 }, speed: 5000 }), null, 'DCS must not trigger when OFF');
sandbox.ZdtMonitor.setDcsConfig('active', true);
const dcsPosErr = sandbox.ZdtMonitor.checkDcsInterlock({ tcp: { x: 2500, y: 0, z: 200 }, speed: 200 });
assert(dcsPosErr && dcsPosErr.startsWith('SRVO-402'), `Expected SRVO-402, got ${dcsPosErr}`);
const dcsSpdErr = sandbox.ZdtMonitor.checkDcsInterlock({ tcp: { x: 500, y: 0, z: 200 }, speed: 2200 });
assert(dcsSpdErr && dcsSpdErr.startsWith('SRVO-405'), `Expected SRVO-405, got ${dcsSpdErr}`);
sandbox.ZdtMonitor.setDcsConfig('active', false);

// TEST G: DeployWizard batch compile succeeds for all programs
const rep = sandbox.DeployWizard.runBatchCompile();
assert(rep.length >= generatedNames.length && rep.every(r => r.ok), `DeployWizard compile errors: ${JSON.stringify(rep.filter(r => !r.ok))}`);

// TEST H (Review Regression): iRVision 2D Offset,PR[50] with dR=35deg lands accurately on (target.x, target.y)
sandbox.RobotCtrl.workcell.parts[0] = { id: 'Part_RotTest', shape: 'box', w: 50, d: 50, h: 50, x: 830, y: 295, zBase: 104, rz: 35, pickable: true };
sandbox.VisionSim.snap2D();
const vrProgRot = sandbox.VisionSim.generate2DPickProg();
const pickLine = vrProgRot.lines.find(l => l && l.t === 'MOVE' && l.pos && l.pos.i === 3);
const resolved = sandbox.RobotCtrl.pointWorldT(vrProgRot, pickLine.pos, pickLine, false);
assert(resolved && resolved.T, 'Failed to resolve rotated 2D vision pick point');
const errMm = Math.hypot(resolved.T.p[0] - 830, resolved.T.p[1] - 295);
assert(errMm < 0.2, `2D Vision rotated offset missed target by ${errMm.toFixed(2)}mm!`);

// TEST I (Review Regression): loadDemoCell('weld') -> loadDemoCell('handling') resets gripper cleanly
sandbox.ProcessPlugins.loadDemoCell('weld', true);
assert.strictEqual(sandbox.RobotCtrl.workcell.gripper.type, 'torch');
sandbox.ProcessPlugins.loadDemoCell('handling', true);
assert.strictEqual(sandbox.RobotCtrl.workcell.gripper.type, 'parallel2', 'loadDemoCell(handling) left stale torch gripper!');

// TEST J (Review Regression): HTML escaping & openDrawer header updates
assert.strictEqual(sandbox.V10Shell.escHtml('IF R[1]<>0 & "A"'), 'IF R[1]&lt;&gt;0 &amp; &quot;A&quot;');
sandbox.ProcessPlugins.open('weld');
assert.strictEqual(elCache.get('v10-drw-title').textContent, 'WeldPRO');
sandbox.ProcessPlugins.open('pallet');
assert.strictEqual(elCache.get('v10-drw-title').textContent, 'PalletPRO');

console.log(`PASS verify_v10: ALL checks green! Compiled & round-tripped ${generatedNames.length} V10 programs (${generatedNames.join(', ')}), 2D Vision rot error ${errMm.toFixed(3)}mm, PR[10..11] protected, MotionPRO -${mpRes.pct}%, ReachCheck & DCS SRVO-402/405 verified.`);
