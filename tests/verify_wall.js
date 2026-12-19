'use strict';
const assert = require('node:assert/strict');
const { load } = require('./verify_tablet.js');

// Synthetic LR Mate 200iD/7L reference poses in pendant WORLD, with UF0 and
// a 145 mm tool along flange Z. Keep the Cartesian fixtures independent of
// the simulator's FK so matching forward/inverse mistakes cannot cancel.
const samples = [
  [[15, -45, 60, 0, -60, 0], [138.670, 37.157, 692.358, 0, -90, -165], 'N U B'],
  [[15, 70, -25, 0, -90, 0], [737.790, 197.690, -199.209, -180, 25, 15], 'N U T'],
  [[0, 15, -47, 30, 47, 50], [684.794, 82.277, 126.673, 94.077, -19.969, 110.105], 'F U T'],
  [[0, 50, -80, 5, 65, 0], [711.029, 17.773, -183.084, 176.661, -74.938, 8.149], 'F U T'],
  [[0, 15, -47, 0, 47, 0], [700.917, 0, 141.709, 0, -90, -180], 'F U T'],
  [[0, 0, 0, 0, -90, 0], [470, 0, 250, 180, 0, 0], 'N U T']
];

const wall = 'LRMATE_200ID_7L_WALL';
const { rc, view, K, THREE } = load('dist/fanuc-roboguide.html', false);
Object.assign(rc.state, { uframe: 0, utool: 1, mode: 'T1', tpEnabled: true, shiftLatched: true,
  autoDeadman: true, coord: 'JOINT' });
Object.assign(rc.tool(), { x: 0, y: 0, z: 145, w: 0, p: 0, r: 0 });

function mount(id) {
  rc.abortProgram(true);
  rc.setRobotModel(id);
  assert.equal(K.getModel().id, id);
  view.applyWorkcell(rc.workcell);
  rc.reset();
}

function near(actual, expected, label) {
  assert.equal(actual.length, expected.length);
  expected.forEach((v, i) => assert(Math.abs(actual[i] - v) < 0.002,
    label + ' [' + i + '] expected ' + v + ', got ' + actual[i]));
}

function move(id) {
  assert(rc.moveDirectTo(null, 'PR', id, 'J', 100), 'PR[' + id + '] rejected');
  for (let i = 0; i < 1200 && rc.state.progStatus === 'RUNNING'; i++) rc.tick(0.05);
  assert.notEqual(rc.state.progStatus, 'RUNNING', 'PR[' + id + '] timed out');
  assert.equal(rc.state.lastMsg, null, 'PR[' + id + '] raised an alarm');
}

for (const [index, [joints, [x, y, z, w, p, r], placement]] of samples.entries()) {
  mount(wall);
  const id = index + 1, cfg = placement + ', 0, 0, 0';
  const source = { init: true, rep: 'C', x, y, z, w, p, r, cfg };
  rc.pregs[id] = { ...source };
  move(id);
  near(rc.state.joints, joints, 'PR[' + id + '] joints');
  const reached = Array.from(rc.state.joints);
  for (const direction of [1, -1, 1]) {
    const model = direction === 1 ? wall : wall + '_REV';
    if (K.getModel().id !== model) mount(model);
    assert.deepEqual(Array.from(rc.state.joints), reached, 'plate rotation changed joints');
    assert.deepEqual(rc.pregs[id], source, 'plate rotation or move changed PR[' + id + ']');
    assert.equal(rc.cfgString(), cfg);
    near(rc.curTcp().p, [x, y, z], model + ' controller WORLD');
    const { tcpTriad, robotFrameGroup, worldGroup } = view.getInternals();
    const tcp = tcpTriad.getWorldPosition(new THREE.Vector3());
    near(robotFrameGroup.worldToLocal(tcp.clone()).multiplyScalar(1000).toArray(),
      [x, y, z], model + ' drawn WORLD');
    near(worldGroup.worldToLocal(tcp).multiplyScalar(1000).toArray(),
      [z + 330, direction * y, -direction * x], model + ' cell');
    // Equivalent WPR triples occur at P = ±90°. Compare orientations instead.
    const q = robotFrameGroup.getWorldQuaternion(new THREE.Quaternion()).invert()
      .multiply(tcpTriad.getWorldQuaternion(new THREE.Quaternion()));
    const rad = Math.PI / 180;
    const expected = new THREE.Quaternion().setFromEuler(new THREE.Euler(w * rad, p * rad, r * rad, 'ZYX'));
    assert(q.angleTo(expected) < 0.002 * rad, model + ' tool orientation');
  }
}

