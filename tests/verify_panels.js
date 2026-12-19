'use strict';
// Exercise the offline build with Chromium. CHROMIUM_PATH can point at an
// existing installation on machines without Playwright's bundled browser.
const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

async function checkPanel(page, selector) {
  const panel = page.locator(selector);
  await panel.waitFor({state:'visible'});
  const problems = await panel.evaluate(root => {
    const bad = [];
    const r = root.getBoundingClientRect();
    if (r.left < 0 || r.top < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)
      bad.push('panel leaves screen');
    for (const el of root.querySelectorAll('.wc-body,.plc-body,.v10-drw-body,.wc-sec,.wc-foot,.wc-grid3,.plc-map,.plc-bits')) {
      if (el.scrollWidth > el.clientWidth + 1) bad.push(el.className + ' horizontal scroll');
    }
    return bad;
  });
  assert.deepEqual(problems, [], selector);
}

async function run() {
  const browser = await chromium.launch({
    executablePath:process.env.CHROMIUM_PATH || undefined, args:['--enable-unsafe-swiftshader']
  });
  try {
    const page = await browser.newPage({viewport:{width:1440,height:900}});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', async dialog => { errors.push(dialog.message()); await dialog.dismiss(); });
    await page.goto(pathToFileURL(resolve(__dirname,'../dist/fanuc-roboguide.html')).href);
    await page.waitForFunction(() => Scene3D.getInternals().renderer.info.render.calls > 0);
    const wc = '#wc-panel.open', quick = '#v10-drawer.open', plc = '#plc-panel.open';
    const click = selector => page.locator(selector).click();
    const button = (selector, name) => page.locator(selector).getByRole('button',{name,exact:true}).click();
    const tab = name => click('[data-wctab="' + name + '"]');
    const count = () => page.evaluate(() => RobotCtrl.workcell.objects.length);
    const before = await count();

    await click('#tb-wc-edit');
    await checkPanel(page,wc);
    await button(wc,'원기둥');
    await page.getByLabel('지름 Ø',{exact:true}).fill('170');
    await button(wc,'설비 추가');
    assert.equal(await count(),before + 1);
    assert.equal(await page.evaluate(() => RobotCtrl.workcell.objects.at(-1).dia),170);
    await button(wc,'설비 복제');
    assert.equal(await count(),before + 2);
    await button(wc,'선택 삭제');
    await button(wc,'새 설비');
    await button(wc,'3D 그리기');
    await page.locator('#wc-draw-hud.show').waitFor();
    await button(wc,'그리기 종료');
    await tab('parts');
    await page.locator('#wc-body').getByLabel('중심 X').fill('0');
    await button(wc,'워크 추가');
    assert.equal(await page.evaluate(() => RobotCtrl.workcell.parts.at(-1).x),0);
    await tab('gripper');
    await button(wc,'진공 4구');
    assert.equal(await page.evaluate(() => RobotCtrl.workcell.gripper.type),'vacuum4');
    await tab('cad');
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'), click('#wc-body .wc-btn-primary')
    ]);
    await chooser.setFiles({name:'fixture.obj',mimeType:'text/plain',
      buffer:Buffer.from('v 0 0 0\nv 10 0 0\nv 0 10 10\nf 1 2 3\n')});
    await page.waitForFunction(() => RobotCtrl.workcell.cads.length === 1);
    await button(wc,'RX +90°');
    assert.equal(await page.evaluate(() => RobotCtrl.workcell.cads[0].rx),90);
    await checkPanel(page,wc);

    await click('#tb-quickdrop');
    await checkPanel(page,quick);
    assert.equal(await page.locator(wc).count(),0);
    await click('[data-qasset="pallet"]');
    assert.equal(await page.evaluate(() => RobotCtrl.workcell.objects.at(-1).asset),'pallet');
    await button(quick,'위치 편집');
    await checkPanel(page,wc);
    assert.match(await page.locator('.wc-item.selected').innerText(),/팔레트/);
    await click('#tb-quickdrop');
    await click('[data-qasset="workbox"]');
    await button(quick,'위치 편집');
    assert.equal(await page.locator('.wc-tab.active').getAttribute('data-wctab'),'parts');
    await click('#tb-quickdrop');
    await button(quick,'CAD 가져오기');
    await page.locator('#wc-body .wc-btn-primary').waitFor({state:'visible'});

    await click('#tb-plc');
    await checkPanel(page,plc);
    await click('#plc-run');
    assert.equal(await page.locator('#plc-run-badge').textContent(),'RUN');
    await click('#plc-m2');
    const words = await page.evaluate(() => [PlcSim.state.D[100],PlcSim.state.D[0],RobotCtrl.regs[160].v]);
    assert.deepEqual(words,[20,13,13]);
    assert.equal(await page.evaluate(() => document.activeElement.id),'plc-m2');
    await button(plc,'래더 모니터');
    assert.equal(await page.locator('.plc-rung').count(),9);
    await button(plc,'I/O 모니터');
    await button(plc,'완료 후 대기');
    assert.equal(await page.evaluate(() => PlcSim.state.M[100]),0);
    await button(plc,'전체 중단');
    assert.equal(await page.locator('#plc-run-badge').textContent(),'STOP');

    await page.setViewportSize({width:390,height:844});
    await page.evaluate(() => document.body.classList.add('theme-light'));
    await checkPanel(page,plc);
    await page.evaluate(() => V10Shell.openQuickDrop());
    await checkPanel(page,quick);
    await button(quick,'설비 편집');
    for (const name of ['objects','cad','gripper','parts']) {
      await tab(name);
      await checkPanel(page,wc);
    }
    assert.deepEqual(errors,[]);
    console.log('Workcell editor, CAD import, placement and PLC monitors passed');
  } finally { await browser.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
