'use strict';
// Exercise menu entry, preview invalidation, saved bytes and two separate
// experimental-TP acknowledgements. Never connect to a robot or a network.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {webkit,chromium} = require('playwright');
async function check(browser, entry, width, height) {
  const mobile = entry.startsWith('mobile/');
  const p = await browser.newPage({isMobile:mobile,hasTouch:mobile,acceptDownloads:true,viewport:{width,height}});
  p.setDefaultTimeout(22000);
  const faults = [];
  p.on('pageerror', e => faults.push(e.message));
  p.on('request', req => { if (/^https?:/.test(req.url())) faults.push('network'); });
  const loc = sel => p.locator(sel).first();
  // Tap actual hit-tested coordinates after scrolling controls into view.
  async function press(sel) {
    const l = loc(sel);
    await l.waitFor({state:'visible'});
    const target = await l.evaluate(el => {
      el.scrollIntoView({block:'nearest'});
      const r = el.getBoundingClientRect();
      const x = r.x+r.width/2, y = r.y+r.height/2;
      return {x,y,hit:el.contains(document.elementFromPoint(x,y))};
    });
    assert(target.hit,'Covered: '+sel+' '+JSON.stringify(target));
    if (mobile) await p.touchscreen.tap(target.x,target.y);
    else await p.mouse.click(target.x,target.y);
  }
  const fill = (k, v) => loc('[data-bank="' + k + '"]').fill(v);
  const select = f => loc('[data-format]').selectOption(f);
  const blocked = () => loc('#reg-export-save').isDisabled();
  const preview = async () => {
    await press('#reg-export-preview');
    await p.waitForFunction(()=>document.querySelector('#reg-export [data-preview]:not([hidden]), #reg-export [data-error]:not([hidden])'));
    if (await loc('[data-error]').isVisible()) throw Error(await loc('[data-error]').textContent());
    return loc('[data-code]').inputValue();
  };
  const save = async ext => {
    assert.equal(await blocked(), false);
    const [d] = await Promise.all([p.waitForEvent('download'),press('#reg-export-save')]);
    assert(d.suggestedFilename().endsWith(ext),d.suggestedFilename());
    return fs.readFileSync(await d.path());
  };
  try {
    await p.goto(pathToFileURL(path.join(__dirname,'..',entry)).href);
    await p.waitForFunction(()=>window.RobotCtrl?.regs[1] && (!document.querySelector('#rg-start')||document.querySelector('#rg-start').hidden));
    const state = () => p.evaluate(()=>JSON.stringify([RobotCtrl.regs,RobotCtrl.pregs,RobotCtrl.sregs,Object.keys(RobotCtrl.programs)]));
    await p.evaluate(()=>{
      Object.assign(RobotCtrl.regs[1],{v:-0.125,c:'예제'});
      Object.assign(RobotCtrl.regs[3],{v:0.1,c:'정밀도 검사'});
      Object.assign(RobotCtrl.pregs[5],{init:true,rep:'C',x:-10.25,y:0,z:25,w:180,p:0,r:90,cfg:'F D B, -1, 0, 1'});
      Object.assign(RobotCtrl.pregs[7],{init:true,rep:'J',j:[1,2,3,4,5,6]});
      Object.assign(RobotCtrl.sregs[1],{v:'=A1+1',c:'별도 보관'});
    });
    const before = await state();
    if (entry.endsWith('touch.html')) {
      await press('#rg-nav [data-page="tools"]');
      await press('#rg-tools button:has-text("레지스터 내보내기")');
    } else {
      await press('#menubar .menu-item');
      await press('#menubar [onclick="RegisterExport.open()"]');
    }
    await loc('#reg-export').waitFor();
    assert.equal(await loc('[data-format]').inputValue(),'csv');
    assert(await blocked());
    await press('[data-all="PR"]');
    assert.equal(await loc('[data-bank="PR"]').inputValue(),'5,7');
    await fill('R','1,2'); await fill('SR','1');
    assert.match(await preview(),/J6:6°/);
    const csv=(await save('.csv')).toString();
    assert(csv.startsWith('\uFEFF'));
    assert(csv.includes('"R[1]","예제","수치",-0.125'));
    assert(csv.includes('"PR[5]"') && csv.includes('"F D B, -1, 0, 1"'));
    assert(csv.includes('"PR[7]"') && csv.includes('1,2,3,4,5,6'));
    assert(csv.includes("\"'=A1+1\""));
    assert(!csv.includes('"R[3]"'));
    await select('json'); assert(await blocked());
    await preview();
    assert.equal(JSON.parse(await save('.json')).registers.SR[0].value,'=A1+1');
    await fill('SR',''); await fill('PR','5');
    await select('ls');
    await loc('[data-uf]').fill('2'); await loc('[data-ut]').fill('1');
    await preview(); assert(await blocked());
    await press('[data-ack]');
    const ls=(await save('.LS')).toString();
    assert(ls.includes('PR[5]=P[1]') && ls.includes('R[1]=-0.125'));
    await select('tp');
    assert(await blocked());
    const text = await preview();
    assert.match(text,/PR\[5\]=P\[1\]/);
    assert.equal(await loc('[data-targets]').innerText(),'R[1], R[2], PR[5]');
    await press('[data-ack]'); assert(await blocked());
    await press('[data-target-check]'); assert(!await blocked());
    const tp = await save('.TP');
    const decoded = await p.evaluate(a=>FanucTpCodec.tpToLs(new Uint8Array(a)).ls,Array.from(tp));
    assert.equal(decoded.replace(/\r/g,''),text);
    await fill('R','3'); assert(await blocked());
    await press('#reg-export-preview');
    await loc('[data-error]').waitFor();
    assert.match(await loc('[data-error]').textContent(),/정밀도/);
    assert(await blocked());
    assert(!(await loc('[data-ack]').isChecked()));
    assert(!(await loc('[data-target-check]').isChecked()));
    assert.equal(await state(),before);
    assert.deepEqual(faults,[]);
    console.log('PASS',browser.version(),entry,width+'×'+height,'CSV, JSON, LS, experimental TP, blocked precision loss, readonly state');
  } finally { await p.close(); }
}
(async()=>{
  for(const key of ['chromium','webkit']){
    if(process.argv[2] && process.argv[2]!==key)continue;
    const b=key==='webkit'?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):
      await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
    try {
      if(key==='chromium') await check(b,'dist/fanuc-roboguide.html',1366,768);
      await check(b,'mobile/index.html',844,390);
      await check(b,'mobile/index.html',390,844);
      await check(b,'mobile/touch.html',568,320);
    } finally {await b.close();}
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
