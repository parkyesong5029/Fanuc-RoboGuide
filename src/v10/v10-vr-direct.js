/* Clean reconstruction of the observed 200 R / 100 PR, single-group layout.
   No uploaded backup, comments, register numbers/values, or poses are embedded.
   Geometry, register loading and config have not been tested in a FANUC runtime. */
const RegisterVrDirect = (() => {
  'use strict';
  const formats = {
    R: {count:200,start:57,stride:28,size:5676,name:'NUMREG.VR',key:'NUMREG',max:'MAXREGNUM',type:3,descriptor:0x202602},
    PR:{count:100,start:61,stride:92,size:11301,name:'POSREG.VR',key:'POSREG',max:'MAXPREGNUM',type:4,descriptor:0x402502}
  };
  const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
  const str=(b,o,s)=>{for(let i=0;i<s.length;i++)b[o+i]=s.charCodeAt(i);};
  const hex=(b,o,s)=>{for(let i=0;i<s.length;i+=2)b[o+i/2]=Number.parseInt(s.slice(i,i+2),16);};
  const bits=(d,o)=>d.getUint32(o);
  const qnan=0x7fffffff;
  const radians=Math.PI/180;
  const cAxes=['x','y','z','w','p','r'];
  const commentWidths={R:17,PR:10};
  const commentLimits={R:16,PR:10};

  function writeComment(kind,b,o,comment,fail){
    const value=comment??'';
    if(typeof value!=='string'||/[\x00-\x1f\x7f-\uffff]/.test(value)){
      fail('코멘트는 영문·숫자·ASCII 기호만 저장할 수 있어요. 글자를 바꾸거나 생략하지 않았습니다.');
    }
    if(value.length>commentLimits[kind]){
      fail('코멘트가 '+commentLimits[kind]+'자보다 길어요. 잘라서 저장하지 않습니다.');
    }
    // New bank bytes are zero initialized. R reserves a terminator; the
    // observed legacy PR field also permits an exact 10-byte record.
    str(b,o,value);
    return value;
  }

  function readComment(kind,b,o){
    let end=o;
    while(end<o+commentWidths[kind]&&b[end]!==0)end++;
    return String.fromCharCode(...b.subarray(o,end));
  }

  function layout(kind) {
    const f=formats[kind];
    if(!f)throw Error('지원하지 않는 레지스터 종류입니다.');
    const b=new Uint8Array(f.size),d=view(b),end=f.start+f.count*f.stride;
    hex(b,0,'41cefd');str(b,3,'*'+f.key+'*');
    d.setUint16(14,0x0040);d.setUint16(16,f.type);
    str(b,23,'\xfc$$VERSION\0');hex(b,34,'001000000e5a1f');
    str(b,41,'\xfc$'+f.key+'\0');d.setUint32(49,f.descriptor);
    if(kind==='R'){
      d.setUint16(53,f.count);d.setUint16(55,f.stride);
    }else{
      d.setUint16(53,1);d.setUint16(55,f.count*f.stride+4);
      d.setUint16(57,f.count);d.setUint16(59,f.stride);
    }
    const max='\xfc$'+f.max+'\0';str(b,end,max);
    const tail=end+max.length;hex(b,tail,'0010fd');d.setUint32(tail+3,f.count);
    if(kind==='PR'){
      const at=tail+7;str(b,at,'\xfc$EXPPREGCMT\0');hex(b,at+13,'3f1002');
      d.setUint16(at+16,f.count);d.setUint16(at+18,20);
      for(let k=0;k<f.count;k++)hex(b,at+20+20*k,'10ff000000000000000000000000000010001000');
    }
    return b;
  }

  function requireFloat(x,fail) {
    const asFloat=Math.fround(x);
    if(!Number.isFinite(x)||!Number.isFinite(asFloat)||(x!==0&&asFloat===0))fail('32비트 실수로 저장할 수 없는 값입니다.');
    return asFloat;
  }

  function config(value,fail) {
    // Limit Cartesian config to the two four-byte patterns seen in this
    // POSREG layout. TP config patterns are not an independent VR reference.
    const cfg=String(value??'').trim().replace(/\s*,\s*/g,',').replace(/\s+/g,' ');
    if(cfg==='N D B,0,0,0')return 0x00;
    if(cfg==='N U T,0,0,0')return 0x30;
    fail('이 파일에서 확인한 직교 CONFIG(N D B 또는 N U T, 회전수 0)만 지원해요. 다른 자세를 추정해서 저장하지 않습니다.');
  }

  function encode(kind,snapshot) {
    const f=formats[kind], b=layout(kind), d=view(b), bank=snapshot?.banks?.[kind];
    if(!bank||Object.keys(bank).length!==f.count)throw Error('전체 '+f.count+'개 레지스터가 있어야 저장할 수 있어요.');
    const rows=[];
    for(let i=1;i<=f.count;i++){
      const row=bank[i], o=f.start+(i-1)*f.stride, id=kind+'['+i+']';
      const fail=msg=>{throw Error(id+' '+msg);};
      if(!row||typeof row!=='object')fail('현재 값이 없습니다.');
      const comment=writeComment(kind,b,o,row.c,fail);
      if(kind==='R'){
        const x=row.v;
        if(!Number.isFinite(x))fail('현재 값이 숫자가 아니에요.');
        const int=Number.isInteger(x)&&!Object.is(x,-0)&&x>=-2147483648&&x<=2147483647;
        if(Number.isInteger(x)&&!int&&x!==0&&!Object.is(Math.fround(x),x))fail('정수 정밀도를 유지할 수 없습니다.');
        b[o+17]=int?1:3;
        if(int)d.setInt32(o+20,x);else d.setFloat32(o+20,requireFloat(x,fail));
        rows.push({id,comment,tag:int?1:3,input:[x],stored:[int?d.getInt32(o+20):d.getFloat32(o+20)]});
        continue;
      }

      // These are constant structural bytes common to the observed records;
      // never take a whole record or even a comment from a private backup.
      hex(b,o+10,'80720034807600000000');
      hex(b,o+68,'1365821413658200100a00bb100c52200000000013658290');
      d.setUint16(o+24,0xffff);
      for(const k of [56,60,64])d.setUint32(o+k,qnan);
      if(row.init===false){
        d.setUint32(o+20,0x24010200);d.setUint16(o+26,0x81c0);
        for(let k=0;k<6;k++)d.setUint32(o+28+k*4,qnan);
        rows.push({id,comment,tag:0,input:[],stored:[]});
        continue;
      }
      if(row.init!==true)fail('기록 여부를 확인할 수 없어요.');
      let input, native, tag, cfg=0;
      if(row.rep==='J'){
        if(!Array.isArray(row.j)||row.j.length!==6||!Array.from(row.j).every(Number.isFinite))fail('J1–J6 값이 완전하지 않아요.');
        input=row.j.slice();native=input.map(x=>x*radians);
        d.setUint32(o+20,0x20010906);tag=9;
      }else if(row.rep==='C'){
        if(!cAxes.every(k=>Number.isFinite(row[k])))fail('XYZWPR 값이 완전하지 않아요.');
        input=cAxes.map(k=>row[k]);native=input;
        if (row.vrConfigRaw!=null) fail('원본 CONFIG 확인이 필요합니다. 확인 전에는 VR로 내보내지 않습니다.');
        cfg=config(row.cfg,fail);
        d.setUint32(o+20,0x24010200);d.setUint16(o+26,0x81c0);tag=2;
      }else fail('지원하지 않는 PR 표현이에요.');
      for(let k=0;k<6;k++)d.setFloat32(o+28+4*k,requireFloat(native[k],fail));
      b[o+55]=cfg;
      rows.push({id,comment,tag,cfg,input,stored:input.map((_,k)=>d.getFloat32(o+28+4*k)/(tag===9?radians:1))});
    }
    const bytes=FanucTpCodec.compressVrPayload(b), read=RegisterVrExport.unpack(bytes);
    RegisterVrExport.inspect(kind,read);
    if(read.length!==b.length||!read.every((x,i)=>x===b[i]))throw Error('VR 압축 후 재검사에 실패했습니다.');
    const rd=view(read);
    for(let i=0;i<rows.length;i++){
      const entry=rows[i],o=f.start+i*f.stride;
      if(readComment(kind,read,o)!==entry.comment)throw Error('코멘트 재검사 실패: '+entry.id);
      if(kind==='R'){
        if(read[o+17]!==entry.tag||!Object.is(entry.stored[0],entry.tag===1?rd.getInt32(o+20):rd.getFloat32(o+20)))throw Error('R 재검사 실패');
      }else if(!entry.tag){
        if(![28,32,36,40,44,48].every(k=>bits(rd,o+k)===qnan))throw Error('미기록 PR 재검사 실패');
      }else {
        if(read[o+22]!==entry.tag||read[o+55]!==entry.cfg||!entry.input.every((x,k)=>
          Object.is(rd.getFloat32(o+28+4*k),Math.fround(entry.tag===9?x*radians:x))))throw Error('PR 재검사 실패');
      }
    }
    return {name:f.name,bytes,rows};
  }

  // Teaching workflow: keep only actual J1–J6 records and slot comments.
  // Neither use Cartesian coordinates as angles nor derive joints from IK.
  function encodeJointOnly(snapshot){
    const source=snapshot?.banks?.PR,count=formats.PR.count;
    if(!source||Object.keys(source).length!==count)throw Error('전체 '+count+'개 PR이 있어야 저장할 수 있어요.');
    const bank={}, omitted=new Set();
    let jointCount=0;
    for(let i=1;i<=count;i++){
      const row=source[i];
      if(row?.init===false)bank[i]={init:false,c:row.c};
      else if(row?.init===true&&row.rep==='J'){
        bank[i]={init:true,rep:'J',j:row.j,c:row.c};
        jointCount++;
      }else if(row?.init===true&&row.rep==='C'){
        bank[i]={init:false,c:row.c};
        omitted.add(i);
      }else throw Error('PR['+i+'] 위치의 기록 여부 또는 형식을 확인할 수 없습니다.');
    }
    const file=encode('PR',{banks:{PR:bank}});
    for(const n of omitted)file.rows[n-1].teachRequired=true;
    return {...file,jointOnly:true,jointCount,omittedCount:omitted.size};
  }

  // Associate the original solely with the current in-memory workcell.
  // Never persist it to local storage, attach it to JSON backups, or send it.
  let importedPr=null;
  function getPrSource(){
    return importedPr?.bank===RobotCtrl.pregs&&importedPr.model===RobotCtrl.state.robotModel ? importedPr.bytes : null;
  }
  function setPrSource(bytes) {
    importedPr=bytes?{bytes:Uint8Array.from(bytes),bank:RobotCtrl.pregs,model:RobotCtrl.state.robotModel}:null;
  }

  function encodePreservedPr(template,snapshot) {
    const layout=RegisterVrExport.decodeBackup(template);
    if(layout.kind!=='PR')throw Error('같은 장비의 POSREG.VR 원본을 선택하세요.');
    const original=RegisterVrImport.decode(template);
    const b=Uint8Array.from(layout.raw),d=view(b), allowed=new Set(), rows=[];
    const bank=snapshot?.banks?.PR;
    const count=layout.count;
    let changed=0, preserved=0;
    for(let i=0;i<count;i++){
      const o=layout.start+i*layout.stride,id='PR['+(i+1)+']',old=original.rows[i],row=bank?.[i+1];
      const fail=msg=>{throw Error(id+' '+msg);};
      if(!row||row.init!==old.init)fail('기록 상태가 원본과 다릅니다. 원본 보존 방식은 새 위치 추가·삭제를 하지 않습니다.');
      const comment=row.c??'';
      let edited=false,tag=0,input=[],stored=[],configLabel='';
      if(comment!==old.c){
        b.fill(0,o,o+10);writeComment('PR',b,o,comment,fail);
        for(let k=0;k<10;k++)allowed.add(o+k);
        edited=true;
      }
      if(old.init){
        if(row.rep!==old.rep)fail('관절/직교 형식이 변경되어 원본과 호환되지 않습니다.');
        const joint=old.rep==='J';
        tag=joint?9:2;
        const opaque=old.vrConfigRaw!=null;
        if(opaque){
          if(row.vrConfigRaw!==old.vrConfigRaw||row.cfg!=null)
            fail('현재 CONFIG가 원본과 다릅니다. 원본 비트를 임의로 덮어쓰지 않습니다.');
          configLabel='CONFIG 원본 보존';
          preserved++;
        }else if(!joint){
          if(row.vrConfigRaw!=null||config(row.cfg,fail)!==layout.d.getUint32(o+52))
            fail('현재 CONFIG가 원본과 다릅니다. 원본 비트를 임의로 덮어쓰지 않습니다.');
          configLabel=old.cfg;
        }
        input=joint?row.j:cAxes.map(k=>row[k]);
        if(!Array.isArray(input)||input.length!==6||!Array.from(input).every(Number.isFinite))
          fail('위치 값이 완전하지 않습니다.');
        for(let k=0;k<6;k++){
          const at=o+28+4*k, f=requireFloat(joint?input[k]*radians:input[k],fail);
          if(!Object.is(layout.d.getFloat32(at),f)){
            if(opaque)fail('CONFIG가 확인되지 않은 위치의 좌표는 바꿀 수 없습니다. 원본 좌표와 CONFIG 보존 또는 코멘트 수정만 가능합니다.');
            d.setFloat32(at,f);
            for(let j=0;j<4;j++)allowed.add(at+j);
            edited=true;
          }
          stored.push(d.getFloat32(at)/(joint?radians:1));
        }
      }
      if(edited)changed++;
      rows.push({id,comment,tag,input:Array.from(input),stored,configLabel});
    }
    const compressed=view(template).getUint32(0)===0xfeef0001;
    const bytes=!changed ? Uint8Array.from(template) : compressed ? FanucTpCodec.compressVrPayload(b) : b;
    const check=RegisterVrExport.decodeBackup(bytes), decoded=RegisterVrImport.decode(bytes);
    if(check.kind!=='PR'||check.count!==count||check.raw.length!==b.length||
       !check.raw.every((v,i)=>v===b[i]&&(v===layout.raw[i]||allowed.has(i))))
      throw Error('원본 보존 재검사에 실패했습니다. 저장하지 않았습니다.');
    for(let i=0;i<count;i++){
      const row=decoded.rows[i], wanted=rows[i], before=original.rows[i];
      if(row.c!==wanted.comment||row.init!==before.init||row.rep!==before.rep||
          row.cfg!==before.cfg||row.vrConfigRaw!==before.vrConfigRaw||
          !wanted.stored.every((v,k)=>Object.is(v,row.rep==='J'?row.j[k]:row[cAxes[k]])))
        throw Error(wanted.id+' 값 또는 CONFIG 재검사에 실패했습니다.');
    }
    return {name:'POSREG.VR',bytes,rows,changed,preserved,original:true};
  }

  function open(){
    App.openModal('VR 바로 내보내기', `
      <div class="reg-export" id="direct-vr-export">
        <label class="reg-export-inline">저장할 파일 <select data-direct-kind><option value="R">NUMREG.VR · R 200개</option><option value="PR">POSREG.VR · PR 전체</option><option value="PR_JOINT">POSREG.VR · 조인트+코멘트만</option></select></label>
        <div data-direct-source-row hidden>
          <p data-direct-source-note></p>
          <label class="reg-export-inline">원본 POSREG 선택 <input type="file" data-direct-source accept=".vr,.VR,application/octet-stream"></label>
          <button type="button" class="tb-btn" data-direct-clear-source hidden>원본 사용 해제</button>
        </div>
        <p class="reg-export-error" data-direct-error role="alert" hidden></p>
        <div data-direct-result hidden>
          <p data-direct-count></p>
          <p data-direct-keep hidden></p>
          <textarea class="modal-code" data-direct-values readonly aria-label="출력값 미리보기"></textarea>
          <p><strong>로드하면 실제 장비의 해당 레지스터 전체가 교체됩니다.</strong> 기존 값과 코멘트가 바뀌며, 미기록 PR도 빈 상태로 덮어씁니다.</p>
          <label class="reg-export-ack"><input type="checkbox" data-direct-ack><span>검증용 장비에만 사용하며, 해당 레지스터 전체가 교체된다는 점을 확인했습니다.</span></label>
        </div>
        <details>
          <summary>VR 저장 형식과 제한</summary>
          <p><strong>조인트+코멘트만</strong>은 백업 파일이나 직교 CONFIG를 쓰지 않습니다. 기록된 조인트 PR은 J1–J6, 직교 PR은 코멘트만 저장하고 위치는 미기록 상태로 둡니다. 다른 형식의 저장 방식은 아래와 같습니다.</p>
          <p>백업 파일 없이 R 200개 또는 PR 100개 전체를 저장합니다. 관절 PR은 J1–J6, 직교 PR은 XYZWPR로 저장합니다. 직교 CONFIG는 N D B 또는 N U T, 회전수 0만 허용합니다. 코멘트는 R 16자, PR 10자까지 영문·숫자·ASCII 기호를 지원합니다. 제한을 벗어나면 저장하지 않습니다. 모든 펜던트 구성과의 호환을 보장하지 않으며 생산 설비에 사용하지 마세요.</p>
        </details>
      </div>`, `
        <button type="button" class="tb-btn accent-btn" id="direct-vr-save" disabled hidden>VR 저장</button>
        <button type="button" class="tb-btn" onclick="App.closeModal()">닫기</button>`);
    const root=document.getElementById('direct-vr-export'),get=k=>root.querySelector('[data-direct-'+k+']');
    const save=document.getElementById('direct-vr-save');
    let prepared=null, template=getPrSource(),reading=false,rev=0;
    function allowed(){return !!prepared&&get('ack').checked;}
    function reset(){
      prepared=null;get('ack').checked=false;
      get('error').hidden=get('result').hidden=save.hidden=save.disabled=true;
    }
    function showError(e){get('error').textContent=e.message;get('error').hidden=false;}
    function preview(){
      reset();
      const kind=get('kind').value;
      get('source-row').hidden=kind!=='PR';
      get('clear-source').hidden=!template;
      get('source-note').textContent=reading?'POSREG 원본을 읽는 중…':template
        ?'같은 장비의 원본 구조와 CONFIG를 유지합니다. 현재 PR을 다시 가져오지 않습니다.'
        :'가져온 PR의 CONFIG가 막히면 같은 USB의 POSREG.VR을 아래에서 선택하세요. 현재 PR은 덮어쓰지 않습니다.';
      try{
        if(reading)return;
        const snapshot=RegisterExport.capture(RobotCtrl,Kinematics.getModel());
        const jointOnly=kind==='PR_JOINT';
        const file=jointOnly ? encodeJointOnly(snapshot) :
          kind==='PR'&&template ? encodePreservedPr(template,snapshot) : encode(kind,snapshot);
        const fmt=x=>Object.is(x,-0)?'-0':String(x);
        get('count').textContent='출력값 미리보기 · '+file.name+' · '+file.rows.length+'개 전체 복원';
        get('keep').hidden=!file.original&&!jointOnly;
        get('keep').textContent=jointOnly
          ?'조인트 '+file.jointCount+'개 저장 · 직교 '+file.omittedCount+'개는 코멘트만 저장(위치 미기록) · 기존 미기록 '+(file.rows.length-file.jointCount-file.omittedCount)+'개'
          :file.original?'원본 보존 · 변경된 PR '+file.changed+'개 · 미확인 CONFIG '+file.preserved+'개 그대로 유지. 이 원본을 백업한 동일 제어기에서만 검토하세요.':'';
        get('ack').nextElementSibling.textContent=jointOnly
          ?'이 파일을 로드하면 기존 PR 100개 전체가 교체되며, 직교 PR 위치는 사라져 다시 티칭해야 함을 확인했습니다. 검증용 장비에만 사용합니다.'
          :file.original
          ?'같은 제어기의 원본을 사용했고, 검증용 장비에서 해당 종류의 레지스터 전체가 교체되는 점을 확인했습니다.'
          :'검증용 장비에만 사용하며, 해당 종류의 레지스터 전체가 교체되는 점을 확인했습니다.';
        get('values').value=file.rows.map(x=>{
          const label=x.id+(x.comment?' : '+x.comment:'');
          if(!x.tag)return label+(x.teachRequired?' · 위치 미기록 (직교 제외, 다시 티칭)':' · 미기록');
          const typed=kind!=='R'?(x.tag===9?' J1–J6 (°)':' XYZWPR '+(x.configLabel||(x.cfg?'N U T':'N D B')+', 0, 0, 0')):'';
          return label+typed+' = '+x.stored.map(fmt).join(', ')+(x.input.every((v,i)=>Object.is(v,x.stored[i]))?'':' (원래 값: '+x.input.map(fmt).join(', ')+')');
        }).join('\n');
        get('values').scrollTop=0;
        get('values').scrollLeft=0;
        prepared=file;
        get('result').hidden=save.hidden=false;
      }catch(e){showError(e);}
    }
    get('kind').addEventListener('change',()=>{++rev;if(reading)get('source').value='';reading=false;preview();});
    get('clear-source').onclick=()=>{++rev;reading=false;template=null;get('source').value='';preview();};
    get('source').onchange=async()=>{
      const stamp=++rev,file=get('source').files[0];
      if(!file)return;
      template=null;reading=true;preview();
      const active=()=>stamp===rev&&root.isConnected&&root.closest('.modal-backdrop')?.classList.contains('open');
      try {
        if(!/\.vr$/i.test(file.name)||file.size<9||file.size>65536)throw Error('같은 제어기의 POSREG.VR 원본을 선택하세요.');
        const bytes=new Uint8Array(await file.arrayBuffer());
        if(!active())return;
        if(RegisterVrImport.decode(bytes).kind!=='PR')throw Error('POSREG.VR 원본만 선택할 수 있습니다.');
        template=bytes;reading=false;preview();
      } catch(e) {
        if(!active())return;
        reading=false;reset();get('source-note').textContent='원본을 다시 선택하세요.';showError(e);
      }
    };
    get('ack').addEventListener('change',()=>{save.disabled=!allowed();});
    root.closest('.modal-body').scrollTop=0;
    preview();
    save.onclick=()=>{
      if(!allowed())return;
      if(prepared.original)setPrSource(template);
      const url=URL.createObjectURL(new Blob([prepared.bytes],{type:'application/octet-stream'}));
      const a=document.createElement('a');a.href=url;a.download=prepared.name;
      document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);
    };
  }

  return {layout,encode,encodeJointOnly,encodePreservedPr,getPrSource,setPrSource,open};
})();