// J3 is below -70° on the pendant, but the mechanical angle is -30°.
mount(wall);
const jointPR = { init: true, rep: 'J', j: [0, 50, -80, 5, 65, 0] };
rc.pregs[7] = structuredClone(jointPR);
move(7);
near(rc.state.joints, jointPR.j, 'joint PR');
for (let i = 0; i < 6; i++) {
  const before = rc.state.joints[i];
  rc.startJog(i, -1);
  rc.tick(0.05);
  rc.stopJog();
  assert(rc.state.joints[i] < before, 'J' + (i + 1) + ' blocked after valid joint PR');
  assert.equal(rc.state.lastMsg, null);
}
assert.deepEqual(rc.pregs[7], jointPR);

// A bad PR must not strand the robot outside the standard J1 travel.
mount(wall);
const invalid = { init: true, rep: 'J', j: [180, 15, -32, 0, 47, 0] };
rc.pregs[8] = structuredClone(invalid);
const before = Array.from(rc.state.joints);
assert.equal(rc.moveDirectTo(null, 'PR', 8, 'J', 100), false);
assert.equal(rc.state.lastMsg.code, 'MOTN-017');
assert.equal(rc.ex.motion, null);
rc.tick(0.05);
assert.deepEqual(Array.from(rc.state.joints), before);
assert.deepEqual(rc.pregs[8], invalid);
assert.equal(rc.fault(), false);
rc.startJog(1, -1);
rc.tick(0.05);
rc.stopJog();
assert(rc.state.joints[1] < before[1], 'rejected direct move blocked a valid jog');

// Ensure legacy snapshots migrate the last displayed pose exactly once.
// Neither controller records nor input backup arrays are legacy display data.
const legacy = JSON.parse(JSON.stringify(rc.snapshot()));
delete legacy.pendantAxes;
legacy.st.joints = [0, 15, -32, 13, 47, -11];
const expected = [0, 15, -47, -13, 47, 11];
assert(rc.restore(legacy));
near(rc.state.joints, expected, 'legacy live joints');
assert.deepEqual(legacy.st.joints, [0, 15, -32, 13, 47, -11]);
assert(rc.restore(JSON.parse(JSON.stringify(rc.snapshot()))));
near(rc.state.joints, expected, 'double migration');
assert.deepEqual(rc.pregs[8], invalid);
const stuck = JSON.parse(JSON.stringify(rc.snapshot()));
stuck.st.joints[0] = 180;
assert(rc.restore(stuck));
near(rc.state.joints, K.getModel().homeJoints, 'invalid saved pose recovery');
assert.deepEqual(rc.pregs[8], invalid);

// A float32 VR limit can be a few millionths of a degree over nominal.
const rawJ = [0, 15, -47, 0, 47, Math.fround(Math.PI * 2) * 180 / Math.PI];
rc.pregs[9] = { init: true, rep: 'J', j: rawJ };
assert.equal(rc.pointWorldT(null, { k: 'PR', i: 9 }).joints[5], 360);
assert(rawJ[5] > 360);
rc.pregs[10] = { init: true, rep: 'C', vrConfigRaw: 4 };
assert.equal(rc.pointWorldT(null, { k: 'PR', i: 10 }).err[0], 'INTP-310');
assert.equal(K.invalidAxis([0, 100, 114, 0, 0, 0]), 3);
assert.equal(K.invalidAxis([0, 50, -80, 0, 0, 0]), 0);

// A rotated and translated user frame is applied exactly once to Cartesian PR.
mount(wall);
Object.assign(rc.userFrames[2], { x: 100, y: 20, z: -10, w: 0, p: 0, r: 90 });
rc.state.uframe = 2;
rc.pregs[11] = { init: true, rep: 'C', x: -20, y: -370, z: 260, w: 180, p: 0, r: -90, cfg: 'N U T, 0, 0, 0' };
move(11);
near(rc.state.joints, [0, 0, 0, 0, -90, 0], 'UF2 Cartesian PR');
near(rc.curTcp().p, [470, 0, 250], 'UF2 WORLD transform');
near(rc.pointWorldT(null, { k: 'PR', i: 7 }).joints, jointPR.j, 'joint PR must ignore UF');
console.log('PASS verify_wall: six Cartesian PRs, both wall mounts, coupled J3, six jog axes, limits, restore and user frames.');
