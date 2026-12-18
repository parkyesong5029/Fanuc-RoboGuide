'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const core=read('src/base/fanuc-roboguide-core.html'),start=core.indexOf('const MAGIC = 0xfeef0001;');
const compress=new Function('Buffer',core.slice(start,core.indexOf('function readCString(',start))+';return compressTP;')(Buffer);
const [reader,direct,imp]=new Function('FanucTpCodec',[
  'v10-vr-export.js','v10-vr-direct.js','v10-vr-import.js'
].map(n=>read('src/v10/'+n)).join('\n')+'\nreturn [RegisterVrExport,RegisterVrDirect,RegisterVrImport];')({compressVrPayload:compress});
const rad=Math.PI/180;
const wrap=rows=>({banks:{PR:Object.fromEntries(rows.map((x,i)=>[i+1,structuredClone(x)]))}});
const synthetic=Array.from({length:100},()=>({init:false,c:''}));
synthetic[0]={init:true,rep:'J',j:[12.5,-25,1e-8,-0,35,120],c:'JOINT 1'};
synthetic[1]={init:true,rep:'C',x:99,y:88,z:77,w:66,p:55,r:44,cfg:'F D B, 1, -1, 0',c:'CART POS'};
synthetic[19]={init:true,rep:'C',x:65,y:44,z:72,w:15,p:25,r:10,cfg:null,vrConfigRaw:49,c:'VERIFY CFG'};
synthetic[99]={init:false,c:'EMPTY 100'};
const inFile=process.argv.includes('--field-sample')?process.argv[process.argv.indexOf('--field-sample')+1]:null;
const samples=inFile?[synthetic,imp.decode(fs.readFileSync(inFile)).rows]:[synthetic];
function check(rows) {
  const snapshot=wrap(rows),before=structuredClone(snapshot);
  const exported=direct.encodeJointOnly(snapshot),decoded=imp.decode(exported.bytes);
  assert.equal(exported.name,'POSREG.VR');assert.equal(decoded.rows.length,100);assert.deepEqual(snapshot,before);
  assert.equal(exported.jointCount,rows.filter(x=>x.init&&x.rep==='J').length);
  assert.equal(exported.omittedCount,rows.filter(x=>x.init&&x.rep==='C').length);
  const raw=reader.decodeBackup(exported.bytes).d;
  rows.forEach((row,i)=>{
    const result=decoded.rows[i], start=61+92*i, isJ=row.init&&row.rep==='J';
    assert.equal(result.c,row.c);
    assert.equal(raw.getUint32(start+52),0);
    assert.equal(result.init,isJ);
    assert.equal(!!exported.rows[i].teachRequired,row.init&&row.rep==='C');
    if(isJ){
      assert.equal(result.rep,'J');
      assert.deepEqual(result.j,row.j.map(x=>Math.fround(x*rad)/rad));
      assert.equal(raw.getUint32(start+20),0x20010906);
    }else{
      assert.equal(result.vrConfigRaw,undefined);
      for(let k=0;k<6;k++)assert.equal(raw.getUint32(start+28+4*k),0x7fffffff);
    }
  });
  return Buffer.from(exported.bytes);
}
for(const x of samples)check(x);
const preflight=wrap(synthetic);
assert.throws(()=>direct.encode('PR',preflight),/CONFIG/);
preflight.banks.PR[1].j[3]=NaN;assert.throws(()=>direct.encodeJointOnly(preflight),/J1–J6/);
preflight.banks.PR[1].j[3]=1;preflight.banks.PR[20].c='한글';assert.throws(()=>direct.encodeJointOnly(preflight),/코멘트/);
console.log('PASS joint-only POSREG: no source needed, six axes, all comments, Cartesian slots empty and original bank unchanged');

if(process.argv.includes('--browser'))(async()=>{
  const {chromium}=require('playwright');
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    for(const [file,width,height] of [
      ['dist/fanuc-roboguide.html',1280,800],['mobile/index.html',844,390],['mobile/touch.html',568,320]
    ]){
      const mobile=file.startsWith('mobile'), touch=file.endsWith('touch.html');
      const page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,acceptDownloads:true});
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('network');});
      await page.goto(pathToFileURL(path.join(__dirname,'..',file)).href);
      await page.waitForFunction(()=>window.RobotCtrl?.pregs[100]&&(!document.querySelector('#rg-start')||document.querySelector('#rg-start').hidden));
      // Exercise the real USB file when available, including its unresolved CONFIGs.
      if(inFile){
        if(touch){
          await page.locator('#rg-nav [data-page="tools"]').click();
          await page.locator('#rg-tools button:has-text("R·PR VR 가져오기")').click();
        }else{
          await page.locator('#menubar .menu-item').first().click();
          await page.locator('#menubar [onclick="RegisterVrImport.open()"]').click();
        }
        await page.locator('[data-imp-files]').setInputFiles(inFile);
        await page.locator('[data-imp-ack]').check();
        await page.locator('#reg-vr-import-apply').click();
        await page.locator('#modal-ftr button:has-text("닫기")').click();
      } else {
        // Preserve negative zero when the test-data transport serializes JS values.
        await page.evaluate(rows=>{rows.forEach((row,i)=>{RobotCtrl.pregs[i+1]={...row};});RobotCtrl.pregs[1].j[3]=-0;},synthetic);
      }
      const prior=await page.evaluate(()=>JSON.stringify(RobotCtrl.pregs));
      if(touch){
        const nav=page.locator('#rg-nav [data-page="tools"]');
        if(await nav.isVisible())await nav.click();
        await page.locator('#rg-tools button:has-text("레지스터 내보내기")').click();
      }else{
        await page.locator('#menubar .menu-item').first().click();
        await page.locator('#menubar [onclick="RegisterExport.open()"]').click();
      }
      await page.locator('[data-open-vr-direct]').click();
      const kind=page.locator('[data-direct-kind]'), ack=page.locator('[data-direct-ack]');
      const save=page.locator('#direct-vr-save'), values=page.locator('[data-direct-values]');
      await kind.selectOption('PR_JOINT');
      assert(!await page.locator('[data-direct-source-row]').isVisible());
      const preview=await values.inputValue();
      assert.match(preview,/J1–J6/);assert.match(preview,/위치 미기록 \(직교 제외, 다시 티칭\)/);
      assert.doesNotMatch(preview,/XYZWPR|CONFIG/);
      assert.match(await page.locator('[data-direct-keep]').textContent(),/조인트 .*개 저장/);
      assert.match(await page.locator('.reg-export-ack').textContent(),/전체가 교체/);
      assert(await save.isDisabled());
      await ack.check();
      await kind.selectOption('R');await kind.selectOption('PR_JOINT');
      assert(!await ack.isChecked());assert(await save.isDisabled());
      await ack.check();
      const [download]=await Promise.all([page.waitForEvent('download'),save.click()]);
      assert.equal(download.suggestedFilename(),'POSREG.VR');
      const expected=check(samples.at(-1));
      assert.deepEqual(reader.decodeBackup(fs.readFileSync(await download.path())).raw,reader.decodeBackup(expected).raw);
      assert.equal(await page.evaluate(()=>JSON.stringify(RobotCtrl.pregs)),prior);
      assert.deepEqual(errors,[]);
      await page.close();
      console.log('PASS '+file+' selected joint-only output, preview and confirm, downloaded file verified without modifying PR');
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
