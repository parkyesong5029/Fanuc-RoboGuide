/* R-30iB-series validation export. An LS program is not a controller VR backup.
   See FANUC B-83284EN/10 ``4.3.2, 4.5.1–4.5.4 and 8.10. */
const RegisterExport = (() => {
  const limits = Object.freeze({ R: 200, PR: 100, SR: 25 });
  const kinds = Object.keys(limits);
  const axes = ['x', 'y', 'z', 'w', 'p', 'r'];

  function indices(text, max) {
    if (!text.trim()) return [];
    const ids = new Set();
    for (const token of text.split(',')) {
      const match = /^(\d+)(?:\s*[-–]\s*(\d+))?$/.exec(token.trim());
      if (!match) throw Error('번호를 쉼표로 구분하세요. 예: 1, 4-6');
      const first = Number(match[1]), last = Number(match[2] || match[1]);
      if (first < 1 || last > max || first > last) throw Error('번호는 1~' + max + ' 범위에서 지정하세요.');
      for (let i = first; i <= last; i++) ids.add(i);
    }
    return [...ids].sort((a, b) => a - b);
  }

  // Copy only the three data banks. The preview and file use the same snapshot.
  function capture(controller, model, now = new Date()) {
    const banks = { R: {}, PR: {}, SR: {} };
    const source = { R: controller.regs, PR: controller.pregs, SR: controller.sregs };
    for (const kind of kinds) {
      for (let i = 1; i <= limits[kind]; i++) {
        const item = source[kind]?.[i];
        if (!item || typeof item !== 'object') continue;
        banks[kind][i] = kind === 'PR' ? { ...item, j: Array.isArray(item.j) ? item.j.slice() : null } : { v: item.v, c: item.c };
      }
    }
    return {
      banks, programNames: Object.keys(controller.programs || {}),
      source: {
        robotModel: model.id, robotName: model.name, capturedAt: now.toISOString(),
        activeUF: controller.state.uframe, activeUT: controller.state.utool
      }
    };
  }

  function selection(snapshot, fields) {
    const rows = [];
    for (const kind of kinds) {
      let chosen;
      try { chosen = indices(fields[kind] || '', limits[kind]); }
      catch (error) { throw Error(kind + ': ' + error.message); }
      for (const index of chosen) {
        const row = snapshot.banks[kind][index];
        if (!row) throw Error(kind + '[' + index + '] 데이터가 없습니다.');
        rows.push({ kind, index, row });
      }
    }
    if (!rows.length) throw Error('내보낼 레지스터 번호를 한 개 이상 입력하세요.');
    return rows;
  }

  function records(snapshot, fields) {
    const registers = { R: [], PR: [], SR: [] };
    for (const { kind, index, row } of selection(snapshot, fields)) {
      const record = { index, comment: row.c ?? '' };
      if (kind === 'PR') {
        record.initialized = row.init === true;
        // Do not make an uninitialized register appear to hold a zero pose.
        if (record.initialized) {
          record.representation = row.rep;
          if (row.rep === 'J') {
            if (!Array.isArray(row.j) || row.j.length !== 6 || !Array.from(row.j).every(Number.isFinite)) throw Error('PR[' + index + '] 관절 값이 잘못되었습니다.');
            record.joints = row.j.slice();
          } else if (row.rep === 'C') {
            if (!axes.every(a => Number.isFinite(row[a]))) throw Error('PR[' + index + '] 위치 값이 잘못되었습니다.');
            record.xyzWpr = axes.map(a => row[a]);
            record.config = row.cfg ?? null;
            if (row.vrConfigRaw != null) record.sourceConfigRaw = '0x' + row.vrConfigRaw.toString(16).padStart(8,'0');
          } else throw Error('PR[' + index + '] 좌표 형식을 알 수 없습니다.');
        }
      } else {
        if (kind === 'R' ? !Number.isFinite(row.v) : typeof row.v !== 'string') throw Error(kind + '[' + index + '] 값이 잘못되었습니다.');
        record.value = row.v;
      }
      registers[kind].push(record);
    }
    return registers;
  }

  function json(snapshot, fields) {
    const registers = records(snapshot, fields);
    return {
      name: 'registers-' + snapshot.source.capturedAt.slice(0, 10) + '.json',
      mime: 'application/json',
      content: JSON.stringify({
        format: 'fanuc-roboguide.registers', version: 1, source: snapshot.source,
        positionRegisterFrames: 'active-at-use', registers
      }, null, 2) + '\n'
    };
  }

  // CSV is for human comparison, not a controller restore format. Never emit
  // spreadsheet formulas from comments/SR. Numeric fields stay numbers.
  function cell(value) {
    if (typeof value === 'number') return String(value);
    const raw = String(value ?? '');
    const safe = /^[\s\u0000-\u001f]*[=+@\-＝＋＠－]/u.test(raw) || /^[\t\r\n]/.test(raw) ? "'" + raw : raw;
    return '"' + safe.replace(/"/g, '""') + '"';
  }

  function csv(snapshot, fields) {
    const data = records(snapshot, fields), src = snapshot.source;
    const joints = ['J1', 'J2', 'J3', 'J4', 'J5', 'J6'];
    const columns = ['X (mm)', 'Y (mm)', 'Z (mm)', 'W (deg)', 'P (deg)', 'R (deg)'];
    const lines = [[
      '레지스터', '설명', '형식', '값', ...columns, ...joints.map(j => j + ' (deg)'),
      'CONFIG', '기종', '캡처 시 UF', '캡처 시 UT', '캡처 시각 (UTC)'
    ]];
    const preview = [];
    for (const kind of kinds) for (const item of data[kind]) {
      const label = kind + '[' + item.index + ']';
      const type = kind === 'PR' ? (!item.initialized ? '미기록' : item.representation === 'J' ? '관절' : '직교')
        : kind === 'R' ? '수치' : '문자열';
      const blank = Array(6).fill('');
      lines.push([
        label, item.comment, type, item.value, ...(item.xyzWpr || blank), ...(item.joints || blank),
        item.sourceConfigRaw ? 'CONFIG 확인 필요 ('+item.sourceConfigRaw+')' : item.config, src.robotName, src.activeUF, src.activeUT, src.capturedAt
      ]);
      let value = JSON.stringify(item.value);
      if (kind === 'PR') {
        if (item.joints) value = item.joints.map((n, i) => joints[i] + ':' + n + '°').join('  ');
        else if (item.xyzWpr) value = item.xyzWpr.map((n, i) => axes[i].toUpperCase() + ':' + n + (i < 3 ? 'mm' : '°')).join('  ') +
          '\n  CONFIG: ' + (item.sourceConfigRaw ? '확인 필요 ('+item.sourceConfigRaw+')' : item.config || '없음');
        else value = '미기록';
      }
      preview.push(label + (item.comment ? ' ' + JSON.stringify(item.comment) : '') + '\n  ' + value);
    }
    return {
      name: 'registers-' + src.capturedAt.slice(0, 10) + '.csv', mime: 'text/csv;charset=utf-8',
      count: lines.length - 1, preview: preview.join('\n\n'),
      content: '\uFEFF' + lines.map(line => line.map(cell).join(',')).join('\r\n') + '\r\n'
    };
  }

  function literal(value, places, min, max, label) {
    if (!Number.isFinite(value) || value < min || value > max) throw Error(label + ': LS로 저장할 수 있는 숫자 범위를 벗어났습니다.');
    const text = value.toFixed(places);
    if (Number(text) !== value) throw Error(label + ': 소수 ' + places + '자리로 그대로 저장할 수 없습니다. JSON으로 저장하거나 원본 값을 확인하세요.');
    return text;
  }

  function point(row, index, label, uf, ut) {
    const dec = value => literal(value, 3, -99999.999, 99999.999, label);
    const lead = ['P[' + index + ']{', '   GP1:'];
    const tail = '    UF : ' + uf + ', UT : ' + ut + ',';
    if (row.rep === 'J') {
      if (!Array.isArray(row.j) || row.j.length !== 6 || !Array.from(row.j).every(Number.isFinite)) throw Error(label + ': GP1 6축 관절 값이 필요합니다.');
      const joint = n => 'J' + (n + 1) + ' = ' + dec(row.j[n]) + ' deg';
      return [...lead, tail, '    ' + [0, 1, 2].map(joint).join(', ') + ',', '    ' + [3, 4, 5].map(joint).join(', '), '};'];
    }
    if (row.rep !== 'C') throw Error(label + ': 지원되는 위치 형식은 직교 또는 6축 관절입니다.');
    if (row.vrConfigRaw!=null) throw Error(label+': 원본 CONFIG를 확인한 뒤 저장하세요. 값만 확인하려면 CSV 또는 JSON을 사용하세요.');
    const cfg = /^([NF]) +([UD]) +([TB]), *(-?\d+), *(-?\d+), *(-?\d+)$/.exec(typeof row.cfg === 'string' ? row.cfg.trim() : '');
    if (!cfg || cfg.slice(4).some(turn => !/^-?\d{1,2}$/.test(turn))) throw Error(label + ': FANUC CONFIG 값이 없거나 잘못되었습니다.');
    const config = cfg.slice(1, 4).join(' ') + ', ' + cfg.slice(4).map(Number).join(', ');
    const component = a => a.toUpperCase() + ' = ' + dec(row[a]) + (['x', 'y', 'z'].includes(a) ? ' mm' : ' deg');
    return [...lead, tail + " CONFIG : '" + config + "',",
      '    ' + axes.slice(0, 3).map(component).join(', ') + ',',
      '    ' + axes.slice(3).map(component).join(', '), '};'];
  }

  function frameNumber(text, min, max, label) {
    if (typeof text !== 'string' || !/^\d{1,2}$/.test(text.trim()) || Number(text) < min || Number(text) > max) {
      throw Error('PR 확인: ' + label + ' 번호를 ' + min + '~' + max + ' 범위에서 직접 선택하세요.');
    }
    return Number(text);
  }

  function ls(snapshot, fields, name, frame = {}) {
    const selected = selection(snapshot, fields);
    // Prefix avoids ready-to-start PNS/RSR names; also reject known same-name programs.
    name = name.trim().toUpperCase();
    if (!/^RG_[A-Z0-9_]{1,5}$/.test(name)) throw Error('프로그램 이름은 RG_로 시작하는 영문·숫자·밑줄 4~8자로 지정하세요.');
    if (snapshot.programNames.some(n => n.toUpperCase() === name)) throw Error(name + ' 프로그램이 이미 있습니다. 다른 이름을 사용하세요.');
    if (selected.some(s => s.kind === 'SR')) throw Error('SR이 선택되어 있습니다. SR 문자열은 CSV 또는 JSON에 저장하세요. .LS로 저장하려면 SR 선택을 지우세요.');
    const unset = selected.find(s => s.kind === 'PR' && s.row.init !== true);
    if (unset) throw Error('PR[' + unset.index + ']: 미기록 위치입니다. CSV 또는 JSON으로 저장하세요.');
    const hasPR = selected.some(s => s.kind === 'PR');
    const hasC = selected.some(s => s.kind === 'PR' && s.row.rep === 'C' && s.row.init);
    // These numbers describe temporary P points, not the PR's frame ownership.
    // Don't derive either from the frames currently selected in the simulator.
    const uf = hasPR ? frameNumber(frame.uf, 0, 9, 'UF') : null;
    const ut = hasPR ? frameNumber(frame.ut, 1, 10, 'UT') : null;
    const mn = [], pos = [];
    let indexP = 0;
    for (const { kind, index, row } of selected) {
      const label = kind + '[' + index + ']';
      if (kind === 'R') {
        const places = Number.isInteger(row.v) ? 0 : 6;
        let number = literal(row.v, places, -2147483648, 2147483647, label);
        if (places) number = number.replace(/0+$/, '');
        mn.push(label + '=' + number);
      } else {
        pos.push(...point(row, ++indexP, label, uf, ut));
        mn.push(label + '=P[' + indexP + ']');
      }
    }
    const stamp = snapshot.source.capturedAt.slice(2, 10) + ' TIME ' + snapshot.source.capturedAt.slice(11, 19);
    const header = [
      '/PROG  ' + name, '/ATTR', 'OWNER       = MNEDITOR;', 'COMMENT     = "VERIFY REG DATA";',
      'PROG_SIZE   = 0;', 'CREATE      = DATE ' + stamp + ';', 'MODIFIED    = DATE ' + stamp + ';',
      'FILE_NAME   = ;', 'VERSION     = 0;', 'LINE_COUNT  = ' + mn.length + ';', 'MEMORY_SIZE = 0;',
      'PROTECT     = READ_WRITE;', 'TCD:  STACK_SIZE = 0,', '      TASK_PRIORITY = 50,',
      '      TIME_SLICE = 0,', '      BUSY_LAMP_OFF = 0,', '      ABORT_REQUEST = 0,', '      PAUSE_REQUEST = 0;',
      'DEFAULT_GROUP = ' + (hasPR ? '1' : '*') + ',*,*,*,*;', 'CONTROL_CODE = 00000000 00000000;', '/MN'
    ];
    // One direct assignment per selected register. No motion, frames, I/O,
    // callbacks, implicit defaults, deletes, or writes to scratch registers.
    return {
      name: name + '.LS', mime: 'text/plain', count: selected.length, hasPR, hasC,
      content: [...header, ...mn.map((line, i) => String(i + 1).padStart(4) + ':  ' + line + ' ;'), '/POS', ...pos, '/END', ''].join('\r\n')
    };
  }

  // Experimental only. Never route arbitrary LS, saved programs or comments
  // through this path. The source consists exclusively of direct assignments.
  function experimentalTp(snapshot, fields, name, frame = {}) {
    const source = ls(snapshot, fields, name, frame);
    const selected = selection(snapshot, fields);
    const targets = selected.map(({kind,index}) => kind + '[' + index + ']');
    const instructions = [], positions = [];
    let n = 0;
    const checkFloat = (v, label) => {
      // The TP decoder prints only three decimals. An apparently identical
      // display value can still conceal a loss in the stored binary float.
      if (Math.fround(v) !== v) throw Error(label + ': .TP 변환 시 정밀도가 손실됩니다. CSV·JSON 또는 .LS를 사용하세요.');
    };
    selected.forEach(({kind,row}, i) => {
      const label = targets[i];
      let right;
      if (kind === 'R') {
        if (!Number.isInteger(row.v)) checkFloat(row.v, label);
        right = row.v < 0 ? '(' + row.v + ')' : String(row.v);
      } else {
        if (row.rep === 'J') {
          // Joint data is stored in float32 radians, not decimal degrees.
          row.j.forEach((v, j) => checkFloat(v * (Math.PI / 180), label + ' J' + (j + 1)));
        } else {
          axes.forEach(a => checkFloat(row[a], label + ' ' + a.toUpperCase()));
        }
        right = 'P[' + (++n) + ']';
        positions.push(...point(row, n, label, Number(frame.uf), Number(frame.ut)));
      }
      instructions.push((i + 1) + ':' + label + '=' + right + ';');
    });
    const refuse = () => { throw Error('실험용 .TP 재검사에서 원본과 다른 값이나 구성이 발견되어 저장을 중단했습니다.'); };
    const clean = result => {
      if (!Array.isArray(result.warnings) || result.warnings.length) throw Error('실험용 .TP 변환 경고가 있어 저장을 중단했습니다.');
      return result;
    };
    const { bytes } = clean(FanucTpCodec.lsToTp(source.content));
    if (!bytes?.length) refuse();
    const decoded = clean(FanucTpCodec.tpToLs(bytes)).ls;
    const group = source.hasPR ? '1,*,*,*,*' : '*,*,*,*,*';
    // Exact allowlist, not a permissive LS parse (which can default omitted
    // coordinates to zero). Check all lines and all positions including GP1,
    // UF/UT, CONFIG and units. Normalize only spacing and leading decimal zero.
    const compact = text => text.replace(/\s/g, '').replace(/=(-?)0\./g, '=$1.');
    const parts = /^\/PROG\s+(RG_[A-Z0-9_]{1,5})\r?\n\/ATTR\r?\n([^/]+)\/APPL\r?\n\/MN\r?\n([\s\S]*?)\/POS\r?\n([\s\S]*?)\/END\r?\n$/.exec(decoded);
    if (!parts || parts[1] + '.LS' !== source.name ||
        !compact(parts[2]).includes('DEFAULT_GROUP=' + group + ';') ||
        !compact(parts[2]).includes('LINE_COUNT=' + selected.length + ';') ||
        compact(parts[3]) !== compact(instructions.join('')) ||
        compact(parts[4]) !== compact(positions.join(''))) refuse();
    const roundTrip = clean(FanucTpCodec.lsToTp(decoded)).bytes;
    if (roundTrip.length !== bytes.length || !roundTrip.every((v, i) => v === bytes[i])) refuse();
    return {
      name: parts[1] + '.TP', mime: 'application/octet-stream', content: bytes,
      preview: decoded, count: selected.length, hasC: source.hasC, targets
    };
  }

  function open() {
    const snapshot = capture(RobotCtrl, Kinematics.getModel());
    App.openModal('레지스터 내보내기', `
      <div class="reg-export" id="reg-export">
        <div class="reg-export-quick"><button type="button" class="tb-btn" data-open-vr-direct>VR 바로 내보내기</button>
        <button type="button" class="tb-btn" data-open-vr>VR 백업 편집 · 실험용</button></div>
        <p>원본: <strong data-source-model></strong>. 이 창을 열었을 때의 값입니다.<br>
          옮길 번호만 입력하세요. 예: <code>1, 4-6</code></p>
        <div class="reg-export-grid">
          <label>수치 R (1–200)<input data-bank="R" placeholder="1, 4-6" autocomplete="off"></label>
          <label>위치 PR (1–100)<input data-bank="PR" autocomplete="off"></label>
          <label>문자열 SR (1–25)<input data-bank="SR" autocomplete="off"></label>
        </div>
        <div class="reg-export-quick" data-quick>
          <button type="button" class="tb-btn" data-all="R">R 전체</button>
          <button type="button" class="tb-btn" data-all="PR">기록된 PR</button>
          <button type="button" class="tb-btn" data-all="SR">SR 전체</button>
          <button type="button" class="tb-btn" data-clear>비우기</button>
        </div>
        <details>
          <summary>현재 레지스터 값 보기</summary>
          <label class="reg-export-inline">종류 <select data-catalog><option>R</option><option>PR</option><option>SR</option></select></label>
          <pre class="reg-export-catalog" data-values></pre>
        </details>
        <label class="reg-export-inline">파일 형식
          <select data-format>
            <option value="csv">대조표 .csv (R·PR·SR)</option>
            <option value="json">값·설명 보관 .json (R·PR·SR)</option>
            <option value="ls">검증용 .LS (R·PR)</option>
            <option value="tp">실험용 .TP · 실기 미검증 (R·PR)</option>
          </select>
        </label>
        <p data-csv-note>정품 ROBOGUIDE나 R796 없이 표로 확인할 수 있습니다. 펜던트에 로드하는 파일이 아닙니다. UF·UT는 캡처 시점의 설정이며 PR에 고정된 값이 아닙니다. 원문 보관에는 JSON을 사용하세요.</p>
        <div data-ls-options>
          <label class="reg-export-inline">프로그램 이름 <input data-name value="RG_DATA" maxlength="8" autocomplete="off" spellcheck="false"></label>
          <div class="reg-export-grid" data-frames hidden>
            <label>임시 P의 UF (0–9)<input data-uf inputmode="numeric" maxlength="2" autocomplete="off"></label>
            <label>임시 P의 UT (1–10)<input data-ut inputmode="numeric" maxlength="2" autocomplete="off"></label>
          </div>
          <p data-frame-note hidden>PR은 고정 UF/UT를 저장하지 않습니다. 선택한 PR 모두에 사용할 임시 P의 프레임을 직접 지정하세요. 원본 프레임을 모르면 .json으로 저장하세요. 프레임이 서로 다르면 나눠서 내보내세요. .LS는 실제 컨트롤러의 프레임 설정을 바꾸지 않습니다.</p>
          <p data-ls-note><strong>실기 호환성 미검증.</strong> .LS 직접 로드에는 R796이 필요합니다. 없으면 같은 구성의 FANUC 정식 컴파일러가 필요합니다.</p>
          <p data-tp-note hidden><strong>실험용 .TP · 생산 설비 사용 금지</strong><br>정품 컴파일러가 아닌 앱 내장 변환기를 사용합니다. 앱에서 다시 읽어 대조해도 실제 펜던트의 로드·실행 호환성은 보장되지 않습니다. 정밀도 손실이나 변환 경고가 있으면 파일 전체를 차단합니다.</p>
          <p>값만 변경하는 별도 프로그램이며 설명은 바꾸지 않습니다. PR은 같은 기종·GP1 6축·외부축 없음 조건에서만 검토하세요.</p>
        </div>
        <p data-json-note hidden>기록용 파일입니다. 펜던트에서 불러오는 .VR 백업이 아니며 기존 .TP 저장과 별개입니다.</p>
        <p class="reg-export-error" data-error role="alert" hidden></p>
        <div data-preview hidden>
          <p data-filename></p>
          <textarea class="modal-code" data-code readonly aria-label="내보낼 파일 미리보기"></textarea>
          <label class="reg-export-ack" data-target-row hidden><input type="checkbox" data-target-check>
            <span>생산 설비에서 사용하지 않고 검증에만 쓰며, 덮어쓸 대상이 정확히 다음 번호임을 확인했습니다: <strong data-targets></strong></span>
          </label>
          <label class="reg-export-ack" data-ack-row hidden><input type="checkbox" data-ack>
            <span>실행하면 선택한 번호의 기존 값이 덮어써집니다. 해당 슬롯을 쓰는 태스크가 없는 검증용 제어기에서 백업한 뒤 적용하고, 값과 PR 형식·CONFIG·UF/UT를 대조하기 전에는 운전에 사용하지 않겠습니다.</span>
          </label>
        </div>
      </div>`, `
      <button class="tb-btn" id="reg-export-preview">미리보기</button>
      <button class="tb-btn accent-btn" id="reg-export-save" disabled>파일 저장</button>
      <button class="tb-btn" onclick="App.closeModal()">닫기</button>`);
    const root = document.getElementById('reg-export');
    const get = selector => root.querySelector(selector);
    get('[data-source-model]').textContent = snapshot.source.robotName;
    get('[data-open-vr-direct]').onclick = RegisterVrDirect.open;
    get('[data-open-vr]').onclick = () => RegisterVrExport.open(snapshot);
    const btn = document.getElementById('reg-export-save');
    const format = get('[data-format]'), ack = get('[data-ack]');
    const targetCheck = get('[data-target-check]');
    let prepared = null;

    function allowed() {
      return !!prepared && (!prepared.hardware || ack.checked) && (!prepared.targets || targetCheck.checked);
    }

    function fields() { return Object.fromEntries(kinds.map(k => [k, get('[data-bank="' + k + '"]').value])); }
    function setVisibility() {
      const hardware = format.value === 'ls' || format.value === 'tp';
      get('[data-ls-note]').hidden = format.value !== 'ls';
      get('[data-tp-note]').hidden = format.value !== 'tp';
      const frames = hardware && fields().PR.trim() !== '';
      get('[data-ls-options]').hidden = !hardware;
      get('[data-json-note]').hidden = format.value !== 'json';
      get('[data-csv-note]').hidden = format.value !== 'csv';
      get('[data-quick]').hidden = hardware;
      get('[data-frames]').hidden = !frames;
      get('[data-frame-note]').hidden = !frames;
    }
    function invalidate() {
      prepared = null;
      ack.checked = targetCheck.checked = false;
      btn.disabled = true;
      get('[data-preview]').hidden = true;
      get('[data-error]').hidden = true;
      setVisibility();
    }
    function browse() {
      const kind = get('[data-catalog]').value;
      const lines = Object.entries(snapshot.banks[kind]).map(([i, row]) => {
        const pos = row.rep === 'J' && Array.isArray(row.j) ? row.j : axes.map(a => row[a]);
        const value = kind === 'PR' ? (row.init ? (row.rep === 'J' ? 'JNT ' : 'XYZWPR ') + pos.join(', ') : '미기록') : JSON.stringify(row.v);
        return kind + '[' + i + '] ' + (row.c ? String(row.c) + ': ' : '') + value;
      });
      get('[data-values]').textContent = lines.join('\n') || '데이터 없음';
    }
    root.addEventListener('input', event => {
      if (event.target === ack || event.target === targetCheck) { btn.disabled = !allowed(); return; }
      if (event.target.matches('[data-bank],[data-name],[data-uf],[data-ut],[data-format]')) invalidate();
    });
    get('[data-quick]').addEventListener('click', event => {
      const key = event.target.dataset.all;
      if (event.target.hasAttribute('data-clear')) {
        root.querySelectorAll('[data-bank]').forEach(input => { input.value = ''; });
      } else if (kinds.includes(key)) {
        const numbers = Object.keys(snapshot.banks[key]).filter(i => key !== 'PR' || snapshot.banks[key][i].init === true);
        get('[data-bank="' + key + '"]').value = numbers.length === limits[key] ? '1-' + limits[key] : numbers.join(',');
        if (!numbers.length) {
          invalidate();
          get('[data-error]').textContent = key + ': 기록된 값이 없습니다.';
          get('[data-error]').hidden = false;
          return;
        }
      } else return;
      invalidate();
    });
    format.addEventListener('change', invalidate);
    get('[data-catalog]').addEventListener('change', browse);
    get('details').addEventListener('toggle', browse);
    document.getElementById('reg-export-preview').onclick = () => {
      invalidate();
      try {
        const f = fields();
        const file = ({csv, json, ls, tp: experimentalTp})[format.value](snapshot, f, get('[data-name]').value, {
          uf: get('[data-uf]').value, ut: get('[data-ut]').value
        });
        const hardware = format.value === 'ls' || format.value === 'tp';
        get('[data-filename]').textContent = file.name + (file.count ? ' · ' + file.count + (hardware ? '개 수정 명령' : '개 대조') : '') +
          (file.targets ? ' · 실험용 TP를 앱에서 다시 읽은 내용 (실기 미검증)' : '') +
          (file.hasC ? ' · 직교 PR: 대상에서 UF:F / UT:F 및 CONFIG 대조 필수' : '');
        get('[data-code]').value = file.preview || file.content;
        get('[data-preview]').hidden = false;
        get('[data-ack-row]').hidden = !hardware;
        get('[data-target-row]').hidden = !file.targets;
        get('[data-targets]').textContent = file.targets?.join(', ') || '';
        prepared = { ...file, hardware };
        btn.disabled = prepared.hardware;
        get('[data-preview]').scrollIntoView({ block: 'nearest' });
      } catch (error) {
        const tip = get('[data-error]');
        tip.textContent = error.message;
        tip.hidden = false;
        tip.scrollIntoView({ block: 'nearest' });
      }
    };
    btn.onclick = () => {
      if (!allowed()) return;
      const url = URL.createObjectURL(new Blob([prepared.content], { type: prepared.mime }));
      const link = document.createElement('a');
      link.href = url; link.download = prepared.name;
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      App.logEvent('레지스터 파일 다운로드: ' + prepared.name);
    };
    setVisibility();
  }

  return { open, capture, selection, indices, json, csv, ls, experimentalTp };
})();
