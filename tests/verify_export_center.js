'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {pathToFileURL}=require('node:url');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const center=new Function(read('src/v10/v10-export-center.js')+'\nreturn ExportCenter;')();
const a=Buffer.from([0,255,12,44]),b=Buffer.from('text\n');
const unpackPython=zip=>{
  const p=spawnSync('python3',['-c',`import base64,io,json,sys,zipfile
z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))
assert z.testzip() is None
print(json.dumps({n:base64.b64encode(z.read(n)).decode() for n in z.namelist()}))`],{input:zip,encoding:'utf8'});
  assert.equal(p.status,0,p.stderr);return JSON.parse(p.stdout);
};
assert.deepEqual(unpackPython(center.zip([{name:'DEMO.TP',bytes:a},{name:'DEMO.LS',bytes:b}])),{
  'DEMO.TP':a.toString('base64'),'DEMO.LS':b.toString('base64')
});
assert.throws(()=>center.zip([{name:'../DEMO.TP',bytes:a},{name:'DEMO.LS',bytes:b}]),/이름/);
assert.throws(()=>center.zip([{name:'NUMREG.VR',bytes:a},{name:'numreg.vr',bytes:b}]),/중복/);
console.log('PASS ZIP independent extraction, CRC and file naming');

if(process.argv.includes('--browser'))(async()=>{
  const {chromium}=require('playwright');
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    for(const [file,width,height] of [
      ['dist/fanuc-roboguide.html',1280,800],['mobile/index.html',844,390],['mobile/touch.html',568,320]
    ]){
      const mobile=file.startsWith('mobile'), touch=file.endsWith('touch.html');
      const pg=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,acceptDownloads:true});
      const errors=[];pg.on('pageerror',e=>errors.push(e.message));pg.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('network');});
      await pg.goto(pathToFileURL(path.join(__dirname,'..',file)).href);
      await pg.waitForFunction(()=>window.RobotCtrl?.pregs[100]&&(!document.querySelector('#rg-start')||document.querySelector('#rg-start').hidden));
      await pg.evaluate(()=>{
        const p=LSParser.parse('/PROG BATCH\n/MN\n   1: R[1]=7 ;\n   2: END ;\n/POS\n/END\n');
        if(!p.ok)throw Error(p.error);
        RobotCtrl.programs.BATCH=p.prog;
        RobotCtrl.setSelProg('BATCH');
        Object.assign(RobotCtrl.regs[1],{v:7,c:'R CHECK'});
        Object.assign(RobotCtrl.pregs[1],{init:true,rep:'J',j:[1,2,3,4,5,6],c:'J CHECK'});
        Object.assign(RobotCtrl.pregs[2],{init:true,rep:'C',cfg:null,vrConfigRaw:49,c:'C CHECK'});
      });
      const snapshot=()=>pg.evaluate(()=>JSON.stringify([RobotCtrl.state.selProg,RobotCtrl.regs,RobotCtrl.pregs,RobotCtrl.programs]));
      const before=await snapshot();
      function button(name){return pg.locator('[data-x-'+name+']');}
      if(touch){
        await pg.locator('#rg-nav [data-page="tools"]').click();
        await pg.locator('#rg-tools button:has-text("내보내기 (TP·LS·VR)")').click();
      }else{
        await pg.locator('#menubar .menu-item').first().click();
        await pg.locator('#menubar [onclick="ExportCenter.open()"]').click();
      }
      await pg.locator('#rg-export-center').waitFor();
      assert(await button('preview').isDisabled());
      assert(!await button('vr-box').isVisible());
      await button('vr').check();
      assert(!await button('program-box').isVisible());
      assert.equal(await button('mode').inputValue(),'joint');
      await button('r').check();
      await button('tp').check();
      await button('ls').check();
      await button('mode').selectOption('full');
      await button('preview').click();
      assert.match(await button('error').textContent(),/CONFIG 확인/);
      assert(await button('save').isDisabled());
      await button('mode').selectOption('joint');
      await button('preview').click();
      assert.match(await button('output').textContent(),/BATCH-EXPORT.zip · 4개 파일/);
      assert(await button('save').isDisabled());
      assert.match(await button('ack-text').textContent(),/직교 PR의 위치는 미기록/);
      assert(await button('ls-view').isVisible());
      const expected=await pg.evaluate(()=>{
        const snap=RegisterExport.capture(RobotCtrl,Kinematics.getModel());
        const ls=App.exportLS('BATCH');
        return Object.fromEntries([
          ['BATCH.LS',new TextEncoder().encode(ls)],
          ['BATCH.TP',FanucTpCodec.lsToTp(ls).bytes],
          ['NUMREG.VR',RegisterVrDirect.encode('R',snap).bytes],
          ['POSREG.VR',RegisterVrDirect.encodeJointOnly(snap).bytes]
        ].map(([n,v])=>[n,btoa(String.fromCharCode(...v))]));
      });
      await button('ack').check();
      const [archive]=await Promise.all([pg.waitForEvent('download'),button('save').click()]);
      assert.equal(archive.suggestedFilename(),'BATCH-EXPORT.zip');
      assert.deepEqual(unpackPython(fs.readFileSync(await archive.path())),expected);
      await button('tp').uncheck();await button('vr').uncheck();
      assert(await button('save').isDisabled());
      assert(!await button('vr-box').isVisible());
      await button('preview').click();
      assert(!await button('ack-row').isVisible());
      const [fileLS]=await Promise.all([pg.waitForEvent('download'),button('save').click()]);
      assert.equal(fileLS.suggestedFilename(),'BATCH.LS');
      assert.equal(fs.readFileSync(await fileLS.path()).toString('base64'),expected['BATCH.LS']);
      assert.equal(await snapshot(),before);
      assert.deepEqual(errors,[]);
      await pg.close();console.log('PASS '+file+' unified file menu, selection, blocked failed VR, ZIP exact bytes, standalone LS and read-only state');
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
