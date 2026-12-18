'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const core=read('src/base/fanuc-roboguide-core.html'), start=core.indexOf('const MAGIC = 0xfeef0001;');
const compress=new Function('Buffer',core.slice(start,core.indexOf('function readCString(',start))+';return compressTP;')(Buffer);
const [reader,direct,imp]=new Function('FanucTpCodec',[
  'v10-vr-export.js','v10-vr-direct.js','v10-vr-import.js'
].map(name=>read('src/v10/'+name)).join('\n')+'\nreturn [RegisterVrExport,RegisterVrDirect,RegisterVrImport];')({compressVrPayload:compress});
const degrees=Math.PI/180;
const bank=(n,make)=>Object.fromEntries(Array.from({length:n},(_,i)=>[i+1,make(i+1)]));
const snapshot={banks:{R:bank(200,()=>({v:0,c:''})),PR:bank(100,()=>({init:false,c:''}))}};
Object.assign(snapshot.banks.R,{
  1:{c:'SIGNED',v:-1234},2:{c:'1234567890abcdef',v:0.1},3:{c:'MINUS ZERO',v:-0},200:{c:'LAST',v:999}
});
Object.assign(snapshot.banks.PR,{
  1:{init:true,rep:'C',cfg:'N D B, 0, 0, 0',x:123.45,y:-20,z:48,w:180,p:30,r:-90,c:'CART'},
  2:{init:true,rep:'J',j:[-10,25,54,75,0,2],c:'JOINT'},
  3:{init:false,c:'OPEN SLOT!'},
  100:{init:true,rep:'C',cfg:'N U T, 0, 0, 0',x:50,y:40,z:30,w:20,p:10,r:0,c:'LAST'}
});
const bytes={R:Buffer.from(direct.encode('R',snapshot).bytes),PR:Buffer.from(direct.encode('PR',snapshot).bytes)};
const dec=Object.fromEntries(Object.entries(bytes).map(([k,b])=>[k,imp.decode(b)]));
assert.equal(dec.R.rows.length,200);
assert.equal(dec.PR.rows.length,100);
assert.equal(dec.R.rows[0].v,-1234);
assert.equal(dec.R.rows[1].c,snapshot.banks.R[2].c);
assert.equal(dec.R.rows[1].v,Math.fround(0.1));
assert(Object.is(dec.R.rows[2].v,-0));
assert.equal(dec.R.rows[199].v,999);
assert.equal(dec.PR.rows[0].x,Math.fround(123.45));
assert.equal(dec.PR.rows[0].cfg,'N D B, 0, 0, 0');
assert.deepEqual(dec.PR.rows[1].j,snapshot.banks.PR[2].j.map(x=>Math.fround(x*degrees)/degrees));
assert.equal(dec.PR.rows[2].init,false);
assert.equal(dec.PR.rows[2].c,'OPEN SLOT!');
assert.equal(dec.PR.rows[99].cfg,'N U T, 0, 0, 0');
for(const kind of ['R','PR']){
  const sameBank={banks:{[kind]:Object.fromEntries(dec[kind].rows.map((v,i)=>[i+1,v]))}};
  assert.deepEqual(Buffer.from(direct.encode(kind,sameBank).bytes),bytes[kind]);
}
const fullPr=Buffer.from(reader.unpack(bytes.PR));
function prVariant(count,extended){
  const start=61,stride=92,oldTrailer=start+100*stride,end=start+count*stride;
  const raw=Buffer.concat([fullPr.subarray(0,end),fullPr.subarray(oldTrailer,oldTrailer+20),
    ...(extended?[fullPr.subarray(oldTrailer+20,oldTrailer+40+count*20)]:[])]);
  raw.writeUInt16BE(4+count*stride,55);raw.writeUInt16BE(count,57);
  raw.writeUInt32BE(count,end+16);
  if(extended)raw.writeUInt16BE(count,end+36);
  return raw;
}
for(const variant of [
  fullPr,
  prVariant(100,false),
  prVariant(12,true),
  prVariant(12,false)
]){
  for(const binary of [variant,Buffer.from(compress(variant))]){
    const got=imp.decode(binary), count=variant.readUInt16BE(57);
    assert.deepEqual(got.rows,dec.PR.rows.slice(0,count));
    const fmt=reader.decodeBackup(binary);
    const state={banks:{PR:{1:{init:true,rep:'C',x:25,y:27,z:29}}}};
    const edited=reader.build('PR',binary,state,[1]);
    const expected=Buffer.from(variant);
    [25,27,29].forEach((v,i)=>expected.writeFloatBE(v,61+28+4*i));
    assert.deepEqual(Buffer.from(reader.decodeBackup(edited.bytes).raw),expected);
    assert.equal(edited.total,count);
    assert.equal(Buffer.from(edited.bytes).subarray(0,4).toString('hex'),binary.subarray(0,4).toString('hex'));
    if(count<100)assert.throws(()=>reader.build('PR',binary,state,[count+1]));
    assert.equal(fmt.count,count);
  }
}
console.log('PASS full and shorter POSREG banks, optional ext table, compressed and raw wrappers, byte-preserving PR edit');
const compact=prVariant(6,false);
const at=i=>61+92*i;
compact.fill(0,at(1)+56,at(1)+68); // Six-axis joint record with zero unused fields.
compact.writeUInt16BE(1,at(0)+26);compact.writeUInt32BE(0x04,at(0)+52);
compact.writeUInt16BE(1,at(2)+26);compact.writeUInt32BE(0x04,at(2)+52);
compact.writeUInt16BE(0,at(0)+26);compact.writeUInt32BE(0x31,at(0)+52);
const compactBytes=Buffer.from(compress(compact)), compactRows=imp.decode(compactBytes).rows;
assert.equal(compactRows[0].vrConfigRaw,0x31);assert.equal(compactRows[0].cfg,null);
assert.deepEqual(compactRows[1],dec.PR.rows[1]);
assert.equal(compactRows[2].init,false);
const unresolved={banks:{PR:bank(100,i=>i===1?compactRows[0]:snapshot.banks.PR[i])}};
assert.throws(()=>direct.encode('PR',unresolved),/CONFIG 확인/);
assert.throws(()=>reader.build('PR',compactBytes,unresolved,[1]),/CONFIG가 확인/);
const badAxis=Buffer.from(compact);
badAxis.writeFloatBE(3,at(1)+56);
assert.throws(()=>imp.decode(Buffer.from(compress(badAxis))),/외부축/);
const legacyZero=Buffer.from(fullPr);
legacyZero.fill(0,at(1)+56,at(1)+68);
assert.throws(()=>imp.decode(Buffer.from(compress(legacyZero))),/외부축/);
const mixed=Buffer.from(compact);
mixed.writeUInt32BE(0x7fffffff,at(1)+64);
assert.throws(()=>imp.decode(Buffer.from(compress(mixed))),/외부축/);
console.log('PASS compact PR axis padding, opaque CONFIG preservation, no hardware export or unknown extra axis');

