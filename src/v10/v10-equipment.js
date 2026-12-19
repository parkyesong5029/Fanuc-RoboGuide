/**
 * Parametric workcell equipment in metres, local Z up. The tool frame uses +X
 * along the wrist. Cosmetic geometry stays separate from the CAD snap faces.
 */
const WorkcellGeometry = (() => {
  const sides = [-1, 1];
  const alloy = 0xbec7ce, steel = 0x73808c, graphite = 0x252b32, rubber = 0x090c10;

  // Keep the nominal envelope and flat faces. Only the edge strips of this
  // subdivided box are projected onto the radius of the rolled/milled edge.
  function block(w, d, h, radius) {
    if (!radius) return new THREE.BoxGeometry(w, d, h);
    const r = Math.min(radius, Math.min(w, d, h) * 0.35);
    const geo = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3);
    const { position, normal } = geo.attributes;
    const v = new THREE.Vector3();
    for (let i = 0; i < position.count; ++i) {
      const x = Math.sign(position.getX(i)), y = Math.sign(position.getY(i)), z = Math.sign(position.getZ(i));
      v.set(Math.round(position.getX(i) * 2), Math.round(position.getY(i) * 2), Math.round(position.getZ(i) * 2)).normalize();
      normal.setXYZ(i, v.x, v.y, v.z);
      position.setXYZ(i, x * (w / 2 - r) + v.x * r, y * (d / 2 - r) + v.y * r, z * (h / 2 - r) + v.z * r);
    }
    return geo;
  }

  function turned(profile, segments = 40) {
    return new THREE.LatheGeometry(profile.map(([r, t]) => new THREE.Vector2(r, t)), segments);
  }

  function roundStock(r, h) {
    const b = Math.min(r * 0.06, h * 0.06, 0.003), z = h / 2;
    return turned([[0,-z], [r-b,-z], [r,-z+b], [r,z-b], [r-b,z], [0,z]], 48);
  }

  // Bake fixed fittings into two indexed meshes per assembly (paint and metal).
  // This keeps e.g. a fence with 70 wires or a grid of fixture holes cheap to
  // draw. No scene-wide caches or external models/textures are required.
  function assembly(parent, opacity = 1) {
    const batches = [0, 1].map(() => ({ positions: [], normals: [], colors: [], indices: [] }));
    function add(geo, color, x, y, z) {
      const metal = color === steel || color === alloy;
      const { positions, normals, colors, indices } = batches[+metal];
      const offset = positions.length / 3;
      const c = new THREE.Color(color);
      const { position, normal } = geo.attributes;
      for (let i = 0; i < position.count; ++i) {
        positions.push(x + position.getX(i), y + position.getY(i), z + position.getZ(i));
        normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
        colors.push(c.r, c.g, c.b);
      }
      for (const index of geo.index.array) indices.push(offset + index);
      geo.dispose();
    }
    function box(color, x, y, z, w, d, h, r = 0) {
      add(block(w, d, h, r), color, x, y, z);
    }
    function shaft(color, axis, x, y, z, r, height, top = r, steps = 24) {
      const geo = new THREE.CylinderGeometry(top, r, height, steps);
      if (axis === 'X') geo.rotateZ(-Math.PI / 2);
      if (axis === 'Z') geo.rotateX(Math.PI / 2);
      add(geo, color, x, y, z);
    }
    function finish() {
      batches.forEach(({ positions, normals, colors, indices }, metal) => {
        if (!indices.length) return;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        geo.setIndex(indices);
        const material = new THREE.MeshStandardMaterial({
          vertexColors: true, roughness: metal ? 0.35 : 0.5, metalness: metal ? 0.46 : 0.16,
          transparent: opacity < 0.99, opacity
        });
        const mesh = new THREE.Mesh(geo, material);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.raycast = () => {}; // fasteners and slots must not steal face snaps
        parent.add(mesh);
      });
    }
    return { box, shaft, add, finish };
  }

  function variant(o) {
    if (o.asset) return o.asset;
    // The old library saved its box/cylinder presets without a variant key.
    if (o.id === 'obj_pillar' || /^장애물 기둥_\d+$/.test(o.name)) return 'pillar';
    if (o.id === 'obj_infeed') return 'infeed';
    if (o.id === 'obj_pallet') return 'fixture';
    if (/^팔레트 지그_\d+$/.test(o.name)) return 'pallet';
  }

  function equipment(parent, o, w, d, h, dia, opacity) {
    const paint = o.color || '#64748b', asset = variant(o);
    const pillar = asset === 'pillar', pallet = asset === 'pallet';
    const tray = asset === 'infeed' || asset === 'fixture';
    const detailed = o.shape === 'table' || o.shape === 'conveyor' || o.shape === 'fence' ||
      (o.shape === 'box' && (pillar || pallet || tray)) || (o.shape === 'cylinder' && pillar);
    const render = detailed && o.id !== '__prev__';
    // MeshBasicMaterial.visible=false skips GPU draws but keeps Three.r128
    // Raycaster working for the same rectangular faces and cylinder axes.
    const mat = render ? new THREE.MeshBasicMaterial({ visible: false }) : new THREE.MeshStandardMaterial({
      color: paint, roughness: 0.39, metalness: 0.26, transparent: opacity < 0.99, opacity
    });
    function face(geo, shape, x, y, z) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.userData.pickShape = shape;
      mesh.castShadow = mesh.receiveShadow = !render;
      parent.add(mesh);
      return mesh;
    }
    function rect(x, y, z, w, d, h) {
      face(block(w, d, h, render ? 0 : 0.003), { kind: 'box', w, d, h }, x, y, z);
    }
    if (o.shape === 'sphere') {
      face(new THREE.SphereGeometry(dia / 2, 48, 32), { kind: 'sphere', radius: dia / 2 }, 0, 0, dia / 2);
      return;
    }
    if (o.shape === 'cylinder') {
      const r = dia / 2;
      const geo = render ? new THREE.CylinderGeometry(r, r, h, 48) : roundStock(r, h);
      face(geo, { kind: 'cylinder', radius: r, height: h, axis: 'y' }, 0, 0, h / 2).rotation.x = Math.PI / 2;
    } else if ((o.shape !== 'table' && o.shape !== 'conveyor') || !render) {
      rect(0, 0, h / 2, w, d, h);
    }
    if (!render) return;

    const skin = new THREE.Group();
    parent.add(skin);
    const b = assembly(skin, opacity);
    if (o.shape === 'fence' || o.shape === 'conveyor') {
      if (w < d) skin.rotation.z = Math.PI / 2;
    }
    if (o.shape === 'table' || o.shape === 'conveyor') {
      const belt = o.shape === 'conveyor';
      const t = belt ? Math.min(0.08, h * 0.35) : Math.min(0.032, h * 0.4);
      const leg = Math.min(belt ? 0.036 : 0.04, Math.min(w, d) * 0.14);
      const a = belt ? Math.max(w, d) : w, c = belt ? Math.min(w, d) : d;
      rect(0, 0, h - t / 2, w, d, t);
      for (const sx of sides) for (const sy of sides) {
        rect(sx * (w / 2 - leg), sy * (d / 2 - leg), (h - t) / 2, leg, leg, h - t);
      }
      frame(b, a, c, h - t, leg);
      if (belt) conveyor(b, paint, a, c, h, t);
      else tabletop(b, paint, w, d, h, t);
    } else if (o.shape === 'fence') {
      fence(b, paint, Math.max(w, d), Math.min(w, d), h);
    } else if (pillar) {
      bollard(b, paint, w, d, h, o.shape === 'cylinder' ? dia : 0);
    } else if (pallet) {
      skid(b, paint, w, d, h);
    } else {
      fixture(b, paint, w, d, h, asset === 'infeed');
    }
    b.finish();
  }

  // Slotted extrusion rails, screw-adjustable feet and black isolators.
  function frame({ box, shaft }, w, d, h, leg) {
    const ox = w / 2 - leg, oy = d / 2 - leg;
    const foot = Math.min(leg, h * 0.17), post = h - foot;
    const rail = Math.min(leg, post * 0.27);
    for (const sx of sides) for (const sy of sides) {
      const x = sx * ox, y = sy * oy;
      shaft(rubber, 'Z', x, y, foot * 0.14, leg * 0.68, foot * 0.28, leg * 0.61);
      shaft(steel, 'Z', x, y, foot * 0.32, leg * 0.61, foot * 0.1, leg * 0.42);
      shaft(alloy, 'Z', x, y, foot * 0.68, leg * 0.19, foot * 0.64);
      shaft(steel, 'Z', x, y, foot * 0.9, leg * 0.36, foot * 0.2, leg * 0.36, 6);
      box(alloy, x, y, foot + post / 2, leg, leg, post, leg * 0.07);
      box(graphite, x + sx * leg * 0.5, y, foot + post / 2, leg * 0.025, leg * 0.18, post);
      box(graphite, x, y + sy * leg * 0.5, foot + post / 2, leg * 0.18, leg * 0.025, post);
      for (const f of [0.22, 0.75]) {
        shaft(steel, 'X', x + sx * leg * 0.51, y, h - rail * f, leg * 0.12, leg * 0.09, leg * 0.12, 6);
        shaft(steel, 'Y', x, y + sy * leg * 0.51, h - rail * f, leg * 0.12, leg * 0.09, leg * 0.12, 6);
      }
    }
    for (const s of sides) {
      for (const z of [h - rail / 2, foot + post * 0.23]) {
        box(steel, s * ox, 0, z, leg * 0.9, d - 3 * leg, rail, leg * 0.04);
        box(graphite, s * (ox + leg * 0.45), 0, z, leg * 0.02, d - 3 * leg, rail * 0.18);
      }
      box(steel, 0, s * oy, h - rail / 2, w - 3 * leg, leg * 0.9, rail, leg * 0.04);
      box(graphite, 0, s * (oy + leg * 0.45), h - rail / 2, w - 3 * leg, leg * 0.02, rail * 0.18);
    }
    box(steel, 0, 0, foot + post * 0.23, w - 2.9 * leg, leg * 0.82, rail * 0.85, leg * 0.04);
  }

  function tabletop({ box, shaft }, paint, w, d, h, t) {
    box(graphite, 0, 0, h - t * 0.93, w * 0.99, d * 0.99, t * 0.14, 0.001);
    box(alloy, 0, 0, h - t * 0.76, w, d, t * 0.2, 0.001);
    box(paint, 0, 0, h - t * 0.34, w, d, t * 0.64, 0.002);
    // Threaded fixture pattern, with a clear perimeter and a bounded count.
    const nx = Math.min(12, Math.floor(w / 0.095)), ny = Math.min(16, Math.floor(d / 0.095));
    for (let i = 0; i < nx; ++i) for (let j = 0; j < ny; ++j) {
      const x = w * ((i + 0.5) / nx - 0.5), y = d * ((j + 0.5) / ny - 0.5);
      shaft(alloy, 'Z', x, y, h - 0.018 * t, 0.007, t * 0.024, 0.0065, 12);
      shaft(rubber, 'Z', x, y, h - 0.006 * t, 0.0049, t * 0.012, 0.0049, 12);
    }
  }

  function conveyor({ box, shaft }, paint, w, d, h, t) {
    const r = Math.min(t * 0.42, w * 0.1), end = w / 2 - r;
    const rail = d * 0.07, belt = 0x040609;
    box(paint, 0, 0, h - 0.67 * t, 1.98 * end, d * 0.91, t * 0.66, 0.003);
    box(belt, 0, 0, h - r - t * 0.005, end * 2, d * 0.82, r * 2);
    for (const s of sides) {
      shaft(belt, 'Y', s * end, 0, h - r - t * 0.005, r, d * 0.82, r, 36);
      box(paint, 0, s * d * 0.46, h - t * 0.54, w * 0.998, rail, t * 0.91, 0.004);
      box(alloy, 0, s * d * 0.46, h - t * 0.07, w * 0.992, rail, t * 0.035);
      for (const f of [0.3, 0.72]) {
        box(rubber, 0, s * d * 0.495, h - t * f, end * 1.8, d * 0.004, t * 0.075);
      }
      for (const x of [-end, end]) {
        shaft(steel, 'Y', x, s * d * 0.46, h - r, r * 0.76, rail * 1.1);
        shaft(alloy, 'Y', x, s * d * 0.493, h - r, r * 0.54, d * 0.011);
        shaft(graphite, 'Y', x, s * d * 0.498, h - r, r * 0.29, d * 0.004, r * 0.29, 6);
      }
    }
    const seams = Math.min(24, Math.floor(w / 0.085));
    for (let i = 1; i < seams; ++i) {
      box(0x21292c, end * (2 * i / seams - 1), 0, h - t * 0.005, 0.002, d * 0.82, t * 0.01);
    }
  }

  function fence({ box, shaft }, paint, w, d, h) {
    const p = Math.min(0.046, d, w * 0.11, h * 0.12), opening = w - 3 * p;
    const z = h * 0.52, panel = h * 0.91 - 2 * p;
    for (const s of sides) {
      const x = s * (w / 2 - p);
      box(paint, x, 0, h / 2, p, d * 0.84, h - p * 0.22, p * 0.06);
      box(graphite, x, 0, h - p * 0.055, p, d * 0.86, p * 0.11, p * 0.04);
      box(steel, x, 0, p * 0.075, p * 2, d, p * 0.15, p * 0.03);
      box(paint, 0, 0, z + s * (panel + p) / 2, opening, d * 0.63, p, p * 0.055);
      for (const dz of sides) for (const side of sides) {
        const l = z + dz * (panel + p) / 2;
        box(steel, x - s * p * 0.54, side * d * 0.4, l, 1.6 * p, d * 0.1, p * 0.76);
        shaft(alloy, 'Y', x, side * d * 0.46, l, p * 0.17, d * 0.08, p * 0.17, 6);
      }
    }
    const nx = Math.min(80, Math.ceil(opening / 0.032)), nz = Math.min(60, Math.ceil(panel / 0.058));
    const wire = Math.min(0.0028, p * 0.1);
    for (let i = 1; i < nx; ++i) box(graphite, opening * (i / nx - 0.5), 0, z, wire, wire, panel);
    for (let i = 1; i < nz; ++i) box(graphite, 0, wire, z + panel * (i / nz - 0.5), opening, wire, wire);
  }

  function bollard({ box, shaft }, paint, w, d, h, dia) {
    const t = Math.min(0.016, h * 0.05, (dia || Math.min(w, d)) * 0.12);
    function section(color, start, end, scale) {
      const z = (start + end) / 2;
      if (dia) shaft(color, 'Z', 0, 0, z, dia * scale / 2, end - start, dia * scale / 2, 48);
      else box(color, 0, 0, z, w * scale, d * scale, end - start, t * 0.35);
    }
    section(steel, 0, t, 1);
    section(graphite, t, 2 * t, 0.88);
    section(paint, 2 * t, h - t, 0.8);
    for (const f of [0.76, 0.86]) section(rubber, f * h, (f + 0.047) * h, 0.811);
    section(graphite, h - t, h, 0.815);
    for (const sx of sides) for (const sy of sides) {
      const x = dia ? dia * 0.33 : w * 0.438, y = dia ? dia * 0.33 : d * 0.438;
      shaft(alloy, 'Z', sx * x, sy * y, t * 1.17, t * 0.25, t * 0.34, t * 0.25, 6);
    }
  }

  function skid({ box, shaft }, paint, w, d, h) {
    const grain = new THREE.Color(paint);
    const wood = k => grain.clone().multiplyScalar(k);
    for (const i of [-1, 0, 1]) {
      box(wood(0.82), w * i * 0.41, 0, h * 0.08, w * 0.18, d, h * 0.16, 0.002);
      box(wood(1.1), 0, d * i * 0.41, h * 0.76, w, d * 0.18, h * 0.16, 0.002);
      for (const j of [-1, 0, 1]) {
        box(paint, w * i * 0.41, d * j * 0.41, h * 0.42, w * 0.18, d * 0.18, h * 0.52, 0.002);
      }
    }
    for (let i = -3; i <= 3; ++i) {
      const x = w * i * 0.146;
      box(wood(i % 2 ? 1.23 : 1.1), x, 0, h * 0.917, w * 0.124, d, h * 0.154, 0.002);
      for (const s of sides) shaft(steel, 'Z', x, s * d * 0.411, h * 0.995, Math.min(0.003, w * 0.02), h * 0.01, undefined, 8);
    }
  }

  function fixture({ box, shaft }, paint, w, d, h, infeed) {
    const rail = Math.min(w, d) * 0.064;
    box(paint, 0, 0, h * 0.25, w, d, h * 0.5, 0.001);
    for (const s of sides) {
      box(steel, s * (w - rail) / 2, 0, h * 0.75, rail, d, h / 2, 0.001);
      box(paint, 0, s * (d - rail) / 2, h * 0.75, w - 2 * rail, rail, h / 2, 0.001);
      for (const t of sides) shaft(rubber, 'Z', s * (w - rail) / 2, t * (d / 2 - rail), h * 0.985, rail * 0.28, h * 0.03, undefined, 10);
    }
    if (infeed) {
      for (const i of [-1, 0, 1]) for (const s of sides) {
        box(alloy, s * w * 0.205, d * i * 0.28, h * 0.75, rail, d * 0.21, h * 0.5, 0.001);
      }
    } else {
      for (const x of [-1, 0, 1]) for (let y = -2; y <= 2; ++y) {
        shaft(alloy, 'Z', x * w * 0.28, y * d * 0.175, 0.65 * h, rail * 0.77, 0.3 * h, undefined, 16);
        shaft(graphite, 'Z', x * w * 0.28, y * d * 0.175, 0.8 * h, rail * 0.52, 0.04 * h, undefined, 16);
      }
    }
  }

  function parallelJaw(parent, s, x, y, l, w, d, accent) {
    const jaw = new THREE.Group();
    jaw.name = s > 0 ? 'Jaw L' : 'Jaw R';
    jaw.position.set(x, s * y, 0);
    parent.add(jaw);
    const b = assembly(jaw);
    const pad = Math.min(0.005, w * 0.35), r = Math.min(0.003, d * 0.1, l * 0.05);
    // Sliding carriage, machined finger and through bolts.
    b.box(steel, l * 0.06, 0, 0, l * 0.12, w * 1.55, d * 1.26, r * 0.5);
    b.box(alloy, l * 0.56, 0, 0, l * 0.88, w, d, r * 0.5);
    b.box(steel, l * 0.24, s * w * 0.51, 0, l * 0.24, w * 0.14, d * 0.975, r * 0.4);
    for (const side of sides) {
      b.shaft(graphite, 'Y', l * 0.23, s * w * 0.58, side * d * 0.26, r, r * 0.32);
      b.shaft(rubber, 'Y', l * 0.23, s * (w * 0.58 + r * 0.16), side * d * 0.26, r * 0.55, r * 0.08, r * 0.55, 6);
      b.box(graphite, l * 0.31, 0, side * d * 0.5, l * 0.28, w * 0.34, d * 0.02, r * 0.2);
    }
    // The elastomer contact surface and its ribs move with the finger.
    b.box(accent, l * 0.73, -s * (w / 2 + pad * 0.32), 0, l * 0.48, pad * 0.68, d * 0.94, 0.0008);
    for (let i = 0; i < 7; ++i) {
      b.box(accent, l * (0.525 + i * 0.067), -s * (w / 2 + pad * 0.79), 0, l * 0.042, pad * 0.33, d * 0.88);
    }
    b.finish();
    return jaw;
  }

  function bellows(parent, accent, x, y, z, length, radius) {
    // Folded silicone profile with an open lip, revolved around the cup axis.
    const profile = [[0.15,0],[0.48,0],[0.51,0.16],[0.81,0.31],[0.8,0.37],
      [0.56,0.48],[0.88,0.59],[0.88,0.65],[0.62,0.72],[1,0.96],[1,1],
      [0.91,1],[0.54,0.77],[0.29,0.56],[0.15,0.56],[0.15,0]];
    const geo = turned(profile.map(([r,t]) => [radius * r, length * t]), 32);
    geo.rotateZ(-Math.PI / 2);
    const cup = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color: accent, metalness: 0.02, roughness: 0.63
    }));
    cup.name = 'Suction cup';
    cup.position.set(x, y, z);
    cup.castShadow = cup.receiveShadow = true;
    parent.add(cup);
    return cup;
  }

  function gripper(parent, g, length, w, d) {
    const b = assembly(parent);
    const paint = g.color || '#2b303a', accent = g.accentColor || '#e11d48';
    const x0 = 0.014, l = length - x0;
    const motion = { fingerL: null, fingerR: null, fingerBaseY: 0, vacMeshes: [] };
    function barrel(color, start, end, r, top = r, steps = 32) {
      b.shaft(color, 'X', (start + end) / 2, 0, 0, r, end - start, top, steps);
    }
    // Stepped flange adaptor ends at the original 14 mm tool-body datum.
    barrel(steel, 0, 0.005, 0.029);
    barrel(graphite, 0.005, 0.007, 0.028);
    barrel(alloy, 0.007, x0, 0.028, 0.026);

    if (g.type === 'parallel2') {
      const body = Math.min(l * 0.48, 0.08), end = x0 + body;
      const r = Math.min(w * 0.05, d * 0.07, body * 0.08);
      b.box(paint, x0 + body * 0.4, 0, 0, body * 0.8, w, d, r);
      b.box(steel, x0 + body * 0.08, 0, 0, body * 0.06, w * 1.01, d * 1.012, r * 0.4);
      b.box(graphite, end - body * 0.1, 0, 0, body * 0.2, w * 0.965, d * 0.74, r * 0.4);
      for (const s of sides) {
        // Ground slide ways and sensor tracks on the front and back covers.
        b.box(alloy, end - body * 0.12, 0, s * d * 0.425, body * 0.24, w * 1.04, d * 0.2, r * 0.35);
        b.box(rubber, x0 + body * 0.56, 0, s * d * 0.497, body * 0.08, w * 0.94, r * 0.22);
        b.box(steel, x0 + body * 0.34, 0, s * d * 0.5, body * 0.25, w * 0.41, r * 0.12);
        b.box(accent, x0 + body * 0.27, 0, s * d * 0.505, body * 0.06, w * 0.41, r * 0.16);
        for (const sy of sides) {
          b.shaft(alloy, 'Z', x0 + body * 0.32, sy * w * 0.365, s * d * 0.5, r, r * 0.28);
          b.shaft(rubber, 'Z', x0 + body * 0.32, sy * w * 0.365, s * (d * 0.5 + r * 0.14), r * 0.61, r * 0.09, r * 0.61, 6);
        }
        // Pneumatic ports, nickel ferrules and polymer collets.
        for (const sz of sides) {
          b.shaft(steel, 'Y', x0 + body * 0.45, s * w * 0.5, sz * d * 0.2, r * 1.52, r * 0.72, r * 1.52, 6);
          b.shaft(accent, 'Y', x0 + body * 0.45, s * (w * 0.5 + r * 0.46), sz * d * 0.2, r * 1.15, r * 0.2);
          b.shaft(rubber, 'Y', x0 + body * 0.45, s * (w * 0.5 + r * 0.56), sz * d * 0.2, r * 0.64, r * 0.07);
        }
      }
      const ft = Math.max(0.008, w * 0.16), fd = Math.max(0.014, d * 0.6);
      motion.fingerBaseY = Math.max(ft, w * 0.36);
      const jaw = s => parallelJaw(parent, s, end, motion.fingerBaseY, length - end, ft, fd, accent);
      motion.fingerL = jaw(1);
      motion.fingerR = jaw(-1);
    } else if (g.type === 'vacuum1' || g.type === 'vacuum4') {
      const four = g.type === 'vacuum4';
      const r = four ? Math.min(w, d) * 0.22 : w / 2;
      const cup = Math.min(0.028, l * (four ? 0.21 : 0.32));
      const end = length - cup;
      const holder = four ? x0 + l * 0.55 : x0 + Math.min(0.028, l * 0.32);
      const thickness = four ? Math.min(0.014, l * 0.15) : 0;
      const start = holder + thickness / 2;
      const mount = four ? 0.024 : Math.min(0.035, w * 0.48);
      const shoulder = x0 + (holder - x0) * 0.12;
      const nut = holder - (holder - x0) * 0.22;
      barrel(steel, x0, shoulder, mount * 1.02);
      barrel(paint, shoulder, nut, mount, mount * 0.74);
      barrel(alloy, nut, holder, mount * 0.82, mount * 0.82, 6);
      if (four) b.box(alloy, holder, 0, 0, thickness, w, d, 0.003);
      const stem = Math.min(0.009, r * 0.32), span = end - start;
      for (const y of four ? [-0.36 * w, 0.36 * w] : [0]) {
        for (const z of four ? [-0.36 * d, 0.36 * d] : [0]) {
          b.shaft(steel, 'X', start + span / 2, y, z, stem, span);
          for (const t of [0.075, 0.925]) {
            b.shaft(alloy, 'X', start + t * span, y, z, stem * 1.53, span * 0.15, stem * 1.53, 6);
          }
          // Spring-compensated plungers keep the contact plane at tool length.
          const points = [];
          for (let k = 0; k <= 72; ++k) {
            const a = k * Math.PI / 6, coil = stem * 1.21;
            points.push(new THREE.Vector3((k / 72 - 0.5) * span * 0.68, Math.sin(a) * coil, Math.cos(a) * coil));
          }
          b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 72, Math.min(stem * 0.17, span * 0.045), 5), alloy, start + span / 2, y, z);
          motion.vacMeshes.push(bellows(parent, accent, end, y, z, cup, r));
        }
      }
    } else if (g.type === 'torch') {
      const x = f => x0 + f * l;
      const copper = 0xad542d;
      b.box(paint, x(0.18), 0, 0, l * 0.36, Math.min(w, 0.048), Math.min(d, 0.048), 0.006);
      barrel(steel, x(0.36), x(0.405), 0.021, 0.018);
      barrel(graphite, x(0.405), x(0.46), 0.016);
      barrel(accent, x(0.415), x(0.43), 0.0163);
      barrel(alloy, x(0.46), x(0.74), 0.013, 0.01);
      barrel(graphite, x(0.74), x(0.8), 0.0125, 0.012);
      barrel(copper, x(0.8), x(0.935), 0.012, 0.009);
      barrel(rubber, x(0.935), x(0.938), 0.0075);
      barrel(accent, x(0.938), x(0.977), 0.005, 0.0035);
      barrel(alloy, x(0.977), length, 0.001);
      for (const f of [0.82, 0.845]) barrel(0x703b24, x(f), x(f + 0.009), f === 0.82 ? 0.0118 : 0.0113);
    } else if (g.type === 'pointer') {
      const r = Math.min(0.025, w / 2), x = f => x0 + f * l;
      barrel(paint, x(0.12), x(0.69), r * 0.94, r * 0.7);
      barrel(steel, x0, x(0.12), r, r, 6);
      barrel(accent, x(0.13), x(0.18), r);
      barrel(alloy, x(0.69), x(0.72), r * 0.79);
      barrel(accent, x(0.72), x(0.86), r * 0.7, r * 0.35);
      barrel(alloy, x(0.86), length, r * 0.35, 0);
    } else if (g.type === 'cylinder') {
      barrel(paint, x0, length - l * 0.08, w / 2);
      for (const f of [0.04, 0.79, 0.86]) barrel(steel, x0 + f * l, x0 + (f + 0.035) * l, w * 0.51);
      barrel(accent, length - l * 0.08, length - l * 0.03, w * 0.49);
      barrel(alloy, length - l * 0.03, length, w * 0.49, w * 0.45);
    } else {
      b.box(paint, x0 + l * 0.46, 0, 0, l * 0.92, w, d, 0.004);
      b.box(accent, length - l * 0.055, 0, 0, l * 0.05, w, d, 0.001);
      b.box(alloy, length - l * 0.015, 0, 0, l * 0.03, w, d, 0.001);
      for (const s of sides) for (const f of [0.18, 0.82]) {
        b.box(steel, x0 + f * l, 0, s * d * 0.5, l * 0.04, w * 0.89, d * 0.02, 0.0006);
      }
    }
    b.finish();
    return motion;
  }

  // Installation hardware lives in the fixed cell frame. The face of the
  // plate meets each model's base without adding offsets to J1 or the TCP.
  function support(parent, model, floor) {
    const group = new THREE.Group();
    group.name = 'Robot support';
    parent.add(group);
    const b = assembly(group);
    const paint = 0x313b45;
    function shoe(x, y, width, t) {
      b.box(paint, x, y, floor + t / 2, width, width, t, 0.003);
      const r = Math.min(width * 0.048, 0.019);
      for (const sx of sides) for (const sy of sides) {
        const px = x + sx * width * 0.405, py = y + sy * width * 0.405;
        b.shaft(steel, 'Z', px, py, floor + t + 0.0015, r * 1.25, 0.003);
        b.shaft(alloy, 'Z', px, py, floor + t + 0.008, r, 0.01, r, 6);
        b.shaft(graphite, 'Z', px, py, floor + t + 0.015, r * 0.56, 0.004);
      }
    }
    if (model.inverted || model.wallMount) {
      const wall = model.wallMount;
      const width = wall ? 0.124 : 0.16;
      const x = wall ? -0.024 - width / 2 : 0, y = wall ? 0 : 0.76;
      const bottom = floor + 0.02, top = 0.185;
      shoe(x, y, 0.32, 0.02);
      b.box(paint, x, y, (top + bottom) / 2, width, width, Math.max(0.01, top - bottom), 0.008);
      b.box(graphite, x, y, top + 0.003, width + 0.001, width + 0.001, 0.006, 0.002);
      if (wall) {
        b.box(steel, -0.012, 0, 0, 0.024, 0.268, 0.294, 0.004);
      } else {
        b.box(steel, 0, 0, 0.012, 0.268, 0.268, 0.024, 0.004);
        b.box(paint, 0, 0.273, 0.104, 0.16, 0.814, 0.16, 0.007);
        b.box(graphite, 0, -0.137, 0.104, 0.16, 0.006, 0.16, 0.002);
        b.add(block(0.095, 0.365, 0.095, 0.003).rotateX(-Math.PI / 4), paint, 0, 0.565, -0.092);
      }
      for (const s of sides) for (const t of sides) {
        if (wall) {
          b.shaft(alloy, 'X', 0.004, s * 0.114, t * 0.122, 0.011, 0.008, 0.011, 6);
          b.shaft(graphite, 'X', -0.026, s * 0.114, t * 0.122, 0.014, 0.004);
          b.shaft(alloy, 'X', -0.034, s * 0.114, t * 0.122, 0.011, 0.012, 0.011, 6);
        } else {
          b.shaft(alloy, 'Z', s * 0.114, t * 0.114, -0.004, 0.011, 0.008, 0.011, 6);
          b.shaft(steel, 'Y', s * 0.06, -0.141, 0.104 + t * 0.06, 0.006, 0.003, 0.006, 6);
        }
      }
    } else {
      const top = model.baseZ0 / 1000, h = top - floor;
      if (h <= 0) return;
      const compact = model.reach < 1200;
      const width = compact ? 0.35 : 0.625, post = compact ? 0.17 : 0.39;
      const t = Math.min(0.022, h * 0.22);
      shoe(0, 0, width, t);
      b.box(paint, 0, 0, floor + h / 2, post, post, h - t * 2, 0.011);
      b.box(steel, 0, 0, top - t / 2, width * 0.78, width * 0.78, t, 0.003);
      if (h > 0.16) {
        for (let i = 0; i < 4; ++i) {
          // Welded triangular ribs, narrow edge at the top of the column.
          const rib = block(0.065, 0.012, 0.11);
          const p = rib.attributes.position;
          for (let j = 0; j < p.count; ++j) {
            if (p.getZ(j) > 0 && p.getX(j) > 0) p.setX(j, -0.026);
          }
          rib.computeVertexNormals();
          rib.translate(post / 2 + 0.0325, 0, 0).rotateZ(i * Math.PI / 2);
          b.add(rib, paint, 0, 0, floor + t + 0.055);
        }
      }
    }
    b.finish();
  }

  return { equipment, block, roundStock, gripper, support, variant };
})();
