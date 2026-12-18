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

  function open(){
    App.openModal('VR 바로 내보내기', `
      <div class="reg-export" id="direct-vr-export">
        <p><strong>FANUC 펜던트 로드 미검증 · 생산 설비 사용 금지</strong><br>
        백업 파일을 고르지 않고 시뮬레이터의 R 200개 또는 PR 100개 전체를 저장합니다.
        파일을 로드하면 실제 장비의 해당 레지스터 <b>전체</b>가 교체됩니다. 시뮬레이터의 빈 PR도 파일에서는 빈 상태입니다.</p>
        <p>관절 PR은 J1–J6, 직교 PR은 XYZWPR를 저장합니다. 직교 CONFIG는 N D B 또는 N U T, 회전수 0만 허용합니다. 코멘트도 저장합니다. R은 16자, PR은 10자까지 영문·숫자·ASCII 기호를 지원합니다. 제한을 벗어나면 잘라내지 않고 저장을 중단합니다.</p>
        <label class="reg-export-inline">저장할 파일 <select data-direct-kind><option value="R">NUMREG.VR · R 200개</option><option value="PR">POSREG.VR · PR 100개</option></select></label>
        <p data-direct-error role="alert" hidden></p>
        <div data-direct-result hidden>
          <p data-direct-count></p>
          <textarea class="modal-code" data-direct-values readonly aria-label="출력 값 미리보기"></textarea>
          <label class="reg-export-ack"><input type="checkbox" data-direct-ack><span>검증용 장비에만 사용합니다. 해당 종류의 레지스터 전체가 시뮬레이터의 값과 코멘트로 대체되는 점을 확인했습니다.</span></label>
          <label>저장하려면 TEST 입력 <input data-direct-confirm autocomplete="off" spellcheck="false"></label>
        </div>
      </div>`, `
        <button class="tb-btn" id="direct-vr-preview">출력값 미리보기</button>
        <button class="tb-btn accent-btn" id="direct-vr-save" disabled>VR 저장</button>
        <button class="tb-btn" onclick="App.closeModal()">닫기</button>`);
    const root=document.getElementById('direct-vr-export'),get=k=>root.querySelector('[data-direct-'+k+']');
    const save=document.getElementById('direct-vr-save');
    let prepared=null;
    function allowed(){return !!prepared&&get('ack').checked&&get('confirm').value==='TEST';}
    function reset(){prepared=null;get('ack').checked=false;get('confirm').value='';get('error').hidden=get('result').hidden=true;save.disabled=true;}
    get('kind').addEventListener('change',reset);
    for(const k of ['ack','confirm'])get(k).addEventListener('input',()=>{save.disabled=!allowed();});
    document.getElementById('direct-vr-preview').onclick=()=>{
      reset();
      try{
        const kind=get('kind').value;
        const snapshot=RegisterExport.capture(RobotCtrl,Kinematics.getModel());
        const file=encode(kind,snapshot);
        const fmt=x=>Object.is(x,-0)?'-0':String(x);
        get('count').textContent=file.name+' · '+file.rows.length+'개 전체 복원';
        get('values').value=file.rows.map(x=>{
          const label=x.id+(x.comment?' : '+x.comment:'');
          if(!x.tag)return label+' · 미기록';
          const typed=kind==='PR'?(x.tag===9?' J1–J6 (°)':' XYZWPR '+(x.cfg?'N U T':'N D B')+', 0, 0, 0'):'';
          return label+typed+' = '+x.stored.map(fmt).join(', ')+(x.input.every((v,i)=>Object.is(v,x.stored[i]))?'':' (원래 값: '+x.input.map(fmt).join(', ')+')');
        }).join('\n');
        prepared=file;get('result').hidden=false;get('result').scrollIntoView({block:'nearest'});
      }catch(e){get('error').textContent=e.message;get('error').hidden=false;}
    };
    save.onclick=()=>{
      if(!allowed())return;
      const url=URL.createObjectURL(new Blob([prepared.bytes],{type:'application/octet-stream'}));
      const a=document.createElement('a');a.href=url;a.download=prepared.name;
      document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);
    };
  }

  return {layout,encode,open};
})();
