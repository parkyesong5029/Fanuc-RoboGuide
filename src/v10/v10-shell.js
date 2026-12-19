/* ============================================================================
 * V10 SHELL: SVG ICONS, WORKFLOW RIBBON, DARK/LIGHT THEME, EDUCATION MODE,
 *            QUICK-DROP ASSETS, 1-CLICK SIM RUNNER, 1ST-PERSON WALKTHROUGH
 * ============================================================================ */
const V10Icons = (() => {
  const PATHS = {
    factory: '<path d="M3 21V9l6 4V9l6 4V4h5l1 17H3zm4-4h1m3 0h1m3 0h1"/>',
    arm: '<path d="M3 21h14M6 21l1-4h6l1 4M8 13L4 7m8 7L9 7m0-3 8 2M9 7l7 2m4 0v3m-2 0h4v3"/><circle cx="6" cy="5" r="2.5"/><circle cx="10" cy="15" r="2.5"/><circle cx="19" cy="8" r="2.5"/>',
    claw: '<path d="M10 3h4v4h-4zM5 7h14v5H5zm1 5v6l3 3m9-9v6l-3 3"/>',
    tool: '<path d="m14 6-9 9a3 3 0 0 0 4 4l9-9m-5-7 8 8m-5-9 6 6M3 21l2-2"/>',
    axes: '<path d="M5 4v15h15M2 7l3-3 3 3m9 9 3 3-3 3M5 19 19 5h-5m5 0v5"/>',
    cylinder: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12a8 3 0 0 0 16 0V6"/>',
    sphere: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="9" ry="3.5"/><path d="M12 3c-5 4-5 14 0 18"/>',
    table: '<path d="M3 6h18v4H3zM5 10v10m14-10v10M5 15h14"/>',
    fence: '<path d="M3 4v16m18 0V4M3 6h18M3 18h18M8 6v12m4-12v12m4-12v12"/>',
    conveyor: '<rect x="2" y="10" width="20" height="7" rx="3"/><path d="M5 17v4m14-4v4M8 5h8v5H8zM6 13.5h.1m5.9 0h.1m5.9 0h.1"/>',
    cad: '<path d="M3 21V3l18 18H3zm5-5h3l-3-3zm7-8 4-4 2 2-4 4"/>',
    run: '<path d="M3 5h8M3 10h6M3 15h4M13 10l8 5-8 5z"/>',
    clock: '<circle cx="12" cy="14" r="8"/><path d="M10 2h4m-2 0v4m0 4v4l3 2m3-8 2-2"/>',
    popout: '<path d="M9 5H4v15h15v-5M12 3h9v9h-9z"/>',
    panel: '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M3 14h18m-14 3h1m3 0h1m3 0h1"/>',
    keyboard: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1m4 0h.1m4 0h.1m4 0h.1M9 15h6"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    estop: '<path d="m8 3-5 5v8l5 5h8l5-5V8l-5-5zM8 12h8"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
    grad: '<path d="M22 10L12 5 2 10l10 5 10-5z"/><path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z"/>',
    play: '<polygon points="6 4 20 12 6 20 6 4"/>',
    zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
    home: '<path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/>',
    pause: '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>',
    square: '<rect x="5" y="5" width="14" height="14" rx="1"/>',
    rotate: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    box: '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    cpu: '<rect x="5" y="5" width="14" height="14" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 1v4M15 1v4M9 19v4M15 19v4M1 9h4M1 15h4M19 9h4M19 15h4"/>',
    sidebar: '<rect x="3" y="4" width="18" height="16" rx="2"/><line x1="9" y1="4" x2="9" y2="20"/>',
    tablet: '<rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/>',
    maximize: '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>',
    move: '<polyline points="5 9 2 12 5 15"/><polyline points="9 5 12 2 15 5"/><polyline points="15 19 12 22 9 19"/><polyline points="19 9 22 12 19 15"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="12" y1="2" x2="12" y2="22"/>',
    refresh: '<polyline points="23 4 23 10 17 10"/><path d="M20.5 15a9 9 0 1 1-2.1-9.36L23 10"/>',
    flame: '<path d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2.5 1.5-4.5 2.5-6 0 2 1.5 3 2.5 3 0-3 0-5 0-8z"/>',
    crosshair: '<circle cx="12" cy="12" r="8"/><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/>',
    layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 12 12 17 22 12"/><polyline points="2 17 12 22 22 17"/>',
    droplet: '<path d="M12 2.7l5.6 5.7a8 8 0 1 1-11.2 0L12 2.7z"/>',
    activity: '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
    scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.1" y2="15.9"/><line x1="14.5" y1="14.5" x2="20" y2="20"/><line x1="8.1" y1="8.1" x2="12" y2="12"/>',
    camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
    scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><line x1="4" y1="12" x2="20" y2="12"/>',
    repeat: '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
    shuffle: '<polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/>',
    route: '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
    pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    gauge: '<path d="M12 14l4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
    bar: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
    trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    battery: '<rect x="2" y="7" width="18" height="10" rx="2"/><line x1="22" y1="11" x2="22" y2="13"/>',
    rocket: '<path d="M4.5 16.5c-1.5 1.3-2 5-2 5s3.7-.5 5-2c.7-.8.7-2 0-2.8-.8-.7-2-.7-3-.2z"/><path d="M12 15l-3-3a22 22 0 0 1 2-3.9A12.8 12.8 0 0 1 22 2c0 2.7-.8 7.5-6 11a22 22 0 0 1-4 2z"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
    usb: '<circle cx="10" cy="7" r="1.5"/><circle cx="14" cy="10" r="1.5"/><path d="M12 2v14M12 2l-2 3h4l-2-3zM10 8.5v2.5l2 2M14 11.5v2l-2 2"/><circle cx="12" cy="19" r="2.5"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>',
    help: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>'
  };

  function svg(name, size = 15) {
    const p = Object.prototype.hasOwnProperty.call(PATHS, name) ? PATHS[name] : PATHS.box;
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${p}</svg>`;
  }

  function hydrate(root = document) {
    root.querySelectorAll('[data-ico]').forEach(el => {
      el.innerHTML = svg(el.dataset.ico, 15);
    });
  }

  return { svg, hydrate };
})();

const V10Shell = (() => {
  const TAB_TIPS = {
    home: '로봇 기종을 선택하고 설비, 그리퍼, CAD를 배치합니다.',
    path: '표면을 선택해 경로를 만들고 로봇 궤적과 작업영역을 확인합니다.'
  };

  let activeTab = 'home';
  let activeDrawer = null;
  let drawerRenderer = null;
  let eduMode = false;
  let theme = 'dark';
  let walkActive = false;
  const walkKeys = new Set();
  const walkState = { pos: null, yaw: -2.4, pitch: -0.15, dragging: false, lastX: 0, lastY: 0, savedCam: null };

  function switchTab(tabId) {
    if (!TAB_TIPS[tabId]) return;
    activeTab = tabId;
    document.querySelectorAll('.v10-rtab').forEach(b => {
      const selected = b.dataset.rtab === tabId;
      b.classList.toggle('active', selected);
      b.setAttribute('aria-pressed', String(selected));
      b.title = TAB_TIPS[b.dataset.rtab];
    });
    document.querySelectorAll('.v10-pane').forEach(p => p.classList.toggle('active', p.dataset.rpane === tabId));
    if (eduMode) setEduTip(`리본 ${tabId.toUpperCase()} 안내`, TAB_TIPS[tabId]);
  }

  function applyTheme(next) {
    theme = next === 'light' ? 'light' : 'dark';
    document.body.classList.toggle('theme-light', theme === 'light');
    try { localStorage.setItem('fanuc_rg_theme', theme); } catch (_) {}
    const lbl = document.getElementById('v10-theme-lbl');
    const btn = document.getElementById('v10-theme-btn');
    if (lbl) lbl.textContent = theme === 'light' ? '다크' : '라이트';
    if (btn) {
      const ico = btn.querySelector('.v10-ico');
      if (ico) ico.innerHTML = V10Icons.svg(theme === 'light' ? 'moon' : 'sun', 15);
    }
    if (typeof Scene3D !== 'undefined' && Scene3D.setThemeColors) Scene3D.setThemeColors(theme === 'light');
  }

  function toggleTheme() {
    applyTheme(theme === 'dark' ? 'light' : 'dark');
    App.logEvent(`테마 전환: ${theme === 'light' ? '라이트(공장/강의실 모드)' : '다크 스튜디오 모드'}`);
  }

  function setEduTip(title, text) {
    const t = document.getElementById('v10-edu-title');
    const b = document.getElementById('v10-edu-text');
    if (t && title) t.textContent = title;
    if (b && text) b.textContent = text;
  }

  function toggleEduMode(force) {
    eduMode = typeof force === 'boolean' ? force : !eduMode;
    document.body.classList.toggle('edu-mode', eduMode);
    const btn = document.getElementById('v10-edu-btn');
    if (btn) btn.classList.toggle('active', eduMode);
    if (eduMode) {
      setEduTip('신입사원 교육 가이드 활성', TAB_TIPS[activeTab] + ' (버튼에 마우스를 올리면 실기 설명이 여기에 표시됩니다.)');
      App.hint('교육모드 ON — 리본 버튼에 마우스를 올리면 실기 활용 팁이 표시됩니다.');
    }
  }

  function setActiveProcessBadge(name) {
    const el = document.getElementById('v10-proc-name');
    if (el && name) el.textContent = name;
  }

  function closeAllDrawers() {
    activeDrawer = null;
    drawerRenderer = null;
    const drw = document.getElementById('v10-drawer');
    if (drw) drw.classList.remove('open');
    document.getElementById('tb-quickdrop')?.classList.remove('active');
    if (typeof App !== 'undefined' && App.isWorkcellEditorOpen && App.isWorkcellEditorOpen()) App.toggleWorkcellEditor(false);
    if (typeof PlcSim !== 'undefined' && PlcSim.isOpen && PlcSim.isOpen()) PlcSim.toggle(false);
    if (typeof Scene3D !== 'undefined' && Scene3D.setSurfacePickCallback) Scene3D.setSurfacePickCallback(null);
  }

  function openWorkcellEditor() {
    const wasOpen = App.isWorkcellEditorOpen && App.isWorkcellEditorOpen();
    closeAllDrawers();
    if (!wasOpen) App.toggleWorkcellEditor(true);
  }

  function openPlc() {
    const wasOpen = PlcSim.isOpen && PlcSim.isOpen();
    closeAllDrawers();
    if (!wasOpen) PlcSim.toggle(true);
  }

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function openDrawer(id, title, badge, icoName, renderFn) {
    const drw = document.getElementById('v10-drawer');
    if (!drw) return;
    const tEl = document.getElementById('v10-drw-title');
    const bEl = document.getElementById('v10-drw-badge');
    const iEl = document.getElementById('v10-drw-ico');
    if (tEl && title) tEl.textContent = title;
    if (bEl) bEl.textContent = badge || '';
    drw.dataset.drawer = id;
    document.getElementById('tb-quickdrop')?.classList.toggle('active', id === 'quickdrop');
    if (iEl && icoName) iEl.innerHTML = V10Icons.svg(icoName, 16);
    if (activeDrawer === id && drw.classList.contains('open')) {
      if (typeof renderFn === 'function') { drawerRenderer = renderFn; renderDrawer(); }
      return;
    }
    if (typeof App !== 'undefined' && App.isWorkcellEditorOpen && App.isWorkcellEditorOpen()) App.toggleWorkcellEditor(false);
    if (typeof PlcSim !== 'undefined' && PlcSim.isOpen && PlcSim.isOpen()) PlcSim.toggle(false);
    activeDrawer = id;
    drawerRenderer = renderFn;
    drw.classList.add('open');
    renderDrawer();
  }

  function renderDrawer() {
    if (!activeDrawer || typeof drawerRenderer !== 'function') return;
    const body = document.getElementById('v10-drw-body');
    if (!body) return;
    drawerRenderer(body);
    V10Icons.hydrate(body);
  }

  function getActiveDrawer() { return activeDrawer; }

  // 1-click simulation runner for currently selected TP program (respects STEP key & optional startIdx)
  function runSelectedProgram(progName, startIdx) {
    const RC = RobotCtrl;
    const target = progName || RC.state.selProg;
    if (!target || !RC.programs[target]) {
      App.hint('실행할 프로그램이 없습니다. SELECT에서 프로그램을 먼저 선택·생성하세요.');
      return;
    }
    const vErr = RC.validateProgram(RC.programs[target]);
    if (vErr) {
      RC.postAlarm(vErr.code, vErr.msg, 'WARN');
      App.hint(vErr.msg);
      TP.render();
      return;
    }
    if (RC.state.eStop || RC.state.opEStop) {
      App.hint('E-STOP 상태입니다. 해제 후 RESET 하세요.');
      return;
    }
    if (RC.state.progStatus === 'RUNNING') {
      App.hint('이미 실행 중입니다. (중단: HOLD 또는 ABORT)');
      return;
    }

    const hasExplicitIdx = typeof startIdx === 'number' && startIdx >= 0;

    if (RC.state.stepMode) {
      // STEP ON: execute exactly 1 line (from startIdx if provided, else current line pointer) and pause on the next line
      const sameProgPaused = (RC.state.progStatus === 'PAUSED' && RC.ex.prog === target);
      if (hasExplicitIdx) {
        if (RC.state.progStatus !== 'ABORTED' && RC.ex.prog !== target) RC.abortProgram(true);
        if (RC.state.selProg !== target && RC.state.progStatus === 'ABORTED') RC.setSelProg(target);
        RC.setLinePointer(target, startIdx);
      } else if (!sameProgPaused) {
        const keepIdx = (RC.ex.prog === target) ? RC.ex.idx : 0;
        if (RC.state.progStatus !== 'ABORTED') RC.abortProgram(true);
        RC.setSelProg(target);
        RC.setLinePointer(target, keepIdx);
      }
      RC.reset();
      App.renderCellBrowser();
      const lineNo = RC.ex.idx + 1;
      RC.startRun('STEP_SIM');
      TP.openScreen('EDIT');
      const p0 = TP.ui && TP.ui.panes && TP.ui.panes[TP.ui.focus];
      if (p0 && p0.scr === 'EDIT' && p0.st) p0.st.line = RC.ex.idx;
      TP.render();
      if (V10Shell.getActiveDrawer() === 'path') V10Shell.renderDrawer();
      App.logEvent(`스텝 실행 (STEP ON): ${target} LINE ${lineNo}`);
      App.hint(`▶ [STEP ON] ${target} ${lineNo}번 줄 1스텝 실행`);
      return;
    }

    // STEP OFF: continuous run (from startIdx if provided, else from start)
    if (RC.state.progStatus !== 'ABORTED') RC.abortProgram(true);
    RC.setSelProg(target);
    if (hasExplicitIdx) RC.setLinePointer(target, startIdx);
    RC.setMode('AUTO');
    RC.setTP(false);
    RC.reset();
    const modeSel = document.getElementById('op-mode');
    if (modeSel) modeSel.value = 'AUTO';
    App.renderCellBrowser();
    RC.startRun('AUTO');
    TP.openScreen('EDIT');
    TP.render();
    if (V10Shell.getActiveDrawer() === 'path') V10Shell.renderDrawer();
    App.logEvent(`선택 프로그램 연속 실행: ${target}${hasExplicitIdx ? ' LINE ' + (startIdx + 1) : ''}`);
    App.hint(`▶ ${target}${hasExplicitIdx ? ` (${startIdx + 1}번 줄부터)` : ''} 연속 실행 중 (중단: HOLD 또는 ABORT)`);
  }

  // Quick-Drop Workcell Asset Library (click or drag-drop onto 3D viewport)
  const QUICK_ASSETS = [
    { kind: 'table',    name: '작업 테이블',   desc: '600×900×H500mm 강철 작업대', spec: { shape: 'table', w: 600, d: 900, h: 500, color: '#475569', collide: true } },
    { kind: 'conveyor', name: '이송 컨베이어', desc: '360×1100×H480mm 벨트 컨베이어', spec: { shape: 'conveyor', w: 360, d: 1100, h: 480, color: '#334155', collide: true } },
    { kind: 'fence',    name: '안전 펜스',     desc: '1200×40×H1200mm 노란 방호울타리', spec: { shape: 'fence', w: 1200, d: 40, h: 1200, color: '#eab308', collide: true } },
    { kind: 'pallet',   name: '팔레트 지그',   desc: '480×480×H110mm 적재 팔레트', spec: { shape: 'box', w: 480, d: 480, h: 110, color: '#92400e', collide: true } },
    { kind: 'pillar',   name: '장애물 기둥',   desc: 'Ø180×H900mm 원기둥 기둥', spec: { shape: 'cylinder', dia: 180, h: 900, color: '#d97706', collide: true } },
    { kind: 'workbox',  name: '가공 워크피스', desc: '60×60×60mm 파지 가능 부품 추가', isPart: true }
  ];

  function quickDropAsset(kind, dropXY) {
    const a = QUICK_ASSETS.find(x => x.kind === kind);
    if (!a) return;
    const mdl = Kinematics.getModel();
    const fz = (RobotCtrl.workcell && RobotCtrl.workcell.floorZ != null) ? RobotCtrl.workcell.floorZ : (mdl.floorZ != null ? mdl.floorZ : -400);
    const scaleR = mdl.reach > 1200 ? 1.5 : 1.0;
    const x = dropXY ? Math.round(dropXY.x) : Math.round((520 + (Math.random() - 0.5) * 160) * scaleR);
    const y = dropXY ? Math.round(dropXY.y) : Math.round(((Math.random() - 0.5) * 420) * scaleR);

    if (a.isPart) {
      const n = RobotCtrl.workcell.parts.length + 1;
      const p = { id: `Part_${String(n).padStart(2, '0')}`, shape: 'box', w: 60, d: 60, h: 60, dia: 60, x, y, zBase: 106, color: '#f59e0b', pickable: true };
      RobotCtrl.workcell.parts.push(p);
      Scene3D.applyWorkcell(RobotCtrl.workcell);
      RobotCtrl.save();
      App.renderCellBrowser();
      App.logEvent(`빠른 배치 — 워크 추가: ${p.id} (${x}, ${y})`);
      showPlacement(p, true);
      App.hint(`${p.id} 워크피스를 (${x}, ${y})에 배치했습니다.`);
      return;
    }
    const obj = Object.assign({
      id: 'obj_' + Date.now() + '_' + Math.floor(Math.random() * 999),
      asset: a.kind, name: `${a.name}_${RobotCtrl.workcell.objects.length + 1}`,
      x, y, zBase: fz, w: 200, d: 200, h: 400, dia: 160, rx: 0, ry: 0, rz: 0, opacity: 1, visible: true
    }, a.spec);
    RobotCtrl.workcell.objects.push(obj);
    Scene3D.rebuildObjects();
    Scene3D.selectObject(obj.id);
    RobotCtrl.save();
    App.renderCellBrowser();
    App.logEvent(`빠른 배치 — 설비 추가: ${obj.name} (${x}, ${y})`);
    showPlacement(obj, false);
    App.hint(`${obj.name} 배치 완료 — 더블클릭하면 치수/위치를 정밀 편집할 수 있습니다.`);
  }

  // Compact isometric silhouettes keep the shelf legible without extra WebGL scenes.
  const ASSET_ICONS = {
    table: `<path fill="#637685" d="M8 17v17l3 1V18m16 5v18l3-1V23m16-9v18l3-1V12M11 29l16 6v-3l-16-6m19 9 16-8v-3l-16 8"/>
      <path fill="#b5c4d0" d="m4 14 22-9 26 8-23 10z"/><path fill="#688199" d="m4 14 25 9 23-10v4L29 27 4 18z"/>`,
    conveyor: `<path fill="#7590a8" d="M8 21v11l3 1V22m11 4v14l3-1V25m21-11v14l3-1V12"/>
      <path fill="#576773" d="M3 20 34 5l18 6-31 16z"/><path stroke="#a5b5c2" d="M6 20 35 6m-15 19 29-14"/>
      <path fill="#95aabd" d="m3 20 18 7 31-16v5L21 32 3 25z"/><path fill="#405163" d="m3 20 18 7v5L3 25z"/><circle cx="25" cy="28" r="1.5" fill="#2d3843"/>`,
    fence: `<path d="M8 12 48 5v26L8 38z" fill="#374551"/><path d="m9 18 39-7M9 24l39-7M9 30l39-7M15 11v26m6-27v26m6-27v26m6-27v26m6-27v26" stroke="#9ca9b4" stroke-width=".7"/>
      <path stroke="#e6ac2e" stroke-width="2.8" d="M8 40V8m40 25V2M8 12l40-7M8 37l40-7"/>`,
    pallet: `<path fill="#946540" d="m4 20 26-11 22 8v10L26 38 4 30z"/>
      <path fill="#443127" d="m8 25 5 2v4l-5-2zm9 3 5 2v4l-5-2zm13 2 6-3v4l-6 3zm11-5 7-3v4l-7 3z"/>
      <path fill="#d6a577" d="m4 20 26-11 22 8-26 11z"/><path d="m10 22 26-11m-20 13 26-11m-20 13 26-11"/>`,
    pillar: `<path d="m14 34 14-6 14 6-14 6z" fill="#8799a7"/><path fill="#e99c39" d="M19 8v25c0 6 18 6 18 0V8z"/>
      <path fill="#31383e" d="M19 15c0 6 18 6 18 0v6c0 6-18 6-18 0z"/><ellipse cx="28" cy="8" rx="9" ry="4" fill="#fac570"/>`,
    workbox: `<path fill="#e99b34" d="m11 13 17 7 17-7v18l-17 7-17-7z"/><path fill="#b77020" d="m28 20 17-7v18l-17 7z"/><path fill="#ffd580" d="m11 13 17-7 17 7-17 7z"/>`
  };

  function showPlacement(item, isPart) {
    const status = document.getElementById('quick-result');
    if (!status || activeDrawer !== 'quickdrop') return;
    status.hidden = false;
    status.parentElement.scrollTop = 0;
    status.querySelector('strong').textContent = (isPart ? item.id : item.name) + ' 배치 완료';
    status.querySelector('samp').textContent = `X ${item.x}   Y ${item.y}   Z ${item.zBase} mm`;
    status.querySelector('button').onclick = () => {
      closeAllDrawers();
      if (isPart) {
        App.openWorkcellTab('parts');
        App.wcSelectPart(RobotCtrl.workcell.parts.indexOf(item));
      } else App.onSelect3DObject(item.id, true);
    };
  }

  function openQuickDrop() {
    if (activeDrawer === 'quickdrop') { closeAllDrawers(); return; }
    openDrawer('quickdrop', '빠른 배치', '', 'plus', body => {
      body.innerHTML = `
        <div id="quick-result" role="status" hidden>
          <div><strong></strong><samp></samp></div>
          <button class="wc-mini-btn">위치 편집</button>
        </div>
        <p class="panel-help">항목을 누르면 로봇 앞에 추가합니다.<span class="quick-drag"> 원하는 위치에 놓으려면 3D 화면으로 끌어다 놓으세요.</span></p>
        <div class="quick-heading">설비와 워크 <span>가로 × 세로 × 높이 (mm)</span></div>
        <div class="quick-list">
          ${QUICK_ASSETS.map(a => {
            const spec = a.spec;
            const size = spec ? (spec.dia ? `Ø${spec.dia} × ${spec.h}` : `${spec.w} × ${spec.d} × ${spec.h}`) : '60 × 60 × 60';
            return `<button type="button" draggable="true" data-qasset="${a.kind}" title="${a.desc}">
              <svg width="50" height="41" viewBox="0 0 56 44" stroke="#34414d" stroke-width="1" stroke-linejoin="round" aria-hidden="true">${ASSET_ICONS[a.kind]}</svg>
              <span><strong>${a.name}</strong><samp>${size}${a.isPart ? ' · 파지 가능' : ''}</samp></span>
              <span class="quick-add">${V10Icons.svg('plus',13)}배치</span>
            </button>`;
          }).join('')}
        </div>
        <div class="quick-links">
          <button class="wc-mini-btn" onclick="V10Shell.closeAllDrawers();App.openWorkcellTab('objects')">${V10Icons.svg('pen')} 설비 편집</button>
          <button class="wc-mini-btn" onclick="V10Shell.closeAllDrawers();App.openWorkcellTab('cad');App.wcStartNew()">${V10Icons.svg('upload')} CAD 가져오기</button>
        </div>`;
      body.scrollTop = 0;
      body.querySelectorAll('[data-qasset]').forEach(el => {
        el.addEventListener('click', () => quickDropAsset(el.dataset.qasset));
        el.addEventListener('dragstart', e => { e.dataTransfer.setData('text/v10-asset', el.dataset.qasset); });
      });
    });
  }

  // 1st-Person Walkthrough Camera (ROBOGUIDE V10 VR line-of-sight inspection)
  function toggleWalkthrough(force) {
    const next = typeof force === 'boolean' ? force : !walkActive;
    if (next === walkActive) return;
    walkActive = next;
    const hud = document.getElementById('v10-walk-hud');
    const btn = document.getElementById('vp-btn-walk');
    if (hud) hud.classList.toggle('show', walkActive);
    if (btn) btn.classList.toggle('active', walkActive);
    const internals = Scene3D.getInternals && Scene3D.getInternals();
    if (!internals) return;
    if (walkActive) {
      walkState.savedCam = {
        yaw: internals.camState.yaw, pitch: internals.camState.pitch,
        dist: internals.camState.dist, target: internals.camState.target.clone()
      };
      walkState.pos = new THREE.Vector3(2.1, 1.35, 1.8);
      walkState.yaw = -2.35;
      walkState.pitch = -0.22;
      applyWalkCamera(internals.camera);
      App.hint('1인칭 워크스루 활성: WASD 이동, Q/E 눈높이 조절, 드래그로 시선 회전 (ESC 종료)');
    } else {
      walkKeys.clear();
      if (walkState.savedCam) {
        internals.camState.yaw = walkState.savedCam.yaw;
        internals.camState.pitch = walkState.savedCam.pitch;
        internals.camState.dist = walkState.savedCam.dist;
        internals.camState.target.copy(walkState.savedCam.target);
        internals.updateCamera();
      }
      App.hint('일반 3D 궤도 카메라로 복귀했습니다.');
    }
  }

  function applyWalkCamera(cam) {
    if (!walkState.pos || !cam) return;
    cam.position.copy(walkState.pos);
    const dir = new THREE.Vector3(
      Math.cos(walkState.pitch) * Math.cos(walkState.yaw),
      Math.sin(walkState.pitch),
      Math.cos(walkState.pitch) * Math.sin(walkState.yaw)
    );
    cam.lookAt(walkState.pos.clone().add(dir));
    if (typeof Scene3D !== 'undefined' && Scene3D.markDirty) Scene3D.markDirty();
  }

  function tickWalkthrough(dt) {
    if (!walkActive || !walkState.pos) return;
    const internals = Scene3D.getInternals && Scene3D.getInternals();
    if (!internals) return;
    const spd = 1.6 * dt;
    const fwd = new THREE.Vector3(Math.cos(walkState.yaw), 0, Math.sin(walkState.yaw)).normalize();
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    if (walkKeys.has('KeyW') || walkKeys.has('ArrowUp')) walkState.pos.addScaledVector(fwd, spd);
    if (walkKeys.has('KeyS') || walkKeys.has('ArrowDown')) walkState.pos.addScaledVector(fwd, -spd);
    if (walkKeys.has('KeyD') || walkKeys.has('ArrowRight')) walkState.pos.addScaledVector(right, spd);
    if (walkKeys.has('KeyA') || walkKeys.has('ArrowLeft')) walkState.pos.addScaledVector(right, -spd);
    if (walkKeys.has('KeyE')) walkState.pos.y = Math.min(3.5, walkState.pos.y + spd);
    if (walkKeys.has('KeyQ')) walkState.pos.y = Math.max(0.2, walkState.pos.y - spd);
    applyWalkCamera(internals.camera);
  }

  function bindEvents() {
    // Hover contextual tips for Education Mode
    const toolbar = document.getElementById('toolbar');
    if (toolbar) {
      toolbar.addEventListener('mouseover', e => {
        if (!eduMode) return;
        const btn = e.target.closest('button, select');
        if (btn && btn.title) setEduTip(btn.textContent.trim() || '도구 설명', btn.title);
      });
    }

    // Drag-and-drop asset placement onto 3D viewport
    const cv = document.getElementById('canvas-container');
    if (cv) {
      cv.addEventListener('dragover', e => {
        if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('text/v10-asset')) e.preventDefault();
      });
      cv.addEventListener('drop', e => {
        const kind = e.dataTransfer && e.dataTransfer.getData('text/v10-asset');
        if (!kind) return;
        e.preventDefault();
        const internals = Scene3D.getInternals && Scene3D.getInternals();
        let dropXY = null;
        if (internals) {
          const rect = cv.getBoundingClientRect();
          const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
          const rc = new THREE.Raycaster();
          rc.setFromCamera(ndc, internals.camera);
          const hit = new THREE.Vector3();
          const fz = kind === 'workbox' ? 106 : (RobotCtrl.workcell.floorZ ?? Kinematics.getModel().floorZ ?? -400);
          if (rc.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -(fz / 1000)), hit)) {
            const loc = internals.worldGroup.worldToLocal(hit.clone());
            dropXY = { x: Math.max(-1800, Math.min(1800, loc.x * 1000)), y: Math.max(-1800, Math.min(1800, loc.y * 1000)) };
          }
        }
        quickDropAsset(kind, dropXY);
      });
      // Walkthrough mouse look (capture phase blocks Scene3D orbit/pan/wheel interference)
      cv.addEventListener('pointerdown', e => {
        if (!walkActive) return;
        e.stopPropagation();
        if (e.button === 0) { walkState.dragging = true; walkState.lastX = e.clientX; walkState.lastY = e.clientY; }
      }, true);
      cv.addEventListener('wheel', e => {
        if (!walkActive) return;
        e.preventDefault();
        e.stopPropagation();
        const step = e.deltaY < 0 ? 0.25 : -0.25;
        if (walkState.pos) {
          const fwd = new THREE.Vector3(Math.cos(walkState.yaw), 0, Math.sin(walkState.yaw)).normalize();
          walkState.pos.addScaledVector(fwd, step);
          const intr = Scene3D.getInternals && Scene3D.getInternals();
          if (intr) applyWalkCamera(intr.camera);
        }
      }, { capture: true, passive: false });
      window.addEventListener('pointermove', e => {
        if (!walkActive || !walkState.dragging) return;
        e.stopPropagation();
        walkState.yaw += (e.clientX - walkState.lastX) * 0.0045;
        walkState.pitch = Math.max(-1.1, Math.min(1.1, walkState.pitch - (e.clientY - walkState.lastY) * 0.0045));
        walkState.lastX = e.clientX; walkState.lastY = e.clientY;
        const internals = Scene3D.getInternals && Scene3D.getInternals();
        if (internals) applyWalkCamera(internals.camera);
      }, true);
      window.addEventListener('pointerup', () => { walkState.dragging = false; }, true);
    }

    window.addEventListener('keydown', e => {
      if (!walkActive) return;
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key === 'Escape') { e.preventDefault(); toggleWalkthrough(false); return; }
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
        e.stopPropagation();
        walkKeys.add(e.code);
      }
    }, true);
    window.addEventListener('keyup', e => { walkKeys.delete(e.code); });
  }

  function init() {
    V10Icons.hydrate(document);
    switchTab(activeTab);
    try {
      const savedTheme = localStorage.getItem('fanuc_rg_theme');
      if (savedTheme === 'light') applyTheme('light');
    } catch (_) {}
    bindEvents();
    if (typeof Scene3D !== 'undefined' && Scene3D.registerTickHook) Scene3D.registerTickHook(tickWalkthrough);
    if (typeof PathTools !== 'undefined' && PathTools.init) PathTools.init();
    window.V10Icons = V10Icons;
    window.V10Shell = V10Shell;
  }

  return {
    init, escHtml, switchTab, toggleTheme, toggleEduMode, setEduTip, setActiveProcessBadge,
    openDrawer, renderDrawer, closeAllDrawers, getActiveDrawer, openWorkcellEditor, openPlc,
    runSelectedProgram, openQuickDrop, quickDropAsset, toggleWalkthrough
  };
})();
