'use strict';
// Exercise the delivered, self-contained files. Playwright WebKit supports taps
// but not a continuous mobile swipe, so test the jump controls there and native
// touch drags/panning through Chromium's emulated touch input.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, webkit } = require('playwright');
const desktop = path.join(__dirname,'../dist/fanuc-roboguide.html');
const mobile = path.join(__dirname,'../mobile/index.html');

const settle = page => page.evaluate(() => new Promise(done =>
  requestAnimationFrame(() => requestAnimationFrame(() => done()))));
const waitReady = page => page.waitForFunction(() =>
  Scene3D.getInternals().renderer.info.render.calls > 0 && document.querySelector('#tp-scroll').clientHeight);
const box = (p,sel) => p.locator(sel).boundingBox();
const percent = (p,sel = '#tp-splitter') => p.locator(sel).evaluate(el => +el.getAttribute('aria-valuenow'));
async function touch(cdp,x,y,x2,y2) {
  const send = (type,points) => cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points});
  await send('touchStart',[{x,y,id:1}]);
  for (let i=1; i<=5; ++i) await send('touchMove',[{x:x+(x2-x)*i/5,y:y+(y2-y)*i/5,id:1}]);
  await send('touchEnd',[]);
}
async function resize(page,sel,dx,cdp) {
  const r = await box(page,sel);
  const x = r.x+r.width/2, y = r.y+r.height/2;
  const x2 = x+(r.width<r.height ? dx : 0), y2 = y+(r.width>r.height ? dx : 0);
  if (cdp) await touch(cdp,x,y,x2,y2);
  else {
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x2,y2,{steps:4});
    await page.mouse.up();
  }
  await settle(page);
}
async function geometry(page) {
  await settle(page);
  const issues = await page.evaluate(() => {
    const issue = [];
    const rect = sel => document.querySelector(sel).getBoundingClientRect();
    const a = rect('#viewport-wrap'), b = rect('#tp-dock'), r = rect('#canvas-container');
    const wide = innerWidth > innerHeight;
    if (r.width < 82 || r.height < 94) issue.push('robot lost '+[r.width,r.height]);
    if (wide ? a.right > b.left-1 : a.bottom > b.top-1) issue.push('overlap');
    for (const s of ['#tp-splitter','#tp-fit','#tp-zoom-shortcut','#tp-larger','#tp-smaller','#tp-jump:not([hidden])']) {
      const el = document.querySelector(s); if (!el) continue;
      const q = rect(s);
      if (!el.contains(document.elementFromPoint(q.x+q.width/2,q.y+q.height/2))) issue.push(s+' covered');
      if (q.width < 12 || q.height < 12 || q.right>innerWidth+.5 || q.bottom>innerHeight+.5) issue.push(s+' outside');
    }
    const p = document.getElementById('tp-scroll');
    if (getComputedStyle(p).overflowY !== 'auto') issue.push('no scroll');
    if (rect('.dpad-grid [data-key=UP]').bottom > rect('.dpad-grid [data-key=DOWN]').top) issue.push('arrow overlap');
    if (document.documentElement.scrollWidth>innerWidth+1 || document.documentElement.scrollHeight>innerHeight+1) issue.push('page scroll');
    return issue;
  });
  assert.deepEqual(issues,[], JSON.stringify(page.viewportSize())+': '+issues.join('; '));
}
async function verifyBottom(page,mode,cdp) {
  await settle(page);
  const sel = '[data-key="STATUS"]';
  const port = await box(page,'#tp-scroll');
  const before = await box(page,'#canvas-container');
  const end = () => page.locator('#tp-scroll').evaluate(el => el.scrollTop+el.clientHeight>=el.scrollHeight-2);
  const x = port.x+port.width*.46;
  if (cdp) {
    for (let i=0;i<9 && !await end();i++) {
      await touch(cdp,x,port.y+port.height-15,x,port.y+12);
      await settle(page);
      if (!i) assert(await page.locator('#tp-scroll').evaluate(el=>el.scrollTop>1),'native pan');
    }
  } else if (mode==='mouse') {
    await page.mouse.move(x,port.y+port.height/2);
    // Let Chromium update the fullscreen input surface after the mouse move.
    // Confirm the wheel will land on the keypad before testing native scroll.
    await settle(page);
    assert(await page.evaluate(([x,y]) => document.getElementById('tp-scroll')
      .contains(document.elementFromPoint(x,y)), [x,port.y+port.height/2]));
    // Distinguish native wheel delivery from automatic scrolling on focus.
    const wheelCount = () => page.evaluate(() => window.keypadWheels);
    const prior = await wheelCount();
    const needsWheel = !await end();
    for (let i=0;i<5 && !await end();i++) {
      await page.mouse.wheel(0,400);
      await settle(page);
    }
    if (needsWheel) await page.waitForFunction(n => window.keypadWheels > n, prior);
  } else {
    for (let i=0;i<2 && !await end();i++) {
      await page.locator('#tp-jump').tap();
      await settle(page);
    }
  }
  await page.waitForFunction(()=>{const e=document.querySelector('#tp-scroll');return e.scrollTop+e.clientHeight>=e.scrollHeight-2;});
  const status = await box(page,sel);
  assert(status.y>=port.y && status.y+status.height<=port.y+port.height+1,'bottom key in view');
  assert(status.x>=port.x && status.x+status.width<=port.x+port.width+1,'bottom key centered');
  const hit = [status.x+status.width/2,status.y+status.height/2];
  await page.locator(sel).evaluate(el=>{
    delete el.dataset.testHit;
    el.addEventListener('click',()=>{el.dataset.testHit='yes';},{once:true});
  });
  // Use viewport coordinates, not locator.tap(), which could silently scroll.
  if (mode==='mouse') await page.mouse.click(...hit);
  else await page.touchscreen.tap(...hit);
  await page.waitForFunction(()=>TP.ui.panes[TP.ui.focus].scr==='STATUS' &&
    document.querySelector('[data-key=STATUS]').dataset.testHit==='yes');
  assert.deepEqual(await box(page,'#canvas-container'),before);
  console.log(mode,page.viewportSize(),'last row STATUS OK');
}

