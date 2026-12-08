/* ============================================================================
 * V10 ZDT PREDICTIVE MAINTENANCE (+ LIVE 3D DCS INTERLOCK) &
 *     4-STEP VIRTUAL-TO-REAL DEPLOYMENT WIZARD
 * ============================================================================ */
const ZdtMonitor = (() => {
  let tab = 'overview'; // 'overview' | 'dcs' | 'drives' | 'consumables'
  let dcsGroup = null;

  const state = {
    dcs: {
      active: false, // Default OFF so existing workflows are never interrupted
      showZone: false,
      minX: -1200, maxX: 1600,
      minY: -1200, maxY: 1200,
      minZ: -200,  maxZ: 1400,
      maxSpeed: 1500,
      auditLog: [{ ts: '초기화', msg: 'DCS 기본 안전 파라미터 로드됨 (감시 대기)' }]
    },
    drives: [
      { ax: 'J1', torque: 28, health: 98, temp: 37, travel: 1420 },
      { ax: 'J2', torque: 42, health: 96, temp: 41, travel: 2150 },
      { ax: 'J3', torque: 35, health: 97, temp: 39, travel: 1890 },
      { ax: 'J4', torque: 19, health: 99, temp: 34, travel: 980 },
      { ax: 'J5', torque: 24, health: 98, temp: 36, travel: 1260 },
      { ax: 'J6', torque: 16, health: 99, temp: 33, travel: 1640 }
    ],
    consumables: {
      pulseBatteryV: 5.92, pulseBatteryPct: 92,
      memBatteryV: 2.98,   memBatteryPct: 95,
      greasePct: 78,       greaseRemainHrs: 1420,
      servoCapWearPct: 18
    },
    railTorqueHist: [24, 26, 25, 29, 27, 30, 28, 26, 27, 29, 28, 31, 29, 27, 28, 26, 30, 29, 28, 27]
  };

  function renderDcsZone3D() {
    const intr = Scene3D.getInternals && Scene3D.getInternals();
    if (!intr || !intr.worldGroup) return;
    if (!dcsGroup) { dcsGroup = new THREE.Group(); intr.worldGroup.add(dcsGroup); }
    intr.disposeGroup(dcsGroup);
    if (!state.dcs.showZone) return;
    const d = state.dcs;
    const w = Math.max(0.1, (d.maxX - d.minX) / 1000);
    const dep = Math.max(0.1, (d.maxY - d.minY) / 1000);
    const h = Math.max(0.1, (d.maxZ - d.minZ) / 1000);
    const cx = (d.minX + d.maxX) / 2000, cy = (d.minY + d.maxY) / 2000, cz = (d.minZ + d.maxZ) / 2000;
    const boxGeo = new THREE.BoxGeometry(w, dep, h);
    const col = d.active ? 0xef4444 : 0xf59e0b;
    const wire = new THREE.LineSegments(new THREE.EdgesGeometry(boxGeo), new THREE.LineBasicMaterial({ color: col }));
    wire.position.set(cx, cy, cz);
    const shell = new THREE.Mesh(boxGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.06, side: THREE.DoubleSide }));
    shell.position.set(cx, cy, cz);
    dcsGroup.add(wire);
    dcsGroup.add(shell);
  }

  function checkDcsInterlock(payload) {
    const d = state.dcs;
    if (!d.active || !payload || !payload.tcp) return null;
    const { x, y, z } = payload.tcp;
    if (x < d.minX || x > d.maxX || y < d.minY || y > d.maxY || z < d.minZ || z > d.maxZ) {
      return `SRVO-402 DCS Cart. pos. limit (X:${x.toFixed(0)}, Y:${y.toFixed(0)}, Z:${z.toFixed(0)})`;
    }
    if (payload.speed != null && payload.speed > d.maxSpeed) {
      return `SRVO-405 DCS Speed limit (${payload.speed.toFixed(0)} > ${d.maxSpeed} mm/s)`;
    }
    return null;
  }

  function onMotionTick(ev) {
    if (!ev || !ev.joints || !ev.prevJoints) return;
    let totalDelta = 0;
    for (let i = 0; i < 6; i++) {
      const dj = Math.abs(ev.joints[i] - ev.prevJoints[i]);
      totalDelta += dj;
      const dr = state.drives[i];
      dr.travel += dj;
      const load = Math.min(98, 16 + (dj / Math.max(0.005, ev.dt)) * 0.42 + (i === 1 ? 18 : 6));
      dr.torque = +(dr.torque * 0.85 + load * 0.15).toFixed(1);
    }
    if (totalDelta > 0.05) {
      state.consumables.servoCapWearPct = Math.min(100, +(state.consumables.servoCapWearPct + totalDelta * 0.0002).toFixed(2));
      state.consumables.greasePct = Math.max(0, +(state.consumables.greasePct - totalDelta * 0.0001).toFixed(2));
      const railT = Math.min(95, Math.round(22 + (ev.speed || 0) * 0.03 + Math.random() * 6));
      state.railTorqueHist.push(railT);
      if (state.railTorqueHist.length > 24) state.railTorqueHist.shift();
    }
  }

  function setDcsConfig(field, val) {
    const d = state.dcs;
    const prev = d[field];
    if (field === 'active' || field === 'showZone') d[field] = !!val;
    else { const n = parseFloat(val); if (!isNaN(n)) d[field] = n; }
    if (prev !== d[field]) {
      d.auditLog.unshift({ ts: RobotCtrl.stamp().slice(11), msg: `DCS ${field}: ${prev} → ${d[field]}` });
      if (d.auditLog.length > 15) d.auditLog.pop();
    }
    renderDcsZone3D();
    if (V10Shell.getActiveDrawer() === 'zdt') V10Shell.renderDrawer();
  }

  function simulateFault(kind) {
    if (kind === 'torque') {
      state.drives[1].torque = 94; state.drives[1].health = 61; state.drives[1].temp = 68;
      state.railTorqueHist.push(86, 91);
      App.logEvent('ZDT 경보: J2 감속기 이상 토크 감지 (94%) — 예지보전 점검 필요');
    } else if (kind === 'battery') {
      state.consumables.pulseBatteryV = 5.15; state.consumables.pulseBatteryPct = 14;
      App.logEvent('ZDT 경보: 펄스코더 배터리 잔량 부족 (14%) — 전원 ON 상태에서 즉시 교체 요망');
    } else if (kind === 'grease') {
      state.consumables.greasePct = 9; state.consumables.greaseRemainHrs = 42;
      App.logEvent('ZDT 경보: 지능형 그리스 교체 주기 도래 (잔여 42시간)');
    } else if (kind === 'cap') {
      state.consumables.servoCapWearPct = 92;
      App.logEvent('ZDT 경보: 서보 캡 / 용접 팁 마모 한계 근접 (92%)');
    } else {
      state.drives.forEach((d, i) => { d.torque = 20 + i * 3; d.health = 98; d.temp = 36 + i; });
      state.consumables = { pulseBatteryV: 5.92, pulseBatteryPct: 92, memBatteryV: 2.98, memBatteryPct: 95, greasePct: 78, greaseRemainHrs: 1420, servoCapWearPct: 18 };
      state.railTorqueHist = [24, 26, 25, 29, 27, 30, 28, 26, 27, 29, 28, 31, 29, 27, 28, 26, 30, 29, 28, 27];
      App.logEvent('ZDT 진단 상태 정상으로 복원');
    }
    if (V10Shell.getActiveDrawer() === 'zdt') V10Shell.renderDrawer();
  }

  function drawSparkline(cv) {
    if (!cv) return;
    const ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    ctx.fillStyle = '#0b111b'; ctx.fillRect(0, 0, W, H);
    const arr = state.railTorqueHist;
    // Warning line at 75%
    const wy = H - (75 / 100) * H;
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.45)'; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(0, wy); ctx.lineTo(W, wy); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2;
    ctx.beginPath();
    arr.forEach((v, i) => {
      const x = (i / Math.max(1, arr.length - 1)) * (W - 8) + 4;
      const y = H - (Math.min(100, v) / 100) * (H - 8) - 4;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.fillStyle = '#94a3b8'; ctx.font = '10px Consolas, monospace';
    ctx.fillText(`Peak ${Math.max(...arr)}%  Limit 75%`, 6, 12);
  }

  function renderPanel(body) {
    const c = state.consumables;
    const d = state.dcs;
    const minHealth = Math.min(...state.drives.map(x => x.health));
    const overallStatus = (minHealth < 70 || c.pulseBatteryPct < 20 || c.greasePct < 15 || c.servoCapWearPct > 85) ? 'WARN' : 'OK';

    let content = '';
    if (tab === 'overview') {
      content = `
        <div class="v10-card">
          <div class="v10-card-hdr"><span>ZDT (Zero Downtime) 예지보전 종합</span><span class="v10-drw-badge" style="color:${overallStatus === 'OK' ? '#22c55e' : '#f59e0b'};">${overallStatus === 'OK' ? '정상 가동' : '점검 권고'}</span></div>
          <div class="v10-kpi-row">
            <div class="v10-kpi"><div class="k">구동부 건전성</div><div class="v ${minHealth < 75 ? 'err' : 'ok'}">${minHealth}%</div></div>
            <div class="v10-kpi"><div class="k">배터리 잔량</div><div class="v ${c.pulseBatteryPct < 25 ? 'err' : 'ok'}">${c.pulseBatteryPct}%</div></div>
            <div class="v10-kpi"><div class="k">그리스 수명</div><div class="v ${c.greasePct < 20 ? 'warn' : 'ok'}">${c.greasePct}%</div></div>
          </div>
          <div class="v10-kpi-row">
            <div class="v10-kpi"><div class="k">서보 캡 마모</div><div class="v ${c.servoCapWearPct > 80 ? 'err' : 'ok'}">${c.servoCapWearPct}%</div></div>
            <div class="v10-kpi"><div class="k">DCS 인터록</div><div class="v ${d.active ? 'ok' : ''}">${d.active ? 'ON' : 'OFF'}</div></div>
            <div class="v10-kpi"><div class="k">레일 토크</div><div class="v">${state.railTorqueHist[state.railTorqueHist.length - 1]}%</div></div>
          </div>
        </div>
        <div class="v10-card">
          <div class="v10-card-hdr"><span>교육용 이상 징후 시뮬레이션 테스트</span></div>
          <div class="v10-grid2">
            <button class="v10-btn" onclick="ZdtMonitor.simulateFault('torque')">J2 과토크 발생</button>
            <button class="v10-btn" onclick="ZdtMonitor.simulateFault('battery')">배터리 저전압</button>
            <button class="v10-btn" onclick="ZdtMonitor.simulateFault('grease')">그리스 교체 알람</button>
            <button class="v10-btn" onclick="ZdtMonitor.simulateFault('cap')">서보캡 마모 한계</button>
          </div>
          <button class="v10-btn success" onclick="ZdtMonitor.simulateFault('reset')">전체 정상 상태로 복원</button>
        </div>`;
    } else if (tab === 'dcs') {
      content = `
        <div class="v10-card">
          <div class="v10-card-hdr"><span>DCS 안전 구역 & 속도 인터록</span><span class="v10-drw-badge">${d.active ? 'ACTIVE' : 'STANDBY'}</span></div>
          <div class="v10-muted">DCS 감시를 켜면 TCP가 안전 구역을 벗어나거나 제한 속도를 초과할 때 즉시 <b>SRVO-402 / SRVO-405</b> 알람으로 로봇을 정지합니다.</div>
          <div class="v10-grid2">
            <label class="wc-chk"><input type="checkbox" ${d.active ? 'checked' : ''} onchange="ZdtMonitor.setDcsConfig('active',this.checked)"> 실시간 DCS 인터록 활성</label>
            <label class="wc-chk"><input type="checkbox" ${d.showZone ? 'checked' : ''} onchange="ZdtMonitor.setDcsConfig('showZone',this.checked)"> 3D 안전 구역 표시</label>
          </div>
          <div class="v10-grid2">
            <div class="v10-field"><label>X Min (mm)</label><input type="number" step="50" value="${d.minX}" onchange="ZdtMonitor.setDcsConfig('minX',this.value)"></div>
            <div class="v10-field"><label>X Max (mm)</label><input type="number" step="50" value="${d.maxX}" onchange="ZdtMonitor.setDcsConfig('maxX',this.value)"></div>
            <div class="v10-field"><label>Y Min (mm)</label><input type="number" step="50" value="${d.minY}" onchange="ZdtMonitor.setDcsConfig('minY',this.value)"></div>
            <div class="v10-field"><label>Y Max (mm)</label><input type="number" step="50" value="${d.maxY}" onchange="ZdtMonitor.setDcsConfig('maxY',this.value)"></div>
            <div class="v10-field"><label>Z Min (mm)</label><input type="number" step="50" value="${d.minZ}" onchange="ZdtMonitor.setDcsConfig('minZ',this.value)"></div>
            <div class="v10-field"><label>Z Max (mm)</label><input type="number" step="50" value="${d.maxZ}" onchange="ZdtMonitor.setDcsConfig('maxZ',this.value)"></div>
            <div class="v10-field" style="grid-column:1 / -1;"><label>최대 허용속도(mm/s)</label><input type="number" step="100" value="${d.maxSpeed}" onchange="ZdtMonitor.setDcsConfig('maxSpeed',this.value)"></div>
          </div>
          <div class="v10-card-hdr"><span>DCS 파라미터 변경 이력 (Change Check)</span></div>
          <div style="max-height:110px;overflow-y:auto;font-family:var(--v10-mono);font-size:10.5px;display:flex;flex-direction:column;gap:3px;">
            ${d.auditLog.map(l => `<div style="background:var(--v10-bg);padding:3px 6px;border-radius:4px;border:1px solid var(--v10-border);">[${V10Shell.escHtml(l.ts)}] ${V10Shell.escHtml(l.msg)}</div>`).join('')}
          </div>
        </div>`;
    } else if (tab === 'drives') {
      content = `
        <div class="v10-card">
          <div class="v10-card-hdr"><span>J1~J6 구동부 · 감속기 토크 진단</span></div>
          ${state.drives.map(dr => `
            <div style="display:flex;flex-direction:column;gap:3px;">
              <div style="display:flex;justify-content:space-between;font-family:var(--v10-mono);font-size:11px;">
                <span><b>${dr.ax}</b> 토크 ${dr.torque}% · ${dr.temp}°C</span>
                <span style="color:${dr.health < 75 ? '#ef4444' : '#22c55e'};font-weight:700;">건전성 ${dr.health}%</span>
              </div>
              <div class="v10-bar-track"><div class="v10-bar-fill ${dr.torque > 80 ? 'err' : (dr.torque > 60 ? 'warn' : 'ok')}" style="width:${Math.min(100, dr.torque)}%"></div></div>
            </div>
          `).join('')}
        </div>
        <div class="v10-card">
          <div class="v10-card-hdr"><span>주행 레일 / 구동 캔 유입 토크 추이</span></div>
          <canvas id="v10-zdt-spark" class="v10-canvas-box" width="336" height="72"></canvas>
        </div>`;
    } else {
      content = `
        <div class="v10-card">
          <div class="v10-card-hdr"><span>배터리 · 지능형 그리스 · 서보 캡 마모</span></div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            <div>
              <div style="display:flex;justify-content:space-between;font-size:11px;"><span>펄스코더 배터리 (BZAL 예방)</span><b>${c.pulseBatteryV}V (${c.pulseBatteryPct}%)</b></div>
              <div class="v10-bar-track"><div class="v10-bar-fill ${c.pulseBatteryPct < 25 ? 'err' : 'ok'}" style="width:${c.pulseBatteryPct}%"></div></div>
            </div>
            <div>
              <div style="display:flex;justify-content:space-between;font-size:11px;"><span>메모리 백업 배터리 (CPU)</span><b>${c.memBatteryV}V (${c.memBatteryPct}%)</b></div>
              <div class="v10-bar-track"><div class="v10-bar-fill ok" style="width:${c.memBatteryPct}%"></div></div>
            </div>
            <div>
              <div style="display:flex;justify-content:space-between;font-size:11px;"><span>지능형 그리스 잔여 수명</span><b>${c.greasePct}% (약 ${c.greaseRemainHrs}h)</b></div>
              <div class="v10-bar-track"><div class="v10-bar-fill ${c.greasePct < 20 ? 'warn' : 'ok'}" style="width:${c.greasePct}%"></div></div>
            </div>
            <div>
              <div style="display:flex;justify-content:space-between;font-size:11px;"><span>서보 캡 / 용접 팁 마모도</span><b>${c.servoCapWearPct}%</b></div>
              <div class="v10-bar-track"><div class="v10-bar-fill ${c.servoCapWearPct > 80 ? 'err' : ''}" style="width:${c.servoCapWearPct}%"></div></div>
            </div>
          </div>
        </div>`;
    }

    body.innerHTML = `
      <div class="v10-subtabs">
        <button class="v10-subtab ${tab === 'overview' ? 'active' : ''}" onclick="ZdtMonitor.open('overview')">종합</button>
        <button class="v10-subtab ${tab === 'dcs' ? 'active' : ''}" onclick="ZdtMonitor.open('dcs')">DCS 안전</button>
        <button class="v10-subtab ${tab === 'drives' ? 'active' : ''}" onclick="ZdtMonitor.open('drives')">구동·토크</button>
        <button class="v10-subtab ${tab === 'consumables' ? 'active' : ''}" onclick="ZdtMonitor.open('consumables')">배터리·소모품</button>
      </div>
      ${content}
    `;
    if (tab === 'drives') drawSparkline(document.getElementById('v10-zdt-spark'));
  }

  function open(t) {
    if (t && ['overview', 'dcs', 'drives', 'consumables'].includes(t)) tab = t;
    V10Shell.openDrawer('zdt', 'ZDT 스마트 예지보전', 'AI MONITOR', 'shield', renderPanel);
    V10Shell.setEduTip('ZDT (Zero Downtime)', 'DCS 안전 구역, 감속기 토크, 배터리·그리스·서보캡 마모를 사전 모니터링하여 예기치 않은 라인 정지를 방지합니다.');
  }

  function init() {
    if (typeof RobotCtrl !== 'undefined' && RobotCtrl.registerHook) {
      RobotCtrl.registerHook('onMotionTick', onMotionTick);
      RobotCtrl.registerHook('checkDcs', checkDcsInterlock);
    }
    window.ZdtMonitor = ZdtMonitor;
  }

  return { init, open, setDcsConfig, checkDcsInterlock, simulateFault, getState: () => state };
})();

