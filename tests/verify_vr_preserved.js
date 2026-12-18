'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const core=read('src/base/fanuc-roboguide-core.html'), start=core.indexOf('const MAGIC = 0xfeef0001;');
const compress=new Function('Buffer',core.slice(start,core.indexOf('function readCString(',start))+';return compressTP;')(Buffer);
const [reader,direct,imp]=new Function('FanucTpCodec',[
  'v10-vr-export.js','v10-vr-direct.js','v10-vr-import.js'
].map(name=>read('src/v10/'+name)).join('\n')+'\nreturn [RegisterVrExport,RegisterVrDirect,RegisterVrImport];')({compressVrPayload:compress});
const bank=rows=>({banks:{PR:Object.fromEntries(rows.map((x,i)=>[i+1,structuredClone(x)]))}});
const seed=bank(Array.from({length:100},()=>({init:false,c:''})));
Object.assign(seed.banks.PR,{
  1:{init:true,rep:'J',j:[-10,25,3,0,2,110],c:'SYN JOINT'},
  2:{init:true,rep:'C',x:120,y:25,z:-20,w:0,p:30,r:-90,cfg:'N U T, 0, 0, 0',c:'SYN CART'},
  3:{init:true,rep:'C',x:60,y:-50,z:40,w:0,p:10,r:180,cfg:'N U T, 0, 0, 0',c:'OPAQUE'},
  4:{init:false,c:'EMPTY'}
});
const original=Buffer.from(reader.unpack(direct.encode('PR',seed).bytes));
const pos=i=>61+92*(i-1);
const main=original.subarray(0,-2020);  // No extension table.
main.fill(0,pos(1)+56,pos(1)+68);
main.writeUInt16BE(0,pos(3)+26);main.writeUInt32BE(0x31,pos(3)+52);
const synthetic=Buffer.from(compress(main));
const fieldPath=process.argv.includes('--field-sample')?process.argv[process.argv.indexOf('--field-sample')+1]:null;
const bytes=fieldPath?fs.readFileSync(fieldPath):synthetic;
const opaqueIndex=rows=>rows.findIndex(x=>x.vrConfigRaw!=null)+1;
const knownIndex=rows=>rows.findIndex(x=>x.init&&x.vrConfigRaw==null)+1;
const keys=(row)=>row.rep==='J'?row.j:[row.x,row.y,row.z,row.w,row.p,row.r];
function verify(originalBytes) {
  const old=imp.decode(originalBytes),source=reader.decodeBackup(originalBytes);
  assert(old.rows.some(x=>x.vrConfigRaw!=null));
  const snap=bank(old.rows);
  assert.throws(()=>direct.encode('PR',snap),/CONFIG 확인/);
  const identical=direct.encodePreservedPr(originalBytes,snap);
  assert.equal(identical.name,'POSREG.VR');
  assert.deepEqual(Buffer.from(identical.bytes),originalBytes);
  assert.equal(identical.changed,0);
  const opaque=opaqueIndex(old.rows),known=knownIndex(old.rows);
  const pr=snap.banks.PR;
  pr[opaque].c='NEW NOTE';
  if(pr[known].rep==='J')pr[known].j[0]+=0.125; else pr[known].x+=0.125;
  const output=direct.encodePreservedPr(originalBytes,snap);
  assert.equal(output.changed,2);
  assert.equal(output.preserved,old.rows.filter(x=>x.vrConfigRaw!=null).length);
  const back=imp.decode(output.bytes), raw=reader.decodeBackup(output.bytes).raw;
  assert.equal(back.rows[opaque-1].c,'NEW NOTE');
  assert.deepEqual(keys(back.rows[opaque-1]),keys(old.rows[opaque-1]));
  assert.notEqual(keys(back.rows[known-1])[0],keys(old.rows[known-1])[0]);
  const changes=Array.from(raw).flatMap((v,i)=>v===source.raw[i]?[]:[i]);
  assert(changes.length>0&&changes.every(o=>(o>=pos(opaque)&&o<pos(opaque)+10)||
    (o>=pos(known)+28&&o<pos(known)+32)));
  assert.equal(Buffer.from(output.bytes).subarray(0,4).toString('hex'),originalBytes.subarray(0,4).toString('hex'));
  pr[opaque].x+=1;
  assert.throws(()=>direct.encodePreservedPr(originalBytes,snap),/좌표는 바꿀 수 없습니다/);
  pr[opaque]=structuredClone(old.rows[opaque-1]);pr[opaque].vrConfigRaw=0x04===pr[opaque].vrConfigRaw?0x31:0x04;
  assert.throws(()=>direct.encodePreservedPr(originalBytes,snap),/CONFIG가 원본과 다릅니다/);
  pr[opaque]=structuredClone(old.rows[opaque-1]);pr[opaque].init=false;
  assert.throws(()=>direct.encodePreservedPr(originalBytes,snap),/기록 상태/);
  pr[opaque]=structuredClone(old.rows[opaque-1]);pr[opaque].c='한글';
  assert.throws(()=>direct.encodePreservedPr(originalBytes,snap),/ASCII/);
}
verify(synthetic);
verify(Buffer.from(main));
if(fieldPath)verify(bytes);
console.log('PASS preserved PR: exact unedited backup, changed comment and verified axis, opaque pose/CONFIG unchanged, invalid edits blocked');