async function touchFlows(page,cdp) {
  const tap = sel => page.locator(sel).tap();
  const state = () => page.evaluate(()=>RobotCtrl.state.progStatus);
  await page.goto(pathToFileURL(mobile).href);
  await waitReady(page);
  assert.equal(await page.evaluate(()=>RobotCtrl.state.selProg),'DEMO_01');
  await tap('.sim-run-btn');
  await page.waitForFunction(()=>RobotCtrl.state.progStatus==='RUNNING' && RobotCtrl.state.joints[0]>.01);
  await tap('.hold-btn');
  assert.equal(await state(),'PAUSED');
  await tap('.stop-btn');
  assert.equal(await state(),'ABORTED');
  for (const [width,height] of [[844,390],[568,320]]) {
    await page.setViewportSize({width,height});
    await geometry(page);
    await tap('#tp-splitter');
    await tap('#split-choices [data-ratio=".5"]');
    await settle(page);
    assert.equal(await percent(page),50);
    await resize(page,'#tp-splitter',-68,cdp);
    assert(await percent(page)<47);
    await tap('#tp-splitter');
    await tap('#split-choices [data-ratio=""]');
    await tap('#tp-zoom-shortcut');
    await settle(page);
    await geometry(page);
    const robot = await box(page,'#canvas-container');
    for(let i=0;i<3;i++) await tap('#tp-larger');
    await geometry(page);
    assert.deepEqual(await box(page,'#canvas-container'),robot);
    assert.equal(await page.locator('#tp-fit').textContent(),'136%');
    await verifyBottom(page,cdp?'swipe':'tap',cdp);
    await tap('#tp-fit');
    assert.equal(await page.locator('#tp-scroll').evaluate(el=>el.scrollTop),0);
    await tap('#tp-zoom-shortcut');
  }
  for (const [width,height] of [[320,568],[390,844],[768,1024],[1024,768],[800,1280],[1280,800],[852,393]]) {
    await page.setViewportSize({width,height});
    if (width===852) await page.evaluate(()=> {
      for (const side of ['l','r','b']) document.documentElement.style.setProperty('--safe-'+side,side==='b'?'21px':'59px');
    });
    await geometry(page);
    if (width===390) {
      const before=await percent(page);
      await resize(page,'#tp-splitter',55,cdp);
      assert(await percent(page)>before);
    }
  }
}
async function mouseFlows(page) {
  await page.addInitScript(() => {
    window.keypadWheels = 0;
    window.addEventListener('wheel', event => {
      if (event.isTrusted && event.target.closest('#tp-scroll')) window.keypadWheels++;
    }, {passive:true, capture:true});
  });
  await page.goto(pathToFileURL(desktop).href);
  await waitReady(page);
  await geometry(page);
  for (const [button, state, initial] of [['#hw-tp-switch','tpEnabled',true], ['#hw-estop','eStop',false]]) {
    for (const expected of [!initial, initial]) {
      await page.locator(button).click();
      assert.equal(await page.evaluate(key => RobotCtrl.state[key], state),expected);
      assert.equal(await page.locator(button).getAttribute('aria-pressed'),String(expected));
    }
  }
  await page.locator('#chk-auto-deadman').uncheck();
  for (const position of ['MID','FULL','OFF']) {
    await page.locator('#hw-deadman').click();
    assert.equal(await page.evaluate(() => RobotCtrl.state.deadman),position);
  }
  await page.locator('#chk-auto-deadman').check();
  await page.locator('[data-key="RESET"]').click();
  const divider = page.locator('#tp-splitter');
  const first = await percent(page);
  await resize(page,'#tp-splitter',-150);
  const second = await percent(page);
  assert(second<first);
  await page.reload();
  await waitReady(page);
  assert.equal(await percent(page),second);
  await divider.press('ArrowRight');
  assert(await percent(page)>second);
  await divider.press('Enter');
  assert.equal(await percent(page),first);
  await page.locator('#tp-zoom-shortcut').click();
  await settle(page);
  const robot = await box(page,'#canvas-container');
  await resize(page,'#lcd-splitter',45);
  assert((await box(page,'#canvas-container')).width>robot.width);
  await page.locator('#tp-larger').click();
  await page.locator('#tp-larger').click();
  await verifyBottom(page,'mouse');
  await page.locator('#tp-zoom-shortcut').click();
  await page.locator('#tp-larger').click();
  await verifyBottom(page,'mouse');
  await page.locator('#tp-fit').click();
  await page.locator('#tp-dock-only-btn').click();
  await page.waitForSelector('#app.tp-only');
  await page.locator('#tp-larger').click();
  await verifyBottom(page,'mouse');
  await page.locator('#tp-dock-only-btn').click();
  await page.waitForSelector('#app:not(.tp-only)');
  await geometry(page);
}
async function main(name) {
  const browser = await (name==='webkit' ? webkit.launch({executablePath:process.env.WEBKIT_PATH}) :
    chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}));
  const errors = [];
  const check = page => {
    page.on('pageerror',e=>{ errors.push(e.message); console.error(e); });
    page.on('request',r=>{if(/^https?:/.test(r.url())) errors.push('network: '+r.url());});
    page.setDefaultTimeout(17000);
  };
  try {
    if (name==='chromium' && !process.argv.includes('--touch-only')) {
      const pc = await browser.newPage({viewport:{width:1440,height:900}});
      check(pc);
      await mouseFlows(pc);
      await pc.close();
    }
    if (!process.argv.includes('--mouse-only')) {
      const phone = await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:844,height:390}});
      check(phone);
      await touchFlows(phone,name==='chromium' ? await phone.context().newCDPSession(phone):null);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS',name,browser.version());
  } finally { await browser.close(); }
}
(async()=>{
  const engine=process.argv.find(arg=>['chromium','webkit'].includes(arg));
  for(const name of engine?[engine]:['chromium','webkit']) await main(name);
})().catch(e=>{console.error(e);process.exitCode=1;});