const corrupt=(kind,change)=>{
  const raw=Buffer.from(reader.unpack(bytes[kind]));change(raw);return Buffer.from(compress(raw));
};
for(const input of [bytes.PR.subarray(0,-1),Buffer.concat([bytes.R,Buffer.of(0)]),Buffer.alloc(65537),
  corrupt('R',r=>r[4]=0), corrupt('PR',p=>p.writeUInt16BE(2,53))]){
  assert.throws(()=>imp.decode(input),/백업/);
}
assert.throws(()=>imp.decode(corrupt('R',r=>r[57+17]=17)),/R\[1\]/);
assert.throws(()=>imp.decode(corrupt('R',r=>r[57]=0x85)),/코멘트/);
assert.throws(()=>imp.decode(corrupt('PR',p=>p[61+55]=0x50)),/CONFIG/);
assert.throws(()=>imp.decode(corrupt('PR',p=>p.writeUInt32BE(0,61+56))),/외부축/);
assert.throws(()=>imp.decode(corrupt('PR',p=>p[11301-2000+2]=65)),/확장 코멘트/);
assert.throws(()=>imp.decode(corrupt('PR',p=>p.writeUInt32BE(0x7fffffff,61+28))),/위치 값/);
console.log('PASS exact R/PR payloads, bounds, invalid types, unsupported group/config/encoding, partial PR rejection');

