/**
 * Visual model in mm, based on FANUC product views (see docs/workcell.md).
 * J1..J6, FK, the collision samples and tool origin are owned by Scene3D.
 * Even the wall and inverted installations use the very same local LR casting.
 */
function buildRobotCastings(model, links, lite = false) {
  const compact = model.id.startsWith('LRMATE_');
  const arc = model.id === 'ARCMATE_120ID_35';
  const curved = model.id === 'M20ID_35' || arc;
  const [base, waist, arm, head, roll, pitch, flange] = links.map(link => {
    const skin = new THREE.Group();
    skin.name = (link.name || 'Base') + ' casting';
    skin.scale.setScalar(0.001);
    link.add(skin);
    return skin;
  });
  const { d1, a1: shoulder, a2: span, a3: neck, d4: reach, d6: nose } = model.dim;
  const mount = model.baseZ0;
  const sides = [-1, 1];
  const pi = Math.PI;
  const enamel = (color, roughness, metalness = 0.05) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const yellow = enamel(curved ? 0xffba00 : 0xffaa01, 0.30);
  const edge = enamel(0x9a5401, 0.46);
  const graphite = enamel(0x292b2d, 0.46, 0.24);
  const seal = enamel(0x090a0c, 0.55);
  const steel = enamel(0x878e91, 0.29, 0.58);
  const darkSteel = enamel(0x25292d, 0.34, 0.46);
  const black = enamel(0x101114, 0.33, 0.12);

  function part(parent, geometry, material, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = !lite;
    parent.add(mesh);
    return mesh;
  }

  // Revolved housings. Positive end is the top radius, along the named axis.
  function hub(parent, material, axis, x, y, z, radius, depth, top = radius) {
    const mesh = part(parent, new THREE.CylinderGeometry(top, radius, depth, radius < 22 ? (lite ? 12 : 16) : (lite ? 16 : 24)), material, x, y, z);
    if (axis === 'X') mesh.rotation.z = -pi / 2;
    if (axis === 'Z') mesh.rotation.x = pi / 2;
    return mesh;
  }

  // Cast the profile in XZ and round both rims, keeping the outside width
  // exact so the covers, gaskets and nameplates meet the machined faces.
  function cast(parent, material, shape, width, fillet, x, y, z) {
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: width - 2 * fillet, bevelThickness: fillet, bevelSize: fillet,
      bevelSegments: lite ? 2 : 3, curveSegments: lite ? 6 : 8, steps: 1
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

  // Loft elliptical or rounded-square sections. The axis and the two section
  // coordinates form a right-handed basis (Z: X,Y / X: Y,Z). Flattened ends
  // use a second rim so the planar cap doesn't disturb the side normals.
  function loft(parent, material, axis, sections, roundness = 2) {
    const n = 40, points = [], triangles = [];
    const power = t => Math.sign(t) * Math.pow(Math.abs(t), 2 / roundness);
    const last = sections.length - 1;
    for (let j = -1; j <= last + 1; j++) {
      const [z, rx, ry, x = 0, y = 0] = sections[Math.max(0, Math.min(j, last))];
      const cap = j === -1 || j > last;
      for (let i = 0; i < n; i++) {
        const t = 2 * pi * i / n;
        const u = cap ? x : x + rx * power(Math.cos(t));
        const v = cap ? y : y + ry * power(Math.sin(t));
        if (axis === 'Z') points.push(u, v, z);
        else points.push(z, u, v);
        if (j < 0) continue;
        const a = j * n + i, b = j * n + (i + 1) % n;
        if (j > 0) triangles.push(a, b, a + n);
        if (j <= last) triangles.push(b, b + n, a + n);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geo.setIndex(triangles);
    geo.computeVertexNormals();
    return part(parent, geo, material, 0, 0, 0);
  }

  // Batch the socket and its machined lip separately per moving casting.
  const fixings = new Map();
  function fastener(parent, axis, x, y, z, radius) {
    if (!fixings.has(parent)) fixings.set(parent, []);
    const mat = new THREE.Matrix4();
    if (axis === 'X') mat.makeRotationZ(-pi / 2);
    if (axis === 'Z') mat.makeRotationX(pi / 2);
    mat.scale(new THREE.Vector3(radius, radius, radius));
    fixings.get(parent).push(mat.setPosition(x, y, z));
  }
  function circle(parent, axis, x, y, z, radius, count, size) {
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) * 2 * pi / count;
      const a = Math.cos(t) * radius, b = Math.sin(t) * radius;
      fastener(parent, axis, x + (axis === 'X' ? 0 : a),
        y + (axis === 'Y' ? 0 : axis === 'X' ? a : b), z + (axis === 'Z' ? 0 : b), size);
    }
  }

  // The enclosed arms use black lettering directly on yellow paint. The
  // hollow-wrist models have a separate black and yellow equipment label.
  function nameplates(x, offset, w, h) {
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 130;
    const ctx = cv.getContext('2d');
    ctx.scale(0.5, 0.5);
    if (curved) {
      ctx.fillStyle = '#141515';
      ctx.fillRect(0, 0, 1024, 260);
      ctx.fillStyle = '#ffd41b';
      ctx.font = 'bold 66px Arial';
      ctx.fillText('FANUC ROBOT', 43, 81);
      ctx.font = 'bold 136px Arial';
      ctx.fillText(model.name, 36, 218, 950);
    } else {
      ctx.font = '900 78px Arial Black, Arial';
      ctx.fillStyle = '#ae1e10';
      ctx.fillText('FANUC', 26, 76);
      ctx.fillStyle = '#15171a';
      ctx.font = 'bold 57px Arial';
      ctx.fillText('Robot', 340, 76);
      ctx.font = compact ? '900 126px Arial Black, Arial' : '900 151px Arial Black, Arial';
      ctx.fillText(compact ? 'LR Mate 200iD' : model.name, 20, compact ? 188 : 222, 955);
      if (compact) {
        ctx.font = 'bold italic 68px Arial';
        ctx.fillText('/7L', 832, 250);
      }
    }
    const map = new THREE.CanvasTexture(cv);
    map.anisotropy = 2;
    const mat = new THREE.MeshBasicMaterial({ map, transparent: !curved, toneMapped: false });
    mat.addEventListener('dispose', () => map.dispose());
    for (const side of sides) {
      const plate = part(roll, new THREE.PlaneGeometry(w, h), mat, x, side * offset, 0);
      plate.castShadow = plate.receiveShadow = false;
      plate.rotation.set(pi / 2, 0, side > 0 ? pi : 0, 'ZXY');
    }
  }

  function plinth(foot, boltSpacing, radius, raceHeight, plate) {
    const top = d1 - raceHeight;
    const lower = mount + plate;
    cover(base, graphite, 0, 0, mount + plate / 2, foot, foot, plate, plate * 0.34);
    for (const x of sides) for (const y of sides) {
      hub(base, seal, 'Z', x * boltSpacing, y * boltSpacing, lower + 1, plate * 0.68, 3);
      fastener(base, 'Z', x * boltSpacing, y * boltSpacing, lower + 4, plate * 0.51);
    }
    loft(base, graphite, 'Z', [
      [lower - 1, radius + 6, radius + 6],
      [lower + 6, radius + 4, radius + 4],
      [top - 17, radius - 2, radius - 2],
      [top - 7, radius - 6, radius - 6]
    ], curved ? 3.6 : 2.45);
    const panelHeight = (top - lower) * 0.65;
    const center = lower + panelHeight * 0.55;
    cover(base, graphite, -radius * 0.97, 0, center, plate * 2.1, radius * 1.2, panelHeight, plate * 0.35);
    cover(base, darkSteel, -radius - plate, 0, center, 5, radius, panelHeight * 0.9, 1.8);
    for (const side of sides) {
      const y = side * radius * 0.23;
      hub(base, steel, 'X', -radius - plate - 5, y, center, radius * 0.17, 12);
      hub(base, seal, 'X', -radius - plate - 12, y, center, radius * 0.12, 6);
    }
    cover(base, darkSteel, 0, -radius, center, radius, plate * 0.57, panelHeight, 3);
    cover(base, steel, 0, -radius - plate * 0.32, center, radius * 0.69, 2, radius * 0.21, 0.65);
    hub(base, black, 'Z', 0, 0, top - 8, radius * 0.97, 14);
    hub(base, seal, 'Z', 0, 0, top - 1, radius * 0.94, 3);
    loft(waist, yellow, 'Z', [
      [-raceHeight, radius * 0.94, radius * 0.94],
      [3 - raceHeight, radius * 0.96, radius * 0.96],
      [plate - raceHeight, radius * 0.97, radius * 0.97],
      [plate * 1.8 - raceHeight, radius * 0.88, radius * 0.90],
      [plate * 2.1 - raceHeight, radius * 0.73, radius * 0.85]
    ]);
  }

  // Forked, sealed housings. The central spar ends well below J3 so the
  // daylight through the clevis remains visible from either end of the cell.
  function fork({ seat, foot, axle, half, bearing, forkZ, tine, pad, rim }) {
    const low = span - forkZ;
    const inner = half - tine;
    const rear = -shoulder * 0.31;
    const baseR = foot * 0.43;
    // A flared saddle blends the two cheeks into the round J1 swivel.
    // It closes at the back and slopes down to the front service recess.
    loft(waist, yellow, 'Z', [
      [-seat + 6, baseR * 0.96, baseR * 0.96],
      [-seat + pad * 0.66, baseR, half * 1.14],
      [-seat + pad, baseR * 0.95, half * 1.31, -baseR * 0.04],
      [-seat + pad * 1.35, baseR * 0.8, half * 1.36, -baseR * 0.12],
      [-seat + pad * 1.57, baseR * 0.32, half * 1.31, -baseR * 0.46],
      [-seat + pad * 1.9, baseR * 0.24, half * 1.14, -baseR * 0.5],
      [-axle * 0.68, baseR * 0.13, half, -baseR * 0.47]
    ], 3.4);
    for (const side of sides) {
      const y = side * (half + 0.49 * pad);
      link(waist, yellow, rear, y, -seat + pad * 1.32, shoulder - rear, seat - pad * 1.32,
        pad * 1.24, axle, pad + 4, pad * 0.44);
      // The two covers are different. The motor side is deeper and tapers
      // into the waist, the opposite end carries the circular inspection plug.
      const face = half + pad;
      const depth = side < 0 ? rim * 1.9 : rim;
      link(waist, edge, shoulder, side * (face + 1), 0, -shoulder * 0.72, -seat * 0.46,
        axle * 0.88, axle * 0.62, 3, 1);
      link(waist, yellow, shoulder, side * (face + depth * 0.5 + 2), 0,
        -shoulder * 0.72, -seat * 0.46, axle * 0.87, axle * 0.61, depth, depth * 0.47);
      const cap = side * (face + depth + 2);
      if (side > 0 && compact) {
        hub(waist, edge, 'Y', shoulder, cap + 1, 0, 41, 2);
        hub(waist, yellow, 'Y', shoulder, cap + 2.5, 0, 40, 2);
        circle(waist, 'Y', shoulder, cap + 4, 0, 31, 4, 4);
      } else {
        for (const a of [0, 1, 2, 3]) {
          fastener(waist, 'Y', shoulder + axle * 0.74 * Math.cos(a), cap,
            axle * 0.74 * Math.sin(a), axle * 0.065);
        }
      }
      for (const sign of sides) {
        fastener(waist, 'Y', shoulder * 0.28 + sign * axle * 0.44, cap, -seat * 0.5, axle * 0.07);
      }
      hub(arm, edge, 'Y', 0, side * (half - 1), 0, axle * 0.97, 4);
      // Chamfered, removable outer covers over the independent pivot cheeks.
      const cheekY = side * (inner + tine * 0.5);
      link(arm, yellow, 0, cheekY, low, 0, forkZ, bearing * 0.8, bearing, tine, tine * 0.35);
      loft(arm, yellow, 'Z', [
        [low - bearing * 0.92, bearing * 0.50, tine * 0.64, 0, side * inner * 0.88],
        [low - bearing * 0.48, bearing * 0.75, tine * 0.71, 0, side * inner * 1.1],
        [low + bearing * 0.15, bearing * 0.80, tine * 0.65, 0, cheekY - side * tine * 0.16],
        [low + bearing, bearing * 0.76, tine * 0.5, 0, cheekY],
        [span, bearing * 0.77, tine * 0.48, 0, cheekY]
      ], 2.7);
      const lid = side * (half + 1);
      link(arm, edge, 0, lid, low, 0, forkZ, bearing * 0.72, bearing * 0.93, 2.5, 0.9);
      link(arm, yellow, 0, side * (half + 2 + rim * 0.5), low, 0, forkZ,
        bearing * 0.71, bearing * 0.92, rim, rim * 0.42);
      for (const sign of sides) {
        const outerY = side * (half + 2 + rim);
        fastener(arm, 'Y', sign * bearing * 0.58, outerY, span + bearing * 0.42, bearing * 0.075);
        fastener(arm, 'Y', sign * bearing * 0.43, outerY, low - bearing * 0.24, bearing * 0.075);
        if (!compact) fastener(arm, 'Y', sign * bearing * 0.68, outerY, span - forkZ * 0.4, 7);
      }
    }
    for (const side of sides) {
      if (compact) fastener(waist, 'Z', 42, side * 47, -seat + 53, 5);
      else {
        const plug = cover(waist, darkSteel, 119, side * 88, -seat + 89, 37, 24, 10, 4);
        plug.rotation.y = 0.66;
      }
    }
    hub(arm, yellow, 'Y', 0, 0, 0, axle, half * 2 - 3);
    const beam = compact ? 50 : 106;
    loft(arm, yellow, 'Z', [
      [0, axle * 0.94, half * 0.92],
      [axle * 0.72, axle * 0.96, half * 0.91],
      [axle * 1.15, beam + 4, half * 0.82],
      [low * 0.57, beam, half * 0.76],
      [low * 0.72, beam * 0.98, half * 0.76],
      [low * 0.9, beam, half * 0.87],
      [low, bearing * 0.86, half * 0.97],
      [low + bearing * 0.36, bearing * 0.79, half * 0.95],
      [low + bearing * 0.67, bearing * 0.58, half * 0.83],
      [low + bearing * 0.82, bearing * 0.36, half * 0.72]
    ], compact ? 2.65 : 3.1);
    hub(head, yellow, 'Y', 0, 0, 0, bearing * 0.97, inner * 2 + 3);
    link(head, yellow, 0, 0, 0, 0, neck, bearing * 0.98, bearing * 1.10, inner * 2, tine * 0.56);
  }

  function lrMate() {
    plinth(190, 80, 83, 168, 13);
    fork({seat:168, foot:190, axle:61, half:79, bearing:53, forkZ:171, tine:32, pad:38, rim:12});
    // Short J3 gearbox and long, nearly rectangular J4 access door.
    loft(head, yellow, 'X', [
      [-46, 37, 44, 0, neck], [-32, 47, 54, 0, neck],
      [57, 56, 55, 0, neck], [108, 52, 52, 0, neck]
    ], 2.5);
    hub(head, edge, 'X', 109, 0, neck, 51, 3);
    const start = 110 - reach;
    loft(roll, yellow, 'X', [
      [start, 51, 51], [start + 8, 52, 52], [start + 63, 48, 51],
      [-95, 43, 49], [-56, 42, 47], [-36, 36, 39]
    ], 3.25);
    for (const side of sides) {
      const y = side * 42;
      link(roll, yellow, start + 43, y, 0, -start - 43, 0, 51, 39, 22, 8);
      link(roll, yellow, start + 67, side * 53, 0, -start - 126, 0, 35, 34, 6, 2);
      for (const x of [start + 15, start + 151, -55]) {
        for (const z of sides) fastener(roll, 'Y', x, side * 53, z * (x < -100 ? 41 : 36), 4);
      }
      fastener(roll, 'Y', 18, side * 53, 0, 4);
    }
    nameplates(-153, 56.5, 180, 46);
    for (const x of [-202, -181]) hub(roll, steel, 'Z', x, 0, 52, 6, 7);
    hub(pitch, yellow, 'Y', 0, 0, 0, 38, 64);
    hub(pitch, yellow, 'X', 28, 0, 0, 36, 55, 32);
    hub(pitch, black, 'X', 60, 0, 0, 33, 12);
  }

  function m20ib() {
    plinth(370, 155, 165, 292, 23);
    fork({seat:292, foot:370, axle:136, half:153, bearing:114, forkZ:283, tine:58, pad:76, rim:21});
    // The iB elbow arches above J3 to an enclosed, faceted wrist. Its
    // controller and air fittings sit on top, behind the J4 seam.
    link(head, yellow, 0, 0, neck - 19, 120, 19, 115, 94, 189, 39);
    hub(head, darkSteel, 'Z', 60, 0, neck + 78, 28, 39);
    hub(head, seal, 'Z', 60, 0, neck + 101, 23, 9);
    hub(head, yellow, 'X', 166, 0, neck, 97, 86, 89);
    hub(head, edge, 'X', 210, 0, neck, 87, 4);
    const start = 212 - reach;
    loft(roll, yellow, 'X', [
      [start, 88, 88], [start + 37, 91, 91], [-436, 83, 88],
      [-315, 80, 85], [-189, 78, 80], [-88, 71, 69], [-59, 54, 55]
    ], 3.85);
    for (const side of sides) {
      link(roll, yellow, start + 85, side * 79, 0, 217, 0, 84, 81, 25, 10);
      link(roll, edge, -300, side * 79, 0, 300, 0, 78, 60, 11, 5);
      link(roll, yellow, -299, side * 77, 0, 299, 0, 77, 59, 24, 7);
      link(roll, yellow, -267, side * 90, 0, 181, 0, 56, 45, 6, 2.9);
      for (const z of sides) {
        for (const x of [-594, -375]) fastener(roll, 'Y', x, side * 92, z * 62, 5.8);
        for (const x of [-306, -170, -50]) fastener(roll, 'Y', x, side * 89, z * (x < -200 ? 62 : 52), 5.8);
      }
      fastener(roll, 'Y', 43, side * 89, 0, 5.8);
    }
    nameplates(-475, 92, 234, 68);
    hub(pitch, yellow, 'Y', 0, 0, 0, 59, 133);
    hub(pitch, yellow, 'X', 32, 0, 0, 56, 69, 48);
    hub(pitch, black, 'X', 74, 0, 0, 49, 17);
  }

  function cable(parent, coords, radius) {
    const curve = new THREE.CatmullRomCurve3(coords.map(v => new THREE.Vector3(...v)));
    const sheath = part(parent, new THREE.TubeGeometry(curve, lite ? 18 : 28, radius, lite ? 6 : 8, false), black, 0, 0, 0);
    sheath.castShadow = false;
  }

  function hollowWrist() {
    plinth(410, 175, 173, 328, 24);
    hub(waist, black, 'Z', 0, 0, -289, 180, 82);
    hub(waist, darkSteel, 'Z', 0, 0, -250, 184, 12);
    hub(waist, yellow, 'Z', 0, 0, -222, 187, 49, 162);
    // Single-sided shoulder drive. The entire bowed link is outboard of
    // both gearboxes, leaving the inside of the bend clear at full fold.
    link(waist, yellow, -34, 25, -139, shoulder + 34, 139, 116, 161, 249, 42);
    hub(waist, yellow, 'Y', shoulder, 106, 0, 152, 231);
    hub(waist, edge, 'Y', shoulder, 220, 0, 141, 5);
    hub(waist, yellow, 'Y', shoulder, 233, 0, 138, 22, 127);
    circle(waist, 'Y', shoulder, 245, 0, 113, 10, 6);
    circle(waist, 'Z', 0, 0, -197, 150, 12, 7);
    hub(waist, black, 'Y', shoulder, -90, 0, 134, 48);
    cover(waist, graphite, -104, 102, 11, 143, 155, 125, 21);
    cover(waist, enamel(0xb5190e, 0.38), -112, 102, 81, 120, 132, 27, 10);
    const profile = new THREE.Shape();
    profile.moveTo(-103, -55);
    profile.bezierCurveTo(-239, 163, -279, 510, -96, span + 32);
    profile.bezierCurveTo(-34, span + 152, 133, span + 71, 82, span - 38);
    profile.bezierCurveTo(-49, 514, -20, 250, 102, 60);
    profile.bezierCurveTo(185, -83, -28, -189, -103, -55);
    cast(arm, yellow, profile, 168, 28, 0, -193, 0);
    hub(arm, yellow, 'Y', 0, -187, 0, 143, 153);
    hub(arm, yellow, 'Y', 0, -273, 0, 125, 29, 131);
    for (const z of [-112, 103]) fastener(arm, 'Y', 0, -288, z, 6);
    hub(head, black, 'Y', 0, -95, 0, 109, 40);
    hub(head, yellow, 'Y', 0, 9, 0, 123, 179);
    hub(head, yellow, 'Y', 0, 103, 0, 105, 17);
    circle(head, 'Y', 0, 112, 0, 85, 8, 5);
    link(head, yellow, 0, 17, 0, -68, neck, 112, 145, 206, 36);
    link(head, yellow, -53, 0, neck, 207, 0, 136, 103, 227, 32);
    hub(head, graphite, 'X', -138, 0, neck, 92, 124);
    cover(head, black, -189, 0, neck, 59, 131, 147, 14);
    hub(head, yellow, 'X', 191, 0, neck, 124, 90, 107);
    hub(head, seal, 'X', 235, 0, neck, 106, 36);
    for (const side of sides) {
      hub(head, yellow, 'Y', -53, side * 116, neck, 103, 12);
      circle(head, 'Y', -53, side * 122, neck, 85, 8, 5);
    }
    // Two loom sections meet on the axis, so the clips follow J2 while
    // the service loops follow J3, without rebuilding tubes on each tick.
    hub(arm, darkSteel, 'Y', 0, -286, span, 40, 30);
    const loom = [[-90,-173,-86],[-241,-239,127],[-301,-251,405],
      [-266,-262,607],[-178,-298,775],[-59,-310,825],[0,-308,span]];
    cable(arm, loom, 14);
    cable(head, [[0,-308,0],[88,-270,30],[169,-193,68],[191,-118,88],[166,-69,131]], 15);
    for (const [x,z] of [[-241,127],[-266,607]]) {
      cover(arm, darkSteel, x + 33, -246, z, 108, 55, 19, 6);
      fastener(arm, 'Y', x + 48, -274, z, 6);
    }
    if (arc) {
      cable(arm, loom.map(([x,y,z]) => [z === span ? 0 : x - 9, y + 29, z]), 11);
      cable(head, [[0,-279,0],[72,-236,12],[135,-165,14],[157,-103,47],[149,-30,126]], 12);
      cover(head, graphite, 152, -52, 93, 99, 143, 82, 18);
    }

    const start = 252 - reach;
    loft(roll, yellow, 'X', [
      [start, 100, 100], [start + 14, 104, 104], [start + 47, 100, 100],
      [-353, 88, 89], [-315, 88, 88], [-312, 86, 86]
    ], 2.72);
    hub(roll, edge, 'X', -311, 0, 0, 87, 4);
    for (const side of sides) {
      link(roll, yellow, -555, side * 84, 0, 165, 0, 75, 69, 35, 12);
      for (const x of [-562, -386]) {
        for (const sign of sides) fastener(roll, 'Y', x, side * 102, sign * 55, 5);
      }
    }
    nameplates(-475, 102, arc ? 232 : 198, 48);
    loft(roll, black, 'X', [
      [-310, 88, 88], [-267, 87, 86], [-166, 79, 81],
      [-117, 84, 86], [-68, 90, 89], [-48, 74, 72]
    ], 2.25);
    for (const side of sides) {
      link(roll, black, -101, side * 64, 0, 101, 0, 74, 87, 59, 18);
      hub(roll, seal, 'Y', 0, side * 94, 0, 72, 5);
      hub(roll, black, 'Y', 0, side * 98, 0, 68, 6);
    }
    hub(pitch, black, 'Y', 0, 0, 0, 73, 76);
    hub(pitch, black, 'X', 43, 0, 0, 59, 63, 54);
  }

  if (compact) lrMate();
  else if (curved) hollowWrist();
  else m20ib();

  // Leave the tool side flush at X=0 on J6, also when no tool is fitted.
  const radius = compact ? 32 : curved ? 54 : 50;
  const thickness = compact ? 15 : 18;
  hub(flange, seal, 'X', -thickness + 4, 0, 0, radius, 10);
  hub(flange, darkSteel, 'X', -5.5, 0, 0, radius, 9);
  hub(flange, steel, 'X', -1, 0, 0, radius * 0.86, 2);
  hub(flange, seal, 'X', 0, 0, 0, radius * (curved ? 0.5 : 0.31), 0.5);
  circle(flange, 'X', -0.5, 0, 0, radius * 0.7, compact ? 6 : 8, radius * 0.084);

  for (const [parent, matrices] of fixings) {
    for (const [size, depth, count, material] of [[1, 0.6, 12, steel], [0.58, 0.71, 6, seal]]) {
      const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(size, size, depth, count), material, matrices.length);
      matrices.forEach((mat, i) => mesh.setMatrixAt(i, mat));
      parent.add(mesh);
    }
  }
}
