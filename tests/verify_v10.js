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
const modules = [
  'Kinematics', 'Scene3D', 'RobotCtrl', 'TP', 'App', 'PlcSim', 'FanucTpCodec', 'LSParser',
  'V10Icons', 'V10Shell', 'PathTools', 'PendantLayout', 'WorkcellGeometry', 'buildRobotCastings',
  'RegisterExport', 'RegisterVrDirect', 'RegisterVrImport', 'RegisterVrExport', 'ExportCenter'
];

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
    querySelector: selector => /^#[\w-]+$/.test(selector) ? getEl(selector.slice(1)) : null,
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
    querySelector: selector => selector === '#plc-ladder .plc-ldr' ? getEl('ladderRows') : null,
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
vm.runInContext(`Object.assign(window, { ${modules.join(', ')} });`, ctx);
for (const name of modules) assert(sandbox[name], `Missing V10 module: ${name}`);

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
  Scene3D.selectCad = () => {};
  Scene3D.showDimGuide = () => {};
  Scene3D.setSurfacePickCallback = () => {};
  const _testWG = new THREE.Group();
  Scene3D.getInternals = () => ({ worldGroup: _testWG, disposeGroup: g => { while (g && g.children && g.children.length) g.remove(g.children[0]); }, makeLabelTexture: () => null, camState: { yaw:0, pitch:0, dist:2, target: new THREE.Vector3() }, updateCamera: () => {} });
  RobotCtrl.factoryReset(true);
