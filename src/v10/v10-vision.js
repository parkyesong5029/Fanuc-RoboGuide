/* ============================================================================
 * V10 iRVision & iRPickTool: 2D Vision Offset (PR[50]), 3DV Blue-Pattern
 * Depth Map & Bin Picking (PR[51]), and Conveyor Tracking Queue Simulator.
 * Never mutates V9 default registers PR[10..21].
 * ============================================================================ */
const VisionSim = (() => {
  let mode = '2d'; // '2d' | '3dv' | 'track'
  let camOverlayVisible = false;
  let camGroup = null;
  let blueBeamMesh = null;
  let blueBeamTimer = 0;
  let binGroup = null;
  let binItems = [];
  let trackGroup = null;
  let trackItems = [];

  const cfg = {
    pr2d: 50,
    pr3d: 51,
    rFound: 50,
    refX: 520,
    refY: 175,
    refZ: 128,
    last2D: null,
    last3DV: null,
    trackRun: false,
    beltSpeed: 180,
    spawnRate: 1.6,
    surge: false,
    starve: false,
    spawnAcc: 0,
    queueCount: 0,
    pickedCount: 0,
    missedCount: 0
  };

  function sc() { return Kinematics.getModel().reach > 1200 ? 1.55 : 1.0; }

  function ensureCamOverlay() {
    const intr = Scene3D.getInternals && Scene3D.getInternals();
    if (!intr || !intr.worldGroup) return null;
    if (!camGroup) {
      camGroup = new THREE.Group();
      const s = sc();
      const cx = (520 * s) / 1000, cy = (175 * s) / 1000, cz = 0.72;
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, 0.07, 0.06),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.35 })
      );
      body.position.set(cx, cy, cz);
      camGroup.add(body);
      const lens = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.026, 0.03, 18),
        new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x0369a1, emissiveIntensity: 0.4 })
      );
      lens.rotation.x = Math.PI / 2;
      lens.position.set(cx, cy, cz - 0.04);
      camGroup.add(lens);
      // Translucent FOV frustum
      const frust = new THREE.Mesh(
        new THREE.ConeGeometry(0.24 * s, 0.56, 4, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.14, wireframe: true })
      );
      frust.rotation.x = Math.PI / 2;
      frust.rotation.y = Math.PI / 4;
      frust.position.set(cx, cy, cz - 0.32);
      camGroup.add(frust);

      // 3DV Blue Structured-Light Pattern Projection Cone
      blueBeamMesh = new THREE.Mesh(
        new THREE.ConeGeometry(0.22 * s, 0.54, 16, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x2563eb, transparent: true, opacity: 0.42, side: THREE.DoubleSide })
      );
      blueBeamMesh.rotation.x = Math.PI / 2;
      blueBeamMesh.position.set(cx, cy, cz - 0.31);
      blueBeamMesh.visible = false;
      camGroup.add(blueBeamMesh);

      camGroup.visible = camOverlayVisible;
      intr.worldGroup.add(camGroup);
    }
    return intr;
  }

  function toggleCameraOverlay(force) {
    ensureCamOverlay();
    camOverlayVisible = typeof force === 'boolean' ? force : !camOverlayVisible;
    if (camGroup) camGroup.visible = camOverlayVisible;
    const btn = document.getElementById('v10-cam-fov-btn');
    if (btn) btn.classList.toggle('active', camOverlayVisible);
    App.logEvent(`iRVision 가상 카메라 FOV ${camOverlayVisible ? '표시' : '숨김'}`);
  }

  // 2D Vision: randomize workpiece position/orientation in FOV
  function randomizeParts2D() {
    const s = sc();
    cfg.refX = Math.round(520 * s);
    cfg.refY = Math.round(175 * s);
    const wc = RobotCtrl.workcell;
    if (!wc.parts || !wc.parts.length) {
      wc.parts = [{ id: 'Part_01', shape: 'box', w: 54, d: 54, h: 48, dia: 54, color: '#ef4444', x: cfg.refX, y: cfg.refY, zBase: 104, pickable: true }];
    }
    wc.parts.forEach((p, idx) => {
      const dx = Math.round((Math.random() - 0.5) * 90);
      const dy = Math.round((Math.random() - 0.5) * 110);
      p.x = cfg.refX + dx;
      p.y = cfg.refY + dy - idx * 65;
      p.rz = Math.round((Math.random() - 0.5) * 70);
    });
    Scene3D.applyWorkcell(wc);
    toggleCameraOverlay(true);
    App.logEvent('iRVision 2D 테스트: 부품 위치/지향각 무작위 배치');
    App.hint('부품을 무작위로 배치했습니다. [2D 스냅샷 촬영]으로 오프셋을 측정해 PR[' + cfg.pr2d + ']에 기록하세요.');
    if (V10Shell.getActiveDrawer() === 'vision') V10Shell.renderDrawer();
  }

  function snap2D() {
    toggleCameraOverlay(true);
    const s = sc();
    cfg.refX = Math.round(520 * s);
    cfg.refY = Math.round(175 * s);
    const target = (RobotCtrl.workcell.parts && RobotCtrl.workcell.parts[0]) || { id: 'Part_01', x: cfg.refX + 22, y: cfg.refY - 18, rz: 14 };
    const dx = +(target.x - cfg.refX).toFixed(2);
    const dy = +(target.y - cfg.refY).toFixed(2);
    const dr = +(target.rz || Math.round((Math.random() - 0.5) * 40)).toFixed(1);
    const score = +(92 + Math.random() * 7.5).toFixed(1);

    // Pre-compensate (x,y) for Rz(dr) * [refX, refY] so UF[0] Offset,PR[50] (Off * T_ref)
    // rotates around the workpiece center and lands exactly on (target.x, target.y)!
    const rad = (dr * Math.PI) / 180;
    const cR = Math.cos(rad), sR = Math.sin(rad);
    const ox = +(target.x - (cR * cfg.refX - sR * cfg.refY)).toFixed(2);
    const oy = +(target.y - (sR * cfg.refX + cR * cfg.refY)).toFixed(2);

    // Write to configured non-conflicting PR[50] & R[50]
    const pr = RobotCtrl.pregs[cfg.pr2d];
    if (pr) {
      pr.c = 'VR_2D_OFS';
      pr.rep = 'C'; pr.init = true;
      pr.x = ox; pr.y = oy; pr.z = 0; pr.w = 0; pr.p = 0; pr.r = dr;
    }
    const r = RobotCtrl.regs[cfg.rFound];
    if (r) { r.c = 'VR_FOUND'; r.v = 1; }
    RobotCtrl.save();

    cfg.last2D = { id: target.id, x: target.x, y: target.y, dx, dy, dr, score, ts: RobotCtrl.stamp() };
    App.logEvent(`iRVision 2D 스냅샷: ${target.id} 감지 (ΔX=${dx}, ΔY=${dy}, ΔR=${dr}°, 점수 ${score}%) → PR[${cfg.pr2d}] 기록`);
    App.hint(`2D 비전 오프셋을 PR[${cfg.pr2d}:VR_2D_OFS]에 기록했습니다 (R[${cfg.rFound}]=1).`);
    if (V10Shell.getActiveDrawer() === 'vision') V10Shell.renderDrawer();
    TP.requestRender();
    return cfg.last2D;
  }

  function generate2DPickProg() {
    if (!cfg.last2D) snap2D();
    const s = sc();
    const rx = cfg.refX, ry = cfg.refY, rz = 132, placeY = Math.round(-200 * s);
    const f = v => (+v).toFixed(3).padStart(10);
    const pBlk = (id, cmt, x, y, z) => `P[${id}:"${cmt}"]{\n   GP1:\n\tUF : 0, UT : 1,\t\tCONFIG : 'N U T, 0, 0, 0',\n\tX = ${f(x)}  mm,\tY = ${f(y)}  mm,\tZ = ${f(z)}  mm,\n\tW =    180.000 deg,\tP =      0.000 deg,\tR =      0.000 deg\n};`;
    const mnLines = [
      '!iRVision 2D Offset Pick',
      `!Uses PR[${cfg.pr2d}] & R[${cfg.rFound}]`,
      'UFRAME_NUM=0', 'UTOOL_NUM=1', 'RO[1]=OFF',
      `IF R[${cfg.rFound}]=0,JMP LBL[99]`,
      'J P[1] 80% FINE',
      `J P[2] 80% CNT50 Offset,PR[${cfg.pr2d}]`,
      `L P[3] 300mm/sec FINE Offset,PR[${cfg.pr2d}]`,
      'RO[1]=ON', 'WAIT 0.30(sec)',
      `L P[2] 400mm/sec CNT50 Offset,PR[${cfg.pr2d}]`,
      'J P[4] 80% CNT50',
      'L P[5] 300mm/sec FINE',
      'RO[1]=OFF', 'WAIT 0.25(sec)',
      'L P[4] 400mm/sec CNT50',
      'J P[1] 80% FINE',
      'LBL[99:END_VR]'
    ];
    const mn = mnLines.map((l, i) => `${String(i + 1).padStart(4)}:  ${l} ;`).join('\n');
    const pos = [
      pBlk(1, 'VR_HOME', rx, 0, 320),
      pBlk(2, 'VR_PICK_APP', rx, ry, 260),
      pBlk(3, 'VR_PICK', rx, ry, rz),
      pBlk(4, 'PLACE_APP', rx, placeY, 260),
      pBlk(5, 'PLACE', rx, placeY, rz)
    ].join('\n');
    const ls = `/PROG  VISION_2D_PICK\n/ATTR\nOWNER\t\t= MNEDITOR;\nCOMMENT\t\t= "iRVision 2D";\nPROG_SIZE\t= 1024;\nCREATE\t\t= DATE 26-12-08  TIME 12:00:00;\nMODIFIED\t= DATE 26-12-08  TIME 12:00:00;\nFILE_NAME\t= ;\nVERSION\t\t= 0;\nLINE_COUNT\t= ${mnLines.length};\nMEMORY_SIZE\t= 1400;\nPROTECT\t\t= READ_WRITE;\nTCD:  STACK_SIZE\t= 0,\n      TASK_PRIORITY\t= 50,\n      TIME_SLICE\t= 0,\n      BUSY_LAMP_OFF\t= 0,\n      ABORT_REQUEST\t= 0,\n      PAUSE_REQUEST\t= 0;\nDEFAULT_GROUP\t= 1,*,*,*,*;\nCONTROL_CODE\t= 00000000 00000000;\n/MN\n${mn}\n/POS\n${pos}\n/END\n`;
    const r = LSParser.parse(ls);
    if (!r.ok) throw new Error(r.error);
    RobotCtrl.programs[r.prog.name] = r.prog;
    RobotCtrl.setSelProg(r.prog.name);
    RobotCtrl.save();
    App.renderCellBrowser();
    RobotCtrl.refreshWaypoints();
    if (typeof PathTools !== 'undefined' && PathTools.refreshMotionPreview) PathTools.refreshMotionPreview();
    TP.openScreen('EDIT');
    TP.render();
    App.logEvent(`iRVision 2D 프로그램 [VISION_2D_PICK] 생성 완료 (Offset,PR[${cfg.pr2d}])`);
    return r.prog;
  }

  // 3DV Blue-Pattern Structured Light + Bin Picking
  function setupBin3DV() {
    const intr = ensureCamOverlay();
    if (!intr) return;
    if (!binGroup) { binGroup = new THREE.Group(); intr.worldGroup.add(binGroup); }
    intr.disposeGroup(binGroup);
    const s = sc();
    const bx = (520 * s) / 1000, by = (175 * s) / 1000, bz = 0.105;
    const binMat = new THREE.MeshStandardMaterial({ color: 0x334155, transparent: true, opacity: 0.45, roughness: 0.5 });
    const wallT = 0.012, bw = 0.28, bd = 0.28, bh = 0.14;
    const addW = (w, d, h, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, d, h), binMat);
      m.position.set(bx + x, by + y, bz + z); binGroup.add(m);
    };
    addW(bw, bd, wallT, 0, 0, wallT / 2);
    addW(bw, wallT, bh, 0, bd / 2, bh / 2);
    addW(bw, wallT, bh, 0, -bd / 2, bh / 2);
    addW(wallT, bd, bh, bw / 2, 0, bh / 2);
    addW(wallT, bd, bh, -bw / 2, 0, bh / 2);

    binItems = [];
    const palette = [0xef4444, 0xf59e0b, 0x22c55e, 0x3b82f6, 0xa855f7, 0x06b6d4];
    for (let i = 0; i < 8; i++) {
      const lx = (Math.random() - 0.5) * 0.18;
      const ly = (Math.random() - 0.5) * 0.18;
      const lz = 0.03 + (i % 3) * 0.032 + Math.random() * 0.014;
      const rz = Math.round((Math.random() - 0.5) * 90);
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 0.038, 0.028),
        new THREE.MeshStandardMaterial({ color: palette[i % palette.length], roughness: 0.4 })
      );
      mesh.position.set(bx + lx, by + ly, bz + lz);
      mesh.rotation.set((Math.random() - 0.5) * 0.25, (Math.random() - 0.5) * 0.25, (rz * Math.PI) / 180);
      binGroup.add(mesh);
      binItems.push({
        id: `BinPart_${i + 1}`,
        x: Math.round((bx + lx) * 1000),
        y: Math.round((by + ly) * 1000),
        z: Math.round((bz + lz + 0.016) * 1000),
        rz, mesh, picked: false
      });
    }
    toggleCameraOverlay(true);
    App.logEvent('3DV 빈 피킹: 부품 8개 상자 내 무작위 3D 적재 완료');
    if (V10Shell.getActiveDrawer() === 'vision') V10Shell.renderDrawer();
  }

  function scan3DV() {
    ensureCamOverlay();
    if (!binItems.length) setupBin3DV();
    if (blueBeamMesh) { blueBeamMesh.visible = true; blueBeamTimer = 1.4; }
    const avail = binItems.filter(it => !it.picked).sort((a, b) => b.z - a.z);
    if (!avail.length) {
      App.hint('빈(상자)이 비었습니다. [빈 부품 다시 채우기]를 누르세요.');
      return null;
    }
    const top = avail[0];
    const pr = RobotCtrl.pregs[cfg.pr3d];
    if (pr) {
      pr.c = '3DV_PICK';
      pr.rep = 'C'; pr.init = true;
      pr.x = top.x; pr.y = top.y; pr.z = top.z; pr.w = 180; pr.p = 0; pr.r = top.rz;
    }
    RobotCtrl.save();
    cfg.last3DV = {
      id: top.id, x: top.x, y: top.y, z: top.z, rz: top.rz,
      remaining: avail.length, pointsCloud: 48200 + Math.floor(Math.random() * 6000)
    };
    App.logEvent(`3DV 청색 패턴 스캔: 최상단 부품 ${top.id} (X:${top.x}, Y:${top.y}, Z:${top.z}) → PR[${cfg.pr3d}] 기록`);
    App.hint(`3DV 깊이맵 스캔 완료! 최상단 ${top.id} 좌표를 PR[${cfg.pr3d}:3DV_PICK]에 기록했습니다.`);
    if (V10Shell.getActiveDrawer() === 'vision') V10Shell.renderDrawer();
    TP.requestRender();
    return cfg.last3DV;
  }

  function generateBinPickProg() {
    if (!cfg.last3DV) scan3DV();
    const s = sc();
    const hx = Math.round(520 * s), py = Math.round(-210 * s);
    const f = v => (+v).toFixed(3).padStart(10);
    const pBlk = (id, cmt, x, y, z) => `P[${id}:"${cmt}"]{\n   GP1:\n\tUF : 0, UT : 1,\t\tCONFIG : 'N U T, 0, 0, 0',\n\tX = ${f(x)}  mm,\tY = ${f(y)}  mm,\tZ = ${f(z)}  mm,\n\tW =    180.000 deg,\tP =      0.000 deg,\tR =      0.000 deg\n};`;
    const mnLines = [
      '!iRVision 3DV Bin Picking',
      `!Target pose in PR[${cfg.pr3d}]`,
      'UFRAME_NUM=0', 'UTOOL_NUM=1', 'RO[1]=OFF',
      'J P[1] 80% FINE',
      `J PR[${cfg.pr3d}] 60% FINE`,
      'RO[1]=ON', 'WAIT 0.30(sec)',
      'J P[1] 80% CNT50',
      'J P[2] 80% CNT50',
      'L P[3] 300mm/sec FINE',
      'RO[1]=OFF', 'WAIT 0.25(sec)',
      'L P[2] 400mm/sec CNT50',
      'J P[1] 80% FINE'
    ];
    const mn = mnLines.map((l, i) => `${String(i + 1).padStart(4)}:  ${l} ;`).join('\n');
    const pos = [
      pBlk(1, 'BIN_HOME', hx, Math.round(175 * s), 330),
      pBlk(2, 'KIT_APP', hx, py, 280),
      pBlk(3, 'KIT_DROP', hx, py, 140)
    ].join('\n');
    const ls = `/PROG  BIN_PICK_3DV\n/ATTR\nOWNER\t\t= MNEDITOR;\nCOMMENT\t\t= "3DV BinPick";\nPROG_SIZE\t= 1024;\nCREATE\t\t= DATE 26-12-08  TIME 12:00:00;\nMODIFIED\t= DATE 26-12-08  TIME 12:00:00;\nFILE_NAME\t= ;\nVERSION\t\t= 0;\nLINE_COUNT\t= ${mnLines.length};\nMEMORY_SIZE\t= 1400;\nPROTECT\t\t= READ_WRITE;\nTCD:  STACK_SIZE\t= 0,\n      TASK_PRIORITY\t= 50,\n      TIME_SLICE\t= 0,\n      BUSY_LAMP_OFF\t= 0,\n      ABORT_REQUEST\t= 0,\n      PAUSE_REQUEST\t= 0;\nDEFAULT_GROUP\t= 1,*,*,*,*;\nCONTROL_CODE\t= 00000000 00000000;\n/MN\n${mn}\n/POS\n${pos}\n/END\n`;
    const r = LSParser.parse(ls);
    if (!r.ok) throw new Error(r.error);
    RobotCtrl.programs[r.prog.name] = r.prog;
    RobotCtrl.setSelProg(r.prog.name);
    RobotCtrl.save();
    App.renderCellBrowser();
    RobotCtrl.refreshWaypoints();
    if (typeof PathTools !== 'undefined' && PathTools.refreshMotionPreview) PathTools.refreshMotionPreview();
    TP.openScreen('EDIT');
    TP.render();
    App.logEvent(`3DV 빈 피킹 프로그램 [BIN_PICK_3DV] 생성 완료 (PR[${cfg.pr3d}])`);
    return r.prog;
  }

  // iRPickTool Conveyor Tracking Queue Simulator
  function toggleTracking(force) {
    const intr = ensureCamOverlay();
    if (!intr) return;
    cfg.trackRun = typeof force === 'boolean' ? force : !cfg.trackRun;
    if (!trackGroup) { trackGroup = new THREE.Group(); intr.worldGroup.add(trackGroup); }
    if (!cfg.trackRun) {
      intr.disposeGroup(trackGroup);
      trackItems = [];
      cfg.queueCount = 0;
    } else {
      toggleCameraOverlay(true);
      App.logEvent(`iRPickTool 컨베이어 트래킹 시작 (${cfg.beltSpeed} mm/s)`);
    }
    if (V10Shell.getActiveDrawer() === 'vision') V10Shell.renderDrawer();
  }

  function tick(dt) {
    if (blueBeamTimer > 0 && blueBeamMesh) {
      blueBeamTimer -= dt;
      blueBeamMesh.material.opacity = 0.25 + 0.25 * Math.abs(Math.sin(blueBeamTimer * 12));
      if (blueBeamTimer <= 0) blueBeamMesh.visible = false;
    }
    if (cfg.trackRun && trackGroup) {
      const s = sc();
      const xBelt = (520 * s) / 1000;
      const rate = cfg.starve ? 0.15 : (cfg.surge ? cfg.spawnRate * 2.2 : cfg.spawnRate);
      cfg.spawnAcc += dt * rate;
      if (cfg.spawnAcc >= 1) {
        cfg.spawnAcc = 0;
        const m = new THREE.Mesh(
          new THREE.BoxGeometry(0.052, 0.052, 0.036),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35 })
        );
        m.position.set(xBelt + (Math.random() - 0.5) * 0.08, 0.58 * s, 0.13);
        trackGroup.add(m);
        trackItems.push({ mesh: m, tracked: false, picked: false });
      }
      const dy = (cfg.beltSpeed / 1000) * dt;
      let q = 0;
      for (let i = trackItems.length - 1; i >= 0; i--) {
        const it = trackItems[i];
        it.mesh.position.y -= dy;
        if (!it.tracked && it.mesh.position.y < 0.35 * s) {
          it.tracked = true;
          it.mesh.material.color.setHex(0x22c55e);
        }
        if (it.tracked && !it.picked) q++;
        if (it.tracked && !it.picked && it.mesh.position.y < 0.02 && it.mesh.position.y > -0.16) {
          if (!cfg.surge || Math.random() > 0.2) {
            it.picked = true;
            cfg.pickedCount++;
            trackGroup.remove(it.mesh);
            if (it.mesh.geometry) it.mesh.geometry.dispose();
            if (it.mesh.material) it.mesh.material.dispose();
            trackItems.splice(i, 1);
            continue;
          }
        }
        if (it.mesh.position.y < -0.58 * s) {
          if (!it.picked) cfg.missedCount++;
          trackGroup.remove(it.mesh);
          if (it.mesh.geometry) it.mesh.geometry.dispose();
          if (it.mesh.material) it.mesh.material.dispose();
          trackItems.splice(i, 1);
        }
      }
      cfg.queueCount = q;
      const eq = document.getElementById('v10-vr-q');
      const ep = document.getElementById('v10-vr-pick');
      const em = document.getElementById('v10-vr-miss');
      if (eq) eq.textContent = String(cfg.queueCount);
      if (ep) ep.textContent = String(cfg.pickedCount);
      if (em) em.textContent = String(cfg.missedCount);
    }
  }

  function draw2DCanvas(cv) {
    if (!cv) return;
    const ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    ctx.fillStyle = '#090f18'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 24) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += 24) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    // Reference crosshair
    ctx.strokeStyle = '#475569'; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); ctx.stroke();
    ctx.setLineDash([]);
    const d = cfg.last2D;
    if (d) {
      const px = W / 2 + Math.max(-110, Math.min(110, d.dx * 1.4));
      const py = H / 2 - Math.max(-55, Math.min(55, d.dy * 0.9));
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate((-d.dr * Math.PI) / 180);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
      ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 2;
      ctx.fillRect(-24, -18, 48, 36);
      ctx.strokeRect(-24, -18, 48, 36);
      ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.moveTo(0, -8); ctx.lineTo(0, 8); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#4ade80'; ctx.font = 'bold 11px Consolas, monospace';
      ctx.fillText(`FOUND ${d.id}  SCORE ${d.score}%`, 8, 16);
      ctx.fillStyle = '#fde047';
      ctx.fillText(`dX:${d.dx}  dY:${d.dy}  dR:${d.dr}deg -> PR[${cfg.pr2d}]`, 8, H - 8);
    } else {
      ctx.fillStyle = '#94a3b8'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('[2D 스냅샷 촬영]을 눌러 가상 카메라로 부품을 인식하세요', W / 2, H / 2 + 4);
    }
  }

  function draw3DVCanvas(cv) {
    if (!cv) return;
    const ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    ctx.fillStyle = '#070c18'; ctx.fillRect(0, 0, W, H);
    // Blue structured-light grid background
    ctx.strokeStyle = 'rgba(37, 99, 235, 0.25)';
    for (let x = 0; x < W; x += 12) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    if (binItems.length) {
      const s = sc();
      const bx = 520 * s, by = 175 * s;
      binItems.forEach(it => {
        if (it.picked) return;
        const px = W / 2 + (it.x - bx) * 0.9;
        const py = H / 2 - (it.y - by) * 0.5;
        const normZ = Math.max(0, Math.min(1, (it.z - 120) / 110));
        const hue = Math.round((1 - normZ) * 220);
        ctx.fillStyle = `hsla(${hue}, 90%, 55%, 0.78)`;
        ctx.fillRect(px - 18, py - 12, 36, 24);
        if (cfg.last3DV && cfg.last3DV.id === it.id) {
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
          ctx.strokeRect(px - 20, py - 14, 40, 28);
        }
      });
      if (cfg.last3DV) {
        ctx.fillStyle = '#60a5fa'; ctx.font = 'bold 11px Consolas, monospace';
        ctx.fillText(`3DV TOP: ${cfg.last3DV.id}  Z=${cfg.last3DV.z}mm  PTS:${cfg.last3DV.pointsCloud}`, 8, 16);
      }
    } else {
      ctx.fillStyle = '#94a3b8'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('[빈 부품 채우기] 후 [3DV 청색 패턴 스캔]을 실행하세요', W / 2, H / 2 + 4);
    }
  }

  function renderPanel(body) {
    body.innerHTML = `
      <div class="v10-subtabs">
        <button class="v10-subtab ${mode === '2d' ? 'active' : ''}" onclick="VisionSim.open('2d')">2D 비전</button>
        <button class="v10-subtab ${mode === '3dv' ? 'active' : ''}" onclick="VisionSim.open('3dv')">3DV 빈 피킹</button>
        <button class="v10-subtab ${mode === 'track' ? 'active' : ''}" onclick="VisionSim.open('track')">iRPickTool 트래킹</button>
      </div>
      ${mode === '2d' ? `
        <div class="v10-card">
          <div class="v10-card-hdr"><span>2D 비전 가상 카메라 (단일 레이어 X/Y/Rz 보정)</span></div>
          <canvas id="v10-vr2d-cv" class="v10-canvas-box" width="336" height="145"></canvas>
          <div class="v10-grid2">
            <div class="v10-field"><label>오프셋 PR 번호 (기본 50)</label><input type="number" min="1" max="100" value="${cfg.pr2d}" onchange="VisionSim.setReg('pr2d',this.value)"></div>
            <div class="v10-field"><label>감지 플래그 R 번호</label><input type="number" min="1" max="200" value="${cfg.rFound}" onchange="VisionSim.setReg('rFound',this.value)"></div>
          </div>
          <div class="v10-grid2">
            <button class="v10-btn" onclick="VisionSim.randomizeParts2D()">부품 무작위 배치</button>
            <button class="v10-btn accent" onclick="VisionSim.snap2D()">2D 스냅샷 촬영</button>
          </div>
          <div class="v10-grid2">
            <button class="v10-btn primary" onclick="VisionSim.generate2DPickProg()">보정 TP 프로그램 생성</button>
            <button class="v10-btn success" onclick="V10Shell.runSelectedProgram()">▶ 보정 픽킹 실행</button>
          </div>
        </div>
      ` : mode === '3dv' ? `
        <div class="v10-card">
          <div class="v10-card-hdr"><span>3DV 센서 (청색 패턴 투사 · 깊이맵 빈 피킹)</span></div>
          <canvas id="v10-vr3d-cv" class="v10-canvas-box" width="336" height="145"></canvas>
          <div class="v10-field"><label>목표 좌표 PR 번호 (기본 51 · 기존 PR[10..21] 보호)</label><input type="number" min="1" max="100" value="${cfg.pr3d}" onchange="VisionSim.setReg('pr3d',this.value)"></div>
          <div class="v10-grid2">
            <button class="v10-btn" onclick="VisionSim.setupBin3DV()">빈 부품 채우기 (8개)</button>
            <button class="v10-btn accent" onclick="VisionSim.scan3DV()">3DV 청색 패턴 스캔</button>
          </div>
          <div class="v10-grid2">
            <button class="v10-btn primary" onclick="VisionSim.generateBinPickProg()">빈 피킹 TP 생성</button>
            <button class="v10-btn success" onclick="V10Shell.runSelectedProgram()">▶ 빈 피킹 실행</button>
          </div>
        </div>
      ` : `
        <div class="v10-card">
          <div class="v10-card-hdr"><span>iRPickTool 실시간 컨베이어 트래킹 큐</span></div>
          <div class="v10-muted">이동 중인 부품을 비전 게이트로 감지해 큐 메모리에 등록하고, 써지(급증) 및 라인 고갈 상황에서의 버퍼링을 검증합니다.</div>
          <div class="v10-grid2">
            <div class="v10-field"><label>컨베이어 속도(mm/s)</label><input type="number" value="${cfg.beltSpeed}" onchange="VisionSim.setTrack('beltSpeed',this.value)"></div>
            <div class="v10-field"><label>부품 투입(개/초)</label><input type="number" step="0.2" value="${cfg.spawnRate}" onchange="VisionSim.setTrack('spawnRate',this.value)"></div>
          </div>
          <div class="v10-grid2">
            <label class="wc-chk"><input type="checkbox" ${cfg.surge ? 'checked' : ''} onchange="VisionSim.setTrack('surge',this.checked)"> 써지(투입 급증)</label>
            <label class="wc-chk"><input type="checkbox" ${cfg.starve ? 'checked' : ''} onchange="VisionSim.setTrack('starve',this.checked)"> 라인 고갈 테스트</label>
          </div>
          <div class="v10-kpi-row">
            <div class="v10-kpi"><div class="k">트래킹 큐</div><div class="v" id="v10-vr-q">${cfg.queueCount}</div></div>
            <div class="v10-kpi"><div class="k">픽킹 완료</div><div class="v ok" id="v10-vr-pick">${cfg.pickedCount}</div></div>
            <div class="v10-kpi"><div class="k">통과(누락)</div><div class="v ${cfg.missedCount > 0 ? 'warn' : 'ok'}" id="v10-vr-miss">${cfg.missedCount}</div></div>
          </div>
          <button class="v10-btn ${cfg.trackRun ? 'danger' : 'success'}" onclick="VisionSim.toggleTracking()">${cfg.trackRun ? '컨베이어 트래킹 정지' : '컨베이어 트래킹 시작'}</button>
        </div>
      `}
    `;
    if (mode === '2d') draw2DCanvas(document.getElementById('v10-vr2d-cv'));
    if (mode === '3dv') draw3DVCanvas(document.getElementById('v10-vr3d-cv'));
  }

  function setReg(field, val) {
    const n = Math.max(1, Math.min(200, Math.round(parseFloat(val) || 50)));
    cfg[field] = n;
  }

  function setTrack(field, val) {
    if (typeof cfg[field] === 'boolean') cfg[field] = !!val;
    else { const n = parseFloat(val); if (!isNaN(n)) cfg[field] = Math.max(0.1, n); }
    if (V10Shell.getActiveDrawer() === 'vision') V10Shell.renderDrawer();
  }

  function open(m) {
    if (m && ['2d', '3dv', 'track'].includes(m)) mode = m;
    V10Shell.openDrawer('vision', 'iRVision · 컨베이어 트래킹', mode.toUpperCase(), 'camera', renderPanel);
    V10Shell.setEduTip('iRVision 비전 센서', '고정 지그 없이 2D/3DV 가상 카메라로 무작위 부품 위치를 인식해 PR[50]/PR[51] 오프셋으로 자동 보정합니다.');
  }

  function init() {
    if (typeof Scene3D !== 'undefined' && Scene3D.registerTickHook) Scene3D.registerTickHook(tick);
    window.VisionSim = VisionSim;
  }

  return {
    init, open, toggleCameraOverlay, randomizeParts2D, snap2D, generate2DPickProg,
    setupBin3DV, scan3DV, generateBinPickProg, toggleTracking, setReg, setTrack,
    getConfig: () => Object.assign({}, cfg)
  };
})();
