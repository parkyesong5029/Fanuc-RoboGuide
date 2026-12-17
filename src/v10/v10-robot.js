/**
 * Visual skins for the offline workcell. Approximate cast profiles, not collision
 * hulls or vendor CAD. References: FANUC product photographs of the M-20iB/25,
 * M-20iD/35, ARC Mate 120iD/35 and LR Mate 200iD/7L.
 *
 * Each link gets a local drawing space. Dimensions below are in millimetres at
 * M-20 scale; the compact family uses slimmer castings and its own pivot spans.
 * Nothing here changes the parent transforms or the flange/TCP convention.
 */
function buildRobotCastings(model, links) {
  const compact = model.id.startsWith('LRMATE_');
  const curved = model.id === 'M20ID_35' || model.id === 'ARCMATE_120ID_35';
  const scale = compact ? 0.56 : 1;
  const [base, waist, arm, head, roll, pitch, flange] = links.map(link => {
    const skin = new THREE.Group();
    skin.name = (link.name || 'Base') + ' casting';
    skin.scale.setScalar(scale / 1000);
    link.add(skin);
    return skin;
  });
  const { d1, a1, a2, a3, d4, d6 } = model.dim;
  const mount = model.baseZ0 / scale;
  const shoulder = a1 / scale, span = a2 / scale;
  const neck = a3 / scale, reach = d4 / scale, nose = d6 / scale;
  const pi = Math.PI;
  const enamel = (color, roughness, metalness = 0.05) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const yellow = enamel(curved ? 0xffae00 : 0xff8d00, 0.29);
  const edge = enamel(curved ? 0xd78a00 : 0xd87c01, 0.38);
  const graphite = enamel(0x22262a, 0.42, 0.38);
  const seal = enamel(0x0b0c0e, 0.55);
  const steel = enamel(0x9aa2a9, 0.3, 0.56);
  const darkSteel = enamel(0x35383a, 0.3, 0.46);

  function part(parent, geometry, material, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  // Revolved housings. Positive end is the top radius, along the named axis.
  function hub(parent, material, axis, x, y, z, radius, depth, top = radius) {
    const mesh = part(parent, new THREE.CylinderGeometry(top, radius, depth, 48), material, x, y, z);
    if (axis === 'X') mesh.rotation.z = -pi / 2;
    if (axis === 'Z') mesh.rotation.x = pi / 2;
    return mesh;
  }

  // Cast the profile in XZ and round both rims, keeping the outside width
  // exact so the covers, gaskets and nameplates meet the machined faces.
  function cast(parent, material, shape, width, fillet, x, y, z) {
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: width - 2 * fillet, bevelThickness: fillet, bevelSize: fillet,
      bevelSegments: 5, curveSegments: 12, steps: 1
    });
    geo.translate(0, 0, fillet - width / 2);
    geo.rotateX(pi / 2);
    // ExtrudeGeometry duplicates every triangle vertex. Weld the untextured
    // casting before computing normals so bevels don't look like polygons.
    const vertices = new Map(), xyz = [], indices = [];
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const p = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      const key = p.map(v => Math.round(v * 1000)).join(',');
      if (!vertices.has(key)) {
        vertices.set(key, xyz.length / 3);
        xyz.push(...p);
      }
      indices.push(vertices.get(key));
    }
    geo.dispose();
    const smooth = new THREE.BufferGeometry();
    smooth.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
    smooth.setIndex(indices);
    smooth.computeVertexNormals();
    return part(parent, smooth, material, x, y, z);
  }

  function cover(parent, material, x, y, z, length, width, height, r) {
    const w = length / 2 - r, h = height / 2 - r;
    const shape = new THREE.Shape();
    shape.moveTo(-w, -h);
    shape.lineTo(w, -h);
    shape.lineTo(w, h);
    shape.lineTo(-w, h);
    shape.closePath();
    return cast(parent, material, shape, width, r, x, y, z);
  }

  // Round-ended casting with two different bearing diameters.
  function link(parent, material, x, y, z, dx, dz, r1, r2, width, fillet) {
    const len = Math.hypot(dx, dz);
    const shape = new THREE.Shape();
    shape.absarc(0, 0, r1 - fillet, pi / 2, 3 * pi / 2, false);
    shape.absarc(len, 0, r2 - fillet, -pi / 2, pi / 2, false);
    shape.closePath();
    const mesh = cast(parent, material, shape, width, fillet, x, y, z);
    mesh.rotation.y = -Math.atan2(dz, dx);
    return mesh;
  }

  // Instancing keeps a complete bolt circle to a single draw call.
  function screws(parent, axis, x, y, z, radius, count, size = 6, material = darkSteel) {
    const geo = new THREE.CylinderGeometry(size, size, size * 0.75, 6);
    const mesh = new THREE.InstancedMesh(geo, material, count);
    const matrix = new THREE.Matrix4();
    if (axis === 'X') matrix.makeRotationZ(-pi / 2);
    if (axis === 'Z') matrix.makeRotationX(pi / 2);
    for (let i = 0; i < count; i++) {
      const angle = 2 * pi * (i + 0.5) / count;
      const a = Math.cos(angle) * radius, b = Math.sin(angle) * radius;
      if (axis === 'X') matrix.setPosition(0, a, b);
      if (axis === 'Y') matrix.setPosition(a, 0, b);
      if (axis === 'Z') matrix.setPosition(a, b, 0);
      mesh.setMatrixAt(i, matrix);
    }
    mesh.position.set(x, y, z);
    parent.add(mesh);
  }

  function nameplate(parent, x, y, z, width, height, vertical) {
    const cv = document.createElement('canvas');
    cv.width = 768;
    cv.height = vertical ? 172 : 206;
    const ctx = cv.getContext('2d');
    ctx.textAlign = 'center';
    ctx.fillStyle = '#bf1c0c';
    if (vertical) {
      ctx.font = '900 164px Arial, sans-serif';
      ctx.fillText('FANUC', 384, 146);
    } else {
      ctx.fillStyle = '#171817';
      ctx.fillRect(0, 0, 768, 206);
      ctx.fillStyle = '#ffcb15';
      ctx.font = 'bold 63px Arial, sans-serif';
      ctx.fillText('FANUC   ROBOT', 384, 78);
      ctx.font = 'bold 91px Arial, sans-serif';
      ctx.fillText(model.name.split(' (')[0], 384, 177, 718);
    }
    const map = new THREE.CanvasTexture(cv);
    map.anisotropy = 4;
    const mat = new THREE.MeshBasicMaterial({ map, transparent: vertical, toneMapped: false });
    mat.addEventListener('dispose', () => map.dispose());
    const plate = part(parent, new THREE.PlaneGeometry(width, height), mat, x, y, z);
    plate.castShadow = plate.receiveShadow = false;
    plate.rotation.set(pi / 2, 0, y > 0 ? pi : 0, 'ZXY');
    if (vertical) plate.rotateZ(pi / 2);
  }

  // Fixed plinth, mounting ears, plug panel and turned J1 race.
  const raceZ = d1 / scale - 233;
  const columnH = raceZ - mount - 50;
  cover(base, graphite, 0, 0, mount + 15, 382, 366, 30, 9);
  cover(base, graphite, 0, 0, mount + 28 + columnH / 2, 294, 282, columnH, 22);

  for (const x of [-162, 162]) {
    for (const y of [-154, 154]) {
      hub(base, seal, 'Z', x, y, mount + 32, 18, 5);
      hub(base, darkSteel, 'Z', x, y, mount + 41, 12, 14);
    }
  }
  cover(base, seal, -166, 0, mount + 90, 74, 190, 115, 8);
  for (const y of [-52, 0, 52]) hub(base, steel, 'X', -207, y, mount + 94, 17, 14);
  cover(base, steel, 5, -146, mount + 73, 102, 11, 30, 2);
  hub(base, graphite, 'Z', 0, 0, raceZ - 18, 158, 40);
  hub(base, seal, 'Z', 0, 0, raceZ, 161, 12);
  hub(waist, edge, 'Z', 0, 0, -220, 163, 14);
  hub(waist, yellow, 'Z', 0, 0, -190, 168, 53, 154);
  screws(waist, 'Z', 0, 0, -161, 146, 12);

  // Cast shoulder yoke with a visible gap between the two bearing cheeks.
  link(waist, yellow, -38, 0, -144, shoulder + 34, -10, 64, 49, 304, 22);
  hub(waist, yellow, 'Y', shoulder, 0, 0, 133, 289);
  for (const side of [-1, 1]) {
    link(waist, yellow, -40, side * 139, -126, shoulder + 40, 126, 78, 147, 67, 17);
    hub(waist, edge, 'Y', shoulder, side * 173, 0, 124, 4);
    hub(waist, yellow, 'Y', shoulder, side * 181, 0, 122, 13);
    hub(waist, yellow, 'Y', shoulder, side * 192, 0, 98, 12);
    screws(waist, 'Y', shoulder, side * 189, 0, 108, 10, 6);
    screws(waist, 'Y', shoulder, side * 199, 0, 70, 6, 5);
  }

  if (model.id === 'ARCMATE_120ID_35') {
    // Exposed rear servo and red encoder cover distinguish the ARC Mate.
    cover(waist, graphite, -113, 22, 32, 151, 150, 151, 18);
    cover(waist, seal, -120, 22, 109, 116, 118, 17, 6);
    cover(waist, enamel(0xb71a0a, 0.38), -120, 22, 126, 107, 107, 29, 9);
  }

  // Hollow-arm iD models bow away from the wrist. The iB and LR Mate use
  // a straighter, waisted link with a shoulder flare and an elbow fork.
  const bow = curved ? 120 : 22;
  const half = curved ? 84 : 94;
  const profile = new THREE.Shape();
  profile.moveTo(-117, 3);
  profile.bezierCurveTo(-117, span * 0.2, -76 - bow * 1.6, span * 0.32, -76 - bow, span * 0.56);
  profile.bezierCurveTo(-76 - bow * 0.5, span * 0.78, -84, span * 0.8, -84, span);
  profile.absarc(0, span, 84, pi, 0, true);
  profile.bezierCurveTo(84, span * 0.78, 61 - bow * 0.65, span * 0.76, 61 - bow, span * 0.53);
  profile.bezierCurveTo(61 - bow * 1.4, span * 0.28, 117, span * 0.24, 117, 3);
  profile.absarc(0, 3, 117, 0, -pi, true);
  profile.closePath();
  cast(arm, yellow, profile, half * 2, 24, 0, 0, 0);
  for (const side of [-1, 1]) {
    hub(arm, edge, 'Y', 0, side * (half + 3), 0, 123, 9);
    hub(arm, yellow, 'Y', 0, side * (half + 10), 0, 119, 9);
    nameplate(arm, -bow - 5, side * (half + 0.9), span * 0.51, curved ? 222 : 253, 52, true);
    link(arm, yellow, -bow * 0.5, side * 76, span - 128, bow * 0.5, 128, 61, 103, 42, 13);
  }
  if (curved) {
    // Dress pack anchored on the moving J2 link, clear of both pivot faces.
    const path = new THREE.CatmullRomCurve3([
      [-45, -112, 142], [-206, -103, 192], [-239, -97, span * 0.46],
      [-194, -103, span * 0.75], [-133, -115, span - 88], [0, -138, span]
    ].map(v => new THREE.Vector3(...v)));
    part(arm, new THREE.TubeGeometry(path, 40, 12, 10, false), seal, 0, 0, 0);
    for (const t of [0.2, 0.66]) {
      const p = path.getPoint(t);
      cover(arm, darkSteel, p.x + 12, p.y, p.z, 62, 37, 20, 6);
    }
  }

  // Offset J3 gearbox: rounded teardrop covers on both sides, an inspection
  // hatch on top, and an annular seal at the start of the rotating barrel.
  const offset = curved ? -85 : -61;
  hub(head, yellow, 'Y', 0, 0, 0, 109, 237);
  link(head, yellow, offset, 0, neck, 184 - offset, 0, 135, 105, 215, 33);
  for (const side of [-1, 1]) {
    link(head, yellow, 0, side * 112, 0, offset, neck, 98, 129, 57, 13);
    link(head, edge, 0, side * 141, 0, offset, neck, 86, 117, 4, 1);
    link(head, yellow, 0, side * 147, 0, offset, neck, 84, 115, 10, 3);
    screws(head, 'Y', offset, side * 153, neck, 99, 8, 5);
    screws(head, 'Y', 0, side * 153, 0, 66, 6, 5);
  }
  cover(head, edge, 16, 0, neck + 122, 143, 115, 10, 4);
  cover(head, yellow, 16, 0, neck + 127, 140, 113, 10, 4);
  hub(head, yellow, 'X', 194, 0, neck, 109, 75, 100);
  hub(head, seal, 'X', 234, 0, neck, 93, 10);
  hub(head, edge, 'X', 242, 0, neck, 96, 9);

  // J4 is located at the wrist centre. The entire sleeve extends backwards
  // from that pivot and rolls with it, including its service covers.
  const start = 245 - reach, end = curved ? -274 : -152;
  const mid = (start + end) / 2;
  hub(roll, yellow, 'X', mid, 0, 0, 97, end - start, 77);
  for (const side of [-1, 1]) {
    link(roll, yellow, start + 58, side * 69, 0, end - start - 104, 0, 72, 58, 53, 13);
    nameplate(roll, mid, side * 96.5, 0, Math.min(210, end - start - 84), 54, false);
    for (const x of [start + 51, end - 46]) {
      for (const z of [-37, 37]) hub(roll, darkSteel, 'Y', x, side * 96, z, 5, 5);
    }
  }
  cover(roll, yellow, mid, 0, 84, end - start - 67, 74, 20, 7);
  hub(roll, edge, 'X', start + 15, 0, 0, 99, 7);
  hub(roll, yellow, 'X', start + 28, 0, 0, 99, 19);
  hub(roll, seal, 'X', end, 0, 0, 75, 7);
  const wrist = curved ? graphite : yellow;
  hub(roll, wrist, 'X', end / 2 - 22, 0, 0, 79, -end - 45, 64);
  for (const side of [-1, 1]) {
    link(roll, wrist, end + 58, side * 61, 0, -end - 58, 0, 57, 68, 38, 8);
    hub(roll, curved ? seal : edge, 'Y', 0, side * 81, 0, 58, 6);
    hub(roll, wrist, 'Y', 0, side * 86, 0, 54, 7);
    screws(roll, 'Y', 0, side * 90, 0, 43, 6, 4, curved ? steel : darkSteel);
  }
  hub(pitch, wrist, 'Y', 0, 0, 0, 64, 85);
  hub(pitch, wrist, 'X', (nose - 18) / 2, 0, 0, 53, nose - 18, 46);
  hub(pitch, seal, 'X', nose - 20, 0, 0, 49, 13);
  hub(flange, darkSteel, 'X', -10, 0, 0, 52, 12);
  hub(flange, steel, 'X', -2, 0, 0, 51, 6);
  hub(flange, seal, 'X', 1, 0, 0, 22, 2);
  screws(flange, 'X', 1, 0, 0, 37, 8, 4, seal);
}