const pregs={1:{...dec.PR.rows[0]},2:{...dec.PR.rows[1]},3:{c:'DEST',init:false},4:{init:false}};
const execAssign=new Function('pregs','regIdx','opErr',
  core.slice(core.indexOf('  function setPRFromPose('),core.indexOf('    if (L.k === \'PRE\') {',core.indexOf('  function execAssign(')))+
  '\n  }\nreturn execAssign;')(pregs,x=>x.i,message=>{throw Error(message);});
const copy=(kind,i,points={})=>execAssign({lhs:{k:'PR',i:3},rhs:[{k:kind,i}]},{points});
copy('PR',1);
assert.equal(pregs[3].x,pregs[1].x);
assert.equal(pregs[3].cfg,pregs[1].cfg);
assert.equal(pregs[3].c,'DEST');
copy('PR',2);assert.deepEqual(pregs[3].j,pregs[2].j);assert.notEqual(pregs[3].j,pregs[2].j);
copy('P',1,{1:{...pregs[1],cfg:'N U T, 0, 0, 0'}});
assert.equal(pregs[3].cfg,'N U T, 0, 0, 0');
assert.equal(pregs[3].x,pregs[1].x);
assert.throws(()=>copy('PR',4),/Uninitialized/);
console.log('PASS PR/P assignments preserve exact pose, CONFIG, representation and destination comment');

const paths=process.argv.includes('--private-samples')?process.argv.slice(process.argv.indexOf('--private-samples')+1,process.argv.indexOf('--private-samples')+3):[];
const samples=paths.map(p=>fs.readFileSync(p));
const fieldPath=process.argv.includes('--field-sample')?process.argv[process.argv.indexOf('--field-sample')+1]:null;
const fieldFile=fieldPath?fs.readFileSync(fieldPath):null;
if(fieldFile){
  const parsed=imp.decode(fieldFile), native=reader.decodeBackup(fieldFile);
  assert.equal(parsed.kind,'PR');
  assert.equal(parsed.rows.length,native.count);
  const d=native.d;
  let ambiguous=0;
  parsed.rows.forEach((row,i)=>{
    const off=native.start+i*native.stride;
    const axis=Array.from({length:6},(_,k)=>d.getFloat32(off+28+4*k));
    assert.equal(row.c,Buffer.from(native.raw.subarray(off,off+10)).toString('latin1').split('\0')[0]);
    const init=Number.isFinite(axis[0]);
    assert.equal(row.init,init);
    if(!init)return;
    if(native.raw[off+22]===9)assert(axis.every((v,k)=>Object.is(row.j[k],v/degrees)));
    else{
      assert(axis.every((v,k)=>Object.is(row[['x','y','z','w','p','r'][k]],v)));
      if(row.vrConfigRaw!=null){assert.equal(row.vrConfigRaw,d.getUint32(off+52));assert.equal(row.cfg,null);ambiguous++;}
    }
  });
  assert(ambiguous>0);
  console.log('PASS reported USB file: every slot, pose, comment and original unverified CONFIG');
}

if(samples.length){
  const comment=(b,o,n)=>b.subarray(o,o+n).toString('latin1').split('\0')[0];
  for(let k=0;k<samples.length;k++){
    const file=imp.decode(samples[k]),b=Buffer.from(reader.unpack(samples[k]));
    assert.equal(file.kind,k===0?'R':'PR');
    file.rows.forEach((r,i)=>{
      const o=k===0?57+28*i:61+92*i;
      assert.equal(r.c,comment(b,o,k===0?17:10));
      if(k===0)assert(Object.is(r.v,b[o+17]===1?b.readInt32BE(o+20):b.readFloatBE(o+20)));
      else {
        const v=Array.from({length:6},(_,a)=>b.readFloatBE(o+28+4*a));
        if(b.readUInt32BE(o+28)===0x7fffffff)assert.equal(r.init,false);
        else if(b[o+22]===9){assert.equal(r.rep,'J');assert.deepEqual(r.j,v.map(x=>x/degrees));}
        else{
          assert.equal(r.rep,'C');
          assert.deepEqual([r.x,r.y,r.z,r.w,r.p,r.r],v);
          assert.equal(r.cfg,b[o+55]===48?'N U T, 0, 0, 0':'N D B, 0, 0, 0');
        }
      }
    });
  }
  console.log('PASS actual backup pair: all R values and R/PR comments, Cartesian CONFIG, joint and empty PR');
}

