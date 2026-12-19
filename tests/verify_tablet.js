'use strict';
// Run the built offline simulator and Three.js with a deterministic animation
// clock. Count renders and trace objects, without assuming a device GPU speed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function load(file, touch) {
  const elements = new Map(), pending = [];
  let now = 0;
  function element() {
    return Object.assign(new EventTarget(), {
      clientWidth: 610, clientHeight: 690, value: '1', style: {}, dataset: {},
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      appendChild() {}, setAttribute() {}, querySelectorAll: () => [], querySelector: () => null,
      getContext: () => ({ fillRect() {}, fillText() {} })
    });
  }
  const get = id => {
    if (!elements.has(id)) elements.set(id, element());
    return elements.get(id);
  };
  const document = Object.assign(element(), {
    hidden: false, body: element(), documentElement: element(),
    getElementById: get, createElement: element
  });
  const ctx = vm.createContext({
    console, document, TextEncoder, TextDecoder, innerWidth: 1180, innerHeight: 820,
    navigator: { maxTouchPoints: touch ? 5 : 0 }, devicePixelRatio: 2,
    matchMedia: () => ({ matches: false }), addEventListener() {},
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    setTimeout() {}, clearTimeout() {}, performance: { now: () => now },
    requestAnimationFrame: fn => pending.push(fn),
    ResizeObserver: class {
      constructor(fn) { this.fn = fn; }
      observe(target) { target.resize = () => this.fn([{ target, contentRect: {
        width: target.clientWidth, height: target.clientHeight
      } }]); }
    }
  });
  ctx.window = ctx;
  const html = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  for (const [, code] of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
    vm.runInContext(code, ctx, { filename: file });
  }
  const { rc, view, K, THREE, App, TP, V10Shell } = vm.runInContext(
    '({ rc: RobotCtrl, view: Scene3D, K: Kinematics, THREE, App, TP, V10Shell })', ctx);
  THREE.WebGLRenderer = class {
    constructor(options) {
      this.options = options;
      this.domElement = element();
      this.shadowMap = {};
      this.frames = 0;
    }
    setPixelRatio(value) { this.ratio = value; }
    getPixelRatio() { return this.ratio; }
    setSize(w, h) { this.width = w; this.height = h; }
    render(scene, camera) {
      scene.updateMatrixWorld();
      camera.updateMatrixWorld();
      this.frames++;
    }
  };
  rc.load();
  view.init();
  view.applyWorkcell(rc.workcell);
  view.updateRobotPose(rc.state.joints);
  TP.openScreen('SELECT');
  if (file.startsWith('mobile/')) vm.runInContext('MobileDemo.loadExample()', ctx);
  const canvas = get('canvas-container');
  const { renderer, camera, robotFrameGroup } = view.getInternals();
  const tick = rc.tick;
  let ticks = 0;
  rc.tick = dt => { ++ticks; tick(dt); };
  function advance(count = 1) {
    const before = renderer.frames, startTicks = ticks;
    for (let i = 0; i < count; ++i) {
      now += 1000 / 60;
      pending.splice(0).forEach(fn => fn(now));
    }
    assert.equal(ticks - startTicks, count, 'controller tick lost or duplicated');
    return renderer.frames - before;
  }
  assert.equal(advance(), 1, 'initial draw');
  return { rc, view, renderer, camera, canvas, document, advance, robotFrameGroup, K, THREE, App, TP, V10Shell };
}

function testDemo({ rc, view, V10Shell, advance }) {
  const home = rc.state.joints.slice();
  assert.equal(rc.state.selProg, 'DEMO_01');
  V10Shell.runSelectedProgram();
  const seen = new Set();
  let moves = 0;
  for (let i = 0; i < 3000 && rc.state.progStatus === 'RUNNING'; ++i) {
    seen.add(rc.ex.idx);
    const previous = rc.state.joints.slice();
    const draws = advance();
    if (rc.state.joints.some((value, j) => Math.abs(value - previous[j]) > 1e-8)) {
      ++moves;
      assert.equal(draws, 1, 'missed an interpolated pose');
    }
  }
  assert(moves > 5 && seen.has(5), 'did not complete all five demo moves');
  assert.equal(rc.state.progStatus, 'ABORTED');
  assert.equal(rc.fault(), false);
  assert.deepEqual(rc.state.joints, home);
  assert(advance(60) <= 1, 'kept redrawing after the demo finished');
  view.clearTrace();
  advance();
}

