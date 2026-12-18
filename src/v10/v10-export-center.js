/* One offline download for a set of independently generated FANUC files.
   The ZIP writer uses stored entries so every selected file is byte-identical
   to its standalone export. It never writes to a controller or USB device. */
const ExportCenter = (() => {
  'use strict';
  const encoder=new TextEncoder();
  const asciiName=/^[A-Za-z0-9_$-]{1,36}\.(?:TP|LS|VR)$/i;

  function checksum(bytes) {
    let crc=-1;
    for (const b of bytes) {
      crc^=b;
      for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
    }
    return (crc^-1)>>>0;
  }

  function zip(files) {
    if(files.length<2||files.length>4)throw Error('ZIP에는 2~4개 파일만 넣을 수 있습니다.');
    const names=new Set();
    const list=files.map(file=>{
      if(!asciiName.test(file.name)||names.has(file.name.toUpperCase()))
        throw Error('중복 또는 지원하지 않는 파일 이름입니다.');
      names.add(file.name.toUpperCase());
      if(!(file.bytes instanceof Uint8Array)||!file.bytes.length||file.bytes.length>16*1024*1024)
        throw Error(file.name+' 크기가 지원 범위를 벗어납니다.');
      return {...file,encoded:encoder.encode(file.name),crc:checksum(file.bytes)};
    });
    const offset=list.reduce((n,f)=>n+30+f.encoded.length+f.bytes.length,0);
    const central=list.reduce((n,f)=>n+46+f.encoded.length,0);
    const b=new Uint8Array(offset+central+22),d=new DataView(b.buffer);
    const u16=(o,x)=>d.setUint16(o,x,true),u32=(o,x)=>d.setUint32(o,x,true);
    let p=0,c=offset;
    for(const f of list){
      const n=f.encoded.length,bytes=f.bytes.length;
      u32(p,0x04034b50);u16(p+4,20);u16(p+12,33);u32(p+14,f.crc);u32(p+18,bytes);u32(p+22,bytes);u16(p+26,n);
      b.set(f.encoded,p+30);b.set(f.bytes,p+30+n);
      u32(c,0x02014b50);u16(c+4,20);u16(c+6,20);u16(c+14,33);u32(c+16,f.crc);
      u32(c+20,bytes);u32(c+24,bytes);u16(c+28,n);u32(c+42,p);b.set(f.encoded,c+46);
      p+=30+n+bytes;c+=46+n;
    }
    u32(c,0x06054b50);u16(c+8,list.length);u16(c+10,list.length);u32(c+12,central);u32(c+16,offset);
    return b;
  }

  function prepare(opts) {
    const files=[], warnings=[];
    let ls=null;
    if(opts.wantLS||opts.wantTP){
      if(!opts.program||!asciiName.test(opts.program+'.LS')||!Object.hasOwn(RobotCtrl.programs,opts.program))
        throw Error('내보낼 프로그램을 선택하세요.');
      ls=App.exportLS(opts.program);
      if(!ls)throw Error('선택한 프로그램을 읽지 못했습니다.');
    }
    if(opts.wantLS)files.push({name:opts.program+'.LS',bytes:encoder.encode(ls),preview:ls});
    if(opts.wantTP){
      try{
        const result=FanucTpCodec.lsToTp(ls);
        if(!result.bytes?.length)throw Error('변환 결과가 비어 있습니다.');
        files.push({name:opts.program+'.TP',bytes:result.bytes});
        if(Array.isArray(result.warnings))warnings.push(...result.warnings.map(String));
      }catch(error){throw Error('.TP 변환 실패: '+error.message);}
    }
    if(opts.wantVR){
      if(!opts.wantR&&!opts.wantPR)throw Error('VR에 포함할 R 또는 PR을 선택하세요.');
      const snap=RegisterExport.capture(RobotCtrl,Kinematics.getModel());
      if(opts.wantR)files.push(RegisterVrDirect.encode('R',snap));
      if(opts.wantPR)files.push(opts.jointOnly ? RegisterVrDirect.encodeJointOnly(snap)
        : opts.source ? RegisterVrDirect.encodePreservedPr(opts.source,snap) : RegisterVrDirect.encode('PR',snap));
    }
    if(!files.length)throw Error('TP, LS, VR 중 하나 이상 선택하세요.');
    return {
      files,warnings,
      output:files.length===1 ? files[0] : {
        name:(ls&&opts.program ? opts.program : 'ROBOGUIDE')+'-EXPORT.zip', bytes:zip(files), mime:'application/zip'
      }
    };
  }

  function open(){
    App.openModal('내보내기', `
      <div class="reg-export" id="rg-export-center">
        <div class="reg-export-quick export-center-formats" role="group" aria-label="내보낼 형식">
          <label class="reg-export-ack"><input type="checkbox" data-x-tp><span><b>TP</b> 바이너리</span></label>
          <label class="reg-export-ack"><input type="checkbox" data-x-ls><span><b>LS</b> 프로그램 원문</span></label>
          <label class="reg-export-ack"><input type="checkbox" data-x-vr><span><b>VR</b> 레지스터</span></label>
        </div>
        <div data-x-program-box hidden>
          <label class="reg-export-inline">프로그램 <select data-x-program></select></label>
        </div>
        <div class="export-center-vr" data-x-vr-box hidden>
          <div class="reg-export-quick" role="group" aria-label="VR 레지스터">
            <label class="reg-export-ack"><input type="checkbox" data-x-r><span>수치 R (NUMREG.VR)</span></label>
            <label class="reg-export-ack"><input type="checkbox" data-x-pr checked><span>위치 PR (POSREG.VR)</span></label>
          </div>
          <label class="reg-export-inline" data-x-pr-label>PR 저장 방식 <select data-x-mode>
            <option value="joint">조인트+코멘트만</option><option value="full">PR 전체</option>
          </select></label>
          <div data-x-source-box hidden>
            <p data-x-source-note></p>
            <label class="reg-export-inline">원본 POSREG 선택 <input type="file" data-x-source accept=".vr,.VR,application/octet-stream"></label>
            <button class="tb-btn" type="button" data-x-clear hidden>원본 사용 해제</button>
          </div>
        </div>
        <p>파일 한 개는 그대로, 여러 개는 ZIP 한 개로 저장합니다. ZIP은 풀어서 개별 파일을 사용하세요.</p>
        <p class="reg-export-error" role="alert" data-x-error hidden></p>
        <div data-x-review hidden>
          <p data-x-output></p><ul data-x-files></ul>
          <details data-x-ls-view hidden><summary>LS 원문 보기</summary><textarea class="modal-code" data-code data-x-ls-text readonly aria-label="LS 원문"></textarea></details>
          <details data-x-warn hidden><summary data-x-warn-count></summary><ul data-x-warn-list></ul></details>
          <label class="reg-export-ack" data-x-ack-row hidden><input type="checkbox" data-x-ack><span data-x-ack-text></span></label>
        </div>
      </div>`, `
      <button class="tb-btn" type="button" data-x-preview>미리보기</button>
      <button class="tb-btn accent-btn" type="button" data-x-save disabled>선택 파일 저장</button>
      <button class="tb-btn" type="button" onclick="App.closeModal()">닫기</button>`);
    const root=document.getElementById('rg-export-center'),get=k=>root.querySelector('[data-x-'+k+']');
    const picker=document.querySelector('[data-x-preview]'),save=document.querySelector('[data-x-save]');
    const program=get('program'), mode=get('mode'), ack=get('ack'), sourceInput=get('source');
    const names=Object.keys(RobotCtrl.programs).filter(n=>asciiName.test(n+'.LS')).sort();
    program.replaceChildren(...(names.length?names.map(n=>new Option(n,n)):[new Option('프로그램 없음','')]));
    if(names.includes(RobotCtrl.state.selProg))program.value=RobotCtrl.state.selProg;
    let source=RegisterVrDirect.getPrSource(), rev=0, pending=false, sourceError='', prepared=null;
    const selected=k=>get(k).checked;
    const options=()=>({program:program.value,wantTP:selected('tp'),wantLS:selected('ls'),wantVR:selected('vr'),
      wantR:selected('r'),wantPR:selected('pr'),jointOnly:mode.value==='joint',source});
    function error(message){get('error').textContent=message;get('error').hidden=!message;}
    function redraw(){
      const o=options(),full=o.wantVR&&o.wantPR&&!o.jointOnly;
      get('program-box').hidden=!(o.wantTP||o.wantLS);
      get('vr-box').hidden=!o.wantVR;
      get('pr-label').hidden=!o.wantVR||!o.wantPR;
      get('source-box').hidden=!full;
      get('clear').hidden=!source&&!pending&&!sourceError;
      get('source-note').textContent=pending?'POSREG 원본을 읽고 있습니다.':source
        ?'USB 원본의 CONFIG를 유지합니다. 시뮬레이터 값은 다시 불러오지 않습니다.'
        :'원본 보존이 필요하면 같은 장비의 POSREG.VR을 지정하세요.';
      get('review').hidden=true;ack.checked=false;prepared=null;save.disabled=true;
      picker.disabled=!(o.wantTP||o.wantLS||o.wantVR)||(full&&(pending||!!sourceError));
      error(full?sourceError:'');
    }
    root.addEventListener('change',event=>{
      if(event.target===ack)save.disabled=!prepared||(prepared.needsAck&&!ack.checked);
      else if(event.target!==sourceInput)redraw();
    });
    get('clear').onclick=()=>{++rev;source=null;pending=false;sourceError='';sourceInput.value='';redraw();};
    sourceInput.onchange=async()=>{
      const file=sourceInput.files[0],stamp=++rev;
      if(!file)return;
      source=null;sourceError='';pending=true;redraw();
      try{
        if(!/\.vr$/i.test(file.name)||file.size<9||file.size>65536)throw Error('같은 장비의 POSREG.VR을 선택하세요.');
        const bytes=new Uint8Array(await file.arrayBuffer());
        if(RegisterVrImport.decode(bytes).kind!=='PR')throw Error('위치 레지스터 POSREG.VR만 원본으로 지정할 수 있습니다.');
        if(stamp===rev&&root.isConnected)source=bytes;
      }catch(e){if(stamp===rev&&root.isConnected)sourceError=e.message;}
      if(stamp===rev&&root.isConnected){pending=false;redraw();}
    };
    function list(el,entries){
      el.replaceChildren(...entries.map(s=>{const li=document.createElement('li');li.textContent=s;return li;}));
    }
    picker.onclick=()=>{
      redraw();
      if(picker.disabled)return;
      try{
        const o=options(), plan=prepare(o);
        const ls=plan.files.find(f=>f.name.endsWith('.LS'));
        get('output').textContent=plan.output.name+(plan.files.length>1?' · '+plan.files.length+'개 파일':'');
        list(get('files'), plan.files.map(f=>f.name+(f.jointOnly
          ?' · 조인트 '+f.jointCount+'개 · 직교 '+f.omittedCount+'개 코멘트만 (위치 미기록)'
          :f.original?' · 원본 CONFIG 유지':f.rows?' · '+f.rows.length+'개 전체 복원':'')));
        get('ls-view').hidden=!ls;
        get('ls-text').value=ls?.preview??'';
        get('warn').hidden=plan.warnings.length===0;
        get('warn-count').textContent='TP 변환 참고 사항 '+plan.warnings.length+'건';
        list(get('warn-list'),plan.warnings);
        const review=[];
        if(o.wantTP)review.push('TP는 앱의 기존 변환기로 만들며 실기 호환을 보장하지 않습니다. 변환 참고 사항을 확인했습니다.');
        if(o.wantVR)review.push('VR을 실제 장비에서 로드하면 해당 레지스터 전체가 교체됩니다.'+
          (o.wantPR&&o.jointOnly?' 직교 PR의 위치는 미기록으로 바뀝니다.':'')+
          (o.wantPR&&!o.jointOnly&&o.source?' 원본은 같은 제어기의 백업입니다.':''));
        get('ack-row').hidden=review.length===0;
        get('ack-text').textContent=review.join(' ')+' 검증용 장비에만 사용합니다.';
        prepared={...plan,needsAck:review.length>0};
        get('review').hidden=false;
        save.disabled=prepared.needsAck;
        get('review').scrollIntoView({block:'nearest'});
      }catch(e){error(e.message);get('error').scrollIntoView({block:'nearest'});}
    };
    save.onclick=()=>{
      if(!prepared||(prepared.needsAck&&!ack.checked))return;
      const f=prepared.output,url=URL.createObjectURL(new Blob([f.bytes],{type:f.mime??'application/octet-stream'}));
      const a=document.createElement('a');a.href=url;a.download=f.name;document.body.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),4000);
      App.logEvent('다운로드 요청: '+f.name);
    };
    root.closest('.modal-body').scrollTop=0;
    redraw();
  }

  return {open,prepare,zip};
})();