if(process.argv.includes('--browser'))(async()=>{
  const {chromium}=require('playwright');
  const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',
    args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    for(const [file,width,height,theme] of [
      ['dist/fanuc-roboguide.html',1280,800,'light'],
      ['mobile/index.html',844,390,'light'],
      ['mobile/touch.html',568,320,'dark']
    ]){
      const mobile=file.startsWith('mobile');
      const pg=await b.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile});
      const faults=[];pg.on('pageerror',e=>faults.push(e.message));pg.on('request',r=>{if(/^https?:/.test(r.url()))faults.push('network');});
      const url=pathToFileURL(path.join(__dirname,'..',file)).href;
      await pg.goto(url,{waitUntil:'domcontentloaded'});
      await pg.waitForFunction(()=>window.RobotCtrl?.regs[1]&&(!document.querySelector('#rg-start')||document.querySelector('#rg-start').hidden));
      await pg.evaluate(theme=>{
        document.body.classList.toggle('theme-light',theme==='light');
        Object.assign(RobotCtrl.regs[1],{v:777,c:'BEFORE'});
        Object.assign(RobotCtrl.pregs[3],{init:true,c:'BEFORE PR',x:44});
        Object.assign(RobotCtrl.sregs[1],{v:'unchanged',c:'DO NOT EDIT'});
      },theme);
      const readState=()=>pg.evaluate(()=>({
        r:{...RobotCtrl.regs[1]},p:{...RobotCtrl.pregs[3]},
        other:JSON.stringify([RobotCtrl.state.robotModel,RobotCtrl.state.joints,RobotCtrl.state.uframe,RobotCtrl.state.utool,
          RobotCtrl.sregs,RobotCtrl.userFrames,RobotCtrl.toolFrames,RobotCtrl.programs])
      }));
      const before=await readState();
      if(file.endsWith('/touch.html')){
        await pg.locator('#rg-nav [data-page="tools"]').click();
        await pg.locator('#rg-tools button:has-text("R·PR VR 가져오기")').click();
      }else{
        await pg.locator('#menubar .menu-item').first().click();
        await pg.locator('#menubar [onclick="RegisterVrImport.open()"]').click();
      }
      const input=pg.locator('[data-imp-files]'),ack=pg.locator('[data-imp-ack]'),error=pg.locator('[data-imp-error]');
      const apply=pg.locator('#reg-vr-import-apply'),undo=pg.locator('#reg-vr-import-undo'),preview=pg.locator('[data-imp-values]');
      const rFile={name:'numreg(1).vr',mimeType:'application/octet-stream',buffer:bytes.R};
      const pFile={name:'POSREG.VR',mimeType:'application/octet-stream',buffer:bytes.PR};
      if(samples.length&&file.startsWith('dist')){
        await input.setInputFiles(paths);
        await preview.waitFor();
        const looked=await preview.inputValue();
        assert.equal(looked.split('\n').length,200);
        assert.deepEqual(await readState(),before);
        await ack.check();
        await apply.click();
        const exact=await pg.evaluate(({r,p})=>{
          const bankMatches=(bank,rows)=>rows.every((row,i)=>Object.entries(row).every(([k,value])=>{
            const got=bank[i+1][k];
            return Array.isArray(value)?value.every((n,j)=>Object.is(n,got[j])):Object.is(value,got);
          }));
          // JSON transport does not preserve -0: nonzero numbers are exact.
          return bankMatches(RobotCtrl.regs,r)&&bankMatches(RobotCtrl.pregs,p);
        },{r:imp.decode(samples[0]).rows,p:imp.decode(samples[1]).rows});
        assert(exact,'Actual pair did not match the imported simulator banks');
        await undo.click();
        assert.deepEqual(await readState(),before);
      }
      if(fieldFile){
        await input.setInputFiles(fieldPath);
        await preview.waitFor();
        assert.match(await preview.inputValue(),/CONFIG 확인 필요/);
        await ack.check();await apply.click();
        const previewBank=imp.decode(fieldFile).rows;
        const matched=await pg.evaluate(rows=>{
          const unknown=rows.findIndex(r=>r.vrConfigRaw!=null)+1;
          const valid=rows.findIndex(r=>r.init&&r.rep==='J')+1;
          const chosen=RobotCtrl.pregs[unknown];
          const blocked=RobotCtrl.pointWorldT(null,{k:'PR',i:unknown}).err?.[0]==='INTP-310';
          const other=!RobotCtrl.pointWorldT(null,{k:'PR',i:valid}).err;
          const snap=RegisterExport.capture(RobotCtrl,Kinematics.getModel());
          const fields={PR:String(unknown)};
          const archived=JSON.parse(RegisterExport.json(snap,fields).content).registers.PR[0];
          const blockedExport=()=>{
            try{RegisterVrDirect.encode('PR',snap);return false;}catch(e){return /CONFIG 확인/.test(e.message);}
          };
          return unknown>0&&valid>0&&blocked&&other&&chosen.cfg===null&&
            archived.sourceConfigRaw===('0x'+chosen.vrConfigRaw.toString(16).padStart(8,'0'))&&
            blockedExport()&&rows.every((row,i)=>Object.entries(row).every(([k,value])=>{
              const got=RobotCtrl.pregs[i+1][k];
              return Array.isArray(value)?value.every((v,j)=>Object.is(v,got[j])):Object.is(value,got);
            }));
        },previewBank);
        assert(matched,'Reported USB bank did not apply exactly or CONFIG was not guarded');
        await undo.click();assert.deepEqual(await readState(),before);
      }
      await input.setInputFiles([rFile,{...pFile,buffer:bytes.PR.subarray(0,-1)}]);
      await error.waitFor();
      assert(await apply.isDisabled());
      assert.deepEqual(await readState(),before);
      await input.setInputFiles([rFile,{...rFile,name:'duplicate.VR'}]);
      await error.waitFor();
      assert.match(await error.textContent(),/같은 종류/);
      await input.setInputFiles([pFile,rFile]);
      await preview.waitFor();
      assert.match(await preview.inputValue(),/R\[1\] : SIGNED  \|  -1234/);
      assert(await apply.isDisabled());
      await pg.locator('[data-imp-kind]').selectOption('PR');
      assert.match(await preview.inputValue(),/PR\[3\] : OPEN SLOT!  \|  미기록/);
      assert.deepEqual(await readState(),before);
      await ack.check();
      await pg.evaluate(()=>{RobotCtrl.state.progStatus='PAUSED';});
      await apply.click();
      assert.match(await error.textContent(),/중지/);
      assert.deepEqual(await readState(),before);
      await pg.evaluate(()=>{RobotCtrl.state.progStatus='ABORTED';});
      await apply.click();
      const after=await readState();
      assert.deepEqual(after.r,dec.R.rows[0]);assert.deepEqual(after.p,dec.PR.rows[2]);
      assert.equal(after.other,before.other);
      await undo.click();
      assert.deepEqual(await readState(),before);
      await input.setInputFiles({name:'POSREG.VR',mimeType:'application/octet-stream',buffer:prVariant(2,false)});
      await preview.waitFor(); assert.equal((await preview.inputValue()).split('\n').length,2);
      await ack.check();await apply.click();
      assert.deepEqual((await readState()).p,before.p);
      await undo.click();
      assert.deepEqual(await readState(),before);
      await input.setInputFiles(rFile);await preview.waitFor();await ack.check();await apply.click();
      assert.deepEqual((await readState()).p,before.p);
      await pg.reload({waitUntil:'domcontentloaded'});
      await pg.waitForFunction(()=>window.RobotCtrl?.regs[1]?.v===-1234);
      assert.deepEqual((await readState()).r,dec.R.rows[0]);
      assert.deepEqual((await readState()).p,before.p);
      assert.deepEqual(faults,[]);
      await pg.close();console.log('PASS '+file+' USB file picker, preview, atomic apply, undo, persistence, theme '+theme);
    }
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
