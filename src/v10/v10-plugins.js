/* ============================================================================
 * V10 PROCESS PLUGINS: HandlingPRO, WeldPRO, SpotPRO, PalletPRO, PaintPRO,
 *                      iRPickPRO (+ Robot_2 Slave Rig), ChamferingPRO
 * All generated TP programs use standard HandlingTool instructions for 100%
 * FanucTpCodec (.TP binary) compatibility.
 * ============================================================================ */
const ProcessPlugins = (() => {
  const META = {
    handling: { name: 'HandlingPRO',   badge: '자재 이송', ico: 'box',       desc: '자재 적재·하재, 포장, 부품 조립 및 컨베이어 이송 셀을 시뮬레이션합니다.' },
    weld:     { name: 'WeldPRO',       badge: '아크 용접', ico: 'flame',     desc: '용접선 자동 경로, 토치 작업각/진행각 및 전압·전류 파라미터와 3D 아크 비드를 시뮬레이션합니다.' },
    spot:     { name: 'SpotPRO',       badge: '스폿 용접', ico: 'crosshair', desc: '차체/패널 다점 스폿 용접 포인트를 자동 추출하고 충돌 회피 어프로치 경로를 생성합니다.' },
    pallet:   { name: 'PalletPRO',     badge: '팔레타이징', ico: 'layers',    desc: '표준 적재 패턴(블록·인터락·핀휠)을 3D로 즉시 시각화하고 PalletTool 호환 TP 프로그램을 생성합니다.' },
    paint:    { name: 'PaintPRO',      badge: '정밀 도장', ico: 'droplet',   desc: '표면 영역 기반 래스터 도장 경로, 분사 폭·오버랩·건 트리거 타이밍 및 3D 스프레이 팬을 제어합니다.' },
    irpick:   { name: 'iRPickPRO',     badge: '고속 픽킹', ico: 'activity',  desc: '컨베이어 흐름(병렬/역흐름/직교), 써지·고갈 상태 및 2대 로봇 부하 분산을 시뮬레이션합니다.' },
    chamfer:  { name: 'ChamferingPRO', badge: '디버링·모따기', ico: 'scissors', desc: '부품 가공 단면의 정밀 디버링·모따기 경로를 자동 생성하고 가상 힘 제어를 모니터링합니다.' }
  };

  let active = 'handling';
  let fxGroup = null;
  let palletPrevGroup = null;
  let weldBeadGroup = null;
  let paintCoatGroup = null;
  let sprayFanMesh = null;
  let arcSparkMesh = null;
  let spotMarkersGroup = null;
  let sharedBeadGeo = null, sharedBeadMat = null;
  let sharedPatchGeo = null, sharedPatchMat = null;
  let slaveRobotGroup = null;
  let slaveArm = null;
  let irpickPartsGroup = null;
  let lastWeldPos = null;
  let paintCoveredCount = 0;

  const cfg = {
    handling: { speed: 500, pickZ: 130, safeZ: 280, dwell: 0.4 },
    weld:     { workAngle: 45, travelAngle: 12, voltage: 22.5, current: 185, speed: 120, seamLen: 260, weave: false },
    spot:     { count: 6, pitch: 55, retractZ: 85, gunTime: 0.3 },
    pallet:   { pattern: 'block', cols: 2, rows: 3, layers: 2, boxW: 90, boxD: 75, boxH: 55, gap: 8, slipSheet: true },
    paint:    { width: 260, height: 220, sprayW: 70, overlap: 30, standoff: 140, speed: 320 },
    irpick:   { flow: 'parallel', beltSpeed: 220, ratePpm: 45, running: false, surge: false, starve: false, r1Picks: 0, r2Picks: 0, missed: 0, phase: 0, items: [] },
    chamfer:  { depth: 2.0, feed: 140, targetForce: 18, rectW: 160, rectD: 120 }
  };

  function scaleReach() {
    return Kinematics.getModel().reach > 1200 ? 1.55 : 1.0;
  }

  function floorZ() {
    const mdl = Kinematics.getModel();
    return (RobotCtrl.workcell && RobotCtrl.workcell.floorZ != null) ? RobotCtrl.workcell.floorZ : (mdl.floorZ != null ? mdl.floorZ : -400);
  }

  function ensureGroups() {
    const intr = Scene3D.getInternals && Scene3D.getInternals();
    if (!intr || !intr.worldGroup) return null;
    if (!fxGroup) {
      fxGroup = new THREE.Group();
      intr.worldGroup.add(fxGroup);
      palletPrevGroup = new THREE.Group(); fxGroup.add(palletPrevGroup);
      weldBeadGroup = new THREE.Group(); fxGroup.add(weldBeadGroup);
      paintCoatGroup = new THREE.Group(); fxGroup.add(paintCoatGroup);
      spotMarkersGroup = new THREE.Group(); fxGroup.add(spotMarkersGroup);
      irpickPartsGroup = new THREE.Group(); fxGroup.add(irpickPartsGroup);

      // Arc spark sphere at TCP (shown when DO[10]=ON)
      arcSparkMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.022, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0.92 })
      );
      arcSparkMesh.visible = false;
      fxGroup.add(arcSparkMesh);

      // Paint spray fan cone (shown when DO[12]=ON)
      sprayFanMesh = new THREE.Mesh(
        new THREE.ConeGeometry(0.065, 0.16, 18, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.32, side: THREE.DoubleSide })
      );
      sprayFanMesh.visible = false;
      fxGroup.add(sprayFanMesh);
    }
    return intr;
  }

  // Helper: build valid .LS text and register into RobotCtrl via native LSParser
  function installLsProgram(lsText) {
    const res = LSParser.parse(lsText);
    if (!res.ok) throw new Error(res.error || 'LS parse failed');
    RobotCtrl.programs[res.prog.name] = res.prog;
    RobotCtrl.setSelProg(res.prog.name);
    RobotCtrl.save();
    App.renderCellBrowser();
    RobotCtrl.refreshWaypoints();
    if (typeof PathTools !== 'undefined' && PathTools.refreshMotionPreview) PathTools.refreshMotionPreview();
    TP.openScreen('EDIT');
    TP.render();
    return res.prog;
  }

  function fmtPosBlock(id, cmt, uf, ut, x, y, z, w, p, r) {
    const f = v => (+v).toFixed(3).padStart(10);
    const hdr = cmt ? `P[${id}:"${cmt.slice(0, 16)}"]` : `P[${id}]`;
    return `${hdr}{\n   GP1:\n\tUF : ${uf}, UT : ${ut},\t\tCONFIG : 'N U T, 0, 0, 0',\n\tX = ${f(x)}  mm,\tY = ${f(y)}  mm,\tZ = ${f(z)}  mm,\n\tW = ${f(w)} deg,\tP = ${f(p)} deg,\tR = ${f(r)} deg\n};`;
  }

  function buildLs(name, comment, mnLines, posBlocks) {
    const mn = mnLines.map((l, i) => `${String(i + 1).padStart(4)}:  ${l} ;`).join('\n');
    return `/PROG  ${name}\n/ATTR\nOWNER\t\t= MNEDITOR;\nCOMMENT\t\t= "${comment.slice(0, 16)}";\nPROG_SIZE\t= 1024;\nCREATE\t\t= DATE 26-12-08  TIME 12:00:00;\nMODIFIED\t= DATE 26-12-08  TIME 12:00:00;\nFILE_NAME\t= ;\nVERSION\t\t= 0;\nLINE_COUNT\t= ${mnLines.length};\nMEMORY_SIZE\t= 1400;\nPROTECT\t\t= READ_WRITE;\nTCD:  STACK_SIZE\t= 0,\n      TASK_PRIORITY\t= 50,\n      TIME_SLICE\t= 0,\n      BUSY_LAMP_OFF\t= 0,\n      ABORT_REQUEST\t= 0,\n      PAUSE_REQUEST\t= 0;\nDEFAULT_GROUP\t= 1,*,*,*,*;\nCONTROL_CODE\t= 00000000 00000000;\n/MN\n${mn}\n/POS\n${posBlocks.join('\n')}\n/END\n`;
  }

  function clearFx() {
    const intr = ensureGroups();
    if (!intr) return;
    intr.disposeGroup(palletPrevGroup);
    intr.disposeGroup(weldBeadGroup);
    intr.disposeGroup(paintCoatGroup);
    intr.disposeGroup(spotMarkersGroup);
    if (arcSparkMesh) arcSparkMesh.visible = false;
    if (sprayFanMesh) sprayFanMesh.visible = false;
    lastWeldPos = null;
    paintCoveredCount = 0;
  }

  // Compute palletizing box positions for Block / Interlock / Pinwheel patterns
  function computePalletSlots() {
    const p = cfg.pallet;
    const sc = scaleReach();
    const baseX = Math.round(520 * sc);
    const baseY = Math.round(-210 * sc);
    const baseZ = 115;
    const slots = [];
    const totalW = p.cols * p.boxW + (p.cols - 1) * p.gap;
    const totalD = p.rows * p.boxD + (p.rows - 1) * p.gap;
    for (let ly = 0; ly < p.layers; ly++) {
      const z = baseZ + ly * (p.boxH + (p.slipSheet ? 3 : 0)) + p.boxH / 2;
      for (let r = 0; r < p.rows; r++) {
        for (let c = 0; c < p.cols; c++) {
          let x = baseX - totalW / 2 + c * (p.boxW + p.gap) + p.boxW / 2;
          let y = baseY - totalD / 2 + r * (p.boxD + p.gap) + p.boxD / 2;
          let rz = 0;
          if (p.pattern === 'interlock' && ly % 2 === 1) {
            rz = 90;
            const tx = baseX - totalD / 2 + r * (p.boxD + p.gap) + p.boxD / 2;
            const ty = baseY - totalW / 2 + c * (p.boxW + p.gap) + p.boxW / 2;
            x = tx; y = ty;
          } else if (p.pattern === 'pinwheel') {
            rz = ((r + c + ly) % 2) ? 90 : 0;
          }
          slots.push({ x: Math.round(x), y: Math.round(y), z: Math.round(z), rz, ly: ly + 1, w: p.boxW, d: p.boxD, h: p.boxH });
        }
      }
    }
    return slots;
  }

  function renderPalletPreview3D() {
    const intr = ensureGroups();
    if (!intr) return;
    intr.disposeGroup(palletPrevGroup);
    const slots = computePalletSlots();
    const colors = [0x3b82f6, 0x22c55e, 0xf59e0b, 0xa855f7];
    slots.forEach((s, idx) => {
      const geo = new THREE.BoxGeometry(s.w / 1000, s.d / 1000, s.h / 1000);
      const mat = new THREE.MeshStandardMaterial({
        color: colors[(s.ly - 1) % colors.length],
        transparent: true, opacity: 0.42, roughness: 0.4
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(s.x / 1000, s.y / 1000, s.z / 1000);
      mesh.rotation.z = (s.rz * Math.PI) / 180;
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0xfde047 }));
      mesh.add(edge);
      palletPrevGroup.add(mesh);
    });
  }

  function buildSlaveRobot2() {
    const intr = ensureGroups();
    if (!intr) return;
    if (slaveRobotGroup) { intr.disposeGroup(slaveRobotGroup); intr.worldGroup.remove(slaveRobotGroup); slaveRobotGroup = null; }
    const sc = scaleReach();
    const fz = floorZ() / 1000;
    slaveRobotGroup = new THREE.Group();
    slaveRobotGroup.position.set(0, -0.95 * sc, 0);
    const matY = new THREE.MeshStandardMaterial({ color: 0xf5c400, roughness: 0.35, metalness: 0.25 });
    const matD = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.5, metalness: 0.5 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * sc, 0.16 * sc, Math.max(0.25, -fz), 20), matD);
    base.rotation.x = Math.PI / 2; base.position.z = fz / 2;
    slaveRobotGroup.add(base);
    slaveArm = new THREE.Group();
    slaveArm.position.set(0, 0, 0.12 * sc);
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.11 * sc, 0.11 * sc, 0.52 * sc), matY);
    col.position.z = 0.26 * sc; slaveArm.add(col);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.62 * sc, 0.09 * sc, 0.09 * sc), matY);
    beam.position.set(0.31 * sc, 0, 0.52 * sc); slaveArm.add(beam);
    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * sc, 0.03 * sc, 0.18 * sc, 14), matD);
    wrist.rotation.x = Math.PI / 2; wrist.position.set(0.60 * sc, 0, 0.43 * sc); slaveArm.add(wrist);
    slaveRobotGroup.add(slaveArm);
    const lbl = new THREE.Sprite(new THREE.SpriteMaterial({ map: intr.makeLabelTexture('Robot_2 (iRPick)', '#1e293b', '#f5c400', 256, 56), transparent: true }));
    lbl.scale.set(0.35, 0.075, 1); lbl.position.set(0, 0, 0.85 * sc);
    slaveRobotGroup.add(lbl);
    intr.worldGroup.add(slaveRobotGroup);
  }

  function removeSlaveRobot2() {
    const intr = Scene3D.getInternals && Scene3D.getInternals();
    if (slaveRobotGroup && intr) {
      intr.disposeGroup(slaveRobotGroup);
      intr.worldGroup.remove(slaveRobotGroup);
      slaveRobotGroup = null; slaveArm = null;
    }
    if (irpickPartsGroup && intr) intr.disposeGroup(irpickPartsGroup);
  }

  // Explicitly requested Demo Cell loader (NEVER runs silently on tab/plugin click!)
  function loadDemoCell(pluginId, force = false) {
    const id = pluginId || active;
    const hasCustom = (RobotCtrl.workcell.cads && RobotCtrl.workcell.cads.length > 0) || (RobotCtrl.workcell.objects && RobotCtrl.workcell.objects.length > 4);
    if (!force && hasCustom) {
      if (!confirm('현재 워크셀(커스텀 설비/CAD 포함)을 해당 공정 샘플 셀로 교체할까요? (기존 TP 프로그램은 유지됩니다)')) return false;
    }
    clearFx();
    removeSlaveRobot2();
    const sc = scaleReach();
    const fz = floorZ();
    const th = Math.round(-fz + 100);
    let wc = RobotCtrl.workcell;
    if (id !== 'handling') wc.cads = [];

    if (id === 'weld') {
      wc.gripper = { type: 'torch', length: 190, width: 42, depth: 42, color: '#1e293b', accentColor: '#f97316' };
      wc.objects = [
        { id: 'obj_wtable', name: '용접 정반 테이블', shape: 'table', x: Math.round(560 * sc), y: 0, zBase: fz, w: Math.round(480 * sc), d: Math.round(780 * sc), h: th, dia: 200, rz: 0, color: '#334155', opacity: 1, collide: true, visible: true },
        { id: 'obj_wplate', name: '용접 모재 (베이스)', shape: 'box', x: Math.round(540 * sc), y: 0, zBase: 100, w: Math.round(220 * sc), d: Math.round(360 * sc), h: 16, dia: 100, rz: 0, color: '#64748b', opacity: 1, collide: false, visible: true },
        { id: 'obj_wrib',   name: '용접 모재 (수직 리브)', shape: 'box', x: Math.round(585 * sc), y: 0, zBase: 116, w: 14, d: Math.round(320 * sc), h: 85, dia: 100, rz: 0, color: '#94a3b8', opacity: 1, collide: false, visible: true }
      ];
      wc.parts = [];
    } else if (id === 'spot') {
      wc.gripper = { type: 'torch', length: 185, width: 55, depth: 55, color: '#1e293b', accentColor: '#ef4444' };
      wc.objects = [
        { id: 'obj_spotjig', name: '차체 패널 지그', shape: 'table', x: Math.round(560 * sc), y: 0, zBase: fz, w: Math.round(460 * sc), d: Math.round(780 * sc), h: th, dia: 200, rz: 0, color: '#334155', opacity: 1, collide: true, visible: true },
        { id: 'obj_panel',   name: '자동차 사이드 패널', shape: 'box', x: Math.round(540 * sc), y: 0, zBase: 100, w: Math.round(240 * sc), d: Math.round(460 * sc), h: 24, dia: 100, rz: 0, color: '#3b82f6', opacity: 0.92, collide: false, visible: true }
      ];
      wc.parts = [];
    } else if (id === 'pallet') {
      wc.gripper = { type: 'vacuum4', length: 150, width: 120, depth: 90, color: '#334155', accentColor: '#0284c7' };
      wc.objects = [
        { id: 'obj_inconv',  name: '인피드 컨베이어', shape: 'conveyor', x: Math.round(520 * sc), y: Math.round(240 * sc), zBase: fz, w: Math.round(260 * sc), d: Math.round(420 * sc), h: th, dia: 180, rz: 0, color: '#334155', opacity: 1, collide: true, visible: true },
        { id: 'obj_palbase', name: '팔레트 적재 스테이션', shape: 'box', x: Math.round(520 * sc), y: Math.round(-210 * sc), zBase: fz, w: Math.round(360 * sc), d: Math.round(420 * sc), h: th + 15, dia: 200, rz: 0, color: '#92400e', opacity: 1, collide: true, visible: true }
      ];
      wc.parts = [
        { id: 'Box_01', shape: 'box', w: cfg.pallet.boxW, d: cfg.pallet.boxD, h: cfg.pallet.boxH, dia: 60, color: '#d97706', x: Math.round(520 * sc), y: Math.round(240 * sc), zBase: 106, pickable: true }
      ];
    } else if (id === 'paint') {
      wc.gripper = { type: 'pointer', length: 165, width: 32, depth: 32, color: '#1e293b', accentColor: '#38bdf8' };
      wc.objects = [
        { id: 'obj_booth', name: '도장 부스 거치대', shape: 'table', x: Math.round(580 * sc), y: 0, zBase: fz, w: Math.round(420 * sc), d: Math.round(700 * sc), h: th, dia: 200, rz: 0, color: '#334155', opacity: 1, collide: true, visible: true },
        { id: 'obj_pwork', name: '도장 대상 패널', shape: 'box', x: Math.round(540 * sc), y: 0, zBase: 100, w: cfg.paint.height, d: cfg.paint.width, h: 18, dia: 100, rz: 0, color: '#cbd5e1', opacity: 1, collide: false, visible: true }
      ];
      wc.parts = [];
    } else if (id === 'irpick') {
      wc.gripper = { type: 'vacuum1', length: 145, width: 52, depth: 52, color: '#334155', accentColor: '#0284c7' };
      wc.objects = [
        { id: 'obj_hpconv', name: '고속 인피드 컨베이어', shape: 'conveyor', x: Math.round(560 * sc), y: Math.round(-420 * sc), zBase: fz, w: Math.round(320 * sc), d: Math.round(1600 * sc), h: th, dia: 200, rz: 0, color: '#1e293b', opacity: 1, collide: true, visible: true },
        { id: 'obj_tray1',  name: 'Robot_1 출하 트레이', shape: 'box', x: Math.round(280 * sc), y: Math.round(260 * sc), zBase: fz, w: 260, d: 260, h: th, dia: 160, rz: 0, color: '#1d4ed8', opacity: 1, collide: false, visible: true },
        { id: 'obj_tray2',  name: 'Robot_2 출하 트레이', shape: 'box', x: Math.round(280 * sc), y: Math.round(-950 * sc), zBase: fz, w: 260, d: 260, h: th, dia: 160, rz: 0, color: '#15803d', opacity: 1, collide: false, visible: true }
      ];
      wc.parts = [];
      buildSlaveRobot2();
    } else if (id === 'chamfer') {
      wc.gripper = { type: 'pointer', length: 155, width: 26, depth: 26, color: '#475569', accentColor: '#f5c400' };
      wc.objects = [
        { id: 'obj_chtable', name: '디버링 고정 지그', shape: 'table', x: Math.round(560 * sc), y: 0, zBase: fz, w: Math.round(440 * sc), d: Math.round(680 * sc), h: th, dia: 200, rz: 0, color: '#334155', opacity: 1, collide: true, visible: true },
        { id: 'obj_chpart',  name: '알루미늄 가공물', shape: 'box', x: Math.round(530 * sc), y: 0, zBase: 100, w: cfg.chamfer.rectW, d: cfg.chamfer.rectD, h: 40, dia: 100, rz: 0, color: '#94a3b8', opacity: 1, collide: false, visible: true }
      ];
      wc.parts = [];
    } else {
      RobotCtrl.resetWorkcellData();
      wc = RobotCtrl.workcell;
    }

    // Sync UT[1] Z with gripper length so TCP matches EOAT tip cleanly
    if (RobotCtrl.toolFrames[1]) RobotCtrl.toolFrames[1].z = wc.gripper.length || 145;
    Scene3D.applyWorkcell(wc);
    Scene3D.updateFrames(RobotCtrl.state.uframe ? RobotCtrl.userFrames[RobotCtrl.state.uframe] : null, RobotCtrl.tool());
    Scene3D.updateRobotPose(RobotCtrl.state.joints, null);
    if (id === 'pallet') renderPalletPreview3D();
    RobotCtrl.save();
    App.renderCellBrowser();
    App.logEvent(`${META[id].name} 샘플 워크셀 구성 완료`);
    App.hint(`${META[id].name} 샘플 셀을 불러왔습니다. [TP 프로그램 자동 생성] 후 [선택실행]으로 동작을 확인하세요.`);
    return true;
  }

  function generateProgram(pluginId) {
    const id = pluginId || active;
    const sc = scaleReach();
    const uf = 0, ut = 1;
    let prog;

    if (id === 'weld') {
      const c = cfg.weld;
      const x = Math.round(560 * sc);
      const half = Math.round(c.seamLen / 2);
      const zWeld = 128;
      const zSafe = 260;
      const wAng = 180 - Math.round((c.workAngle - 45) * 0.4);
      const pAng = Math.round(c.travelAngle);
      const lines = [
        '!WeldPRO Arc Seam Program',
        `!V=${c.voltage}V I=${c.current}A WA=${c.workAngle}deg`,
        'UFRAME_NUM=0',
        'UTOOL_NUM=1',
        'DO[10]=OFF',
        'J P[1] 60% FINE',
        'L P[2] 250mm/sec FINE',
        'DO[10]=ON',
        'WAIT 0.30(sec)',
        `L P[3] ${c.speed}mm/sec CNT50`,
        `L P[4] ${c.speed}mm/sec FINE`,
        'DO[10]=OFF',
        'WAIT 0.20(sec)',
        'L P[5] 300mm/sec FINE',
        'J P[1] 60% FINE'
      ];
      const pos = [
        fmtPosBlock(1, 'HOME_SAFE', uf, ut, x - 60, -half, zSafe, wAng, pAng, 0),
        fmtPosBlock(2, 'WELD_START', uf, ut, x, -half, zWeld, wAng, pAng, 0),
        fmtPosBlock(3, 'WELD_MID', uf, ut, x + (c.weave ? 12 : 0), 0, zWeld, wAng, pAng, 0),
        fmtPosBlock(4, 'WELD_END', uf, ut, x, half, zWeld, wAng, pAng, 0),
        fmtPosBlock(5, 'RETRACT', uf, ut, x - 40, half, zSafe, wAng, pAng, 0)
      ];
      prog = installLsProgram(buildLs('WELD_ARC', 'WeldPRO Arc', lines, pos));
    } else if (id === 'spot') {
      const c = cfg.spot;
      const x = Math.round(540 * sc);
      const n = Math.max(2, Math.min(10, Math.round(c.count)));
      const startY = -((n - 1) * c.pitch) / 2;
      const zSpot = 132, zApp = 132 + c.retractZ;
      const lines = ['!SpotPRO Multi-Spot Path', 'UFRAME_NUM=0', 'UTOOL_NUM=1', 'J P[1] 70% FINE'];
      const pos = [fmtPosBlock(1, 'SPOT_HOME', uf, ut, x - 50, startY, zApp + 40, 180, 0, 0)];
      const intr = ensureGroups();
      if (intr) intr.disposeGroup(spotMarkersGroup);
      let pid = 2;
      for (let i = 0; i < n; i++) {
        const y = Math.round(startY + i * c.pitch);
        const pApp = pid++, pHit = pid++;
        lines.push(`J P[${pApp}] 80% CNT40`);
        lines.push(`L P[${pHit}] 300mm/sec FINE`);
        lines.push(`DO[11]=ON`);
        lines.push(`WAIT ${c.gunTime.toFixed(2)}(sec)`);
        lines.push(`DO[11]=OFF`);
        lines.push(`L P[${pApp}] 400mm/sec CNT30`);
        pos.push(fmtPosBlock(pApp, `APP_${i + 1}`, uf, ut, x, y, zApp, 180, 0, 0));
        pos.push(fmtPosBlock(pHit, `SPOT_${i + 1}`, uf, ut, x, y, zSpot, 180, 0, 0));
        if (intr) {
          const mk = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 12), new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
          mk.position.set(x / 1000, y / 1000, zSpot / 1000);
          spotMarkersGroup.add(mk);
        }
      }
      lines.push('J P[1] 70% FINE');
      prog = installLsProgram(buildLs('SPOT_WELD', 'SpotPRO Auto', lines, pos));
    } else if (id === 'pallet') {
      const slots = computePalletSlots();
      renderPalletPreview3D();
      const inX = Math.round(520 * sc), inY = Math.round(240 * sc), pickZ = 140, safeZ = 330;
      const lines = [
        `!PalletPRO ${cfg.pallet.pattern.toUpperCase()}`,
        'UFRAME_NUM=0',
        'UTOOL_NUM=1',
        'RO[1]=OFF',
        'J P[1] 80% FINE'
      ];
      const pos = [
        fmtPosBlock(1, 'HOME', uf, ut, inX, 0, safeZ, 180, 0, 0),
        fmtPosBlock(2, 'PICK_APP', uf, ut, inX, inY, safeZ, 180, 0, 0),
        fmtPosBlock(3, 'PICK_POS', uf, ut, inX, inY, pickZ, 180, 0, 0)
      ];
      let pid = 4;
      const maxSteps = Math.min(slots.length, 6);
      for (let i = 0; i < maxSteps; i++) {
        const s = slots[i];
        const pApp = pid++, pDrop = pid++;
        lines.push('J P[2] 80% CNT50');
        lines.push('L P[3] 350mm/sec FINE');
        lines.push('RO[1]=ON');
        lines.push('WAIT 0.25(sec)');
        lines.push('L P[2] 450mm/sec CNT50');
        lines.push(`J P[${pApp}] 80% CNT50`);
        lines.push(`L P[${pDrop}] 300mm/sec FINE`);
        lines.push('RO[1]=OFF');
        lines.push('WAIT 0.20(sec)');
        lines.push(`L P[${pApp}] 450mm/sec CNT50`);
        pos.push(fmtPosBlock(pApp, `DROP_A${i + 1}`, uf, ut, s.x, s.y, s.z + 110, 180, 0, s.rz));
        pos.push(fmtPosBlock(pDrop, `DROP_${i + 1}`, uf, ut, s.x, s.y, s.z + 15, 180, 0, s.rz));
      }
      lines.push('J P[1] 80% FINE');
      prog = installLsProgram(buildLs('PALLET_PRO', 'PalletPRO Std', lines, pos));
    } else if (id === 'paint') {
      const c = cfg.paint;
      const cx = Math.round(540 * sc);
      const step = Math.max(25, Math.round(c.sprayW * (1 - c.overlap / 100)));
      const passes = Math.max(2, Math.min(6, Math.round(c.height / step)));
      const halfY = Math.round(c.width / 2);
      const startX = Math.round(cx - ((passes - 1) * step) / 2);
      const zGun = 118 + Math.round(c.standoff * 0.7);
      const lines = ['!PaintPRO Raster Coat', 'UFRAME_NUM=0', 'UTOOL_NUM=1', 'DO[12]=OFF', 'J P[1] 70% FINE'];
      const pos = [fmtPosBlock(1, 'PAINT_HOME', uf, ut, startX - 40, -halfY - 30, zGun + 90, 180, 0, 0)];
      let pid = 2;
      for (let i = 0; i < passes; i++) {
        const px = startX + i * step;
        const y0 = i % 2 === 0 ? -halfY : halfY;
        const y1 = i % 2 === 0 ? halfY : -halfY;
        const pA = pid++, pB = pid++;
        lines.push(`L P[${pA}] ${c.speed}mm/sec CNT30`);
        lines.push('DO[12]=ON');
        lines.push(`L P[${pB}] ${c.speed}mm/sec CNT30`);
        lines.push('DO[12]=OFF');
        pos.push(fmtPosBlock(pA, `PASS${i + 1}_S`, uf, ut, px, y0, zGun, 180, 0, 0));
        pos.push(fmtPosBlock(pB, `PASS${i + 1}_E`, uf, ut, px, y1, zGun, 180, 0, 0));
      }
      lines.push('J P[1] 70% FINE');
      prog = installLsProgram(buildLs('PAINT_AUTO', 'PaintPRO Coat', lines, pos));
    } else if (id === 'chamfer') {
      const c = cfg.chamfer;
      const cx = Math.round(530 * sc), hw = Math.round(c.rectW / 2), hd = Math.round(c.rectD / 2);
      const zEdge = 140 - Math.round(c.depth);
      const lines = [
        '!ChamferingPRO Deburr',
        `!Depth=${c.depth}mm Force=${c.targetForce}N`,
        'UFRAME_NUM=0', 'UTOOL_NUM=1',
        'J P[1] 60% FINE',
        'L P[2] 200mm/sec FINE',
        `L P[3] ${c.feed}mm/sec CNT20`,
        `L P[4] ${c.feed}mm/sec CNT20`,
        `L P[5] ${c.feed}mm/sec CNT20`,
        `L P[2] ${c.feed}mm/sec FINE`,
        'L P[1] 300mm/sec FINE'
      ];
      const pos = [
        fmtPosBlock(1, 'SAFE_TOP', uf, ut, cx - hw, -hd, zEdge + 110, 180, 10, 0),
        fmtPosBlock(2, 'EDGE_C1', uf, ut, cx - hw, -hd, zEdge, 180, 15, 0),
        fmtPosBlock(3, 'EDGE_C2', uf, ut, cx + hw, -hd, zEdge, 180, 15, 0),
        fmtPosBlock(4, 'EDGE_C3', uf, ut, cx + hw, hd, zEdge, 180, 15, 0),
        fmtPosBlock(5, 'EDGE_C4', uf, ut, cx - hw, hd, zEdge, 180, 15, 0)
      ];
      prog = installLsProgram(buildLs('CHAMFER_01', 'ChamferingPRO', lines, pos));
    } else {
      const c = cfg.handling;
      const x = Math.round(520 * sc), yPick = Math.round(175 * sc), yPlace = Math.round(-200 * sc);
      const lines = [
        '!HandlingPRO PickPlace',
        'UFRAME_NUM=0', 'UTOOL_NUM=1', 'RO[1]=OFF',
        'J P[1] 80% FINE',
        'J P[2] 80% CNT50',
        `L P[3] ${c.speed}mm/sec FINE`,
        'RO[1]=ON', `WAIT ${c.dwell.toFixed(2)}(sec)`,
        `L P[2] ${c.speed}mm/sec CNT50`,
        'J P[4] 80% CNT50',
        `L P[5] ${c.speed}mm/sec FINE`,
        'RO[1]=OFF', `WAIT ${c.dwell.toFixed(2)}(sec)`,
        `L P[4] ${c.speed}mm/sec CNT50`,
        'J P[1] 80% FINE'
      ];
      const pos = [
        fmtPosBlock(1, 'HOME', uf, ut, x, 0, c.safeZ + 40, 180, 0, 0),
        fmtPosBlock(2, 'PICK_APP', uf, ut, x, yPick, c.safeZ, 180, 0, 0),
        fmtPosBlock(3, 'PICK', uf, ut, x, yPick, c.pickZ, 180, 0, 0),
        fmtPosBlock(4, 'PLACE_APP', uf, ut, x, yPlace, c.safeZ, 180, 0, 0),
        fmtPosBlock(5, 'PLACE', uf, ut, x, yPlace, c.pickZ, 180, 0, 0)
      ];
      prog = installLsProgram(buildLs('HANDLING_DEMO', 'HandlingPRO', lines, pos));
    }

    App.logEvent(`${META[id].name}: TP 프로그램 [${prog.name}] 자동 생성 (${prog.lines.length}줄)`);
    App.hint(`[${prog.name}] 생성 완료! [▶ 선택실행] 버튼으로 3D 시뮬레이션을 바로 확인하세요.`);
    if (V10Shell.getActiveDrawer() === 'plugins') V10Shell.renderDrawer();
    return { name: prog.name, lineCount: prog.lines.length, pointCount: Object.keys(prog.points).length };
  }

  function setCfg(pluginId, field, val, rerender = false) {
    if (!cfg[pluginId]) return;
    if (typeof cfg[pluginId][field] === 'boolean') cfg[pluginId][field] = !!val;
    else if (typeof cfg[pluginId][field] === 'number') { const n = parseFloat(val); if (!isNaN(n)) cfg[pluginId][field] = n; }
    else cfg[pluginId][field] = val;
    if (pluginId === 'pallet') renderPalletPreview3D();
    if (rerender && V10Shell.getActiveDrawer() === 'plugins') V10Shell.renderDrawer();
  }

  function toggleIrpickRun(force) {
    const ip = cfg.irpick;
    ip.running = typeof force === 'boolean' ? force : !ip.running;
    if (ip.running) {
      if (!slaveRobotGroup) buildSlaveRobot2();
      App.logEvent(`iRPickPRO 고속 컨베이어 시뮬레이션 시작 (${ip.flow}, ${ip.beltSpeed}mm/s)`);
    }
    if (V10Shell.getActiveDrawer() === 'plugins') V10Shell.renderDrawer();
  }

  // Real-time 3D Process FX tick (Weld Arc/Bead, Paint Fan/Coating, iRPickPRO Robot_2 Slave)
  function tick(dt) {
    const intr = ensureGroups();
    if (!intr) return;
    const tcp = RobotCtrl.curTcp();
    const wx = tcp.p[0] / 1000, wy = tcp.p[1] / 1000, wz = tcp.p[2] / 1000;

    // 1. WeldPRO Arc Spark + Molten Bead (DO[10]) & SpotPRO Flash/Marker Glow (DO[11])
    const arcOn = !!RobotCtrl.io.DO[10];
    const spotOn = !!RobotCtrl.io.DO[11];
    if (arcSparkMesh) {
      arcSparkMesh.visible = arcOn || spotOn;
      if (arcOn || spotOn) {
        arcSparkMesh.position.set(wx, wy, wz);
        const s = (spotOn ? 1.3 : 0.8) + Math.random() * 0.7;
        arcSparkMesh.scale.set(s, s, s);
      }
      if (spotOn && spotMarkersGroup && spotMarkersGroup.children.length) {
        const tcpV = new THREE.Vector3(wx, wy, wz);
        spotMarkersGroup.children.forEach(mk => {
          if (mk.position.distanceTo(tcpV) < 0.06 && mk.material && mk.material.color) {
            mk.material.color.setHex(0x22c55e);
          }
        });
      }
      if (arcOn) {
        const curV = new THREE.Vector3(wx, wy, wz);
        if (lastWeldPos && curV.distanceTo(lastWeldPos) > 0.008 && curV.distanceTo(lastWeldPos) < 0.2) {
          if (!sharedBeadGeo) sharedBeadGeo = new THREE.SphereGeometry(0.0055, 8, 8);
          if (!sharedBeadMat) sharedBeadMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.65, metalness: 0.6, roughness: 0.3 });
          const bead = new THREE.Mesh(sharedBeadGeo, sharedBeadMat);
          bead.position.copy(curV);
          weldBeadGroup.add(bead);
          if (weldBeadGroup.children.length > 320) weldBeadGroup.remove(weldBeadGroup.children[0]);
        }
        lastWeldPos = curV;
      } else {
        lastWeldPos = null;
      }
    }

    // 2. PaintPRO Spray Cone + Surface Coating (DO[12])
    const paintOn = !!RobotCtrl.io.DO[12];
    if (sprayFanMesh) {
      sprayFanMesh.visible = paintOn;
      if (paintOn) {
        sprayFanMesh.position.set(wx, wy, wz - 0.08);
        sprayFanMesh.rotation.x = Math.PI / 2;
        if (Math.random() < 0.45) {
          if (!sharedPatchGeo) sharedPatchGeo = new THREE.CircleGeometry(0.03, 14);
          if (!sharedPatchMat) sharedPatchMat = new THREE.MeshBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.28, side: THREE.DoubleSide });
          const patch = new THREE.Mesh(sharedPatchGeo, sharedPatchMat);
          const scP = Math.max(0.6, cfg.paint.sprayW / 72);
          patch.scale.set(scP, scP, 1);
          patch.position.set(wx, wy, 0.119);
          paintCoatGroup.add(patch);
          paintCoveredCount++;
          if (paintCoatGroup.children.length > 260) paintCoatGroup.remove(paintCoatGroup.children[0]);
          const pcEl = document.getElementById('v10-paint-cnt');
          if (pcEl) pcEl.textContent = String(paintCoveredCount);
        }
      }
    }

    // 3. iRPickPRO High-Speed Conveyor + Robot_2 Slave Rig
    const ip = cfg.irpick;
    if (ip.running) {
      ip.phase += dt * (ip.beltSpeed / 220) * (ip.surge ? 1.8 : (ip.starve ? 0.25 : 1.0));
      if (slaveArm) {
        slaveArm.rotation.z = Math.sin(ip.phase * 2.1) * 0.65;
        slaveArm.position.z = (0.12 + Math.abs(Math.cos(ip.phase * 2.1)) * 0.08) * scaleReach();
      }
      if (Math.random() < dt * (ip.ratePpm / 60) * (ip.surge ? 1.7 : (ip.starve ? 0.2 : 1.0))) {
        if ((ip.r1Picks + ip.r2Picks) % 2 === 0) ip.r1Picks++; else ip.r2Picks++;
        if (ip.surge && Math.random() < 0.12) ip.missed++;
        const tot = Math.max(1, ip.r1Picks + ip.r2Picks);
        const r1p = Math.round((ip.r1Picks / tot) * 100);
        const e1 = document.getElementById('v10-irpick-r1');
        const e2 = document.getElementById('v10-irpick-r2');
        const em = document.getElementById('v10-irpick-miss');
        if (e1) e1.textContent = `${r1p}% (${ip.r1Picks})`;
        if (e2) e2.textContent = `${100 - r1p}% (${ip.r2Picks})`;
        if (em) em.textContent = String(ip.missed);
      }
    }
  }

  function renderPanel(body) {
    const m = META[active];
    const totalPicks = Math.max(1, cfg.irpick.r1Picks + cfg.irpick.r2Picks);
    const r1Pct = Math.round((cfg.irpick.r1Picks / totalPicks) * 100);
    const r2Pct = 100 - r1Pct;

    let bodyFields = '';
    if (active === 'handling') {
      const c = cfg.handling;
      bodyFields = `
        <div class="v10-grid3">
          <div class="v10-field"><label>이송 속도(mm/s)</label><input type="number" value="${c.speed}" onchange="ProcessPlugins.setCfg('handling','speed',this.value)"></div>
          <div class="v10-field"><label>픽킹 Z(mm)</label><input type="number" value="${c.pickZ}" onchange="ProcessPlugins.setCfg('handling','pickZ',this.value)"></div>
          <div class="v10-field"><label>대기시간(sec)</label><input type="number" step="0.1" value="${c.dwell}" onchange="ProcessPlugins.setCfg('handling','dwell',this.value)"></div>
        </div>`;
    } else if (active === 'weld') {
      const c = cfg.weld;
      bodyFields = `
        <div class="v10-grid2">
          <div class="v10-field"><label>작업각 Work(°)</label><input type="number" value="${c.workAngle}" onchange="ProcessPlugins.setCfg('weld','workAngle',this.value)"></div>
          <div class="v10-field"><label>진행각 Travel(°)</label><input type="number" value="${c.travelAngle}" onchange="ProcessPlugins.setCfg('weld','travelAngle',this.value)"></div>
          <div class="v10-field"><label>아크 전압(V)</label><input type="number" step="0.5" value="${c.voltage}" onchange="ProcessPlugins.setCfg('weld','voltage',this.value)"></div>
          <div class="v10-field"><label>아크 전류(A)</label><input type="number" step="5" value="${c.current}" onchange="ProcessPlugins.setCfg('weld','current',this.value)"></div>
          <div class="v10-field"><label>용접 속도(mm/s)</label><input type="number" step="10" value="${c.speed}" onchange="ProcessPlugins.setCfg('weld','speed',this.value)"></div>
          <div class="v10-field"><label>용접선 길이(mm)</label><input type="number" step="20" value="${c.seamLen}" onchange="ProcessPlugins.setCfg('weld','seamLen',this.value)"></div>
        </div>
        <label class="wc-chk"><input type="checkbox" ${c.weave ? 'checked' : ''} onchange="ProcessPlugins.setCfg('weld','weave',this.checked)"> 위빙(Weave) 오프셋 경로 적용 (DO[10]=아크 ON/OFF)</label>`;
    } else if (active === 'spot') {
      const c = cfg.spot;
      bodyFields = `
        <div class="v10-grid3">
          <div class="v10-field"><label>스폿 타점 수</label><input type="number" min="2" max="10" value="${c.count}" onchange="ProcessPlugins.setCfg('spot','count',this.value)"></div>
          <div class="v10-field"><label>타점 간격(mm)</label><input type="number" step="5" value="${c.pitch}" onchange="ProcessPlugins.setCfg('spot','pitch',this.value)"></div>
          <div class="v10-field"><label>회피 높이(mm)</label><input type="number" step="10" value="${c.retractZ}" onchange="ProcessPlugins.setCfg('spot','retractZ',this.value)"></div>
        </div>`;
    } else if (active === 'pallet') {
      const c = cfg.pallet;
      bodyFields = `
        <div class="v10-field"><label>표준 적재 패턴 라이브러리</label>
          <select onchange="ProcessPlugins.setCfg('pallet','pattern',this.value,true)">
            <option value="block" ${c.pattern === 'block' ? 'selected' : ''}>Block (표준 정렬형)</option>
            <option value="interlock" ${c.pattern === 'interlock' ? 'selected' : ''}>Interlock (층별 90° 교차 적재)</option>
            <option value="pinwheel" ${c.pattern === 'pinwheel' ? 'selected' : ''}>Pinwheel (풍차형 고안정 적재)</option>
          </select>
        </div>
        <div class="v10-grid3">
          <div class="v10-field"><label>열 (Cols)</label><input type="number" min="1" max="4" value="${c.cols}" onchange="ProcessPlugins.setCfg('pallet','cols',this.value,true)"></div>
          <div class="v10-field"><label>행 (Rows)</label><input type="number" min="1" max="4" value="${c.rows}" onchange="ProcessPlugins.setCfg('pallet','rows',this.value,true)"></div>
          <div class="v10-field"><label>층 (Layers)</label><input type="number" min="1" max="4" value="${c.layers}" onchange="ProcessPlugins.setCfg('pallet','layers',this.value,true)"></div>
        </div>
        <div class="v10-grid3">
          <div class="v10-field"><label>박스 W(mm)</label><input type="number" value="${c.boxW}" onchange="ProcessPlugins.setCfg('pallet','boxW',this.value,true)"></div>
          <div class="v10-field"><label>박스 D(mm)</label><input type="number" value="${c.boxD}" onchange="ProcessPlugins.setCfg('pallet','boxD',this.value,true)"></div>
          <div class="v10-field"><label>박스 H(mm)</label><input type="number" value="${c.boxH}" onchange="ProcessPlugins.setCfg('pallet','boxH',this.value,true)"></div>
        </div>
        <button class="v10-btn" onclick="ProcessPlugins.renderPalletPreview3D()">3D 적재 패턴 미리보기 갱신 (${c.cols * c.rows * c.layers}박스)</button>`;
    } else if (active === 'paint') {
      const c = cfg.paint;
      bodyFields = `
        <div class="v10-grid2">
          <div class="v10-field"><label>분사 폭(mm)</label><input type="number" value="${c.sprayW}" onchange="ProcessPlugins.setCfg('paint','sprayW',this.value)"></div>
          <div class="v10-field"><label>오버랩(%)</label><input type="number" min="0" max="70" value="${c.overlap}" onchange="ProcessPlugins.setCfg('paint','overlap',this.value)"></div>
          <div class="v10-field"><label>건 이격거리(mm)</label><input type="number" value="${c.standoff}" onchange="ProcessPlugins.setCfg('paint','standoff',this.value)"></div>
          <div class="v10-field"><label>도장 속도(mm/s)</label><input type="number" value="${c.speed}" onchange="ProcessPlugins.setCfg('paint','speed',this.value)"></div>
        </div>
        <div class="v10-muted">실행 중 DO[12]=ON 구간에서 3D 스프레이 팬 및 표면 도막이 실시간 표시됩니다. (현재 도포 패치: <b id="v10-paint-cnt">${paintCoveredCount}</b>)</div>`;
    } else if (active === 'irpick') {
      const c = cfg.irpick;
      bodyFields = `
        <div class="v10-grid3">
          <div class="v10-field"><label>흐름 구조</label>
            <select onchange="ProcessPlugins.setCfg('irpick','flow',this.value,true)">
              <option value="parallel" ${c.flow === 'parallel' ? 'selected' : ''}>병렬 흐름</option>
              <option value="counter" ${c.flow === 'counter' ? 'selected' : ''}>역흐름</option>
              <option value="ortho" ${c.flow === 'ortho' ? 'selected' : ''}>직교 흐름</option>
            </select>
          </div>
          <div class="v10-field"><label>벨트속도(mm/s)</label><input type="number" value="${c.beltSpeed}" onchange="ProcessPlugins.setCfg('irpick','beltSpeed',this.value)"></div>
          <div class="v10-field"><label>투입빈도(ppm)</label><input type="number" value="${c.ratePpm}" onchange="ProcessPlugins.setCfg('irpick','ratePpm',this.value)"></div>
        </div>
        <div class="v10-grid2">
          <label class="wc-chk"><input type="checkbox" ${c.surge ? 'checked' : ''} onchange="ProcessPlugins.setCfg('irpick','surge',this.checked,true)"> 써지(급증) 테스트</label>
          <label class="wc-chk"><input type="checkbox" ${c.starve ? 'checked' : ''} onchange="ProcessPlugins.setCfg('irpick','starve',this.checked,true)"> 고갈(공급중단)</label>
        </div>
        <div class="v10-kpi-row">
          <div class="v10-kpi"><div class="k">Robot_1 분담</div><div class="v ok" id="v10-irpick-r1">${r1Pct}% (${c.r1Picks})</div></div>
          <div class="v10-kpi"><div class="k">Robot_2 분담</div><div class="v" id="v10-irpick-r2">${r2Pct}% (${c.r2Picks})</div></div>
          <div class="v10-kpi"><div class="k">라인 누락</div><div class="v ${c.missed > 0 ? 'warn' : 'ok'}" id="v10-irpick-miss">${c.missed}</div></div>
        </div>
        <button class="v10-btn ${c.running ? 'danger' : 'success'}" onclick="ProcessPlugins.toggleIrpickRun()">${c.running ? '고속 픽킹 시뮬레이션 정지' : 'Robot_1 + Robot_2 부하분산 시뮬레이션 시작'}</button>`;
    } else if (active === 'chamfer') {
      const c = cfg.chamfer;
      bodyFields = `
        <div class="v10-grid3">
          <div class="v10-field"><label>모따기 깊이(mm)</label><input type="number" step="0.5" value="${c.depth}" onchange="ProcessPlugins.setCfg('chamfer','depth',this.value)"></div>
          <div class="v10-field"><label>이송속도(mm/s)</label><input type="number" value="${c.feed}" onchange="ProcessPlugins.setCfg('chamfer','feed',this.value)"></div>
          <div class="v10-field"><label>목표 접촉력(N)</label><input type="number" value="${c.targetForce}" onchange="ProcessPlugins.setCfg('chamfer','targetForce',this.value)"></div>
        </div>
        <div class="v10-muted">힘 제어 디버링 패키지 연동: 가공물 외곽 엣지를 따라 일정 접촉력(${c.targetForce}N) 유지 경로를 생성합니다.</div>`;
    }

    body.innerHTML = `
      <div class="v10-card">
        <div class="v10-card-hdr"><span>${m.name}</span><span class="v10-drw-badge">${m.badge}</span></div>
        <div class="v10-muted">${m.desc}</div>
        <div class="v10-grid2">
          <button class="v10-btn" onclick="ProcessPlugins.loadDemoCell('${active}')">샘플 워크셀 불러오기</button>
          <button class="v10-btn" onclick="ProcessPlugins.clearFx()">3D 효과 지우기</button>
        </div>
      </div>
      <div class="v10-card">
        <div class="v10-card-hdr"><span>공정 파라미터 설정</span></div>
        ${bodyFields}
      </div>
      ${active !== 'irpick' ? `
      <div class="v10-card">
        <div class="v10-card-hdr"><span>실기 호환 TP 프로그램 생성 & 실행</span></div>
        <div class="v10-muted">표준 HandlingTool 명령어로 생성되어 실기 R-30iB .TP 바이너리 변환을 100% 지원합니다.</div>
        <div class="v10-grid2">
          <button class="v10-btn accent" onclick="ProcessPlugins.generateProgram('${active}')">TP 프로그램 자동 생성</button>
          <button class="v10-btn success" onclick="V10Shell.runSelectedProgram()">▶ 선택 프로그램 실행</button>
        </div>
      </div>` : ''}
    `;
  }

  function open(pluginId) {
    if (pluginId && META[pluginId]) active = pluginId;
    const m = META[active];
    V10Shell.setActiveProcessBadge(m.name);
    document.querySelectorAll('[data-plug]').forEach(b => b.classList.toggle('active', b.dataset.plug === active));
    V10Shell.openDrawer('plugins', m.name, m.badge, m.ico, renderPanel);
    V10Shell.setEduTip(`${m.name} (${m.badge})`, m.desc);
  }

  function init() {
    if (typeof Scene3D !== 'undefined' && Scene3D.registerTickHook) Scene3D.registerTickHook(tick);
    window.ProcessPlugins = ProcessPlugins;
  }

  return {
    init, open, getActive: () => active, loadDemoCell, generateProgram, setCfg, clearFx,
    renderPalletPreview3D, toggleIrpickRun, computePalletSlots
  };
})();
