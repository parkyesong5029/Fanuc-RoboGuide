/* Dedicated touch client. The live Three.js viewport, iPendant LCD, controller,
   kinematics, interpreter and specialist editors are the existing V10 instances. */
const MobileEdition = (() => {
  'use strict';
  const get = id => document.getElementById(id);
  const el = name => get('rg-' + name);
  const root = get('rg'), sheet = el('sheet'), RC = RobotCtrl, s = RC.state;
  const esc = V10Shell.escHtml;
  const status = () => s.progStatus;
  const running = () => status() === 'RUNNING';
  const idle = () => status() === 'ABORTED' && !RC.manual && !RC.activeJog;
  const selected = () => RC.programs[s.selProg];
  const pane = () => root.dataset.tab;
  const all = selector => Array.from(document.querySelectorAll(selector));
  const text = (node, value) => { if (node.textContent !== String(value)) node.textContent = value; };
  const pressed = (node, on) => node.setAttribute('aria-pressed', String(!!on));
  let snap = false, waypoints = false, saved = false, axis = 0, bank = 'basic', lastPaint = 0, dirtyUntil = 0;
  let lastRunState, lastProgram, lastLine, lastPlay, lastTick = 0, jog = null;
  let noticeTimer, sheetActions = [], lastCamera = 'iso', lastJointView = '';
  const icons = {
    down: 'm6 9 6 6 6-6', minus: 'M4 12h16', close: 'M5 5l14 14M5 19 19 5',
    exit: 'M9 3v6H3M21 9h-6V3M3 15h6v6M15 21v-6h6',
    sliders: 'M4 6h4m4 0h8M4 12h9m4 0h3M4 18h2m4 0h10M8 4v4m9 2v4M6 16v4',
    check: 'm4 12 5 5L20 6',
    back: 'M10 5 3 12l7 7M3 12h18', next: 'M14 5 21 12l-7 7M21 12H3',
    up: 'M5 10 12 3l7 7M12 3v18', lower: 'M5 14 12 21l7-7M12 21V3'
  };
  const icon = name => `<i data-symbol="${name}">${icons[name] ? `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[name]}"/></svg>` : V10Icons.svg(name, 22)}</i>`;
  const speed = () => typeof RC.ovrdVal() === 'number' ? RC.ovrdVal() + '%' : RC.ovrdVal();
  const coords = ['X','Y','Z','W','P','R'];
  const axisLabel = i => s.coord === 'JOINT' ? 'J' + (i + 1) : coords[i];
  function say(message) {
    clearTimeout(noticeTimer);
    text(el('notice'), message);
    el('notice').hidden = !message;
    noticeTimer = setTimeout(() => { el('notice').hidden = true; }, 2700);
  }
  function invalidate() { dirtyUntil = performance.now() + 300; }
  function shouldRender(now) {
    if (!el('stage').clientHeight || !el('stage').clientWidth || document.hidden) return false;
    if (running() || RC.manual || RC.activeJog || PlcSim.state.run) invalidate();
    if (now > dirtyUntil && now - lastPaint < 600) return false;
    lastPaint = now;
    return true;
  }
  function pixelRatio() {
    return Math.min(devicePixelRatio || 1, 1.8, Math.sqrt(2400000 / Math.max(1, innerWidth * innerHeight)));
  }
  function zoom(aspect) { return Math.min(.92, aspect / .96); }
  function program(name, description = '') {
    const ts = RC.stamp();
    return { name, c: description, lines: [], points: {},
      attr: { created: ts, modified: ts, protect: false, ignorePause: false, src: '' } };
  }
  function addJoint(prog, joints, pct) {
    let id = 1;
    while (prog.points[id]) ++id;
    prog.points[id] = { rep: 'J', c: '', uf: s.uframe, ut: s.utool, j: joints.slice() };
    prog.lines.push({ t: 'MOVE', mt: 'J', pos: { k: 'P', i:id }, spd:{ k:'C', v:pct }, unit:'%', term:{ k:'FINE' }, opts:[] });
    prog.attr.modified = RC.stamp();
    return id;
  }
  function loadExample() {
    // Never reset the user's cell or overwrite an existing program.
    let name = 'DEMO_01', n = 1;
    while (RC.programs[name]) name = 'DEMO_' + String(++n).padStart(2,'0');
    const p = program(name, 'Motion study');
    const home = Kinematics.getModel().homeJoints;
    for (const delta of [
      [22,-9,-5,0,8,15], [25,5,11,18,9,-15], [-20,2,6,-16,0,12],
      [-18,-8,-2,0,4,0], [0,0,0,0,0,0]
    ]) addJoint(p, home.map((v,i) => v + delta[i]), 12);
    RC.programs[name] = p;
    App.selectProgram(name);
    RC.save();
  }

  function openSheet(title, rows, intro = '') {
    stopJog();
    text(el('title'), title);
    sheetActions = [];
    el('sheet-body').innerHTML = intro + rows.map(([label, action, detail, checked, cls]) => {
      const key = sheetActions.push(action) - 1;
      const state = checked == null ? '' : ` aria-pressed="${!!checked}"`;
      return `<button data-choice="${key}" class="${cls || ''}"${state}><span>${esc(label)}${detail ? `<small>${esc(detail)}</small>` : ''}</span>${checked ? icon('check') : ''}</button>`;
    }).join('');
    el('sheet-body').scrollTop = 0;
    if (!sheet.open) sheet.showModal();
    invalidate();
  }
  function controller() {
    const warn = s.activeAlarms.map(a => `<p>${esc(a.code)} · ${esc(a.text)}</p>`).join('');
    const flip = fn => () => { fn(); TP.render(); controller(); };
    openSheet('가상 컨트롤러', [
      ['조작반 E-STOP' + (s.opEStop ? ' 해제' : ''), flip(() => RC.toggleEStop('OP')), '시뮬레이션 전용', s.opEStop, 'alarm'],
      ['알람 리셋', flip(() => RC.reset()), '비상 정지를 해제한 뒤 리셋하세요.'],
      ['수동 조작 준비', () => { if (!idle()) return say('먼저 실행을 중단하세요.'); RC.setMode('T1'); RC.setTP(true); TP.render(); say('T1 · TP ON'); }, 'T1 · TP ON으로 전환'],
      ...['T1','T2','AUTO'].map(mode => [mode, flip(() => {
        if (s.mode !== mode && !idle() && !confirm('현재 실행을 중단하고 모드를 바꿀까요?')) return;
        RC.setMode(mode);
      }), null, s.mode === mode]),
      ['펜던트 스위치', flip(() => RC.setTP()), s.tpEnabled ? 'TP ON' : 'TP OFF', s.tpEnabled],
      ['펜던트 E-STOP' + (s.eStop ? ' 해제' : ''), flip(() => RC.toggleEStop('TP')), '시뮬레이션 전용', s.eStop, 'alarm'],
      ['가상 데드맨 자동 유지', flip(() => get('chk-auto-deadman').click()), null, s.autoDeadman],
      ...(!s.autoDeadman ? [['데드맨 · ' + s.deadman, flip(() => RC.cycleDeadman()), 'OFF · MID · FULL']] : []),
      ['알람 기록', () => { navigate('pendant'); TP.openScreen('ALARM', {view:'HIST'}); }]
    ], warn);
  }
  function camera() {
    const choices = { iso:'입체', front:'정면', top:'위', side:'측면', table:'작업대' };
    const turn = direction => {
      const {camState, updateCamera} = Scene3D.getInternals();
      camState.yaw += direction * Math.PI / 6; updateCamera(); touchCamera();
    };
    openSheet('카메라 시점', [
      ...Object.entries(choices).map(([id,label])=>[label,()=>setCamera(id),null,lastCamera===id]),
      ['왼쪽으로 30° 회전',()=>turn(-1)], ['오른쪽으로 30° 회전',()=>turn(1)],
      ['확대',()=>Scene3D.zoomBy(-.18)], ['축소',()=>Scene3D.zoomBy(.22)]
    ], '<p>한 손가락으로 회전하고, 두 손가락으로 확대하거나 화면을 옮길 수 있어요.</p>');
  }
  function setCamera(id) {
    Scene3D.setCameraPreset(id);
    lastCamera = id;
    text(el('camera-label'), ({iso:'ISO',front:'정면',top:'위',side:'측면',table:'작업대'})[id]);
    invalidate();
  }
  function touchCamera() { lastCamera = ''; text(el('camera-label'), '시점'); invalidate(); }
  function models() {
    if (!idle()) return say('먼저 실행을 중단하세요.');
    openSheet('로봇 기종', Object.values(Kinematics.MODELS).map(m => [
      m.name, () => {
        if (!idle() || m.id === s.robotModel) return;
        App.setRobotModel(m.id); setCamera('iso'); sync(true);
      }, `가반하중 ${m.payload} kg · 도달 거리 ${m.reach} mm`, m.id === s.robotModel
    ]), '<p>기종을 바꾸면 원점 자세가 적용돼요. 프로그램과 작업 셀은 그대로 유지됩니다.</p>');
  }
  function programs() {
    if (!idle()) return say('프로그램을 바꾸려면 먼저 중단하세요.');
    const names = Object.keys(RC.programs).sort();
    openSheet('프로그램 선택', [
      ['새 프로그램', () => create(false)],
      ['데모 추가', () => { loadExample(); navigate('run'); }, '현재 기종에 맞춘 5개 관절 동작'],
      ...names.map(name => [name, () => { App.selectProgram(name); RC.save(); navigate('run'); },
        `${RC.programs[name].lines.length}줄 · ${Object.keys(RC.programs[name].points).length}개 위치`, name === s.selProg])
    ]);
  }
  function create(record) {
    if (!idle()) return say('먼저 실행을 중단하세요.');
    if (!s.tpEnabled) return controller();
    openSheet('새 프로그램', [], `<label>프로그램 이름<input id="rg-new-name" maxlength="8" autocorrect="off" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="예: TEST_01"></label>
      <p>영문자로 시작하는 영문, 숫자, 밑줄 1~8자</p><p class="validation" role="alert"></p>
      <button class="accent" data-action="create">${record ? '만들고 현재 자세 기록' : '만들기'}</button>`);
    const input = el('new-name');
    const submit = () => {
      const name = input.value.trim().toUpperCase();
      const err = !/^[A-Z][A-Z0-9_]{0,7}$/.test(name) ? '이름 형식을 확인하세요.' : RC.programs[name] ? '이미 있는 이름입니다.' : '';
      if (err) return text(sheet.querySelector('.validation'), err);
      if (!idle() || !s.tpEnabled) { sheet.close(); return say('수동 모드에서 다시 시도하세요.'); }
      sheet.close();
      RC.programs[name] = program(name);
      App.selectProgram(name);
      if (record) appendPoint(selected());
      else { navigate('pendant'); say(name + ' 생성 완료'); }
      RC.save();
    };
    sheet.querySelector('[data-action=create]').onclick = submit;
    input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } };
    input.focus();
  }
  function appendPoint(p) {
    if (!idle() || p !== selected() || p.attr.protect || !s.tpEnabled) return say('현재 프로그램을 수정할 수 없습니다.');
    const i = addJoint(p, s.joints.map(n => +n.toFixed(3)), 20);
    RC.refreshWaypoints(); RC.save(); TP.openScreen('EDIT', {prog:p.name});
    say(`${p.name} · P[${i}] 기록 완료`);
    sync(true);
  }
  function teach() {
    if (!idle()) return say('먼저 실행을 중단하세요.');
    if (!s.tpEnabled) return controller();
    const p = selected();
    openSheet('현재 관절 자세 기록', [
      ...(p && !p.attr.protect ? [[p.name + '에 추가', () => appendPoint(p), '마지막 줄에 J 20% FINE 추가']] : []),
      ['새 프로그램에 기록', () => create(true)]
    ], `<p><code>${s.joints.map((v,i)=>`J${i+1} ${v.toFixed(2)}°`).join(' · ')}</code></p>`);
  }
  function play() {
    if (running()) App.simPause();
    else if (RC.fault() || s.eStop || s.opEStop) return controller();
    else if (status() === 'PAUSED') {
      // A resume must continue a partially interpolated motion. The desktop
      // "run selected" button would abort it and start from line one.
      RC.startRun(s.runKind); TP.render();
    } else if (!selected()) return programs();
    else if (!selected().lines.length) return say('비어 있는 프로그램입니다. 조그에서 자세를 기록하세요.');
    else if (RC.activeJog || RC.manual) return say('수동 조작을 먼저 멈추세요.');
    else V10Shell.runSelectedProgram();
    sync(true);
  }
  function rate() {
    const speed = get('sim-speed-mult');
    openSheet('시뮬레이션 배속', [.5,1,2].map(n => [n + '×',()=>{speed.value=String(n);sync(true);},null,+speed.value===n]));
  }
  function runOptions() {
    const loop = get('chk-loop');
    openSheet('실행 옵션', [
      ['한 줄씩 실행', ()=>TP.handleKey('STEP'), 'STEP', s.stepMode],
      ['반복 실행', ()=>{loop.checked=!loop.checked;}, 'AUTO', loop.checked],
      ['조작 속도 · ' + speed(), selectSpeed],
      ['프로그램 편집', edit], ['현재 자세를 원점으로', home],
      ['가상 컨트롤러',controller,`${s.mode} · TP ${s.tpEnabled?'ON':'OFF'}`],
      ['자동 시작',()=>App.simPlay(),'RSR0001 / PNS0001'],
      ['원점 프로그램 실행',()=>App.simHome(),'RSR0002 / PNS0002']
    ]);
  }
  function home() {
    if (!idle()) return say('먼저 실행을 중단하세요.');
    if (confirm('로봇 자세와 부품 위치, 그리퍼 출력을 초기화할까요?')) { App.resetWorkcell(); RC.save(); }
  }
  function edit(){ navigate('pendant'); TP.openScreen('EDIT',{prog:s.selProg}); }
  function selectSpeed() {
    openSheet('조작 속도', [...RC.OVRD_STEPS].reverse().map(v=>[
      typeof v === 'number' ? v+'%' : v, ()=>{s.ovrdIdx=RC.OVRD_STEPS.indexOf(v); TP.renderStatus(); RC.save();},null,RC.ovrdVal()===v
    ]));
    const active = sheet.querySelector('[aria-pressed=true]');
    if (active) active.scrollIntoView({block:'center'});
  }
  function selectCoordinate() {
    openSheet('조그 좌표계', [
      ['JOINT','관절별 조작'], ['WORLD','로봇 기준'], ['TOOL','툴 기준'], ['USER','사용자 좌표'], ['JGFRM','조그 좌표']
    ].map(([v,detail])=>[v,()=>{s.coord=v; TP.renderStatus(); RC.save(); sync(true);}, detail, s.coord===v]));
  }
  function viewOptions(){
    const toggle = (id, label, fn) => [label, () => {fn();viewOptions();}, null, get(id).classList.contains('active')];
    openSheet('표시 설정', [
      toggle('v10-preview-btn','예상 경로',()=>PathTools.toggleMotionPreview()),
      toggle('tb-trace','이동 궤적',()=>Scene3D.toggleOption('trace')),
      ['교시점',()=>{Scene3D.toggleOption('waypoints');waypoints=!waypoints;viewOptions();},null,waypoints],
      toggle('tb-frames','좌표계',()=>Scene3D.toggleOption('frames')),
      toggle('tb-env','도달 범위',()=>Scene3D.toggleOption('envelope')),
      toggle('tb-teachball','조그 볼',()=>Scene3D.toggleTeachBall()),
      ['궤적 색상',()=>openSheet('궤적 색상',[['동작 유형','type'],['속도','speed'],['가속도','accel']].map(([label,mode])=>[label,()=>PathTools.setTraceMode(mode),null, Scene3D.getTraceColorMode()===mode]))],
      ['궤적 지우기',()=>Scene3D.clearTrace()]
    ]);
  }
  function help(){
    openSheet('RoboGuide Mobile', [
      ['프로그램 선택', programs], ['가상 컨트롤러', controller]
    ], `<h3>시뮬레이션</h3><p>프로그램 이름을 누르면 선택 목록이 열립니다. 처음에는 DEMO_01을 실행해 보세요. 같은 버튼으로 일시정지하거나 이어서 실행할 수 있어요.</p>
      <h3>3D 보기</h3><p>한 손가락으로 회전, 두 손가락으로 이동·확대합니다. 왼쪽 위에서 시점을 선택하고 오른쪽 위 버튼으로 발표 모드를 켜세요.</p>
      <h3>조그·교시</h3><p>T1과 TP ON에서 SHIFT를 켜고 축을 선택합니다. − 또는 +를 누르는 동안 움직이고, 놓으면 멈춥니다. 기록은 현재 자세를 관절 위치로 추가합니다.</p>
      <h3>펜던트</h3><p>화면 아래 기능을 직접 누르세요. 긴 행은 좌우로 스크롤하고 기본·숫자·기능 탭으로 키 그룹을 전환합니다.</p>
      <h3>파일</h3><p>브라우저별로 데이터가 저장됩니다. 중요한 작업은 도구에서 JSON으로 백업하세요. 신뢰하는 파일만 여세요.</p>
      <p>교육·시뮬레이션 전용입니다. 실제 로봇을 제어하지 않으며, 장비 호환성이나 안전을 보증하지 않습니다.</p>`);
  }

  // Softkeys remain wired to the existing TP. Only the hardware clusters are
  // regrouped, without a scale transform or the 10-row desktop keypad.
  const keyBanks = {
    basic: ['SELECT','EDIT','DATA','MENU','FCTN','PREV','LEFT','UP','RIGHT','NEXT','ITEM','BACKSPACE','DOWN','ENTER','RESET'],
    number:['7','8','9','UP','BACKSPACE','4','5','6','DOWN','ITEM','1','2','3','LEFT','RIGHT','0','.','MINUS_COMMA','PREV','ENTER'],
    function:['SETUP','IO','STATUS','POSN','DISP','STEP','FWD','BWD','HOLD','RESET','SPD_DN','SPD_UP','COORD','MOVEMENU','DIAG_HELP','TOOL1','TOOL2','GROUP','INFO','PREV']
  };
  function keypad(next) {
    bank = next;
    all('[data-bank]').forEach(btn=>pressed(btn,btn.dataset.bank===bank));
    const labels = {MINUS_COMMA:'− / ,', BACKSPACE:'지우기', MOVEMENU:'MOVE', DIAG_HELP:'DIAG', IO:'I/O', SPD_DN:'−%', SPD_UP:'+%',
      LEFT:icon('back'), RIGHT:icon('next'), UP:icon('up'), DOWN:icon('lower')};
    el('keys').innerHTML = keyBanks[bank].map(k=>`<button data-keypad="${k}" aria-label="${k}" class="${/^[\d.]$/.test(k)?'number':''}">${labels[k]||k}</button>`).join('');
  }
  function pendKey(k) {
    if (/^[\d.]$/.test(k)) TP.handleNum(k);
    else TP.handleKey(k);
    if (TP.getAlphaEntry()) get('ma-input').focus();
  }
  function expandPendant(){ navigate('pendant'); root.classList.toggle('expanded'); }
  function prepareJog(){
    if (!idle()) return say('시뮬레이션을 먼저 중단하세요.');
    if (RC.fault() || !RC.deadmanOk()) return controller();
    if (!s.tpEnabled || s.mode==='AUTO') { RC.setMode('T1'); RC.setTP(true); TP.render(); say('수동 모드 · SHIFT를 켜세요.'); }
    else TP.handleKey('SHIFT');
  }
  function stopJog(){
    if (!jog) return;
    const {key, pointerId} = jog;
    jog = null;
    key.classList.remove('held');
    RC.stopJog();
    if (pointerId != null && key.hasPointerCapture(pointerId)) key.releasePointerCapture(pointerId);
    RC.save();
    invalidate();
  }
  function bindJog(){
    const start = (key, pointerId) => {
      if (jog || pane()!=='jog' || !idle()) return;
      if (!RC.canManualMove()) return say('수동 모드에서 SHIFT를 켜세요.');
      jog = {key,pointerId};
      if (pointerId!=null) { try { key.setPointerCapture(pointerId); } catch (_) {} }
      key.classList.add('held');
      RC.startJog(axis, Number(key.dataset.dir)); invalidate();
    };
    all('[data-dir]').forEach(key=>{
      key.onpointerdown = e => {
        if (e.button!==0 || !e.isPrimary) return;
        e.preventDefault(); start(key,e.pointerId);
      };
      key.oncontextmenu = e => e.preventDefault();
      key.onlostpointercapture = e => { if (jog?.pointerId===e.pointerId) stopJog(); };
      key.onkeydown = e => { if (['Enter',' '].includes(e.key)) { e.stopPropagation(); e.preventDefault(); if (!e.repeat) start(key,null); } };
      key.onkeyup = () => { if(jog?.key===key) stopJog(); };
      key.onblur = stopJog;
    });
    addEventListener('pointermove',e=>{
      if (!jog || jog.pointerId!==e.pointerId) return;
      const r = jog.key.getBoundingClientRect();
      if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) stopJog();
    },true);
    ['pointerup','pointercancel'].forEach(type=>addEventListener(type,e=>{
      if (jog?.pointerId===e.pointerId) stopJog();
    },true));
    addEventListener('pointerdown',e=>{ if (jog && jog.pointerId!==e.pointerId) stopJog(); },true);
    ['blur','orientationchange','pagehide','resize'].forEach(type=>addEventListener(type,stopJog));
    function suspend(){
      stopJog();
      if (RC.activeJog || RC.manual || running()) RC.holdKey();
      s.shiftKeyHeld=false; s.shiftLatched=false; RC.saveNow();
    }
    document.addEventListener('visibilitychange',()=>{if (document.hidden) suspend();else invalidate();});
    addEventListener('pagehide',suspend);
  }

  function closePanels(){
    V10Shell.closeAllDrawers();
    if (get('lab-panel').classList.contains('visible')) App.toggleLabPanel();
    el('panel').classList.remove('inspector');
  }
  function navigate(page){
    stopJog(); say('');
    if (page !== 'panel') closePanels();
    if (page !== 'pendant') root.classList.remove('expanded');
    if (pane()!==page && pane()==='jog') {s.shiftLatched=false;TP.renderStatus();}
    root.dataset.tab=page;
    all('[data-page]').forEach(key=>{
      if (key.dataset.page===(page==='panel'?'tools':page)) key.setAttribute('aria-current','page');
      else key.removeAttribute('aria-current');
    });
    if (page==='pendant') TP.render();
    lastProgram=null; invalidate(); sync(true);
  }
  function showPanel(fn) {
    closePanels(); fn(); navigate('panel');
  }
  function monitor(tab) {
    showPanel(()=>{el('panel').classList.add('inspector'); App.switchInspTab(tab);});
  }
  function setupTools(){
    const stopped = fn => () => idle() ? fn() : say('먼저 실행을 중단하세요.');
    const groups = [
      ['프로그램', [
        ['목록·새 프로그램','folder',programs], ['펜던트 편집','pen',edit],
        ['실행 옵션','sliders',runOptions], ['컨트롤러','cpu',controller]
      ]],
      ['작업 셀', [
        ['기종 선택','arm',models], ['표시 설정','layers',viewOptions],
        ['설비 편집','factory',()=>showPanel(()=>App.openWorkcellTab('objects'))],
        ['그리퍼','claw',()=>showPanel(()=>App.openWorkcellTab('gripper'))],
        ['3D CAD','cad',()=>showPanel(()=>App.openWorkcellTab('cad'))],
        ['워크·제품','box',()=>showPanel(()=>App.openWorkcellTab('parts'))],
        ['빠른 배치','plus',()=>showPanel(()=>V10Shell.openQuickDrop())],
        ['표면 피킹','route',()=>showPanel(()=>PathTools.open())],
        ['I/O·레지스터','activity',()=>monitor('io')], ['가상 PLC','cpu',()=>showPanel(()=>PlcSim.toggle(true))],
        ['위치·이벤트','clock',()=>monitor('pos')], ['원점 복귀','home',home]
      ]],
      ['파일 · 시뮬레이션용',[
        ['LS 가져오기','upload',stopped(()=>App.openImportLS())], ['LS 내보내기','download',()=>App.openExportLS()],
        ['TP 가져오기','upload',stopped(()=>App.importTP())], ['TP 내보내기','download',()=>App.exportTP()],
        ['TP 일괄 저장','folder',()=>App.exportAllTP()], ['워크셀 백업','download',()=>App.backupAll()],
        ['백업 복원','upload',stopped(()=>App.restoreBackup())], ['화면 텍스트','file',()=>App.printScreen()]
      ]],
      ['교육·초기화',[
        ['사용 안내','help',help], ['티칭 실습','grad',()=>showPanel(()=>App.toggleLabPanel()),'tb-lab'],
        ['교육 샘플','file',stopped(()=>App.loadSamplePrograms())], ['공장 초기화','refresh',stopped(()=>App.resetDefaultPrograms())]
      ]]
    ];
    for (const [title,rows] of groups) {
      const h=document.createElement('h3'); text(h,title);
      const list=document.createElement('div');list.className='rg-list';
      for(const [label,ico,fn,id] of rows){
        const b=document.createElement('button');b.innerHTML=icon(ico)+esc(label);
        if(id) b.id=id;
        b.onclick=fn;
        list.append(b);
      }
      el('tool-list').append(h,list);
    }
  }
  function updateLines(p) {
    const key = p && [p.name,p.lines.length,p.attr?.modified].join('/');
    const changed = lastProgram !== key;
    if (changed) {
      lastProgram=key;
      el('lines').innerHTML = p ? p.lines.map(ln=>`<div>${esc(TP.lineText(ln,p))}</div>`).join('') : '';
      lastLine = null;
    }
    const line = status()==='ABORTED' ? -1 : RC.ex.idx;
    if (line === lastLine) return;
    const list = el('lines');
    list.querySelector('.current')?.classList.remove('current');
    const node = list.children[line];
    if(node) {
      node.classList.add('current');
      const offset = node.getBoundingClientRect().top - list.getBoundingClientRect().top;
      if(offset<0 || offset+node.offsetHeight>list.clientHeight) list.scrollTop += offset - list.clientHeight/3;
    } else list.scrollTop=0;
    lastLine=line;
  }
  function sync(force = false) {
    const now = performance.now();
    if (!force && now - lastTick < 85) return;
    lastTick=now;
    const paused = status()==='PAUSED', fault=RC.fault();
    const p = RC.getActiveProgram();
    const runLabel = running() ? '일시정지' : s.stepMode ? '한 줄 실행' : paused ? '계속' : '실행';
    if (lastPlay!==runLabel){
      for(const b of all('#rg-stage [data-action=play], #rg-transport [data-action=play]')) b.innerHTML=icon(running()?'pause':'play')+runLabel;
      lastPlay=runLabel;
    }
    if (lastRunState !== status()) { lastRunState=status(); invalidate(); }
    text(el('model-name'), Kinematics.getModel().name);
    text(el('program-name'), p?.name || '프로그램 선택');
    const lineCount = p?.lines.length || 0;
    const cursor = status()==='ABORTED' ? 0 : Math.min(RC.ex.idx+1,lineCount);
    text(el('line-count'),cursor ? '프로그램 · '+cursor+' / '+lineCount : '프로그램');
    text(el('cue'),!lineCount ? '기록된 동작 없음' :
      (cursor ? cursor+' / '+lineCount+'행' : lineCount+'행')+' · '+speed()+' OVERRIDE');
    text(el('state'), fault?'FAULT':running()?'RUN':paused?'HOLD':s.mode);
    const mode = el('mode');
    mode.dataset.state=fault?'alarm':running()?'running':paused?'hold':'ok';
    mode.setAttribute('aria-label',running()?'실행 일시정지':'가상 컨트롤러 설정');
    mode.dataset.action = running() ? 'play' : 'controller';
    el('alert').hidden = !fault;
    if(fault) text(el('alert'),s.activeAlarms[0].code+' · 알람 확인');
    text(el('rate'),get('sim-speed-mult').value+'×');
    const pad=n=>String(Math.floor(n)).padStart(2,'0');
    const ct=s.cycleTime;
    text(el('time'),pad(ct/60)+':'+pad(ct%60)+'.'+Math.floor(ct*10)%10);
    const progress = status()==='ABORTED' ? 0 : ((RC.ex.idx+(RC.ex.motion ? Math.min(1,RC.ex.motion.t/RC.ex.motion.dur) : 0)) / (p?.lines.length || 1));
    el('track').style.transform=`scaleX(${Math.min(1,progress)})`;
    const position = RC.curTcp().p;
    ['x','y','z'].forEach((key,i)=>text(el(key),position[i].toFixed(1)));
    if (pane()==='run') {
      updateLines(p);
      const jointView = s.robotModel + s.joints.join('/');
      if (lastJointView!==jointView){
        s.joints.forEach((value,i)=>{
          const row=el('joints').children[i];
          const [min,max]=Kinematics.LIMITS[i];
          text(row.lastChild,value.toFixed(1)+'°');
          row.querySelector('i').style.left=100*(value-min)/(max-min)+'%';
        });
        lastJointView=jointView;
      }
    }
    if(pane()==='jog'){
      const joint = s.coord==='JOINT';
      const pos=RC.curPoseIn();
      const values = joint ? s.joints : (s.coord==='WORLD' ? RC.curPoseIn(0) : pos);
      const manual = s.mode!=='AUTO' && s.tpEnabled;
      text(el('arm'),manual?'SHIFT':'수동 전환');
      pressed(el('arm'),manual && RC.isShift());
      text(el('coord'),s.coord); text(el('speed'),speed());
      const hint = !idle() && !jog ? '먼저 실행을 중단하세요.' : !manual ? '수동 전환을 눌러 T1 · TP ON으로 바꾸세요.' :
        !RC.isShift() ? 'SHIFT를 켜고 조작할 축을 선택하세요.' :
        `${axisLabel(axis)} · 누르면 이동하고 놓으면 멈춥니다.`;
      const ref = s.coord==='TOOL'||s.coord==='JGFRM' ? '표시 UF'+s.uframe+' · ' : '';
      text(el('jog-hint'),ref+hint);
      for(const b of all('[data-axis]')){
        const i=Number(b.dataset.axis);
        pressed(b,axis===i); text(b.firstChild,axisLabel(i));
        const value=joint ? values[i] : values[coords[i].toLowerCase()];
        text(b.lastChild,value.toFixed(2)+(joint||i>=3?'°':' mm'));
      }
      for(const b of all('[data-dir]')) text(b,axisLabel(axis)+(b.dataset.dir==='1'?'  +':'  −'));
    }
    if(pane()==='pendant') {
      pressed(root.querySelector('[data-keypad=SHIFT]'),RC.isShift());
      const step = root.querySelector('[data-keypad=STEP]');
      if(step) pressed(step,s.stepMode);
    }
  }

  function bind() {
    const actions = {
      camera, models, controller, help, programs, rate, play, edit, teach,
      snap:()=>{ snap=!snap; V10Shell.renderDrawer(); },
      'run-options':runOptions, arm:prepareJog, coord:selectCoordinate, speed:selectSpeed,
      focus:()=>{
        stopJog();say('');
        if (pane()==='panel') navigate('run');
        root.classList.toggle('focus');
      },
      in:()=>Scene3D.zoomBy(-.18), out:()=>Scene3D.zoomBy(.22), fit:()=>setCamera('iso'),
      abort:()=>{App.simStop(); say('실행 중단');}, close:()=>sheet.close()
    };
    document.addEventListener('click',e=>{
      const b=e.target.closest('button');
      if(!b || !(sheet.contains(b)||root.contains(b))) return;
      const d=b.dataset;
      if (d.choice!=null) { const fn=sheetActions[+d.choice]; sheet.close(); fn(); }
      else if(d.action && actions[d.action]) actions[d.action]();
      else if(d.page) navigate(d.page);
      else if(d.axis!=null) { stopJog(); axis=Number(d.axis); }
      else if(d.bank) keypad(d.bank);
      else if(d.keypad) pendKey(d.keypad);
      sync(true); invalidate();
    });
    sheet.addEventListener('click',e=>{
      if(e.target!==sheet)return;
      const r=sheet.getBoundingClientRect();
      if(e.clientY<r.top || e.clientY>r.bottom || e.clientX<r.left || e.clientX>r.right) sheet.close();
    });
    // Keep keyboard navigation and text entry local; the original desktop
    // listener also maps Tab, numbers, arrows and Space to controller keys.
    sheet.addEventListener('keydown',e=>e.stopPropagation());
    root.addEventListener('keydown',e=>{
      if (e.target.closest('button') || e.key==='Tab') e.stopPropagation();
    });
    addEventListener('keydown',e=>{
      if(sheet.open) return;
      if(e.key==='Escape' && root.classList.contains('focus')) {root.classList.remove('focus'); e.stopImmediatePropagation();}
    }, true);
    bindJog();
    ['pointerdown','pointerup','keydown','wheel','input','resize'].forEach(kind=>addEventListener(kind,invalidate,true));
    get('canvas-container').addEventListener('pointermove',e=>{ if(e.buttons) touchCamera(); });
    get('canvas-container').addEventListener('wheel',touchCamera);
    get('lcd-inner').addEventListener('click',()=>{
      if (TP.getAlphaEntry()) get('ma-input').focus();
      sync(true);
    });
    new MutationObserver(()=>{
      if(!get('vp-hint').classList.contains('flash')) return;
      const value=get('vp-hint').textContent;
      if(!/^(▶|RESET 완료|모드 전환|AUTO 모드:|T1 모드:|로봇 기종이)/.test(value)) say(value);
    }).observe(get('vp-hint'),{childList:true});
    const editorChanged = new MutationObserver(()=>{
      const showing=el('panel').querySelector('.open,#lab-panel.visible');
      if (showing && pane()!=='panel' && !root.classList.contains('focus')) navigate('panel');
      else if(!showing && pane()==='panel' && !el('panel').classList.contains('inspector')) navigate('tools');
    });
    for (const id of ['wc-panel','plc-panel','v10-drawer','lab-panel']) editorChanged.observe(get(id),{attributes:true,attributeFilter:['class']});
    const stage = el('stage');
    new ResizeObserver(([entry])=>{
      const {height,width} = entry.contentRect;
      stage.classList.toggle('compact',height<280 || width<230);
      stage.classList.toggle('minimal',height<165 || width<180);
      stage.classList.toggle('tiny',height<95 || width<130);
      invalidate();
    }).observe(stage);
    const viewport = window.visualViewport;
    if(viewport) {
      const reposition = () => {
        const editing = document.activeElement?.matches('input,textarea');
        if (editing && viewport.scale===1 && viewport.height<innerHeight-80) {
          document.documentElement.style.setProperty('--h',viewport.height+'px');
          document.documentElement.style.setProperty('--kbd',Math.max(0,innerHeight-viewport.offsetTop-viewport.height)+'px');
          document.documentElement.style.setProperty('--vtop',viewport.offsetTop+'px');
          root.style.top=viewport.offsetTop+'px';
        } else {
          document.documentElement.style.removeProperty('--h');
          document.documentElement.style.removeProperty('--kbd');
          document.documentElement.style.removeProperty('--vtop');
          root.style.top='';
        }
      };
      viewport.addEventListener('resize',reposition);
      viewport.addEventListener('scroll',reposition);
      document.addEventListener('focusout',()=>setTimeout(reposition,100));
    }
  }
  function init(){
    el('scene').append(get('viewport-wrap'));
    el('lcd').append(get('lcd-inner'),get('m-alpha-bar'));
    for (const id of ['wc-panel','plc-panel','v10-drawer','lab-panel','left-panel']) el('panel').append(get(id));
    for (const node of all('#rg [data-symbol], #rg-sheet [data-symbol]')) node.outerHTML=icon(node.dataset.symbol);
    el('axes').innerHTML=s.joints.map((_,i)=>`<button data-axis="${i}"><span></span><b></b></button>`).join('');
    el('joints').innerHTML=s.joints.map((_,i)=>`<div>J${i+1}<span><i></i></span><b></b></div>`).join('');
    setupTools(); keypad('basic');
    try {
      App.init();
      if (!saved) loadExample();
      PathTools.toggleMotionPreview(false);
      Scene3D.toggleOption('waypoints');
      setCamera('iso');
      bind();
      Scene3D.registerTickHook(()=>sync());
      sync(true);
      el('start').hidden=true;
      const canvas=get('canvas-container').querySelector('canvas');
      canvas.addEventListener('webglcontextlost',()=>{
        RC.holdKey(); stopJog(); RC.saveNow();
        text(el('start'),'3D 화면 연결이 끊겼습니다. 복구되지 않으면 브라우저에서 다시 여세요.');
        el('start').hidden=false;
      });
      canvas.addEventListener('webglcontextrestored',()=>{el('start').hidden=true;invalidate();});
    } catch(error) {
      console.error(error);
      text(el('start'),'3D 화면을 시작하지 못했습니다. WebGL을 지원하는 최신 Safari 또는 Chrome에서 다시 열어 주세요.');
    }
  }
  return { init, get snap(){return snap;}, loaded:v=>{saved=v;}, pixelRatio, zoom, invalidate, shouldRender, expandPendant };
})();
window.addEventListener('DOMContentLoaded', MobileEdition.init);
