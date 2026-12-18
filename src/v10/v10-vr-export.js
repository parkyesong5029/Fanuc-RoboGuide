/* Sample-derived FANUC VR template experiment. No fresh VR, controller connection,
   motion commands, or unsupported position representation. Private templates
   are supplied by the user at runtime and are never bundled or persisted. */
const RegisterVrExport = (() => {
  'use strict';
  const formats = {
    R: { name:'NUMREG.VR', key:'NUMREG', max:'MAXREGNUM', count:200, stride:28, start:57 },
    PR: { name:'POSREG.VR', key:'POSREG', max:'MAXPREGNUM', count:100, stride:92, start:61 }
  };
  const bad = () => { throw Error('일치하지 않거나 손상된 VR 백업입니다. 이 시험판은 확인한 형식만 받습니다.'); };
  const dv = a => new DataView(a.buffer,a.byteOffset,a.byteLength);
  const equal = (a,b) => a.length === b.length && a.every((x,i) => x === b[i]);
  const has = (b,i,s) => Array.from(s).every((x,j) => b[i+j] === x.charCodeAt(0));
  const magic = 0xfeef0001;

  // Strict independent wrapper reader: cap sizes, reject trailing data,
  // truncated tokens and a token that would cross the declared length.
  function unpack(src, options={}) {
    const refuse=message=>{
      if (options.diagnostic) throw Error(message);
      bad();
    };
    if (!(src instanceof Uint8Array)||src.length<9||src.length>65536) refuse('VR 백업 파일 크기가 지원 범위를 벗어납니다.');
    const view=dv(src);
    if (options.rawPR && view.getUint16(0)===0x41ce && src[2]===0xfd && has(src,3,'*POSREG*')) return Uint8Array.from(src);
    const n=view.getUint32(4);
    if (view.getUint32(0)!==magic) refuse('VR 백업 헤더를 인식하지 못했습니다.');
    if (options.variable ? n<57||n>65536 : ![5676,11301].includes(n))
      refuse('VR 백업의 압축 해제 크기('+n+'바이트)가 지원 범위를 벗어납니다.');
    const out = new Uint8Array(n), ring = new Uint8Array(4096);
    let r = 4078, i = 8, j = 0;
    while (j < n) {
      if (i >= src.length) refuse('VR 백업 압축 데이터가 불완전하거나 길이가 일치하지 않습니다.');
      const flags = src[i++];
      for (let bit = 0; bit < 8 && j < n; bit++) {
        if (i >= src.length) refuse('VR 백업 압축 데이터가 불완전하거나 길이가 일치하지 않습니다.');
        if (flags & (1 << bit)) {
          const val = src[i++]; out[j++] = val; ring[r] = val; r = (r+1)&4095;
        } else {
          if (i+1 >= src.length) refuse('VR 백업 압축 데이터가 불완전하거나 길이가 일치하지 않습니다.');
          const a=src[i++], b=src[i++], base=a|((b&240)<<4), length=(b&15)+3;
          if (j+length > n) refuse('VR 백업 압축 데이터가 불완전하거나 길이가 일치하지 않습니다.');
          for (let k=0;k<length;k++) {
            const val=ring[(base+k)&4095]; out[j++]=val; ring[r]=val; r=(r+1)&4095;
          }
        }
      }
    }
    if (i !== src.length) refuse('VR 백업 압축 데이터가 불완전하거나 길이가 일치하지 않습니다.');
    return out;
  }

  function inspect(kind,b) {
    const f=formats[kind];
    if (!f) bad();
    const d=dv(b), end=f.start+f.count*f.stride;
    const maxTag='\xFC$'+f.max+'\0', suffix=end+maxTag.length;
    if (b.length !== (kind==='R'?5676:11301) ||
        !has(b,3,'*'+f.key+'*') || !has(b,23,'\xFC$$VERSION\0') ||
        !has(b,41,'\xFC$'+f.key+'\0') || !has(b,end,maxTag) ||
        !has(b,suffix,'\0\x10\xFD') || d.getUint32(suffix+3)!==f.count) bad();
    if (kind==='R') {
      if (d.getUint16(53)!==f.count || d.getUint16(55)!==f.stride || suffix+7!==b.length) bad();
    } else {
      const comment=suffix+7;
      if (d.getUint16(53)!==1 || d.getUint16(55)!==4+f.count*f.stride ||
          d.getUint16(57)!==f.count || d.getUint16(59)!==f.stride ||
          !has(b,comment,'\xFC$EXPPREGCMT\0') || d.getUint16(comment+16)!==f.count ||
          d.getUint16(comment+18)!==20 || comment+20+f.count*20!==b.length) bad();
    }
    return d;
  }

  // POSREG appears as a fixed record table with a MAXPREGNUM trailer and,
  // when present, a separate extended-comment record table. Derive extents
  // from the declared count, not from a sample file's decompressed size.
  function inspectPr(b) {
    const refuse=message=>{throw Error('POSREG.VR: '+message);};
    if (b.length<61||!has(b,0,'\x41\xce\xfd*POSREG*')||
        !has(b,23,'\xFC$$VERSION\0')||!has(b,41,'\xFC$POSREG\0')) refuse('PR 백업 헤더 형식을 인식하지 못했습니다.');
    const d=dv(b), count=d.getUint16(57), stride=d.getUint16(59), groups=d.getUint16(53);
    if (groups!==1) refuse('모션 그룹 '+groups+'개 형식은 지원하지 않습니다. 단일 그룹 백업만 읽습니다.');
    if (!count||count>100) refuse('PR 개수 '+count+'개가 시뮬레이터 범위를 벗어납니다(최대 100개).');
    if (stride!==92||d.getUint16(55)!==4+count*stride) refuse('지원하지 않는 PR 레코드 길이입니다.');
    const start=61, end=start+count*stride, max='\xFC$MAXPREGNUM\0', tail=end+max.length;
    if (tail+7>b.length||!has(b,end,max)||!has(b,tail,'\0\x10\xFD')||d.getUint32(tail+3)!==count)
      refuse('PR 개수와 백업 끝부분이 일치하지 않습니다.');
    const ext=tail+7;
    if (b.length===ext) return {d,count,stride,start,extendedAt:null};
    if (b.length!==ext+20+count*20||!has(b,ext,'\xFC$EXPPREGCMT\0')||
        d.getUint16(ext+16)!==count||d.getUint16(ext+18)!==20)
      refuse('확장 코멘트 표의 구조 또는 개수가 일치하지 않습니다.');
    return {d,count,stride,start,extendedAt:ext+20};
  }

  function decodeBackup(src) {
    const raw=unpack(src,{variable:true,rawPR:true,diagnostic:true});
    if (has(raw,3,'*POSREG*')) return {raw,kind:'PR',...inspectPr(raw)};
    if (has(raw,3,'*NUMREG*')) {
      try {return {raw,kind:'R',d:inspect('R',raw),...formats.R};}
      catch {throw Error('NUMREG.VR: 200개 수치 레지스터 형식과 일치하지 않습니다.');}
    }
    throw Error('NUMREG.VR 또는 POSREG.VR 레지스터 백업이 아닙니다.');
  }

  // Non-extended POSREG backups can encode unused axis fields as all zero.
  // Require the complete observed single-group record pattern, never accept
  // mixed padding or discard a nonzero external-axis value.
  function prLayout(d,o,compact) {
    const tag=d.getUint32(o+20), meta=d.getUint16(o+26);
    const cart=tag===0x24010200, joint=tag===0x20010906;
    if ((!cart&&!joint)||(joint&&meta!==0)||
        (cart&&meta!==0&&meta!==0x81c0&&!(compact&&meta===1)))
      throw Error('지원하는 단일 그룹 6축 직교/관절 형식이 아닙니다.');
    const extra=[56,60,64].map(k=>d.getUint32(o+k));
    if (d.getUint16(o+24)!==0xffff ||
        !(extra.every(v=>v===0x7fffffff)||(compact&&meta===0&&extra.every(v=>v===0))))
      throw Error('외부축 또는 확인되지 않은 모션 그룹 형식입니다.');
    return {cart,joint,meta};
  }

  function build(kind,template,snapshot,ids) {
    // Keep the original wrapper and every unedited byte.
    if (!(template instanceof Uint8Array)||template.length<9||!formats[kind]) bad();
    const parsed=kind==='PR'?decodeBackup(template):null;
    if (parsed&&parsed.kind!==kind) bad();
    const original=parsed?.raw??unpack(template), d=parsed?.d??inspect(kind,original);
    const f={...formats[kind],count:parsed?.count??formats[kind].count};
    if (!Array.isArray(ids)||!ids.length||ids.length>f.count||
        new Set(ids).size!==ids.length||ids.some(n=>!Number.isInteger(n)||n<1||n>f.count)) bad();
    const copy=original.slice(), out=dv(copy), changedBytes=new Set(), changes=[];
    for (const index of ids) {
      const p=f.start+(index-1)*f.stride;
      const row=snapshot.banks[kind]?.[index];
      const label=kind+'['+index+']';
      const fail=msg=>{throw Error(label+': '+msg);};
      if (!row) fail('시뮬레이터 값이 없습니다.');
      if (kind==='R') {
        const type=d.getUint8(p+17), off=p+20;
        if (![1,3].includes(type)||original[p+18]||original[p+19]) fail('지원하지 않는 숫자 레지스터 형식입니다.');
        const before=type===1?d.getInt32(off):d.getFloat32(off);
        const value=row.v;
        if (!Number.isFinite(before)||!Number.isFinite(value)) fail('유한한 숫자만 허용합니다.');
        if (type===1) {
          if (!Number.isInteger(value)||value<-2147483648||value>2147483647||Object.is(value,-0)) fail('원본이 정수형입니다. 32비트 정수만 입력하세요.');
          out.setInt32(off,value);
        } else {
          if (!Number.isFinite(Math.fround(value)) || (value!==0&&Math.fround(value)===0)) fail('원본 실수 형식의 범위를 벗어납니다.');
          out.setFloat32(off,value);
        }
        const after=type===1?out.getInt32(off):out.getFloat32(off);
        if (!Object.is(before,after)) {
          for (let k=0;k<4;k++) changedBytes.add(off+k);
          changes.push({label,before,after,input:value,unit:type===1?'정수':'실수(32비트)'});
        }
      } else {
        // Observed Cartesian-form family only: 6 active components, no
        // extended axes. Do not rewrite orientation, config or frames.
        if (!row.init || row.rep!=='C') fail('시뮬레이터에서 기록된 직교 PR만 가능합니다.');
        let layout;
        try {layout=prLayout(d,p,parsed.extendedAt===null);}
        catch {fail('백업에 지원하는 단일 그룹 직교 PR이 없습니다.');}
        if (!layout.cart) fail('백업에 지원하는 단일 그룹 직교 PR이 없습니다.');
        if (row.vrConfigRaw != null||![0,0x30].includes(d.getUint32(p+52)))
          fail('CONFIG가 확인되지 않아 백업 좌표를 바꿀 수 없습니다.');
        if (![28,32,36,40,44,48].every(k=>Number.isFinite(d.getFloat32(p+k)))) fail('백업의 이 슬롯이 미기록이거나 지원되지 않습니다.');
        const input=[row.x,row.y,row.z], before=input.map((_,i)=>d.getFloat32(p+28+i*4));
        if (!input.every(x=>Number.isFinite(x)&&Number.isFinite(Math.fround(x))&&(x===0||Math.fround(x)!==0))) fail('표현할 수 없는 XYZ 좌표입니다.');
        for (let i=0;i<3;i++) out.setFloat32(p+28+i*4,input[i]);
        const after=input.map((_,i)=>out.getFloat32(p+28+i*4));
        if (!before.every((v,i)=>Object.is(v,after[i]))) {
          for (let k=28;k<40;k++) changedBytes.add(p+k);
          changes.push({label,before,after,input,unit:'XYZ · mm'});
        }
      }
    }
    if (!changes.length) throw Error('원본과 값이 같습니다. 바뀐 항목이 없어 저장하지 않았습니다.');
    if (!copy.every((v,i)=>v===original[i]||changedBytes.has(i))) throw Error('선택한 값 이외의 바이트가 변했습니다.');
    const rawTemplate=!!parsed&&dv(template).getUint32(0)!==magic;
    const bytes=rawTemplate?copy:FanucTpCodec.compressVrPayload(copy);
    const decoded=parsed?decodeBackup(bytes).raw:unpack(bytes);
    if(!parsed)inspect(kind,decoded);
    if (!equal(copy,decoded)) throw Error('VR 압축 재검사에 실패했습니다.');
    return { name:f.name, bytes, changes, total:f.count };
  }

  function open(snapshot) {
    App.openModal('VR 내보내기 · 실험용', `
      <div class="reg-export" id="reg-vr-export">
        <p><strong>검증용 장비에서만 사용 · 실기 로드 미검증</strong><br>
        해당 장비에서 새로 저장한 원본 백업을 고르세요. 이 파일은 선택한 슬롯의 값만 편집하지만, <b>컨트롤러에서 로드하면 해당 종류의 전체 레지스터를 복원합니다.</b> 오래된 원본·다른 장비의 원본은 쓰지 마세요.</p>
        <label class="reg-export-inline">종류 <select data-vr-kind><option value="R">수치 R · NUMREG.VR</option><option value="PR">직교 PR의 XYZ만 · POSREG.VR</option></select></label>
        <label class="reg-export-inline">해당 제어기의 백업 <input type="file" data-vr-template accept=".vr,application/octet-stream"></label>
        <label class="reg-export-inline">시뮬레이터에서 복사할 번호 <input data-vr-slots autocomplete="off" placeholder="예: 10, 12"></label>
        <p data-vr-scope>기록된 단일 그룹 직교 PR의 XYZ만 복사합니다. 원본의 WPR, CONFIG, 프레임 정보와 설명은 그대로 유지합니다. 관절 PR·미기록 PR은 제외합니다.</p>
        <p class="reg-export-error" data-vr-error role="alert" hidden></p>
        <div data-vr-result hidden>
          <textarea class="modal-code" data-vr-preview readonly aria-label="원본과 출력 값 대조"></textarea>
          <label class="reg-export-ack"><input type="checkbox" data-vr-ack><span>이 원본은 같은 검증용 장비에서 방금 백업했습니다. 전체 레지스터 복원임을 이해했고, 생산 장비나 운전 중에는 사용하지 않겠습니다.</span></label>
          <label>저장하려면 TEST 입력 <input data-vr-confirm autocomplete="off" spellcheck="false"></label>
        </div>
      </div>`, `
        <button class="tb-btn" id="reg-vr-preview">변경 미리보기</button>
        <button class="tb-btn accent-btn" id="reg-vr-save" disabled>시험 파일 저장</button>
        <button class="tb-btn" onclick="App.closeModal()">닫기</button>`);
    const root=document.getElementById('reg-vr-export'), get=k=>root.querySelector('[data-vr-'+k+']');
    const save=document.getElementById('reg-vr-save'), preview=document.getElementById('reg-vr-preview');
    let prepared=null, rev=0;
    const allowed=()=>!!prepared&&get('ack').checked&&get('confirm').value==='TEST';
    function invalidate(){
      rev++; prepared=null; get('result').hidden=get('error').hidden=true;
      get('ack').checked=false; get('confirm').value=''; save.disabled=true;
      get('scope').hidden=get('kind').value!=='PR';
    }
    invalidate();
    for(const name of ['kind','template','slots']) {
      get(name).addEventListener('input',invalidate);
      get(name).addEventListener('change',invalidate);
    }
    for(const name of ['ack','confirm']) get(name).addEventListener('input',()=>{save.disabled=!allowed();});
    preview.onclick=async()=>{
      invalidate();
      const stamp=rev;
      try{
        const kind=get('kind').value, f=formats[kind], file=get('template').files[0], ids=RegisterExport.indices(get('slots').value,f.count);
        if(!file||!/\.vr$/i.test(file.name)||file.size>65536) throw Error(f.name+' 원본 백업을 선택하세요.');
        const bytes=new Uint8Array(await file.arrayBuffer());
        if(stamp!==rev||!root.isConnected)return;
        const result=build(kind,bytes,snapshot,ids);
        const format=x=>Array.isArray(x)?x.join(', '):Object.is(x,-0)?'-0':String(x);
        get('preview').value=[result.name+' · 전체 '+result.total+'개 레지스터 복원 파일',
          '편집된 슬롯: '+result.changes.length+'개 · 나머지는 백업 값 유지', '',
          ...result.changes.map(c=>c.label+' ('+c.unit+')\n  백업: '+format(c.before)+'\n  시뮬레이터: '+format(c.input)+'\n  출력값: '+format(c.after))].join('\n');
        prepared=result; get('result').hidden=false; get('result').scrollIntoView({block:'nearest'});
      } catch(e){
        if(stamp!==rev||!root.isConnected)return;
        get('error').textContent=e.message; get('error').hidden=false;
      }
    };
    save.onclick=()=>{
      if(!allowed())return;
      const url=URL.createObjectURL(new Blob([prepared.bytes],{type:'application/octet-stream'}));
      const a=document.createElement('a');a.href=url;a.download=prepared.name;
      document.body.appendChild(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),4000);
    };
  }
  return { unpack, inspect, decodeBackup, prLayout, build, open };
})();