function testTablet(file) {
  const app = load(file, true);
  const { rc, view, renderer, camera, canvas, document, advance, robotFrameGroup } = app;
  assert(renderer.ratio > 0 && renderer.ratio <= 1.25, file + ' tablet pixel ratio');
  assert.equal(renderer.options.antialias, false);
  assert.equal(renderer.shadowMap.enabled, false);
  const idle = advance(60);
  assert(idle <= 1, file + ' redrew ' + idle + ' times in 60 idle ticks');
  if (file.startsWith('mobile/')) testDemo(app);
  function draw(label, action) {
    action();
    assert.equal(advance(), 1, label + ' did not redraw');
    assert.equal(advance(), 0, label + ' kept redrawing');
  }
  draw('camera', () => { view.setCameraPreset('front'); view.zoomBy(0.1); });
  draw('large viewport', () => { canvas.clientWidth = 1366; canvas.resize(); });
  assert(renderer.width * renderer.height * renderer.ratio ** 2 <= 900001, 'pixel budget exceeded');
  draw('resize', () => { canvas.clientWidth = 780; canvas.resize(); });
  assert.equal(camera.aspect, 780 / canvas.clientHeight);
  draw('visible joints', () => { rc.state.joints[0] += 1; });
  draw('workcell', () => view.rebuildObjects());
  draw('gripper', () => view.setGripperState(true));
  draw('option', () => view.toggleOption('envelope'));
  draw('tool frame', () => view.updateFrames(null, { ...rc.tool(), z: 200 }));
  draw('restore tool frame', () => view.updateFrames(null, rc.tool()));
  draw('theme', () => view.setThemeColors(true));
  draw('WebGL context restored', () => renderer.domElement.dispatchEvent(new Event('webglcontextrestored')));

  canvas.clientHeight = 0;
  canvas.resize();
  view.zoomBy(-0.1);
  assert.equal(advance(3), 0, 'drew hidden viewport');
  draw('show viewport', () => { canvas.clientHeight = 690; canvas.resize(); });
  document.hidden = true;
  document.dispatchEvent(new Event('visibilitychange'));
  view.setCameraPreset('top');
  assert.equal(advance(), 0, 'drew hidden document');
  draw('show document', () => {
    document.hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
  });

  // Each one-degree move in the default pose lies inside the trace thresholds.
  const pose = (angle, type) => {
    rc.state.joints[0] = angle;
    view.updateRobotPose(rc.state.joints, type);
  };
  pose(0, 'J'); pose(1, 'J');
  pose(1, null); // lift the pen between runs
  pose(3, 'L'); pose(4, 'L');
  function lines() {
    const result = [];
    robotFrameGroup.traverse(obj => { if (obj.isLine) result.push(obj); });
    return result;
  }
  const initialLines = lines();
  const traces = initialLines.filter(obj => obj.isLineSegments);
  assert.equal(traces.length, 1, 'expected one trace buffer');
  const trace = traces[0], geometry = trace.geometry;
  assert.equal(geometry.drawRange.count, 4, 'connected two separate runs');
  assert.equal(trace.material.vertexColors, true);
  const { color, position } = geometry.attributes;
  assert.notDeepEqual(color.array.slice(0, 3), color.array.slice(6, 9), 'J and L colors lost');
  for (let i = 0; i < 1405; i++) pose(i % 2, 'C');
  assert.equal(geometry.drawRange.count, 2800, 'expected 1400 trace segments');
  assert.equal(lines().length, initialLines.length, 'trace added more drawing objects');
  assert(color.array.every((v, i) => v === color.array[i % 3]), 'old colors survived trace wrap');
  assert.equal(geometry.attributes.position, position, 'reallocated trace positions');
  assert.equal(geometry.attributes.color, color, 'reallocated trace colors');
  assert(trace.parent, 'replaced trace object');
  assert.equal(advance(), 1);
  draw('clear trace', () => view.clearTrace());
  assert.equal(geometry.drawRange.count, 0);
  pose(3, 'J');
  assert.equal(geometry.drawRange.count, 0, 'joined cleared trace to new run');
  console.log('PASS', file, { idleRendersPer60Ticks: idle, pixelRatio: renderer.ratio });
}

module.exports = { load };
if (require.main === module) {
  const desktop = 'dist/fanuc-roboguide.html';
  const pc = load(desktop, false).renderer;
  assert.equal(pc.ratio, 2);
  assert.equal(pc.options.antialias, true);
  assert.equal(pc.shadowMap.enabled, true);
  testTablet(desktop);
  testTablet('mobile/index.html');
  testTablet('mobile/touch.html');
}
