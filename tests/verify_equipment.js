'use strict';
// Browser regression test for the same single-file build users open offline.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--enable-unsafe-swiftshader']
  });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const file = process.argv[2] || path.join(__dirname, '../dist/fanuc-roboguide.html');
    await page.goto(pathToFileURL(file).href);
    await page.waitForFunction(() => Scene3D.getInternals().renderer.info.render.calls > 0);
    await page.evaluate(() => {
      function check(ok, message) { if (!ok) throw new Error(message); }
      const near = (a, b) => Math.abs(a - b) < 0.000001;
      const scene = Scene3D.getInternals;
      const support = () => scene().worldGroup.getObjectByName('Robot support');
      const bounds = root => {
        root.updateWorldMatrix(true, true);
        const toLocal = root.matrixWorld.clone().invert(), box = new THREE.Box3();
        root.traverse(mesh => {
          if (!mesh.isMesh || !mesh.material.visible) return;
          const geo = mesh.geometry;
          check(geo.attributes.normal.array.every(Number.isFinite), 'invalid surface normals');
          geo.computeBoundingBox();
          box.union(geo.boundingBox.clone().applyMatrix4(toLocal.clone().multiply(mesh.matrixWorld)));
        });
        return box;
      };
      for (const m of Object.values(Kinematics.MODELS)) {
        App.setRobotModel(m.id);
        const [table, post] = RobotCtrl.workcell.objects;
        check(table.zBase === m.floorZ && post.zBase === m.floorZ, 'floating cell ' + m.id);
        check(!Scene3D.testPoseCollision(m.homeJoints), 'collision on startup ' + m.id);
        const hardware = bounds(support());
        check(near(hardware.min.z, m.floorZ / 1000), 'raised mount ' + m.id);
        if (!m.inverted && !m.wallMount) check(near(hardware.max.z, m.baseZ0 / 1000), 'mount offset ' + m.id);
      }
      // Even a single edit must keep the example from replacing a saved cell.
      const cell = RobotCtrl.workcell;
      cell.gripper.width += 1;
      const edited = JSON.stringify(cell);
      App.setRobotModel('LRMATE_200ID_7L');
      check(JSON.stringify(RobotCtrl.workcell) === edited, 'edited gripper reset');
      Object.assign(cell, { hidePedestal: true, floorZ: -958 });
      Object.assign(cell.objects[0], { rz: 15, x: 550 });
      const custom = JSON.stringify(cell);
      App.setRobotModel('M20IB_25');
      check(JSON.stringify(RobotCtrl.workcell) === custom && !support(), 'custom installation changed');
      App.wcSelectObj('obj_pallet');
      App.wcDupSel();
      check(cell.objects.at(-1).asset === 'fixture', 'duplicated fixture lost its geometry');
      App.wcSelectObj('obj_pillar');
      App.wcApplyDist(true);
      check(cell.objects.at(-1).asset === 'pillar', 'spaced copy lost its geometry');

      // Test both rectangular and round picks on decorated surfaces. Decorative
      // fasteners, springs and mesh should never capture the ray.
      cell.objects = [];
      cell.parts = [];
      Scene3D.applyWorkcell(cell);
      for (const kind of ['table', 'conveyor', 'fence', 'pallet', 'pillar']) {
        V10Shell.quickDropAsset(kind, { x: 100, y: 110 });
        const obj = cell.objects.at(-1);
        check(obj.asset === kind, 'lost asset variant ' + kind);
        Object.assign(obj, { name: 'Renamed', rz: 27, rx: 15, opacity: 0.52 });
        Scene3D.rebuildObjects();
        const root = scene().getCustomObjGroup().children.at(-1);
        const size = bounds(root).getSize(new THREE.Vector3());
        const round = kind === 'pillar';
        check(near(size.x, (round ? obj.dia : obj.w) / 1000) &&
          near(size.y, (round ? obj.dia : obj.d) / 1000) &&
          near(size.z, obj.h / 1000), 'visual envelope ' + kind + ': ' + size.toArray());
        let batches = 0;
        root.traverse(m => {
          if (!m.isMesh || !m.material.visible) return;
          ++batches;
          check(m.material.transparent && m.material.opacity === 0.52, 'opacity ' + kind);
        });
        check(batches > 0 && batches <= 2, 'unexpected draw calls ' + kind);
        const center = root.getWorldPosition(new THREE.Vector3());
        const start = root.localToWorld(new THREE.Vector3(0, 0, 2));
        const [hit] = new THREE.Raycaster(start, center.sub(start).normalize()).intersectObject(root, true);
        check(hit?.object.userData.objId === obj.id, 'selection ' + kind);
        check(hit.object.userData.pickShape.kind === (round ? 'cylinder' : 'box'), 'pick type ' + kind);
        check(near(root.worldToLocal(hit.point.clone()).z, obj.h / 2000), 'top plane ' + kind);
        check(Scene3D.analyzeSurfaceFeature(hit).kind === 'face', 'lost top snap ' + kind);
        if (round) {
          const p = root.localToWorld(new THREE.Vector3(1, 0, 0));
          const dir = root.getWorldPosition(new THREE.Vector3()).sub(p).normalize();
          const [wall] = new THREE.Raycaster(p, dir).intersectObject(root, true);
          check(Scene3D.analyzeSurfaceFeature(wall).kind === 'cylinder', 'lost cylinder axis');
        }
      }
      for (const type of ['parallel2', 'vacuum1', 'vacuum4', 'pointer', 'torch', 'box', 'cylinder', 'none']) {
        App.wcSetGripType(type);
        const tool = scene().j6G.getObjectByName('EOAT');
        if (type === 'none') {
          check(!tool.children.length, 'tool not removed');
          continue;
        }
        const extent = bounds(tool);
        check(near(extent.min.x, 0) && near(extent.max.x, cell.gripper.length / 1000), 'tool length ' + type);
        Scene3D.setGripperState(false);
        const left = tool.getObjectByName('Jaw L'), right = tool.getObjectByName('Jaw R');
        const gap = left && left.position.y - right.position.y;
        Scene3D.setGripperState(true);
        if (type === 'parallel2') {
          check(left.position.y > 0 && near(left.position.y, -right.position.y) && gap > left.position.y * 2, 'jaw stroke');
        } else if (type.startsWith('vacuum')) {
          const cups = tool.children.filter(m => m.name === 'Suction cup');
          check(cups.length === Number(type.at(-1)) && cups.every(c => c.material.emissiveIntensity > 0), 'suction ' + type);
          Scene3D.setGripperState(false);
          check(cups.every(c => c.material.emissiveIntensity === 0), 'release ' + type);
        }
      }
    });
    assert.deepEqual(errors, []);
    console.log('Equipment, supports, preserved custom cells, snap faces and tool motion OK');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
