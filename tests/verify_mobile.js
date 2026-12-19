'use strict';
// Test the committed file itself: no dev server, mocks, CDN or desktop rebuild.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const { pathToFileURL }=require('node:url');
const { chromium, webkit }=require('playwright');
const file=path.join(__dirname,'../mobile/touch.html');
const html=fs.readFileSync(file,'utf8');
assert(!/<script\b[^>]+\bsrc\s*=/i.test(html));
assert(html.includes("'fanuc_rg_mobile_sim_v2'"));
assert(!html.includes("'fanuc_rg_sim_v2'"));
for(const block of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) new Function(block[1]);

const sizes=[
  [320,568],[568,320], [390,844],[844,390], [360,740],[740,360],
  [412,915],[915,412], [768,1024],[1024,768], [800,1280],[1280,800],
  [820,1180],[1180,820], [1024,1366],[1366,1024],
  [375,547],[667,320], [360,640],[640,360],
  [393,852,[59,0,34,0]], [852,393,[0,59,21,59]]
];
async function layout(page,tap) {
  for(const [width,height,insets=[0,0,0,0]] of sizes) {
    await page.setViewportSize({width,height});
    await page.evaluate(insets=>['--t','--r','--b','--l'].forEach((k,i)=>document.documentElement.style.setProperty(k,insets[i]+'px')),insets);
    for(const tab of ['run','jog','pendant','tools']) {
      await tap('[data-page='+tab+']');
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
      const issues=await page.evaluate(tab=>{
        const root=document.getElementById('rg'), errors=[];
        if(root.dataset.tab!==tab) errors.push('navigation');
        const {width:w,height:h}=root.getBoundingClientRect();
        if(w>innerWidth+1 || h>innerHeight+1 || root.scrollWidth>w+1 || root.scrollHeight>h+1) errors.push('canvas');
        const list='#rg-nav button,#rg-head button,#rg-transport button,#rg-jog button,#rg-keyboard button,#rg-perspective button,#rg-camera-keys button';
        for(const el of root.querySelectorAll(list)) {
          if(!el.offsetWidth) continue;
          const r=el.getBoundingClientRect(), k=el.id||el.getAttribute('aria-label')||el.textContent;
          if(r.width<44 || r.height<44 || r.left<-.5 || r.top<-.5 || r.right>w+.5 || r.bottom>h+.5) errors.push(k+' bounds');
          if(el.scrollWidth>el.clientWidth+1) errors.push(k+' truncation');
          const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
          if(!el.contains(hit)) errors.push(k+' covered');
        }
        if(tab==='run' && !document.getElementById('rg-play').offsetHeight) errors.push('missing play');
        if(tab==='pendant' && document.querySelector('#rg .pn-s').clientHeight<42) errors.push('LCD');
        return errors;
      },tab);
      assert.deepEqual(issues,[],width+' × '+height+' '+tab+': '+issues.join(', '));
    }
  }
}
async function flows(page,tap) {
  const action=key=>tap('[data-action="'+key+'"]:visible');
  const nav=key=>tap('[data-page='+key+']');
  const choice=label=>page.locator('#rg-sheet [data-choice]').filter({hasText:label}).first().tap();
  const tool=label=>page.locator('#rg-tools button').filter({hasText:label}).first().tap();
  const state=()=>page.evaluate(()=>RobotCtrl.state.progStatus);
  const wait=fn=>page.waitForFunction(fn,null,{timeout:15000});
  const joints=()=>page.evaluate(()=>RobotCtrl.state.joints);
  const home=await joints();
  assert.equal(await page.locator('#rg-program-name').textContent(),'DEMO_01');
  assert.equal(await page.evaluate(()=>RobotCtrl.programs.DEMO_01.lines.length),5);
  const cam=()=>page.evaluate(()=>Scene3D.getInternals().camState.dist);
  const dist=await cam();
  await action('in');
  assert((await cam())<dist);
  await action('fit');
  assert.equal(await cam(),dist);
  await action('camera');await choice('정면');
  assert.equal(await page.locator('#rg-camera-label').innerText(),'정면');
  await action('fit');
  await tap('#rg-play');
  await wait(()=>RobotCtrl.state.progStatus==='RUNNING' && RobotCtrl.state.joints[0]>.01);
  await tap('#rg-mode');
  assert.equal(await state(),'PAUSED');
  const paused=await joints();
  const t=await page.evaluate(()=>RobotCtrl.state.cycleTime);
  await page.waitForTimeout(170);
  assert.deepEqual(await joints(),paused);
  await action('focus');
  assert(await page.locator('#rg-nav').isHidden());
  await tap('#rg-presentation [data-action=play]');
  await wait(()=>RobotCtrl.state.progStatus==='RUNNING');
  assert((await page.evaluate(()=>RobotCtrl.state.cycleTime))>=t);
  // Advance the same interpreter deterministically rather than waiting on
  // software WebGL frame rates. Start, movement and pause above use real time.
  const demo=await page.evaluate(()=>{
    const seen=new Set();
    for(let i=0;i<2000&&RobotCtrl.state.progStatus==='RUNNING';++i){
      seen.add(RobotCtrl.ex.idx);RobotCtrl.tick(.03);
    }
    return {status:RobotCtrl.state.progStatus,fault:RobotCtrl.fault(),last:Math.max(...seen)};
  });
  assert.deepEqual(demo,{status:'ABORTED',fault:false,last:5});
  assert.deepEqual(await joints(),home);
  await action('focus');
  await tap('#rg-rate');await choice('2×');
  assert.equal(await page.locator('#rg-rate').textContent(),'2×');
  await tap('#rg-play');
  await wait(()=>RobotCtrl.state.progStatus==='RUNNING');
  await action('abort');
  assert.equal(await state(),'ABORTED');
  console.log('  PASS camera, presentation, demo, hold, resume, full cycle, rate and abort');
  await nav('jog');
  await tap('#rg-arm');
  assert(await page.evaluate(()=>RobotCtrl.state.mode==='T1'&&RobotCtrl.state.tpEnabled));
  await tap('#rg-arm');
  assert(await page.evaluate(()=>RobotCtrl.isShift()));
  await tap('[data-axis="1"]');
  const plus=page.locator('#rg-motion [data-dir="1"]');
  const before=await joints();
  // Playwright supports taps but not a sustained touch API across both engines.
  // Use the same Pointer Events path for long press, out-of-bounds and cancel.
  const down=async()=>{
    const box=await plus.boundingBox();
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await page.mouse.down();
    await wait(()=>RobotCtrl.activeJog?.axis===1);
  };
  await down();
  await page.waitForFunction(v=>RobotCtrl.state.joints[1]>v,before[1]);
  await page.mouse.up();
  const after=await joints();
  await page.waitForTimeout(120);
  assert.deepEqual(after,await joints());
  await down();await page.mouse.move(3,3);
  assert.equal(await page.evaluate(()=>RobotCtrl.activeJog),null);
  await page.mouse.up();
  await plus.evaluate(el=>{
    for(const type of ['pointerdown','pointercancel']) {
      el.dispatchEvent(new PointerEvent(type,{pointerId:99,isPrimary:true,pointerType:'touch',button:0,bubbles:true}));
      if((type==='pointerdown')!==!!RobotCtrl.activeJog) throw Error('pointer cancellation failed');
    }
  });
  await tap('#rg-coord'); await choice('WORLD');
  await wait(()=>document.querySelector('[data-axis="1"] span').textContent==='Y');
  await tap('#rg-coord');await choice('JOINT');
  await action('teach');await choice('새 프로그램');
  const input=page.locator('#rg-new-name');
  await input.fill('DEMO_01');await action('create');
  assert.match(await page.locator('#rg-sheet .validation').innerText(),/이미/);
  await input.fill('test_01');await input.press('Enter');
  await wait(()=>RobotCtrl.state.selProg==='TEST_01');
  assert.deepEqual(await page.evaluate(()=>RobotCtrl.programs.TEST_01.points[1].j),(await joints()).map(n=>+n.toFixed(3)));
  await action('teach');await choice('TEST_01에 추가');
  await wait(()=>RobotCtrl.programs.TEST_01.lines.length===2);
  await nav('pendant');
  for(const k of ['SELECT','EDIT','DATA']) {
    await tap('[data-keypad='+k+']');
    const screen=await page.evaluate(()=>TP.ui.panes[TP.ui.focus].scr);
    assert.equal(screen,k);
  }
  await tap('[data-bank=number]');
  await tap('[data-keypad="7"]');
  await tap('[data-keypad=ENTER]');
  await tap('[data-bank=basic]');
  await tap('[data-keypad=EDIT]');
  await page.waitForTimeout(600);
  assert(await page.evaluate(()=>localStorage.getItem('fanuc_rg_mobile_sim_v2')&&!localStorage.getItem('fanuc_rg_sim_v2')));
  await page.reload();
  await wait(()=>document.getElementById('rg-start').hidden);
  assert.equal(await page.locator('#rg-program-name').textContent(),'TEST_01');
  assert.equal(await page.evaluate(()=>RobotCtrl.programs.TEST_01.lines.length),2);
  console.log('  PASS manual mode, SHIFT, jog, pointer release/exit/cancel, teaching, keypad and reload');
  await nav('tools');
  await tool('내보내기 (TP·LS·VR)');
  await tap('[data-x-ls]');
  await tap('[data-x-preview]');
  await tap('[data-x-ls-view] summary');
  const ls=await page.locator('[data-x-ls-text]').inputValue();
  assert.match(ls,/\/PROG\s+TEST_01/);
  assert.match(ls,/P\[2\]/);
  const [dl]=await Promise.all([
    page.waitForEvent('download'),
    tap('[data-x-save]')
  ]);
  assert.equal(dl.suggestedFilename(),'TEST_01.LS');
  assert.equal(fs.readFileSync(await dl.path(),'utf8').replace(/\r/g,''),ls);
  await page.locator('#modal-ftr button').filter({hasText:'닫기'}).tap();
  await tool('LS 가져오기');
  await page.locator('#ls-import-area').fill(ls.replace('TEST_01','COPY_01'));
  await page.locator('#modal-ftr button').filter({hasText:'가져오기'}).tap();
  await wait(()=>RobotCtrl.programs.COPY_01?.lines.length===2);
  for(const [name,selector] of [
    ['3D CAD','#wc-panel.open'],['가상 PLC','#plc-panel.open'],['I/O·레지스터','#inspector'],
    ['빠른 배치','#v10-drawer.open'],['표면 피킹','#v10-drawer.open'],['티칭 실습','#lab-panel.visible'],
    ['그리퍼','#wc-panel.open .wc-body']
  ]){
    await tool(name);
    await page.locator('#rg-panel '+selector).waitFor({state:'visible'});
    if (name==='표면 피킹') {
      await action('snap');
      assert(await page.evaluate(()=>MobileEdition.snap));
      await tap('[onclick="PathTools.toggleCadPickMode()"]');
      await page.locator('#v10-pick-hud.show').waitFor({state:'visible'});
    }
    await nav('tools');
  }
  await nav('run');
  const ids=await page.evaluate(()=>Object.keys(Kinematics.MODELS));
  for(let i=0;i<ids.length;i++){
    await tap('#rg-model');
    await tap('[data-choice="'+i+'"]');
    assert.equal(await page.evaluate(()=>RobotCtrl.state.robotModel),ids[i]);
  }
  console.log('  PASS LS download + reimport, 7 tool panes, '+ids.length+' robot models');
}
async function verify(name) {
  const opts=name==='webkit'?{executablePath:process.env.WEBKIT_PATH}:
    {executablePath:process.env.CHROMIUM_PATH,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']};
  const browser=await (name==='webkit'?webkit:chromium).launch(opts);
  try {
    const page=await browser.newPage({isMobile:true,hasTouch:true,locale:'ko-KR',viewport:{width:390,height:844}});
    page.setDefaultTimeout(15000);
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e);});
    page.on('request',r=>{if(/^https?:/.test(r.url())) errors.push('network: '+r.url());});
    page.on('dialog',d=>{errors.push('dialog: '+d.message());d.dismiss();});
    const tap=sel=>page.locator(sel).tap();
    await page.goto(pathToFileURL(file).href);
    await page.waitForFunction(()=>document.getElementById('rg-start').hidden&&Scene3D.getInternals().renderer.info.render.calls>0);
    console.log(name,browser.version(),'file launch / WebGL OK');
    if(!process.argv.includes('--layout-only')) await flows(page,tap);
    if(!process.argv.includes('--flows-only')) {
      await layout(page,tap);
      console.log('  PASS '+sizes.length+' viewport sizes × 4 touch tabs');
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
}
(async()=>{
  const engine=process.argv.find(arg=>['chromium','webkit'].includes(arg));
  for(const name of engine?[engine]:['chromium','webkit']) await verify(name);
})().catch(e=>{console.error(e);process.exitCode=1;});
