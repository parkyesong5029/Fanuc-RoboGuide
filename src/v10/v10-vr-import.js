/* Read controller register backups into the offline simulator only.
   The bounded wrapper/structure reader is shared with the VR backup editor. */
const RegisterVrImport = (() => {
  'use strict';
  const formats = {
    R: {name:'NUMREG.VR',width:17},
    PR:{name:'POSREG.VR',width:10}
  };
  const axes = ['x','y','z','w','p','r'];
  const emptyAxis = 0x7fffffff, rad = Math.PI / 180;
  const cfgs = {0:'N D B, 0, 0, 0', 48:'N U T, 0, 0, 0'};
  const extEmpty = [0x10,0xff,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0x10,0,0x10,0];

  function decode(bytes) {
    const {raw,kind,d,count,start,stride,extendedAt}=RegisterVrExport.decodeBackup(bytes);
    const f={...formats[kind],count,start,stride}, rows=[];
    for (let i=0; i<f.count; i++) {
      const o = f.start+i*f.stride, index = i+1;
      const fail = message => { throw Error(kind+'['+index+']: '+message); };
      const field = raw.subarray(o,o+f.width);
      const end = field.indexOf(0), text = end < 0 ? field : field.subarray(0,end);
      if ((kind==='R'&&end<0)||text.some(n=>n<32||n>126)) fail('이 코멘트 인코딩을 지원하지 않습니다.');
      const c = String.fromCharCode(...text);
      if (kind==='R') {
        const tag = raw[o+17];
        if (![1,3].includes(tag)||raw[o+18]||raw[o+19]) fail('지원하지 않는 수치 레지스터 유형입니다.');
        const v = tag===1 ? d.getInt32(o+20) : d.getFloat32(o+20);
        if (!Number.isFinite(v)) fail('유한한 수치가 아닙니다.');
        rows.push({c,v});
        continue;
      }

      if (extendedAt!==null) {
        const ext=extendedAt+i*20;
        if (!extEmpty.every((v,j)=>raw[ext+j]===v)) fail('확장 코멘트 형식을 지원하지 않습니다.');
      }
      const compact=extendedAt===null;
      let layout;
      try {layout=RegisterVrExport.prLayout(d,o,compact);}
      catch (error) {fail(error.message);}
      const {cart,joint,meta}=layout;
      const storedCfg = d.getUint32(o+52);
      const flags = axes.map((_,k)=>d.getUint32(o+28+k*4)===emptyAxis);
      const row = {c,init:false,rep:'C',x:0,y:0,z:0,w:0,p:0,r:0,cfg:'N U T, 0, 0, 0',j:Array(6).fill(0)};
      const opaque=compact&&cart&&((meta===1&&storedCfg===4)||(meta===0&&storedCfg===0x31));
      if (flags.every(Boolean)&&cart&&(storedCfg===0||opaque)) {
        rows.push(row);
        continue;
      }
      const values = axes.map((_,k)=>d.getFloat32(o+28+k*4));
      if (!values.every(Number.isFinite)) fail('PR 위치 값이 손상되었거나 일부 축이 누락되었습니다.');
      if ((cart&&!opaque&&!Object.hasOwn(cfgs,storedCfg))||(joint&&storedCfg!==0))
        fail('지원하지 않는 CONFIG 또는 회전수입니다. 값을 추정하지 않았습니다.');
      row.init = true;
      if (joint) {
        row.rep = 'J';
        row.j = values.map(v=>v/rad);
      } else {
        row.cfg = opaque ? null : cfgs[storedCfg];
        if (opaque) row.vrConfigRaw=storedCfg;
        axes.forEach((a,k)=>{row[a]=values[k];});
      }
      rows.push(row);
    }
    return {kind,name:f.name,rows};
  }

  const display = v => Object.is(v,-0) ? '-0' : String(v);
  const live = (rc,kind) => kind==='R' ? rc.regs : rc.pregs;
  const same = (a,b) => {
    if (Object.is(a,b)) return true;
    if (!a||!b||typeof a!=='object'||typeof b!=='object') return false;
    const keys=Object.keys(a);
    return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]));
  };
  function requireStopped(rc) {
    if (rc.state.progStatus!=='ABORTED'||rc.state.busy||rc.activeJog||rc.manual)
      throw Error('시뮬레이션 프로그램과 이동을 중지한 다음 적용하세요.');
  }
  // Check every affected bank before writing any entries. Other banks, the
  // active model, motion, programs, I/O, UF and UT are not modified.
  function replace(rc, sets, expected) {
    requireStopped(rc);
    const targets = sets.map((set,k)=>{
      const bank = live(rc,set.kind);
      const previous = set.rows.map((_,i)=>{
        const row = bank?.[i+1];
        if (!row||typeof row!=='object') throw Error('현재 레지스터 구성이 파일과 일치하지 않습니다.');
        if (expected && !same(row,expected[k].rows[i])) throw Error('레지스터가 바뀌어 이전 상태를 다시 덮어쓰지 않았습니다.');
        return structuredClone(row);
      });
      return {bank,previous,kind:set.kind,rows:structuredClone(set.rows)};
    });
    for (const t of targets) t.rows.forEach((row,i)=>{t.bank[i+1]=row;});
    return targets.map(t=>({kind:t.kind,rows:t.previous}));
  }

  function previewLine(kind,row,index) {
    const value = kind==='R' ? display(row.v) : !row.init ? '미기록' : row.rep==='J'
      ? 'J1–J6 (°) = '+row.j.map(display).join(', ')
      : 'XYZWPR (mm/°) = '+axes.map(a=>display(row[a])).join(', ')+' · '+(row.vrConfigRaw == null ? row.cfg : 'CONFIG 확인 필요 (원본 0x'+row.vrConfigRaw.toString(16).padStart(8,'0')+')');
    return kind+'['+index+']'+(row.c?' : '+row.c:'')+'  |  '+value;
  }

  function open() {
    App.openModal('R·PR VR 가져오기', `
      <div class="reg-export" id="reg-vr-import">
        <p>USB에 저장한 <strong>NUMREG.VR</strong>(R), <strong>POSREG.VR</strong>(PR)을 한 개씩 또는 함께 선택하세요. 파일은 이 기기에서만 읽습니다.</p>
        <label class="reg-export-inline">USB 백업 파일 <input type="file" accept=".vr,.VR,application/octet-stream" multiple data-imp-files></label>
        <p data-imp-status role="status">파일을 고르면 바로 미리보기가 열립니다.</p>
        <p class="reg-export-error" data-imp-error role="alert" hidden></p>
        <div data-imp-preview hidden>
          <label class="reg-export-inline">미리볼 종류 <select data-imp-kind></select></label>
          <textarea class="modal-code" data-code data-imp-values readonly aria-label="가져올 레지스터 값과 코멘트"></textarea>
          <p><strong>파일에 들어 있는 번호만 시뮬레이터에서 교체합니다.</strong> 백업의 빈 PR은 미기록으로 바뀝니다. 프로그램, UF·UT, 실제 로봇과 USB 원본은 변경하지 않습니다.</p>
          <p data-imp-config-note hidden>일부 PR은 좌표와 코멘트는 확인할 수 있지만 CONFIG 해석은 확인되지 않았습니다. 펜던트에서 해당 PR의 CONFIG를 대조해 시뮬레이터의 POSITION → CONF에 입력하기 전까지 이 위치의 이동과 새 실기용 파일 생성은 차단합니다. VR 바로 내보내기의 원본 보존은 미확인 좌표와 CONFIG를 바꾸지 않습니다.</p>
          <p data-imp-pr-note hidden>PR을 사용하기 전에 원본 장비와 현재 시뮬레이터의 로봇 기종 및 UF·UT를 대조하세요. VR에서는 이 설정을 가져오지 않습니다.</p>
          <label class="reg-export-ack"><input type="checkbox" data-imp-ack><span>미리보기와 교체 범위를 확인했습니다.</span></label>
        </div>
      </div>`, `
      <button type="button" class="tb-btn" id="reg-vr-import-undo" hidden>가져오기 취소</button>
      <button type="button" class="tb-btn accent-btn" id="reg-vr-import-apply" disabled>시뮬레이터에 적용</button>
      <button type="button" class="tb-btn" onclick="App.closeModal()">닫기</button>`);
    const root=document.getElementById('reg-vr-import'), get=k=>root.querySelector('[data-imp-'+k+']');
    const apply=document.getElementById('reg-vr-import-apply'), undo=document.getElementById('reg-vr-import-undo');
    const showError=e=>{get('error').textContent=e.message;get('error').hidden=false;};
    const ack=get('ack'), selector=get('kind'), preview=get('preview'), status=get('status'), input=get('files');
    let version=0, prepared=null, previous=null, applied=null, model=null, oldSource=null;
    const refresh=message=>{RobotCtrl.saveNow();TP.requestRender();App.logEvent(message);};
    const draw=()=>{
      const set=prepared?.find(x=>x.kind===selector.value);
      if (!set) return;
      const area=get('values');
      area.value=set.rows.map((row,i)=>previewLine(set.kind,row,i+1)).join('\n');
      area.scrollTop=area.scrollLeft=0;
    };
    input.onchange=async()=>{
      const stamp=++version, files=Array.from(input.files);
      prepared=null; ack.checked=false; preview.hidden=get('error').hidden=apply.disabled=true; apply.hidden=false;
      const active=()=>stamp===version&&root.isConnected&&root.closest('.modal-backdrop')?.classList.contains('open');
      status.textContent=files.length?'USB 백업을 읽는 중…':'파일을 고르면 바로 미리보기가 열립니다.';
      if (!files.length) return;
      try {
        if (files.length>2||files.some(f=>!/\.vr$/i.test(f.name)||f.size<9||f.size>65536))
          throw Error('65,536바이트 이하의 .VR 파일을 최대 두 개 선택하세요.');
        const buffers=await Promise.all(files.map(f=>f.arrayBuffer()));
        if (!active()) return;
        const sets=buffers.map((buffer,i)=>{
          try {const bytes=new Uint8Array(buffer);return {...decode(bytes),bytes};}
          catch (error) {throw Error(files[i].name+' · '+error.message);}
        });
        if (new Set(sets.map(x=>x.kind)).size!==sets.length) throw Error('같은 종류의 백업이 두 개입니다. R과 PR을 한 개씩 선택하세요.');
        sets.sort((a,b)=>a.kind.length-b.kind.length);
        prepared=sets;
        selector.replaceChildren(...sets.map(x=>new Option(x.name+' · '+x.rows.length+'개',x.kind)));
        get('pr-note').hidden=!sets.some(x=>x.kind==='PR');
        get('config-note').hidden=!sets.some(x=>x.kind==='PR'&&x.rows.some(row=>row.vrConfigRaw!=null));
        status.textContent='교체 범위: '+sets.map(x=>x.kind+'[1–'+x.rows.length+']').join(' · ');
        preview.hidden=false;
        draw();
      } catch (error) {
        if (!active()) return;
        status.textContent='가져오지 않았습니다.';
        showError(error);
      }
    };
    selector.onchange=draw;
    ack.onchange=()=>{apply.disabled=!prepared||!ack.checked;};
    apply.onclick=()=>{
      if (!prepared||!ack.checked) return;
      try {
        get('error').hidden=true;
        const old=replace(RobotCtrl,prepared);
        previous=old; applied=prepared; model=RobotCtrl.state.robotModel;
        const pr=applied.find(x=>x.kind==='PR');
        oldSource=pr?RegisterVrDirect.getPrSource():null;
        if(pr)RegisterVrDirect.setPrSource(pr.bytes);
        status.textContent=applied.map(x=>x.kind+' '+x.rows.length+'개').join(' · ')+' 가져오기 완료';
        prepared=null; input.value=''; ack.checked=false; preview.hidden=apply.hidden=apply.disabled=true;
        undo.hidden=false;
        refresh(status.textContent);
      } catch (error) {showError(error);}
    };
    undo.onclick=()=>{
      if (!previous) return;
      try {
        if (RobotCtrl.state.robotModel!==model) throw Error('로봇 기종이 변경되어 되돌릴 수 없습니다.');
        replace(RobotCtrl,previous,applied);
        if(applied.some(x=>x.kind==='PR'))RegisterVrDirect.setPrSource(oldSource);
        ++version; previous=applied=prepared=oldSource=null; input.value=''; ack.checked=false;
        preview.hidden=undo.hidden=get('error').hidden=apply.disabled=true;
        apply.hidden=false;
        status.textContent='가져오기 전의 레지스터로 복구했습니다.';
        refresh(status.textContent);
      } catch (error) {showError(error);}
    };
    root.closest('.modal-body').scrollTop=0;
  }

  return {decode,open};
})();