if(process.argv.includes('--browser'))(async()=>{
  const {chromium}=require('playwright');
  const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    for(const [pathName,width,height] of [['dist/fanuc-roboguide.html',1280,800],['mobile/index.html',844,390]]){
      const mobile=pathName.startsWith('mobile');
      const pg=await b.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,acceptDownloads:true});
      const errors=[];pg.on('pageerror',x=>errors.push(x.message));
      pg.on('request',x=>{if(/^https?:/.test(x.url()))errors.push('network');});
      await pg.goto(pathToFileURL(path.join(__dirname,'..',pathName)).href);
      await pg.waitForFunction(()=>window.RobotCtrl?.pregs[100]);
      const selectFile={name:'posreg.vr',mimeType:'application/octet-stream',buffer:bytes};
      async function fileMenu(action){
        await pg.locator('#menubar .menu-item').first().click();
        await pg.locator('#menubar [onclick="'+action+'"]').click();
      }
      await fileMenu('RegisterVrImport.open()');
      await pg.locator('[data-imp-files]').setInputFiles(selectFile);
      await pg.locator('[data-imp-ack]').check();
      await pg.locator('#reg-vr-import-apply').click();
      await pg.locator('#modal-ftr button:has-text("닫기")').click();
      const old=imp.decode(bytes), opaque=opaqueIndex(old.rows);
      async function openExport(){
        await fileMenu('RegisterExport.open()');
        await pg.locator('[data-open-vr-direct]').click();
        await pg.locator('[data-direct-kind]').selectOption('PR');
      }
      async function download(){
        const save=pg.locator('#direct-vr-save');
        assert(await save.isDisabled());
        await pg.locator('[data-direct-ack]').check();
        const [dl]=await Promise.all([pg.waitForEvent('download'),save.click()]);
        assert.equal(dl.suggestedFilename(),'POSREG.VR');
        return fs.readFileSync(await dl.path());
      }
      await openExport();
      assert.match(await pg.locator('[data-direct-keep]').textContent(),/원본 보존.*변경된 PR 0개/);
      assert.deepEqual(await download(),bytes);
      await pg.locator('#modal-ftr button:has-text("닫기")').click();
      await pg.evaluate(i=>{RobotCtrl.pregs[i].c='USB NOTE';RegisterVrDirect.setPrSource(null);},opaque);
      await openExport();
      assert.match(await pg.locator('[data-direct-error]').textContent(),/CONFIG 확인/);
      await pg.locator('[data-direct-source]').setInputFiles(selectFile);
      await pg.locator('[data-direct-keep]').waitFor();
      assert.match(await pg.locator('[data-direct-keep]').textContent(),/변경된 PR 1개/);
      const after=imp.decode(await download());
      assert.equal(after.rows[opaque-1].c,'USB NOTE');
      assert.deepEqual({...after.rows[opaque-1],c:old.rows[opaque-1].c},old.rows[opaque-1]);
      assert.equal(await pg.evaluate(i=>RobotCtrl.pregs[i].c,opaque),'USB NOTE');
      await pg.locator('[data-direct-clear-source]').click();
      assert.match(await pg.locator('[data-direct-error]').textContent(),/CONFIG 확인/);
      assert.deepEqual(errors,[]);
      await pg.close();
      console.log('PASS '+pathName+' imported source reuse, exact file download, source picker without reimport, edited comment and fallback guard');
    }
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
