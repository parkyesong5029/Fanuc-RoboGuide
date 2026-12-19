/* ============================================================================
 * V10 PATH AUTOMATION & OPTIMIZATION:
 *   - Motion Preview (instant 3D J/L/C trajectory before execution)
 *   - CAD-to-Path (3D surface click picking + auto object edge extraction)
 *   - MotionPRO (cycle-time optimization 5~20% with before/after diff & undo)
 *   - Profiler (per-line timing & bottleneck bar chart)
 *   - Reach Check (batch IK reachability + 3D status markers)
 *   - TP Trace color mode switcher (type / speed / accel)
 * ============================================================================ */
const PathTools = (() => {
  let previewOn = true;
  let previewGroup = null;
  let cadPickGroup = null;
  let cadPickActive = false;

  const cadCfg = { standoff: 0, speed: 250, speedJ: 50, speedL: 250, motionType: 'L', points: [] };
  const pickTarget = {
    mode: 'teach',       // 'teach' (P/PR 직접 포지션 셋팅) | 'path' (CAD_PATH 경로 점 추가)
    kind: 'P',           // 'P' | 'PR'
    pId: 1,
    prId: 1,
    listOpen: 'P',       // 'P' | 'PR' | null
    jumpSelected: true,  // true when user clicked/wheeled a P/PR -> ▶ 실행 moves directly to that point!
    lastMsg: ''
  };

  function ensureGroups() {
    const intr = Scene3D.getInternals && Scene3D.getInternals();
    if (!intr || !intr.worldGroup) return null;
    if (!previewGroup) {
      const fg = intr.robotFrameGroup || intr.worldGroup;
      previewGroup = new THREE.Group(); fg.add(previewGroup);
      cadPickGroup = new THREE.Group(); fg.add(cadPickGroup);
    }
    return intr;
  }

  // ---- 1. Instant 3D Motion Trajectory Preview (ROBOGUIDE V10) ----
  function refreshMotionPreview() {
    const intr = ensureGroups();
    if (!intr) return;
    intr.disposeGroup(previewGroup);
    if (!previewOn) return;
    const prog = RobotCtrl.getActiveProgram();
    if (!prog || !Array.isArray(prog.lines)) return;

    let prevPt = null;
    for (let i = 0; i < prog.lines.length; i++) {
      const ln = prog.lines[i];
      if (!ln || ln.rmk || ln.t !== 'MOVE' || !ln.pos || ln.pos.k !== 'P') continue;
      const wp = RobotCtrl.pointWorldPos(prog, ln.pos.i);
      if (!wp) continue;
      const curV = new THREE.Vector3(wp.x / 1000, wp.y / 1000, wp.z / 1000);
      if (prevPt) {
        let pts = [prevPt, curV];
        if (ln.mt === 'C' && ln.pos2 && ln.pos2.k === 'P') {
          const wp2 = RobotCtrl.pointWorldPos(prog, ln.pos2.i);
          if (wp2) {
            const endV = new THREE.Vector3(wp2.x / 1000, wp2.y / 1000, wp2.z / 1000);
            const curve = new THREE.QuadraticBezierCurve3(prevPt, curV, endV);
            pts = curve.getPoints(20);
            prevPt = endV;
          } else {
            prevPt = curV;
          }
        } else {
          if (ln.mt === 'J') {
            const mid = prevPt.clone().lerp(curV, 0.5);
            mid.z += prevPt.distanceTo(curV) * 0.08;
            pts = new THREE.QuadraticBezierCurve3(prevPt, mid, curV).getPoints(14);
          }
          prevPt = curV;
        }
        const col = ln.mt === 'L' ? 0x22c55e : (ln.mt === 'C' ? 0x06b6d4 : 0x60a5fa);
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        const mat = ln.mt === 'J'
          ? new THREE.LineDashedMaterial({ color: col, dashSize: 0.025, gapSize: 0.014, transparent: true, opacity: 0.78 })
          : new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.85 });
        const line = new THREE.Line(geo, mat);
        if (ln.mt === 'J') line.computeLineDistances();
        previewGroup.add(line);
      } else {
        prevPt = curV;
      }
    }
    if (V10Shell && V10Shell.getActiveDrawer && V10Shell.getActiveDrawer() === 'path') {
      V10Shell.renderDrawer();
    }
    if (Scene3D && Scene3D.refreshSurfacePickHud) Scene3D.refreshSurfacePickHud();
  }

  function toggleMotionPreview(force) {
    previewOn = typeof force === 'boolean' ? force : !previewOn;
    const btn = document.getElementById('v10-preview-btn');
    if (btn) btn.classList.toggle('active', previewOn);
    refreshMotionPreview();
    App.logEvent(`V10 동작 궤적 미리보기 ${previewOn ? 'ON' : 'OFF'}`);
  }

  // ---- 2. CAD-to-Path (3D Surface Picking + Auto Edge Extraction) ----
  function renderCadMarkers() {
    const intr = ensureGroups();
    if (!intr) return;
    intr.disposeGroup(cadPickGroup);
    const pts3 = [];
    cadCfg.points.forEach((p, idx) => {
      const v = new THREE.Vector3(p.x / 1000, p.y / 1000, (p.z + cadCfg.standoff) / 1000);
      pts3.push(v);
      const sp = new THREE.Mesh(
        new THREE.SphereGeometry(0.011, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xf5c400 })
      );
      sp.position.copy(v);
      cadPickGroup.add(sp);
    });
    if (pts3.length >= 2) {
      cadPickGroup.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts3),
        new THREE.LineBasicMaterial({ color: 0xf5c400 })
      ));
    }
  }

  // ---- 2B. Program P / PR Target Scanner, Wheel Selector & Auto-Teach (Robot Current Orientation) ----
  function scanProgTargets(prog) {
    const pSet = new Set();
    const prSet = new Set();
    const walk = node => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(walk); return; }
      if (node.k === 'P' && !node.ind && Number.isInteger(node.i) && node.i >= 1) pSet.add(node.i);
      if ((node.k === 'PR' || node.k === 'PRE') && !node.ind && Number.isInteger(node.i) && node.i >= 1) prSet.add(node.i);
      if (node.k === 'OFS' || node.k === 'TOFS') {
        if (node.pr && !node.ind && Number.isInteger(node.pr) && node.pr >= 1) prSet.add(node.pr);
      }
      for (const k in node) {
        if (k === 'points') continue;
        const v = node[k];
        if (v && typeof v === 'object') walk(v);
      }
    };
    if (prog) {
      if (prog.points) {
        Object.keys(prog.points).forEach(k => { const n = parseInt(k, 10); if (n >= 1) pSet.add(n); });
      }
      if (Array.isArray(prog.lines)) walk(prog.lines);
    }
    const pIds = Array.from(pSet).sort((a, b) => a - b);
    const prIds = Array.from(prSet).sort((a, b) => a - b);

    pickTarget.pId = pIds.includes(pickTarget.pId) ? pickTarget.pId : (pIds.length ? pIds[0] : null);
    pickTarget.prId = prIds.includes(pickTarget.prId) ? pickTarget.prId : (prIds.length ? prIds[0] : null);
    return { pIds, prIds, prog };
  }

  function getPickTargetLabel() {
    if (pickTarget.mode === 'path') return `CAD_PATH 경로점 (#${cadCfg.points.length + 1})`;
    const prog = RobotCtrl.getActiveProgram();
    scanProgTargets(prog);
    if (pickTarget.kind === 'P') {
      if (!pickTarget.pId) return `${prog ? prog.name + ' ' : ''}P 없음`;
      const pt = prog && prog.points && prog.points[pickTarget.pId];
      const cmt = pt && pt.c ? `:${pt.c}` : '';
      return `${prog ? prog.name + ' ' : ''}P[${pickTarget.pId}${cmt}]`;
    }
    if (!pickTarget.prId) return `${prog ? prog.name + ' ' : ''}PR 없음`;
    const pr = RobotCtrl.pregs[pickTarget.prId];
    const cmt = pr && pr.c ? `:${pr.c}` : '';
    return `PR[${pickTarget.prId}${cmt}]`;
  }

  function setPickMode(mode) {
    pickTarget.mode = mode === 'path' ? 'path' : 'teach';
    if (V10Shell.getActiveDrawer() === 'path') V10Shell.renderDrawer();
    if (Scene3D.refreshSurfacePickHud) Scene3D.refreshSurfacePickHud();
  }

  function curPickSpeed() {
    return cadCfg.motionType === 'J' ? cadCfg.speedJ : cadCfg.speedL;
  }

  function findTargetMoveLineIdx(prog, kind, id) {
    if (!prog || !Array.isArray(prog.lines) || !id) return -1;
    return prog.lines.findIndex(ln =>
      ln && !ln.rmk && ln.t === 'MOVE' && ln.pos && ln.pos.k === kind && !ln.pos.ind && ln.pos.i === id
    );
  }

  function syncCursorAndParamsToSelected(prog, kind, id) {
    if (!prog || !id) return;
    const idx = findTargetMoveLineIdx(prog, kind, id);
    if (idx < 0) return;
    const ln = prog.lines[idx];
    if (ln.mt === 'J' || ln.mt === 'L') cadCfg.motionType = ln.mt;
    if (ln.spd && ln.spd.k === 'C' && typeof ln.spd.v === 'number') {
      if (ln.mt === 'J') cadCfg.speedJ = ln.spd.v;
      else cadCfg.speedL = ln.spd.v;
      cadCfg.speed = ln.spd.v;
    }
    if (RobotCtrl.state.progStatus !== 'RUNNING') {
      RobotCtrl.setLinePointer(prog.name, idx);
      const p0 = TP && TP.ui && TP.ui.panes && TP.ui.panes[TP.ui.focus];
      if (p0 && p0.scr === 'EDIT' && p0.st && p0.st.prog === prog.name) {
        p0.st.line = idx;
        TP.requestRender();
      }
    }
  }

  function applyMotionParamsToTargetLines(prog, kind, id) {
    if (!prog || !Array.isArray(prog.lines) || !id) return 0;
    const mt = cadCfg.motionType === 'J' ? 'J' : 'L';
    const spdVal = curPickSpeed();
    const unit = mt === 'J' ? '%' : 'mm/sec';
    let cnt = 0;
    prog.lines.forEach(ln => {
      if (ln && !ln.rmk && ln.t === 'MOVE' && ln.pos && ln.pos.k === kind && !ln.pos.ind && ln.pos.i === id) {
        ln.mt = mt;
        ln.spd = { k: 'C', v: spdVal };
        ln.unit = unit;
        cnt++;
      }
    });
    return cnt;
  }

  function selectPickKind(kind) {
    pickTarget.mode = 'teach';
    pickTarget.kind = kind === 'PR' ? 'PR' : 'P';
    pickTarget.listOpen = pickTarget.kind;
    pickTarget.jumpSelected = true;
    const prog = RobotCtrl.getActiveProgram();
    scanProgTargets(prog);
    const id = pickTarget.kind === 'P' ? pickTarget.pId : pickTarget.prId;
    syncCursorAndParamsToSelected(prog, pickTarget.kind, id);
    if (V10Shell.getActiveDrawer() === 'path') V10Shell.renderDrawer();
    if (Scene3D.refreshSurfacePickHud) Scene3D.refreshSurfacePickHud();
    scrollActivePickItem();
  }

  function selectPickId(kind, id) {
    pickTarget.mode = 'teach';
    pickTarget.kind = kind === 'PR' ? 'PR' : 'P';
    if (pickTarget.kind === 'P') pickTarget.pId = id;
    else pickTarget.prId = id;
    pickTarget.jumpSelected = true;
    syncCursorAndParamsToSelected(RobotCtrl.getActiveProgram(), pickTarget.kind, id);
    if (V10Shell.getActiveDrawer() === 'path') V10Shell.renderDrawer();
    if (Scene3D.refreshSurfacePickHud) Scene3D.refreshSurfacePickHud();
  }

  function wheelPickTarget(ev, kind) {
    if (ev) { ev.preventDefault(); ev.stopPropagation(); }
    const k = kind === 'PR' ? 'PR' : 'P';
    pickTarget.mode = 'teach';
    pickTarget.kind = k;
    pickTarget.listOpen = k;
    pickTarget.jumpSelected = true;
    const prog = RobotCtrl.getActiveProgram();
    const { pIds, prIds } = scanProgTargets(prog);
    const list = k === 'P' ? pIds : prIds;
    if (!list.length) return;
    const curId = k === 'P' ? pickTarget.pId : pickTarget.prId;
    const idx = Math.max(0, list.indexOf(curId));
    const step = (ev && ev.deltaY > 0) ? 1 : -1;
    const nextIdx = (idx + step + list.length) % list.length;
    if (k === 'P') pickTarget.pId = list[nextIdx];
    else pickTarget.prId = list[nextIdx];
    syncCursorAndParamsToSelected(prog, k, list[nextIdx]);
    if (V10Shell.getActiveDrawer() === 'path') V10Shell.renderDrawer();
    if (Scene3D.refreshSurfacePickHud) Scene3D.refreshSurfacePickHud();
    scrollActivePickItem();
  }

  function runSelectedTarget() {
    const RC = RobotCtrl;
    const prog = RC.getActiveProgram();
    if (!prog) {
      App.hint('실행할 프로그램이 없습니다. SELECT에서 프로그램을 먼저 선택하세요.');
      return;
    }
    scanProgTargets(prog);
    const kind = pickTarget.kind;
    const id = kind === 'P' ? pickTarget.pId : pickTarget.prId;

    if (id) {
      const moveIdx = findTargetMoveLineIdx(prog, kind, id);
      if (pickTarget.jumpSelected) {
        pickTarget.jumpSelected = false;
        if (moveIdx >= 0) {
          // Apply current J/L & speed to that motion line and execute starting right on this point!
          applyMotionParamsToTargetLines(prog, kind, id);
          RC.save();
          V10Shell.runSelectedProgram(prog.name, moveIdx);
          return;
        }
        // No MOVE line references this P/PR -> move robot directly to the taught P/PR using selected J/L & speed!
        const ok = RC.moveDirectTo(prog, kind, id, cadCfg.motionType, curPickSpeed());
        if (ok) {
          const spdTxt = cadCfg.motionType === 'J' ? `${curPickSpeed()}%` : `${curPickSpeed()}mm/s`;
          App.hint(`▶ ${kind}[${id}] 직접 이동 (${cadCfg.motionType} ${spdTxt})`);
        }
        return;
      }
      // Subsequent click in STEP mode: advance to the next line and highlight its P/PR!
      if (RC.state.stepMode && RC.ex.prog === prog.name) {
        const nextLn = prog.lines[RC.ex.idx];
        if (nextLn && nextLn.t === 'MOVE' && nextLn.pos && !nextLn.pos.ind && (nextLn.pos.k === 'P' || nextLn.pos.k === 'PR')) {
          pickTarget.kind = nextLn.pos.k;
          if (nextLn.pos.k === 'P') pickTarget.pId = nextLn.pos.i;
          else pickTarget.prId = nextLn.pos.i;
        }
      }
    }
    V10Shell.runSelectedProgram(prog.name);
  }

  function scrollActivePickItem() {
    setTimeout(() => {
      const el = document.querySelector('#v10-pick-list .v10-pick-item.sel-p, #v10-pick-list .v10-pick-item.sel-pr');
      if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
    }, 0);
  }

  function teachSurfaceHitToTarget(hit) {
    const prog = RobotCtrl.getActiveProgram();
    scanProgTargets(prog);
    // Keep robot's CURRENT facing orientation (W, P, R) and config, and ALWAYS add 오프셋 Z(mm) to clicked Z!
    const curWorldT = RobotCtrl.curTcp(RobotCtrl.state.joints);
    const curWorldPose = RobotCtrl.poseOfT(curWorldT);
    const zOff = Number(cadCfg.standoff) || 0;
    const worldPos = { x: +hit.x, y: +hit.y, z: +(+hit.z + zOff).toFixed(3) };
    const worldWpr = { w: curWorldPose.w, p: curWorldPose.p, r: curWorldPose.r };
    const ufNum = RobotCtrl.state.uframe || 0;
    const utNum = RobotCtrl.state.utool ?? 1;
    const ufObj = ufNum > 0 ? RobotCtrl.userFrames[ufNum] : null;
    const inUf = Kinematics.worldToUser(worldPos, worldWpr, ufObj);
    const pose = {
      x: +inUf.pos.x.toFixed(3),
      y: +inUf.pos.y.toFixed(3),
      z: +inUf.pos.z.toFixed(3),
      w: +inUf.wpr.w.toFixed(3),
      p: +inUf.wpr.p.toFixed(3),
      r: +inUf.wpr.r.toFixed(3),
      cfg: RobotCtrl.cfgString()
    };

    // Quick IK reach check with current robot orientation
    const ik = Kinematics.ik(worldPos, worldWpr, RobotCtrl.state.joints, RobotCtrl.tool());
    if (ik.ok) pose.cfg = RobotCtrl.cfgString(ik.joints);
    const reachNote = ik.ok ? '' : ' (⚠ 현재 방향 도달범위 주의)';
    const snapTag = hit.snapLabel || '표면';

    if (pickTarget.kind === 'P') {
      if (!prog) {
        App.hint('먼저 프로그램을 선택해 주세요. (SELECT에서 프로그램 선택 또는 생성)');
        return null;
      }
      const id = pickTarget.pId;
      if (!id) {
        App.hint(`현재 프로그램 [${prog.name}]에 생성된 P 포인트가 없습니다.`);
        return null;
      }
      const old = prog.points[id] || {};
      prog.points[id] = {
        c: old.c || '',
        uf: ufNum, ut: utNum, rep: 'C',
        x: pose.x, y: pose.y, z: pose.z,
        w: pose.w, p: pose.p, r: pose.r,
        cfg: pose.cfg
      };
      applyMotionParamsToTargetLines(prog, 'P', id);
      pickTarget.jumpSelected = true;
      if (typeof Scene3D !== 'undefined' && Scene3D.clearTrace) Scene3D.clearTrace();
      RobotCtrl.save();
      RobotCtrl.refreshWaypoints();
      TP.render();
      const msg = `${prog.name} P[${id}] 저장 [${snapTag}] (${pose.x}, ${pose.y}, ${pose.z} | W:${pose.w} P:${pose.p} R:${pose.r})${reachNote}`;
      pickTarget.lastMsg = msg;
      App.logEvent(msg);
      App.hint(msg);
      return { kind: 'P', id, prog: prog.name, pose, ikOk: ik.ok };
    } else {
      const id = pickTarget.prId;
      if (!id) {
        App.hint(`현재 프로그램 [${prog ? prog.name : '-'}]에 생성/사용된 PR이 없습니다.`);
        return null;
      }
      const pr = RobotCtrl.pregs[id];
      if (!pr) { App.hint(`PR[${id}]를 찾을 수 없습니다.`); return null; }
      RobotCtrl.setPRFromPose(pr, pose, 'C');
      if (prog) applyMotionParamsToTargetLines(prog, 'PR', id);
      pickTarget.jumpSelected = true;
      if (typeof Scene3D !== 'undefined' && Scene3D.clearTrace) Scene3D.clearTrace();
      RobotCtrl.save();
      RobotCtrl.refreshWaypoints();
      TP.render();
      const msg = `PR[${id}] 저장 [${snapTag}] (${pose.x}, ${pose.y}, ${pose.z} | W:${pose.w} P:${pose.p} R:${pose.r})${reachNote}`;
      pickTarget.lastMsg = msg;
      App.logEvent(msg);
      App.hint(msg);
      return { kind: 'PR', id, pose, ikOk: ik.ok };
    }
  }

  function toggleCadPickMode(force) {
    cadPickActive = typeof force === 'boolean' ? force : !cadPickActive;
    if (cadPickActive) {
      scanProgTargets(RobotCtrl.getActiveProgram());
      Scene3D.setSurfacePickCallback(hit => {
        if (pickTarget.mode === 'teach') {
          teachSurfaceHitToTarget(hit);
        } else {
          const curWorldPose = RobotCtrl.poseOfT(RobotCtrl.curTcp(RobotCtrl.state.joints));
          cadCfg.points.push({
            x: hit.x, y: hit.y, z: hit.z,
            w: +curWorldPose.w.toFixed(3), p: +curWorldPose.p.toFixed(3), r: +curWorldPose.r.toFixed(3),
            cfg: RobotCtrl.cfgString()
          });
          renderCadMarkers();
          App.hint(`CAD-to-Path 포인트 #${cadCfg.points.length} 추가 [${hit.snapLabel || '표면'}] (${hit.x}, ${hit.y}, ${hit.z} mm)`);
        }
        if (V10Shell.getActiveDrawer() === 'path') V10Shell.renderDrawer();
        if (Scene3D.refreshSurfacePickHud) Scene3D.refreshSurfacePickHud();
      }, () => ({ targetLabel: getPickTargetLabel(), zOff: Number(cadCfg.standoff) || 0 }));
      App.hint(`3D 표면 클릭 피킹 활성 [${getPickTargetLabel()}]: 마우스 자유 피킹 · Ctrl 누름: 면 중심·코너 / 원기둥 중심 스냅`);
    } else {
      Scene3D.setSurfacePickCallback(null);
    }
    if (V10Shell.getActiveDrawer() === 'path') V10Shell.renderDrawer();
  }

  function clearCadPoints() {
    cadCfg.points = [];
    renderCadMarkers();
    if (V10Shell.getActiveDrawer() === 'path') V10Shell.renderDrawer();
  }

  function autoExtractObjectEdges(objId) {
    const objs = (RobotCtrl.workcell && RobotCtrl.workcell.objects) || [];
    const o = objs.find(x => x.id === objId) || objs[0];
    if (!o) { App.hint('추출할 워크셀 오브젝트가 없습니다.'); return []; }
    const ab = Scene3D.getObjAABB(o);
    const pad = Math.min(35, (ab.maxX - ab.minX) * 0.15, (ab.maxY - ab.minY) * 0.15);
    const zTop = Math.round(ab.maxZ);
    const x0 = Math.round(ab.minX + pad), x1 = Math.round(ab.maxX - pad);
    const y0 = Math.round(ab.minY + pad), y1 = Math.round(ab.maxY - pad);
    cadCfg.points = [
      { x: x0, y: y0, z: zTop },
      { x: x1, y: y0, z: zTop },
      { x: x1, y: y1, z: zTop },
      { x: x0, y: y1, z: zTop },
      { x: x0, y: y0, z: zTop }
    ].map(point => {
      // Equipment bounds use cell axes. Manual surface picks and program
      // coordinates use pendant WORLD, including the wall plate rotation.
      const { worldGroup, robotFrameGroup } = Scene3D.getInternals();
      if (!robotFrameGroup) return point;
      const cell = new THREE.Vector3(point.x, point.y, point.z).multiplyScalar(0.001);
      const p = robotFrameGroup.worldToLocal(worldGroup.localToWorld(cell)).multiplyScalar(1000);
      return { x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z) };
    });
    renderCadMarkers();
    App.logEvent(`CAD-to-Path 특징선 자동 추출: [${o.name}] 5개 경유점`);
    if (V10Shell.getActiveDrawer() === 'path') V10Shell.renderDrawer();
    return cadCfg.points;
  }

  function generateCadPathProg() {
    if (cadCfg.points.length < 2) {
      App.hint('CAD_PATH 생성을 위해 먼저 [모드: CAD_PATH 점추가]에서 3D 표면을 2점 이상 클릭해 주세요.');
      return null;
    }
    toggleCadPickMode(false);
    const curPose = RobotCtrl.poseOfT(RobotCtrl.curTcp(RobotCtrl.state.joints));
    const curCfg = RobotCtrl.cfgString();
    const f = v => (+v).toFixed(3).padStart(10);
    const pBlk = (id, cmt, x, y, z, w, p, r, cfg) => `P[${id}:"${cmt}"]{\n   GP1:\n\tUF : 0, UT : ${RobotCtrl.state.utool ?? 1},\t\tCONFIG : '${cfg || curCfg}',\n\tX = ${f(x)}  mm,\tY = ${f(y)}  mm,\tZ = ${f(z)}  mm,\n\tW = ${f(w != null ? w : curPose.w)} deg,\tP = ${f(p != null ? p : curPose.p)} deg,\tR = ${f(r != null ? r : curPose.r)} deg\n};`;
    const first = cadCfg.points[0];
    const mnLines = ['!CAD-to-Path Auto Gen', 'UFRAME_NUM=0', `UTOOL_NUM=${RobotCtrl.state.utool ?? 1}`, 'J P[1] 70% FINE'];
    const pos = [pBlk(1, 'CAD_SAFE', first.x, first.y, first.z + cadCfg.standoff + 110, first.w, first.p, first.r, first.cfg)];
    cadCfg.points.forEach((pt, idx) => {
      const pid = idx + 2;
      const term = (idx === 0 || idx === cadCfg.points.length - 1) ? 'FINE' : 'CNT40';
      const cmd = cadCfg.motionType === 'J' ? `J P[${pid}] 60% ${term}` : `L P[${pid}] ${cadCfg.speed}mm/sec ${term}`;
      mnLines.push(cmd);
      pos.push(pBlk(pid, `CAD_${idx + 1}`, pt.x, pt.y, pt.z + cadCfg.standoff, pt.w, pt.p, pt.r, pt.cfg));
    });
    mnLines.push('L P[1] 350mm/sec FINE');
    const mn = mnLines.map((l, i) => `${String(i + 1).padStart(4)}:  ${l} ;`).join('\n');
    const ls = `/PROG  CAD_PATH\n/ATTR\nOWNER\t\t= MNEDITOR;\nCOMMENT\t\t= "CAD-to-Path";\nPROG_SIZE\t= 1024;\nCREATE\t\t= DATE 26-12-08  TIME 12:00:00;\nMODIFIED\t= DATE 26-12-08  TIME 12:00:00;\nFILE_NAME\t= ;\nVERSION\t\t= 0;\nLINE_COUNT\t= ${mnLines.length};\nMEMORY_SIZE\t= 1400;\nPROTECT\t\t= READ_WRITE;\nTCD:  STACK_SIZE\t= 0,\n      TASK_PRIORITY\t= 50,\n      TIME_SLICE\t= 0,\n      BUSY_LAMP_OFF\t= 0,\n      ABORT_REQUEST\t= 0,\n      PAUSE_REQUEST\t= 0;\nDEFAULT_GROUP\t= 1,*,*,*,*;\nCONTROL_CODE\t= 00000000 00000000;\n/MN\n${mn}\n/POS\n${pos.join('\n')}\n/END\n`;
    const r = LSParser.parse(ls);
    if (!r.ok) throw new Error(r.error);
    RobotCtrl.programs[r.prog.name] = r.prog;
    RobotCtrl.setSelProg(r.prog.name);
    RobotCtrl.save();
    App.renderCellBrowser();
    RobotCtrl.refreshWaypoints();
    refreshMotionPreview();
    TP.openScreen('EDIT');
    TP.render();
    App.logEvent(`CAD-to-Path 프로그램 [CAD_PATH] 생성 완료 (${cadCfg.points.length}포인트)`);
    return r.prog;
  }

  function setTraceMode(m) {
    if (Scene3D.setTraceColorMode) Scene3D.setTraceColorMode(m);
    const sel = document.getElementById('v10-trace-mode');
    if (sel) sel.value = m;
    App.logEvent(`TP Trace 색상 기준 변경: ${m === 'speed' ? '속도 히트맵' : (m === 'accel' ? '가속도' : '동작유형')}`);
  }

  function setCadCfg(field, val) {
    if (field === 'motionType') {
      cadCfg.motionType = val === 'J' ? 'J' : 'L';
      cadCfg.speed = curPickSpeed();
    } else if (field === 'speed') {
      const n = parseFloat(val);
      if (!isNaN(n) && n > 0) {
        if (cadCfg.motionType === 'J') cadCfg.speedJ = Math.max(1, Math.min(100, Math.round(n)));
        else cadCfg.speedL = Math.max(1, Math.min(4000, Math.round(n)));
        cadCfg.speed = curPickSpeed();
      }
    } else {
      const n = parseFloat(val);
      cadCfg[field] = isNaN(n) ? 0 : n;
    }
    if (field === 'motionType' || field === 'speed') {
      const prog = RobotCtrl.getActiveProgram();
      const id = pickTarget.kind === 'P' ? pickTarget.pId : pickTarget.prId;
      if (prog && id && applyMotionParamsToTargetLines(prog, pickTarget.kind, id) > 0) {
        RobotCtrl.save();
        RobotCtrl.refreshWaypoints();
        TP.render();
      }
      if (V10Shell.getActiveDrawer() === 'path') V10Shell.renderDrawer();
    }
    renderCadMarkers();
    if (Scene3D && Scene3D.refreshSurfacePickHud) Scene3D.refreshSurfacePickHud();
  }

  function renderPanel(body) {
    const esc = V10Shell.escHtml;
    const objs = (RobotCtrl.workcell && RobotCtrl.workcell.objects) || [];
    const prog = RobotCtrl.getActiveProgram();
    const { pIds, prIds } = scanProgTargets(prog);
    const curP = pickTarget.pId && prog && prog.points && prog.points[pickTarget.pId];
    const curPR = pickTarget.prId && RobotCtrl.pregs[pickTarget.prId];
    const curPDisp = !pickTarget.pId ? '생성된 P 없음' : (curP && !curP.uninit && curP.x != null ? `${(+curP.x).toFixed(1)}, ${(+curP.y).toFixed(1)}, ${(+curP.z).toFixed(1)}` : '미교시');
    const curPRDisp = !pickTarget.prId ? '생성된 PR 없음' : (curPR && curPR.init && curPR.x != null ? `${(+curPR.x).toFixed(1)}, ${(+curPR.y).toFixed(1)}, ${(+curPR.z).toFixed(1)}` : '미교시');
    const curPoseNow = RobotCtrl.poseOfT(RobotCtrl.curTcp(RobotCtrl.state.joints));
    const activeListKind = pickTarget.listOpen || pickTarget.kind;
    const listHtml = activeListKind === 'P'
      ? (pIds.length ? pIds.map(id => {
          const pt = prog && prog.points && prog.points[id];
          const ok = pt && !pt.uninit && (pt.x != null || pt.j);
          const cmt = pt && pt.c ? `:${pt.c}` : '';
          const coord = ok && pt.x != null ? `${(+pt.x).toFixed(0)},${(+pt.y).toFixed(0)},${(+pt.z).toFixed(0)}` : (ok ? 'J' : '미교시');
          const isSel = pickTarget.mode === 'teach' && pickTarget.kind === 'P' && pickTarget.pId === id;
          return `<div class="v10-pick-item ${isSel ? 'sel-p' : ''}" onclick="PathTools.selectPickId('P',${id})"><span><span style="color:${ok ? '#22c55e' : '#64748b'};">●</span> P[${id}${esc(cmt)}]</span><span style="font-size:10px;color:var(--v10-text-muted);">${coord}</span></div>`;
        }).join('') : `<div class="v10-muted" style="padding:8px;text-align:center;">현재 프로그램에 생성된 P 포인트가 없습니다.</div>`)
      : (prIds.length ? prIds.map(id => {
          const pr = RobotCtrl.pregs[id];
          const ok = pr && pr.init;
          const cmt = pr && pr.c ? `:${pr.c}` : '';
          const coord = ok && pr.x != null ? `${(+pr.x).toFixed(0)},${(+pr.y).toFixed(0)},${(+pr.z).toFixed(0)}` : (ok ? 'J' : '미교시');
          const isSel = pickTarget.mode === 'teach' && pickTarget.kind === 'PR' && pickTarget.prId === id;
          return `<div class="v10-pick-item ${isSel ? 'sel-pr' : ''}" onclick="PathTools.selectPickId('PR',${id})"><span><span style="color:${ok ? '#22c55e' : '#64748b'};">●</span> PR[${id}${esc(cmt)}]</span><span style="font-size:10px;color:var(--v10-text-muted);">${coord}</span></div>`;
        }).join('') : `<div class="v10-muted" style="padding:8px;text-align:center;">현재 프로그램에 생성/사용된 PR이 없습니다.</div>`);

    const isStep = !!RobotCtrl.state.stepMode;
    body.innerHTML = `
      <div class="v10-card">
        <div class="v10-card-hdr">
          <span>스마트 표면 클릭 피킹</span>
          <span class="v10-drw-badge">${esc(prog ? prog.name : '프로그램 없음')}</span>
        </div>
        <div class="v10-muted">기본: <b>마우스 위치 자유 피킹</b> · <b>Ctrl 누름: 면 중심·코너 / 원기둥 중심 스냅</b> · Z에 <b>오프셋(${cadCfg.standoff >= 0 ? '+' : ''}${cadCfg.standoff}mm)</b> 가산 · 현재 방향(W:${curPoseNow.w.toFixed(0)}° P:${curPoseNow.p.toFixed(0)}° R:${curPoseNow.r.toFixed(0)}°) 유지</div>
        <button class="v10-btn ${cadPickActive ? 'danger' : 'primary'}" style="width:100%;" onclick="PathTools.toggleCadPickMode()">${cadPickActive ? '3D 표면 선택 종료' : '3D 표면 선택 시작'}</button>
        <div class="v10-grid2">
          <div class="v10-pick-box ${pickTarget.kind === 'P' ? 'active-p' : ''}" onclick="PathTools.selectPickKind('P')" onwheel="PathTools.wheelPickTarget(event,'P')" title="클릭해서 P 목록 열기 · 마우스 휠로 P 번호 전환">
            <div class="v10-pick-box-top"><span>P (프로그램 포인트)</span><span>${pIds.length}개${pIds.length ? ' · 휠↕' : ''}</span></div>
            <div class="v10-pick-box-val">${pickTarget.pId ? `P[${pickTarget.pId}]${curP && curP.c ? ' ' + esc(curP.c) : ''}` : '없음'}</div>
            <div style="font-size:10px;color:var(--v10-text-muted);font-family:var(--v10-mono);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${curPDisp}</div>
          </div>
          <div class="v10-pick-box ${pickTarget.kind === 'PR' ? 'active-pr' : ''}" onclick="PathTools.selectPickKind('PR')" onwheel="PathTools.wheelPickTarget(event,'PR')" title="클릭해서 PR 목록 열기 · 마우스 휠로 PR 번호 전환">
            <div class="v10-pick-box-top"><span>PR (프로그램 사용)</span><span>${prIds.length}개${prIds.length ? ' · 휠↕' : ''}</span></div>
            <div class="v10-pick-box-val">${pickTarget.prId ? `PR[${pickTarget.prId}]${curPR && curPR.c ? ' ' + esc(curPR.c) : ''}` : '없음'}</div>
            <div style="font-size:10px;color:var(--v10-text-muted);font-family:var(--v10-mono);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${curPRDisp}</div>
          </div>
        </div>
        <div>
          <div style="font-size:10.5px;color:var(--v10-text-muted);margin-bottom:3px;">
            ${activeListKind === 'P' ? `P 목록 (${esc(prog ? prog.name : '-')})` : `PR 목록 (${esc(prog ? prog.name : '-')})`} — 마우스 휠로 선택 후 3D 표면 클릭
          </div>
          <div id="v10-pick-list" class="v10-pick-list" onwheel="PathTools.wheelPickTarget(event,'${activeListKind}')">${listHtml}</div>
        </div>
        ${pickTarget.lastMsg ? `<div style="font-family:var(--v10-mono);font-size:10.5px;color:#4ade80;background:var(--v10-bg);border:1px solid rgba(34,197,94,0.35);border-radius:5px;padding:5px 7px;word-break:break-all;">${esc(pickTarget.lastMsg)}</div>` : ''}
      </div>
      <div class="v10-card">
        <div class="v10-card-hdr"><span>오프셋 · 속도 · 실행</span><span class="v10-drw-badge" style="${isStep ? 'background:rgba(245,158,11,0.2);color:#fbbf24;' : ''}">${isStep ? 'STEP ON' : 'STEP OFF'}</span></div>
        <div class="v10-grid3">
          <div class="v10-field"><label>오프셋 Z(mm)</label><input type="number" value="${cadCfg.standoff}" oninput="PathTools.setCadCfg('standoff',this.value)" onchange="PathTools.setCadCfg('standoff',this.value)"></div>
          <div class="v10-field"><label>${cadCfg.motionType === 'J' ? '속도(%)' : '속도(mm/s)'}</label><input type="number" value="${curPickSpeed()}" min="1" max="${cadCfg.motionType === 'J' ? 100 : 4000}" onchange="PathTools.setCadCfg('speed',this.value)"></div>
          <div class="v10-field"><label>동작 유형</label><select onchange="PathTools.setCadCfg('motionType',this.value)"><option value="J" ${cadCfg.motionType === 'J' ? 'selected' : ''}>J (관절)</option><option value="L" ${cadCfg.motionType === 'L' ? 'selected' : ''}>L (직선)</option></select></div>
        </div>
        <div class="v10-grid2">
          <button class="v10-btn ${isStep ? 'accent' : ''}" onclick="TP.handleKey('STEP')" title="티칭펜던트 STEP 키와 동일 (ON: 1스텝 실행 / OFF: 연속 실행)">${isStep ? 'STEP ON (1스텝)' : 'STEP OFF (연속)'}</button>
          <button class="v10-btn success" onclick="PathTools.runSelectedTarget()">${isStep ? (pickTarget.kind === 'P' && pickTarget.pId ? `▶ P[${pickTarget.pId}] 이동` : (pickTarget.kind === 'PR' && pickTarget.prId ? `▶ PR[${pickTarget.prId}] 이동` : '▶ 1스텝 실행')) : '▶ 실행'}</button>
        </div>
      </div>
    `;
  }

  function open() {
    V10Shell.openDrawer('path', '표면 피킹 · CAD-to-Path', 'PICK', 'route', renderPanel);
    V10Shell.setEduTip('표면 클릭 피킹', '장애물·원기둥·CAD 표면을 클릭하면 면/원기둥 중심에 오프셋 Z를 더해 현재 로봇 방향 그대로 티칭됩니다.');
  }

  function init() {
    const btn = document.getElementById('v10-preview-btn');
    if (btn) btn.classList.toggle('active', previewOn);
    setTimeout(refreshMotionPreview, 150);
    window.PathTools = PathTools;
  }

  return {
    init, open, toggleMotionPreview, refreshMotionPreview,
    toggleCadPickMode, clearCadPoints, autoExtractObjectEdges, generateCadPathProg, setCadCfg,
    setPickMode, selectPickKind, selectPickId, wheelPickTarget, scanProgTargets, teachSurfaceHitToTarget, runSelectedTarget, getPickTargetState: () => ({ ...pickTarget }),
    setTraceMode
  };
})();

window.addEventListener('DOMContentLoaded', () => App.init());