/* ============================================================================
 * 4-STEP VIRTUAL-TO-REAL DEPLOYMENT WIZARD (Calibration -> .TP -> USB -> T1)
 * ============================================================================ */
const DeployWizard = (() => {
  let step = 1;
  let compileReport = [];
  const CHECK_KEY = 'fanuc_rg_deploy_checks';
  let checks = { backup: false, usbCopy: false, t1Verify: false, touchup: false };

  function loadChecks() {
    try {
      const s = localStorage.getItem(CHECK_KEY);
      if (s) Object.assign(checks, JSON.parse(s));
    } catch (_) {}
  }
  function saveChecks() {
    try { localStorage.setItem(CHECK_KEY, JSON.stringify(checks)); } catch (_) {}
  }

  function runBatchCompile() {
    const names = Object.keys(RobotCtrl.programs || {}).sort();
    compileReport = names.map(nm => {
      const prog = RobotCtrl.programs[nm];
      const vErr = RobotCtrl.validateProgram(prog);
      if (vErr) return { name: nm, ok: false, error: vErr.msg, bytes: 0, warnings: [] };
      try {
        const ls = App.exportLS(nm);
        const { bytes, warnings } = FanucTpCodec.lsToTp(ls);
        return { name: nm, ok: true, bytes: bytes.length, u8: bytes, warnings: warnings || [] };
      } catch (e) {
        return { name: nm, ok: false, error: e && e.message || String(e), bytes: 0, warnings: [] };
      }
    });
    if (V10Shell.getActiveDrawer() === 'deploy') V10Shell.renderDrawer();
    return compileReport;
  }

  async function exportUsbUd1() {
    runBatchCompile();
    const okItems = compileReport.filter(x => x.ok && x.u8);
    if (!okItems.length) { App.hint('내보낼 유효한 .TP 프로그램이 없습니다.'); return; }
    // If running inside Electron desktop app, use native USB folder picker
    if (window.ElectronBridge && typeof window.ElectronBridge.exportTpFolder === 'function') {
      try {
        const files = okItems.map(x => ({ name: `${x.name}.TP`, data: Array.from(x.u8) }));
        const res = await window.ElectronBridge.exportTpFolder(files);
        if (res && res.ok) {
          App.logEvent(`USB UD1/ 내보내기 완료 (${res.count}개) → ${res.dir}`);
          App.hint(`USB 내보내기 완료: ${res.count}개 .TP 파일 → ${res.dir}`);
        } else if (res && res.error) {
          App.hint(`USB 내보내기 오류: ${res.error}`);
        }
      } catch (err) {
        App.hint(`USB 내보내기 실패: ${err && err.message || err}`);
      }
      return;
    }
    await App.exportAllTP();
  }

  function toggleCheck(key, val) {
    checks[key] = !!val;
    saveChecks();
    if (V10Shell.getActiveDrawer() === 'deploy') V10Shell.renderDrawer();
  }

  function renderPanel(body) {
    const mdl = Kinematics.getModel();
    const ut = RobotCtrl.toolFrames[RobotCtrl.state.utool] || { x: 0, y: 0, z: 0 };
    const uf = RobotCtrl.userFrames[RobotCtrl.state.uframe] || { x: 0, y: 0, z: 0 };
    const progCount = Object.keys(RobotCtrl.programs || {}).length;
    const doneCnt = Object.values(checks).filter(Boolean).length;

    let stepHtml = '';
    if (step === 1) {
      const reach = (typeof PathTools !== 'undefined' && PathTools.runReachCheck) ? PathTools.runReachCheck() : [];
      const failN = reach.filter(r => r.status === 'FAIL').length;
      stepHtml = `
        <div class="v10-card">
          <div class="v10-card-hdr"><span>1단계: 가상 셀 캘리브레이션 사전 점검</span></div>
          <div class="v10-muted">실제 현장 로봇과 3D 가상 셀의 모델·UT·UF 기준 좌표를 대조하여 배포 후 위치 오차를 차단합니다.</div>
          <div style="font-family:var(--v10-mono);font-size:11px;display:flex;flex-direction:column;gap:4px;">
            <div class="v10-check-item"><span>로봇 기종</span><b style="margin-left:auto;">${mdl.name} (${mdl.payload}kg / ${mdl.reach}mm)</b></div>
            <div class="v10-check-item"><span>활성 UT[${RobotCtrl.state.utool}]</span><b style="margin-left:auto;">X:${ut.x} Y:${ut.y} Z:${ut.z} mm</b></div>
            <div class="v10-check-item"><span>활성 UF[${RobotCtrl.state.uframe}]</span><b style="margin-left:auto;">X:${uf.x} Y:${uf.y} Z:${uf.z} mm</b></div>
            <div class="v10-check-item"><span>선택 프로그램 도달성</span><b style="margin-left:auto;color:${failN ? '#ef4444' : '#22c55e'};">${reach.length ? (failN ? `도달불가 ${failN}건` : `전원 정상 (${reach.length}점)`) : '포인트 없음'}</b></div>
          </div>
          <button class="v10-btn primary" onclick="DeployWizard.open(2)">다음: 2단계 .LS → .TP 컴파일 검증 →</button>
        </div>`;
    } else if (step === 2) {
      const okN = compileReport.filter(r => r.ok).length;
      const errN = compileReport.length - okN;
      stepHtml = `
        <div class="v10-card">
          <div class="v10-card-hdr"><span>2단계: .LS → .TP 바이너리 컴파일 & 문법 검사</span><span class="v10-drw-badge">${progCount}개</span></div>
          <div class="v10-muted">사람이 읽는 .LS ASCII를 실기 R-30iB/R-50iA 컨트롤러 실행용 .TP 바이너리(LZSS 압축)로 컴파일합니다.</div>
          <button class="v10-btn accent" onclick="DeployWizard.runBatchCompile()">전체 프로그램 .TP 컴파일 검증 실행</button>
          <div class="v10-kpi-row">
            <div class="v10-kpi"><div class="k">검사 대상</div><div class="v">${compileReport.length}</div></div>
            <div class="v10-kpi"><div class="k">컴파일 성공</div><div class="v ok">${okN}</div></div>
            <div class="v10-kpi"><div class="k">오류</div><div class="v ${errN ? 'err' : 'ok'}">${errN}</div></div>
          </div>
          <div style="max-height:150px;overflow-y:auto;display:flex;flex-direction:column;gap:4px;">
            ${compileReport.map(r => `
              <div style="padding:5px 7px;background:var(--v10-bg);border:1px solid var(--v10-border);border-radius:5px;font-size:11px;display:flex;justify-content:space-between;gap:6px;">
                <span><b>${V10Shell.escHtml(r.name)}.TP</b></span>
                <span style="color:${r.ok ? '#22c55e' : '#ef4444'};font-family:var(--v10-mono);">${r.ok ? `${r.bytes} B OK` : V10Shell.escHtml(r.error)}</span>
              </div>
            `).join('') || '<div class="v10-muted">검증 버튼을 눌러 .TP 호환성을 확인하세요.</div>'}
          </div>
          <button class="v10-btn primary" onclick="DeployWizard.open(3)">다음: 3단계 USB(UD1/) 패키지 내보내기 →</button>
        </div>`;
    } else if (step === 3) {
      stepHtml = `
        <div class="v10-card">
          <div class="v10-card-hdr"><span>3단계: USB 매체 (UD1/) 내보내기</span></div>
          <div class="v10-muted">
            <b>실기 USB 권장 규격</b>: FAT32 포맷, 32GB 이하 USB 드라이브.<br>
            표준 저장 경로: <code>[Workcell_Path]/Robot_1/UD1/*.TP</code>
          </div>
          <button class="v10-btn accent" onclick="DeployWizard.exportUsbUd1()">전체 .TP 파일 USB 폴더로 일괄 내보내기</button>
          <div class="v10-grid2">
            <button class="v10-btn" onclick="App.exportTP()">선택 프로그램만 .TP 저장</button>
            <button class="v10-btn" onclick="App.backupAll()">워크셀 전체 .json 백업</button>
          </div>
          <button class="v10-btn primary" onclick="DeployWizard.open(4)">다음: 4단계 현장 안전 시운전 체크리스트 →</button>
        </div>`;
    } else {
      stepHtml = `
        <div class="v10-card">
          <div class="v10-card-hdr"><span>4단계: 실제 로봇 안전 시운전 체크리스트</span><span class="v10-drw-badge">${doneCnt}/4 완료</span></div>
          <label class="v10-check-item"><input type="checkbox" ${checks.backup ? 'checked' : ''} onchange="DeployWizard.toggleCheck('backup',this.checked)"><span><b>1. 실기 컨트롤러 사전 전체 백업</b><br>기존 환경 손상 방지를 위해 현장 컨트롤러 ALL BACKUP 수행 완료</span></label>
          <label class="v10-check-item"><input type="checkbox" ${checks.usbCopy ? 'checked' : ''} onchange="DeployWizard.toggleCheck('usbCopy',this.checked)"><span><b>2. USB 매체 연결 및 복사 (UD1:/MC:)</b><br>티치 펜던트 FILE 메뉴에서 내보낸 .TP 파일을 내부 메모리로 로드</span></label>
          <label class="v10-check-item"><input type="checkbox" ${checks.t1Verify ? 'checked' : ''} onchange="DeployWizard.toggleCheck('t1Verify',this.checked)"><span><b>3. T1 감속 모드 + 데드맨 단계별 동작 검증</b><br>100% AUTO 투입 금지! STEP/T1 모드에서 궤적·간섭 여유 공간 확인</span></label>
          <label class="v10-check-item"><input type="checkbox" ${checks.touchup ? 'checked' : ''} onchange="DeployWizard.toggleCheck('touchup',this.checked)"><span><b>4. 터치업(SHIFT+F5) 미세 교정 및 최종 승인</b><br>잔여 캘리브레이션 오차 교정 후 AUTO 본 생산 모드 전환 완료</span></label>
          ${doneCnt === 4 ? '<div class="v10-btn success" style="cursor:default;">현장 실기 배포 및 안전 시운전 절차 완료</div>' : ''}
        </div>`;
    }

    body.innerHTML = `
      <div class="v10-stepper">
        <button class="v10-step-pill ${step === 1 ? 'active' : (step > 1 ? 'done' : '')}" onclick="DeployWizard.open(1)">1. 캘리브</button>
        <button class="v10-step-pill ${step === 2 ? 'active' : (step > 2 ? 'done' : '')}" onclick="DeployWizard.open(2)">2. .TP컴파일</button>
        <button class="v10-step-pill ${step === 3 ? 'active' : (step > 3 ? 'done' : '')}" onclick="DeployWizard.open(3)">3. USB저장</button>
        <button class="v10-step-pill ${step === 4 ? 'active' : ''}" onclick="DeployWizard.open(4)">4. 시운전</button>
      </div>
      ${stepHtml}
    `;
  }

  function open(s) {
    if (s >= 1 && s <= 4) step = s;
    if (step === 2) runBatchCompile();
    V10Shell.openDrawer('deploy', '실기 로봇 배포 마법사', `STEP ${step}/4`, 'rocket', renderPanel);
    V10Shell.setEduTip('가상 → 실기 배포 워크플로우', '1) 캘리브레이션 확인 → 2) .LS→.TP 컴파일 → 3) USB(UD1/) 이송 → 4) T1 감속 시운전 순서로 안전하게 현장에 투입합니다.');
  }

  function init() {
    loadChecks();
    window.DeployWizard = DeployWizard;
  }

  return { init, open, runBatchCompile, exportUsbUd1, toggleCheck };
})();
