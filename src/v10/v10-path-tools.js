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
  let tab = 'cad2path'; // 'cad2path' | 'motionpro' | 'profiler' | 'reach'
  let previewOn = true;
  let previewGroup = null;
  let reachGroup = null;
  let cadPickGroup = null;
  let cadPickActive = false;

  const cadCfg = { standoff: 25, speed: 250, motionType: 'L', points: [] };
  let mpProfile = 'standard';
  let mpBackup = null;
  let mpLastAnalysis = null;
  let reachResults = [];

  // Profiler live capture buffer
  const prof = { prog: '', activeLine: null, startT: 0, records: [] };

  function ensureGroups() {
    const intr = Scene3D.getInternals && Scene3D.getInternals();
    if (!intr || !intr.worldGroup) return null;
    if (!previewGroup) {
      previewGroup = new THREE.Group(); intr.worldGroup.add(previewGroup);
      reachGroup = new THREE.Group(); intr.worldGroup.add(reachGroup);
      cadPickGroup = new THREE.Group(); intr.worldGroup.add(cadPickGroup);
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

  function toggleCadPickMode(force) {
    cadPickActive = typeof force === 'boolean' ? force : !cadPickActive;
    if (cadPickActive) {
      Scene3D.setSurfacePickCallback(hit => {
        cadCfg.points.push({ x: hit.x, y: hit.y, z: hit.z });
        renderCadMarkers();
        App.hint(`CAD-to-Path 포인트 #${cadCfg.points.length} 추가 (${hit.x}, ${hit.y}, ${hit.z} mm)`);
        if (V10Shell.getActiveDrawer() === 'path') V10Shell.renderDrawer();
      });
      App.hint('CAD-to-Path 피킹 활성: 3D 화면에서 테이블/CAD 표면을 클릭해 경로 포인트를 찍으세요.');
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
    ];
    renderCadMarkers();
    App.logEvent(`CAD-to-Path 특징선 자동 추출: [${o.name}] 5개 경유점`);
    if (V10Shell.getActiveDrawer() === 'path') V10Shell.renderDrawer();
    return cadCfg.points;
  }

  function generateCadPathProg() {
    if (cadCfg.points.length < 2) autoExtractObjectEdges();
    if (cadCfg.points.length < 2) return null;
    toggleCadPickMode(false);
    const f = v => (+v).toFixed(3).padStart(10);
    const pBlk = (id, cmt, x, y, z) => `P[${id}:"${cmt}"]{\n   GP1:\n\tUF : 0, UT : 1,\t\tCONFIG : 'N U T, 0, 0, 0',\n\tX = ${f(x)}  mm,\tY = ${f(y)}  mm,\tZ = ${f(z)}  mm,\n\tW =    180.000 deg,\tP =      0.000 deg,\tR =      0.000 deg\n};`;
    const first = cadCfg.points[0];
    const mnLines = ['!CAD-to-Path Auto Gen', 'UFRAME_NUM=0', 'UTOOL_NUM=1', 'J P[1] 70% FINE'];
    const pos = [pBlk(1, 'CAD_SAFE', first.x, first.y, first.z + cadCfg.standoff + 110)];
    cadCfg.points.forEach((pt, idx) => {
      const pid = idx + 2;
      const term = (idx === 0 || idx === cadCfg.points.length - 1) ? 'FINE' : 'CNT40';
      const cmd = cadCfg.motionType === 'J' ? `J P[${pid}] 60% ${term}` : `L P[${pid}] ${cadCfg.speed}mm/sec ${term}`;
      mnLines.push(cmd);
      pos.push(pBlk(pid, `CAD_${idx + 1}`, pt.x, pt.y, pt.z + cadCfg.standoff));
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

  // ---- 3. MotionPRO (Cycle Time Estimator & Auto Optimizer) ----
  function estimateProgramTime(prog) {
    if (!prog || !Array.isArray(prog.lines)) return { total: 0, lines: [] };
    let total = 0;
    let prev = null;
    const perLine = [];
    for (let i = 0; i < prog.lines.length; i++) {
      const ln = prog.lines[i];
      let sec = 0.005, cat = 'LOGIC';
      if (!ln || ln.rmk || ln.t === 'BLANK' || ln.t === 'REM') { sec = 0; cat = 'NONE'; }
      else if (ln.t === 'WAIT_T') {
        sec = ln.v && ln.v.k === 'C' ? Math.max(0, ln.v.v) : 0.3;
        cat = 'WAIT';
      } else if (ln.t === 'MOVE') {
        cat = 'MOVE';
        const wp = ln.pos && ln.pos.k === 'P' ? RobotCtrl.pointWorldPos(prog, ln.pos.i) : null;
        const dist = (wp && prev) ? Math.hypot(wp.x - prev.x, wp.y - prev.y, wp.z - prev.z) : 220;
        if (wp) prev = wp;
        const spd = ln.spd && ln.spd.k === 'C' ? ln.spd.v : 80;
        if (ln.mt === 'J') {
          const pct = Math.max(5, Math.min(100, spd));
          sec = Math.max(0.18, (dist / 850) * (100 / pct));
        } else {
          const mmps = ln.unit === 'mm/sec' ? Math.max(10, spd) : 250;
          sec = Math.max(0.14, dist / mmps);
        }
        // FINE termination incurs full decel/settle overhead (~0.24s)
        if (!ln.term || ln.term.k === 'FINE') sec += 0.24;
        else sec += 0.24 * (1 - Math.min(100, Number(ln.term.v) || 50) / 130);
      }
      total += sec;
      perLine.push({ idx: i, lineNo: i + 1, cat, sec: +sec.toFixed(3), text: TP.lineText(ln, prog) });
    }
    return { total: +total.toFixed(3), lines: perLine };
  }

  function analyzeMotionPro(profile) {
    if (profile) mpProfile = profile;
    const prog = RobotCtrl.getActiveProgram();
    if (!prog) { mpLastAnalysis = null; return null; }
    const base = estimateProgramTime(prog);
    const mult = mpProfile === 'aggressive' ? 1.28 : (mpProfile === 'conservative' ? 1.08 : 1.18);
    const targetCnt = mpProfile === 'aggressive' ? 85 : (mpProfile === 'conservative' ? 40 : 65);

    const cloned = JSON.parse(JSON.stringify(prog));
    const changes = [];
    for (let i = 0; i < cloned.lines.length; i++) {
      const ln = cloned.lines[i];
      if (!ln || ln.rmk || ln.t !== 'MOVE') continue;
      const next = cloned.lines[i + 1];
      const nextIsIoOrWait = next && (next.t === 'ASSIGN' || next.t === 'WAIT_T' || next.t === 'WAIT_C');
      let changed = false;
      const beforeTxt = TP.lineText(ln, prog);
      if (ln.spd && ln.spd.k === 'C') {
        if (ln.mt === 'J' && ln.spd.v < 100) {
          ln.spd.v = Math.min(100, Math.round(ln.spd.v * mult));
          changed = true;
        } else if (ln.mt === 'L' && ln.unit === 'mm/sec' && ln.spd.v < 1200) {
          ln.spd.v = Math.min(1200, Math.round((ln.spd.v * mult) / 10) * 10);
          changed = true;
        }
      }
      if (!nextIsIoOrWait && i > 0 && i < cloned.lines.length - 1 && (!ln.term || ln.term.k === 'FINE')) {
        ln.term = { k: 'CNT', v: targetCnt };
        changed = true;
      }
      if (changed) changes.push({ lineNo: i + 1, before: beforeTxt, after: TP.lineText(ln, cloned) });
    }
    const opt = estimateProgramTime(cloned);
    const saved = +(base.total - opt.total).toFixed(3);
    const pct = base.total > 0 ? +((saved / base.total) * 100).toFixed(1) : 0;
    mpLastAnalysis = { progName: prog.name, profile: mpProfile, beforeSec: base.total, afterSec: opt.total, savedSec: saved, pct, changes, optimizedLines: cloned.lines };
    if (V10Shell.getActiveDrawer() === 'path') V10Shell.renderDrawer();
    return mpLastAnalysis;
  }

  function applyMotionPro() {
    const a = mpLastAnalysis || analyzeMotionPro();
    if (!a || !a.changes.length) { App.hint('적용할 최적화 항목이 없습니다.'); return false; }
    const prog = RobotCtrl.programs[a.progName];
    if (!prog) return false;
    mpBackup = { progName: prog.name, lines: JSON.parse(JSON.stringify(prog.lines)) };
    prog.lines = JSON.parse(JSON.stringify(a.optimizedLines));
    RobotCtrl.save();
    refreshMotionPreview();
    TP.render();
    App.logEvent(`MotionPRO 적용 [${prog.name}]: ${a.beforeSec}s → ${a.afterSec}s (${a.pct}% 단축, ${a.changes.length}줄 최적화)`);
    App.hint(`MotionPRO 최적화 적용 완료! 사이클 타임 ${a.pct}% 단축 예상.`);
    analyzeMotionPro();
    return true;
  }

  function revertMotionPro() {
    if (!mpBackup || !RobotCtrl.programs[mpBackup.progName]) { App.hint('복원할 최적화 백업이 없습니다.'); return false; }
    RobotCtrl.programs[mpBackup.progName].lines = JSON.parse(JSON.stringify(mpBackup.lines));
    const nm = mpBackup.progName;
    mpBackup = null;
    RobotCtrl.save();
    refreshMotionPreview();
    TP.render();
    App.logEvent(`MotionPRO 최적화 원복 [${nm}]`);
    analyzeMotionPro();
    return true;
  }

  // ---- 4. Profiler (Live + Static Line Bottleneck Analyzer) ----
  function onLineStart(ev) {
    if (!ev) return;
    if (prof.prog !== ev.prog || ev.idx === 0) { prof.prog = ev.prog; prof.records = []; }
    prof.activeLine = ev;
    prof.startT = ev.t || 0;
  }
  function onLineEnd(ev) {
    if (!ev || !prof.activeLine || prof.activeLine.idx !== ev.idx) return;
    const dur = Math.max(0.001, (ev.t || 0) - prof.startT);
    const prog = RobotCtrl.programs[ev.prog];
    const ln = prog && prog.lines[ev.idx];
    const cat = ln && ln.t === 'MOVE' ? 'MOVE' : (ln && (ln.t === 'WAIT_T' || ln.t === 'WAIT_C') ? 'WAIT' : 'LOGIC');
    prof.records.push({ lineNo: ev.idx + 1, cat, sec: +dur.toFixed(3), text: prog && ln ? TP.lineText(ln, prog) : '' });
    prof.activeLine = null;
  }

  function getProfileReport() {
    const prog = RobotCtrl.getActiveProgram();
    if (!prog) return { progName: '-', total: 0, rows: [], top3: [], source: 'none' };
    const useLive = prof.prog === prog.name && prof.records.length > 0;
    const rows = useLive ? prof.records.slice() : estimateProgramTime(prog).lines.filter(r => r.sec > 0);
    const total = +(rows.reduce((s, r) => s + r.sec, 0)).toFixed(3);
    const top3 = rows.slice().sort((a, b) => b.sec - a.sec).slice(0, 3);
    return { progName: prog.name, total, rows, top3, source: useLive ? '실측 실행 데이터' : '사전 정적 예측' };
  }

  // ---- 5. Reach Check (Batch IK Validator + 3D Status Spheres) ----
  function runReachCheck() {
    const intr = ensureGroups();
    if (intr) intr.disposeGroup(reachGroup);
    const prog = RobotCtrl.getActiveProgram();
    reachResults = [];
    if (!prog) return reachResults;
    const ids = Object.keys(prog.points || {}).map(Number).sort((a, b) => a - b);
    const refJ = RobotCtrl.state.joints.slice();
    const tFrame = RobotCtrl.tool();

    for (const id of ids) {
      const pt = prog.points[id];
      if (!pt || pt.uninit) continue;
      let status = 'OK', detail = '도달 가능', pos = null;
      if (pt.rep === 'J') {
        const fk = Kinematics.fk(pt.j, tFrame);
        pos = fk.pos;
        const badAx = pt.j.findIndex((v, i) => v < Kinematics.LIMITS[i][0] || v > Kinematics.LIMITS[i][1]);
        if (badAx >= 0) { status = 'FAIL'; detail = `J${badAx + 1} 관절 한계 초과`; }
      } else {
        const uf = pt.uf ? RobotCtrl.userFrames[pt.uf] : null;
        const w = Kinematics.userToWorld(pt, pt, uf);
        pos = w.pos;
        const ik = Kinematics.ik(w.pos, w.wpr, refJ, tFrame);
        if (!ik.ok) {
          status = 'FAIL';
          detail = ik.error;
        } else {
          const minMargin = Math.min(...ik.joints.map((v, i) => Math.min(v - Kinematics.LIMITS[i][0], Kinematics.LIMITS[i][1] - v)));
          if (minMargin < 10) { status = 'WARN'; detail = `관절 한계 근접 (여유 ${minMargin.toFixed(1)}°)`; }
        }
      }
      reachResults.push({ id, cmt: pt.c || '', status, detail, pos });
      if (intr && pos) {
        const col = status === 'OK' ? 0x22c55e : (status === 'WARN' ? 0xf59e0b : 0xef4444);
        const sp = new THREE.Mesh(
          new THREE.SphereGeometry(status === 'FAIL' ? 0.022 : 0.014, 14, 14),
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85 })
        );
        sp.position.set(pos.x / 1000, pos.y / 1000, pos.z / 1000);
        reachGroup.add(sp);
      }
    }
    const failN = reachResults.filter(r => r.status === 'FAIL').length;
    App.logEvent(`Reach Check [${prog.name}]: 총 ${reachResults.length}점 점검 — 도달불가 ${failN}건`);
    if (V10Shell.getActiveDrawer() === 'path') V10Shell.renderDrawer();
    return reachResults;
  }

  function setTraceMode(m) {
    if (Scene3D.setTraceColorMode) Scene3D.setTraceColorMode(m);
    const sel = document.getElementById('v10-trace-mode');
    if (sel) sel.value = m;
    App.logEvent(`TP Trace 색상 기준 변경: ${m === 'speed' ? '속도 히트맵' : (m === 'accel' ? '가속도' : '동작유형')}`);
  }

  function setCadCfg(field, val) {
    if (field === 'motionType') cadCfg.motionType = val;
    else { const n = parseFloat(val); if (!isNaN(n)) cadCfg[field] = n; }
    renderCadMarkers();
  }

  function renderPanel(body) {
    const esc = V10Shell.escHtml;
    const objs = (RobotCtrl.workcell && RobotCtrl.workcell.objects) || [];
    const prog = RobotCtrl.getActiveProgram();
    let content = '';

    if (tab === 'cad2path') {
      content = `
        <div class="v10-card">
          <div class="v10-card-hdr"><span>CAD-to-Path 자동 경로 생성</span><span class="v10-drw-badge">${cadCfg.points.length} pts</span></div>
          <div class="v10-muted">3D 워크셀 오브젝트/CAD의 표면을 마우스로 클릭하거나 외곽 엣지를 자동 추출해 TP 이동 명령어를 즉시 생성합니다.</div>
          <div class="v10-grid3">
            <div class="v10-field"><label>오프셋 Z(mm)</label><input type="number" value="${cadCfg.standoff}" onchange="PathTools.setCadCfg('standoff',this.value)"></div>
            <div class="v10-field"><label>속도(mm/s)</label><input type="number" value="${cadCfg.speed}" onchange="PathTools.setCadCfg('speed',this.value)"></div>
            <div class="v10-field"><label>동작 유형</label><select onchange="PathTools.setCadCfg('motionType',this.value)"><option value="L" ${cadCfg.motionType === 'L' ? 'selected' : ''}>L (직선)</option><option value="J" ${cadCfg.motionType === 'J' ? 'selected' : ''}>J (관절)</option></select></div>
          </div>
          <div class="v10-grid2">
            <button class="v10-btn ${cadPickActive ? 'danger' : 'primary'}" onclick="PathTools.toggleCadPickMode()">${cadPickActive ? '3D 표면 피킹 종료' : '3D 표면 클릭 피킹'}</button>
            <button class="v10-btn" onclick="PathTools.clearCadPoints()">포인트 초기화</button>
          </div>
          <div class="v10-grid2">
            <select id="v10-cad-obj-sel" style="height:31px;background:var(--v10-bg);color:var(--v10-text);border:1px solid var(--v10-border);border-radius:6px;padding:0 6px;font-size:11px;">
              ${objs.map(o => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('') || '<option value="">오브젝트 없음</option>'}
            </select>
            <button class="v10-btn" onclick="PathTools.autoExtractObjectEdges(document.getElementById('v10-cad-obj-sel').value)">외곽 엣지 자동 추출</button>
          </div>
          <div class="v10-grid2">
            <button class="v10-btn accent" onclick="PathTools.generateCadPathProg()">CAD_PATH 생성</button>
            <button class="v10-btn success" onclick="V10Shell.runSelectedProgram()">▶ 생성 경로 실행</button>
          </div>
        </div>`;
    } else if (tab === 'motionpro') {
      const a = mpLastAnalysis || analyzeMotionPro();
      content = `
        <div class="v10-card">
          <div class="v10-card-hdr"><span>MotionPRO 사이클 타임 최적화</span><span class="v10-drw-badge">${esc(prog ? prog.name : '프로그램 없음')}</span></div>
          <div class="v10-muted">궤적 허용오차 범위 내에서 중간 경유점의 CNT 블렌딩 및 속도 파라미터를 자동 조정해 작업 주기를 5~20% 단축합니다.</div>
          <div class="v10-field"><label>최적화 강도 (정밀도 vs 속도)</label>
            <select onchange="PathTools.analyzeMotionPro(this.value)">
              <option value="conservative" ${mpProfile === 'conservative' ? 'selected' : ''}>보수적 (고정밀 유지 · ~8% 단축)</option>
              <option value="standard" ${mpProfile === 'standard' ? 'selected' : ''}>표준 권장 (균형 · ~14% 단축)</option>
              <option value="aggressive" ${mpProfile === 'aggressive' ? 'selected' : ''}>공격적 (최대 생산성 · ~20% 단축)</option>
            </select>
          </div>
          ${a ? `
          <div class="v10-kpi-row">
            <div class="v10-kpi"><div class="k">최적화 전</div><div class="v">${a.beforeSec}s</div></div>
            <div class="v10-kpi"><div class="k">최적화 후</div><div class="v ok">${a.afterSec}s</div></div>
            <div class="v10-kpi"><div class="k">단축률</div><div class="v ok">-${a.pct}%</div></div>
          </div>
          <div style="max-height:130px;overflow-y:auto;display:flex;flex-direction:column;gap:4px;">
            ${a.changes.slice(0, 8).map(c => `<div style="font-family:var(--v10-mono);font-size:10.5px;background:var(--v10-bg);padding:4px 6px;border-radius:4px;border:1px solid var(--v10-border);"><b>L${c.lineNo}</b>: <span style="color:var(--v10-text-muted);text-decoration:line-through;">${esc(c.before)}</span> → <span style="color:#4ade80;">${esc(c.after)}</span></div>`).join('') || '<div class="v10-muted">이미 최적화된 상태입니다.</div>'}
          </div>
          <div class="v10-grid2">
            <button class="v10-btn accent" onclick="PathTools.applyMotionPro()">최적화 일괄 적용</button>
            <button class="v10-btn" onclick="PathTools.revertMotionPro()" ${mpBackup ? '' : 'disabled'}>이전 상태 원복</button>
          </div>` : '<div class="v10-muted">먼저 TP 프로그램을 선택하거나 생성해 주세요.</div>'}
        </div>`;
    } else if (tab === 'profiler') {
      const rep = getProfileReport();
      const maxS = Math.max(0.05, ...rep.rows.map(r => r.sec));
      content = `
        <div class="v10-card">
          <div class="v10-card-hdr"><span>Profiler — 라인별 병목 분석</span><span class="v10-drw-badge">${esc(rep.source)}</span></div>
          <div class="v10-kpi-row">
            <div class="v10-kpi"><div class="k">프로그램</div><div class="v" style="font-size:12px;">${esc(rep.progName)}</div></div>
            <div class="v10-kpi"><div class="k">총 사이클</div><div class="v ok">${rep.total}s</div></div>
            <div class="v10-kpi"><div class="k">분석 라인</div><div class="v">${rep.rows.length}줄</div></div>
          </div>
          <div class="v10-muted"><b>주요 병목 Top 3</b> (대기/감속 구간 우선 개선 권장):</div>
          ${rep.top3.map(r => `
            <div style="display:flex;flex-direction:column;gap:3px;">
              <div style="display:flex;justify-content:space-between;font-family:var(--v10-mono);font-size:10.5px;">
                <span><b>L${r.lineNo}</b> [${esc(r.cat)}] ${esc(r.text.slice(0, 26))}</span>
                <span style="color:${r.cat === 'WAIT' ? '#f59e0b' : '#38bdf8'};font-weight:700;">${r.sec}s</span>
              </div>
              <div class="v10-bar-track"><div class="v10-bar-fill ${r.cat === 'WAIT' ? 'warn' : ''}" style="width:${Math.round((r.sec / maxS) * 100)}%"></div></div>
            </div>
          `).join('') || '<div class="v10-muted">분석할 모션/대기 라인이 없습니다.</div>'}
          <button class="v10-btn primary" onclick="V10Shell.runSelectedProgram()">▶ 실행하여 실측 프로파일 갱신</button>
        </div>`;
    } else {
      const okN = reachResults.filter(r => r.status === 'OK').length;
      const warnN = reachResults.filter(r => r.status === 'WARN').length;
      const failN = reachResults.filter(r => r.status === 'FAIL').length;
      content = `
        <div class="v10-card">
          <div class="v10-card-hdr"><span>Reach Check — 3D 도달성 일괄 점검</span></div>
          <div class="v10-muted">현재 프로그램의 모든 교시 포인트에 대해 6축 역기구학(IK) 및 관절 한계 도달 여부를 일괄 검증하고 3D 마커로 표시합니다.</div>
          <button class="v10-btn accent" onclick="PathTools.runReachCheck()">전체 포인트 Reach Check 실행</button>
          <div class="v10-kpi-row">
            <div class="v10-kpi"><div class="k">도달 정상</div><div class="v ok">${okN}</div></div>
            <div class="v10-kpi"><div class="k">한계 근접</div><div class="v warn">${warnN}</div></div>
            <div class="v10-kpi"><div class="k">도달 불가</div><div class="v err">${failN}</div></div>
          </div>
          <div style="max-height:190px;overflow-y:auto;display:flex;flex-direction:column;gap:4px;">
            ${reachResults.map(r => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:5px 7px;background:var(--v10-bg);border:1px solid var(--v10-border);border-radius:5px;font-size:11px;">
                <span><b>P[${r.id}]</b> ${esc(r.cmt)}</span>
                <span style="font-weight:700;color:${r.status === 'OK' ? '#22c55e' : (r.status === 'WARN' ? '#f59e0b' : '#ef4444')};">${esc(r.detail)}</span>
              </div>
            `).join('') || '<div class="v10-muted">[Reach Check 실행]을 눌러 결과를 확인하세요.</div>'}
          </div>
        </div>`;
    }

    body.innerHTML = `
      <div class="v10-subtabs">
        <button class="v10-subtab ${tab === 'cad2path' ? 'active' : ''}" onclick="PathTools.open('cad2path')">CAD-Path</button>
        <button class="v10-subtab ${tab === 'motionpro' ? 'active' : ''}" onclick="PathTools.open('motionpro')">MotionPRO</button>
        <button class="v10-subtab ${tab === 'profiler' ? 'active' : ''}" onclick="PathTools.open('profiler')">Profiler</button>
        <button class="v10-subtab ${tab === 'reach' ? 'active' : ''}" onclick="PathTools.open('reach')">Reach</button>
      </div>
      ${content}
    `;
  }

  function open(t) {
    if (t && ['cad2path', 'motionpro', 'profiler', 'reach'].includes(t)) tab = t;
    if (tab !== 'cad2path') toggleCadPickMode(false);
    if (tab === 'motionpro') analyzeMotionPro();
    if (tab === 'reach') runReachCheck();
    V10Shell.openDrawer('path', '경로 자동화 · 최적화 도구', tab.toUpperCase(), 'route', renderPanel);
    V10Shell.setEduTip('경로 검증 및 최적화', '실행 전 궤적 미리보기·Reach Check로 안전을 검증하고 MotionPRO·Profiler로 사이클 타임을 단축합니다.');
  }

  function init() {
    if (typeof RobotCtrl !== 'undefined' && RobotCtrl.registerHook) {
      RobotCtrl.registerHook('onLineStart', onLineStart);
      RobotCtrl.registerHook('onLineEnd', onLineEnd);
    }
    const btn = document.getElementById('v10-preview-btn');
    if (btn) btn.classList.toggle('active', previewOn);
    setTimeout(refreshMotionPreview, 150);
    window.PathTools = PathTools;
  }

  return {
    init, open, toggleMotionPreview, refreshMotionPreview,
    toggleCadPickMode, clearCadPoints, autoExtractObjectEdges, generateCadPathProg, setCadCfg,
    estimateProgramTime, analyzeMotionPro, applyMotionPro, revertMotionPro,
    getProfileReport, runReachCheck, setTraceMode
  };
})();