`, ctx);

// TEST A: changing panels must update the drawer and preserve the workcell.
const { RobotCtrl: RC, App, Kinematics: K, PathTools, V10Shell: shell, PlcSim: plc, TP,
  FanucTpCodec, LSParser, Scene3D, THREE } = sandbox;
const initialCell = JSON.stringify(RC.workcell);
const initialPositions = JSON.stringify(RC.pregs);
assert.strictEqual(shell.escHtml('IF R[1]<>0 & "A"'), 'IF R[1]&lt;&gt;0 &amp; &quot;A&quot;');
shell.openQuickDrop();
assert.strictEqual(shell.getActiveDrawer(), 'quickdrop');
assert.strictEqual(getEl('v10-drw-title').textContent, '빠른 배치');
for (const kind of ['table', 'fence', 'conveyor', 'pillar', 'pallet', 'workbox']) {
  assert(getEl('v10-drw-body').innerHTML.includes('data-qasset="' + kind + '"'), 'Missing asset ' + kind);
}
PathTools.open();
assert.strictEqual(shell.getActiveDrawer(), 'path');
assert.match(getEl('v10-drw-title').textContent, /CAD-to-Path/);
shell.openWorkcellEditor();
assert.strictEqual(shell.getActiveDrawer(), null);
assert(App.isWorkcellEditorOpen());
App.openWorkcellTab('cad');
assert.match(getEl('wc-body').innerHTML, /wcTriggerCadUpload/);
shell.openPlc();
assert(!App.isWorkcellEditorOpen() && plc.isOpen());
plc.setMonitor(true);
assert.match(getEl('ladderRows').innerHTML, /MOV K11 D0/);
plc.setMonitor(false);
shell.closeAllDrawers();
assert(!plc.isOpen());
assert.strictEqual(JSON.stringify(RC.workcell), initialCell, 'Panel switch changed workcell data');

// TEST B: generate an edge path using actual Three.js bounds, including standoff.
const table = RC.workcell.objects.find(o => o.id === 'obj_table');
const edges = PathTools.autoExtractObjectEdges(table.id);
assert.strictEqual(edges.length, 5);
assert.deepStrictEqual(edges[0], edges[4]);
assert.strictEqual(new Set(edges.map(p => p.x + ',' + p.y)).size, 4);
assert(edges.every(p => p.z === table.zBase + table.h));
PathTools.setCadCfg('standoff', 12);
const cad = PathTools.generateCadPathProg();
assert.strictEqual(cad.name, 'CAD_PATH');
assert.strictEqual(cad.points[1].z, edges[0].z + 12 + 110);
edges.forEach(({x, y, z}, i) => {
  const p = cad.points[i + 2];
  assert.deepStrictEqual([p.x, p.y, p.z], [x, y, z + 12]);
});
const preview = Scene3D.getInternals().worldGroup.children[0];
assert.strictEqual(preview.children.filter(line => line.isLine).length, 6);
PathTools.toggleMotionPreview(false);
assert.strictEqual(preview.children.length, 0);
PathTools.toggleMotionPreview(true);
assert.strictEqual(preview.children.length, 6);
assert.strictEqual(JSON.stringify(RC.pregs), initialPositions, 'CAD path modified position registers');

// TEST C: validate every sample and generated program before and after LS -> TP -> LS.
const names = Object.keys(RC.programs);
for (const name of ['MAIN', 'JOB_HOME', 'JOB_01', 'JOB_02', 'JOB_03', 'GRIPPER_ON', 'GRIPPER_OFF',
  'CIRCLE_ARC', 'SQUARE_TRACE', 'CAD_PATH']) assert(names.includes(name), 'Missing program ' + name);
for (const name of names) {
  const prog = RC.programs[name];
  assert.strictEqual(RC.validateProgram(prog), null, name + ' failed validation');
  const { bytes } = FanucTpCodec.lsToTp(App.exportLS(name));
  assert(bytes.length > (prog.lines.length ? 80 : 64), name + ' produced a truncated TP file');
  const { ls } = FanucTpCodec.tpToLs(bytes);
  assert.strictEqual(ls.split(/\r?\n/)[0].replace(/\s+/g, ' '), '/PROG ' + name);
  const parsed = LSParser.parse(ls);
  assert(parsed.ok, parsed.error);
  assert.strictEqual(RC.validateProgram(parsed.prog), null, name + ' failed after round trip');
  assert.strictEqual(parsed.prog.lines.length, prog.lines.length, name + ' lost instructions');
  assert.deepStrictEqual(Object.keys(parsed.prog.points), Object.keys(prog.points), name + ' lost positions');
  if (name === cad.name) {
    const moves = parsed.prog.lines.filter(l => l.t === 'MOVE');
    assert.deepStrictEqual(Array.from(moves, l => l.mt + l.pos.i), ['J1','L2','L3','L4','L5','L6','L1']);
    for (const id of Object.keys(cad.points)) {
      const p = parsed.prog.points[id], q = cad.points[id];
      assert.deepStrictEqual([p.x, p.y, p.z], [q.x, q.y, q.z]);
    }
  }
}

// TEST D: a 35-degree Offset,PR[] rotates the target before translating it.
const offset = {init:true, rep:'C', x:30, y:-20, z:7, w:0, p:0, r:35};
const before = RC.pregs[50];
RC.pregs[50] = offset;
const target = RC.pointWorldT(cad, {k:'P', i:2}, {opts:[{k:'OFFSET_PR', i:50}]}, false);
assert(target.T, 'Position register offset could not be resolved');
const a = offset.r * Math.PI / 180, p = cad.points[2];
const expected = [p.x * Math.cos(a) - p.y * Math.sin(a) + offset.x,
  p.x * Math.sin(a) + p.y * Math.cos(a) + offset.y, p.z + offset.z];
assert(Math.hypot(...expected.map((v,i) => v - target.T.p[i])) < 0.2, 'Rotated offset missed its target');
RC.pregs[50] = before;

// TEST E: each casting must attach to all six joints and the fixed base.
// Check both the home pose and a point well outside each model's workspace.
const initialModel = K.getModel();
for (const id of ['M20ID_35', 'M20IB_25', 'LRMATE_200ID_7L', 'LRMATE_200ID_7L_INV',
  'LRMATE_200ID_7L_WALL', 'LRMATE_200ID_7L_WALL_REV', 'ARCMATE_120ID_35']) assert(K.MODELS[id], 'Missing robot model ' + id);
for (const model of Object.values(K.MODELS)) {
  K.setModel(model.id);
  const links = Array.from({length:7}, () => new THREE.Group());
  sandbox.buildRobotCastings(model, links);
  for (const [axis, link] of links.entries()) {
    const bounds = new THREE.Box3().setFromObject(link);
    assert(!bounds.isEmpty() && [...bounds.min.toArray(), ...bounds.max.toArray()].every(Number.isFinite),
      model.id + ' missing or invalid link ' + axis);
  }
  const pose = K.fk(model.homeJoints);
  const home = K.ik(pose.pos, pose.wpr, model.homeJoints);
  assert(home.ok && home.joints.every((j, i) => Math.abs(j - model.homeJoints[i]) < 0.001),
    model.id + ' FK/IK home mismatch');
  const far = K.ik({x:5000, y:0, z:0}, pose.wpr, model.homeJoints);
  assert(!far.ok && far.error.startsWith('MOTN-018'), model.id + ' failed reach check');
  // A wrist behind the shoulder and either elbow must survive Cartesian
  // round trips, including the extended arm and J5 singularity.
  const ext = Math.atan2(model.dim.d4, model.dim.a3) * 180 / Math.PI;
  const tf = { x: 0, y: 0, z: 145, w: 0, p: 0, r: 0 };
  for (const j of [[0, 0, 90, 0, -90, 0], [20, 0, ext, 0, -90, 0],
    [15, 0, ext - 0.5, 0, -90, 0], [20, 0, ext + 3, 37, 0, -25],
    [30, -5, 90, 15, 0.001, 210], [0, 0, 0, -185, -90, 210]]) {
    const p = K.fk(j, tf);
    for (const cfg of [null, K.getConfigString(j)]) {
      const q = K.ik(p.pos, p.wpr, j, tf, cfg);
      assert(q.ok && q.joints.every((v, i) => Math.abs(v - j[i]) < 0.00001), model.id + ' ' + j + ' ' + cfg);
    }
  }
  // At a straight wrist the requested turns may rule out the seed J4.
  const turned = [0, 0, 0, -185, 0, 210], desired = K.fk(turned, tf);
  const config = K.getConfigString(turned);
  const solution = K.ik(desired.pos, desired.wpr, model.homeJoints, tf, config);
  assert(solution.ok && K.getConfigString(solution.joints) === config, model.id + ' singular wrist turns');
  const actual = K.fk(solution.joints, tf).Ttcp;
  assert(actual.R.flat().every((v,i) => Math.abs(v - desired.Ttcp.R.flat()[i]) < 1e-8));
  const up = [0, 0, 90, 0, -90, 0];
  const a = K.fk(up, tf), target = { ...a.pos, x: a.pos.x + 1 };
  const b = K.ik(target, a.wpr, up, tf);
  assert(b.ok && b.joints.every((v, i) => Math.abs(v - up[i]) < 1), model.id + ' 1 mm jog flipped joint');
  assert(Math.abs(K.fk(b.joints, tf).pos.x - target.x) < 1e-6);
  const extended = [0, 0, ext, 0, -90, 0];
  const full = K.fk(extended, tf);
  assert(!K.ik({ ...full.pos, z: full.pos.z + 0.1 }, full.wpr, extended, tf).ok, 'extended beyond reach');
  if (model.coupledJ3) {
    const ref = K.fk([17, 30, -20, 45, -55, 60]);
    const xyzWpr = [ref.pos.x, ref.pos.y, ref.pos.z, ref.wpr.w, ref.wpr.p, ref.wpr.r];
    const expected = [686.702229, 161.490428, 211.054284, 150.457710, 31.665883, 90.285191];
    assert(xyzWpr.every((v, i) => Math.abs(v - expected[i]) < 1e-5), model.id + ' UF0 UT0');
  }
}
K.setModel(initialModel.id);

// TEST F: switching tools replaces the torch dimensions, keeping the original TCP.
const tool = JSON.stringify(RC.tool());
App.wcSetGripType('torch');
assert.strictEqual(RC.workcell.gripper.type, 'torch');
App.wcSetGripType('parallel2');
const grip = RC.workcell.gripper;
assert.deepStrictEqual([grip.type, grip.length, grip.width, grip.depth], ['parallel2',145,84,48]);
assert.strictEqual(JSON.stringify(RC.tool()), tool, 'Changing visual gripper modified UTOOL');

// TEST G: PLC command, acknowledgement and stop must reach the robot registers.
plc.setLink(true);
plc.toggleM100(true);
assert.strictEqual(RC.io.DI[1], 1);
assert.strictEqual(RC.regs[160].v, 11);
RC.regs[180].v = 11;
plc.scan();
plc.scan();
assert.strictEqual(plc.state.D[10], 11);
assert.strictEqual(plc.state.D[100], 15);
assert.strictEqual(RC.regs[160].v, 12);
plc.toggleM100(false);
assert.strictEqual(RC.io.DI[1], 0);
assert.strictEqual(RC.regs[160].v, 0);
plc.deactivate();

// TEST H: fast keyboard smoke check. verify_disp.js covers real DOM interactions.
TP.handleKey('DISP');
TP.handleNum('3');
assert.strictEqual(TP.ui.layout, 'triple');
for (const index of [1, 2, 0]) {
  TP.handleKey('DISP');
  assert.strictEqual(TP.ui.focus, index);
}
assert.strictEqual(JSON.stringify(RC.pregs), initialPositions, 'Panel operations modified position registers');
console.log(`PASS verify_v10: ${names.length} LS/TP round trips, ${Object.keys(K.MODELS).length} models, reach, CAD paths, PR offsets, shell, gripper, PLC and DISP.`);
