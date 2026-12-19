'use strict';
// Exercise the bundled LCD and its keys on desktop, mobile classic and touch.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

async function verify(browser, file, width, height) {
  const touch = file.startsWith('mobile/'), alternate = file.endsWith('touch.html');
  const page = await browser.newPage({ viewport: {width, height}, hasTouch: touch, isMobile: touch });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(12000);
  const press = selector => touch ? page.locator(selector).tap() : page.locator(selector).click();
  const key = k => page.evaluate(k => TP.handleKey(k), k);
  const disp = n => page.evaluate(n => {
    RobotCtrl.state.shiftKeyHeld = true;
    TP.handleKey('DISP');
    RobotCtrl.state.shiftKeyHeld = false;
    TP.handleNum(String(n));
  }, n);
  const active = () => page.evaluate(() => [TP.ui.focus, TP.ui.panes[TP.ui.focus].scr]);
  const count = () => page.locator('#ls-main .pn').count();
  try {
    await page.goto(pathToFileURL(path.resolve(__dirname, '..', file)).href);
    if (alternate) {
      await press('[data-page=pendant]');
      await press('[data-bank=function]');
    }
    await page.evaluate(() => { RobotCtrl.factoryReset(true); TP.openScreen('SELECT'); });
    const dispButton = alternate ? '[data-keypad=DISP]' : '[data-key=DISP]';
    await press(dispButton);
    assert.equal(await page.locator('#ls-main .pop-i.dis').count(), 0);
    await press('#ls-main .pop-i[data-i="2"]');
    assert.equal(await count(), 3);
    const [left, top, bottom] = await page.locator('#ls-main .pn').evaluateAll(nodes =>
      nodes.map(el => [el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight, el.querySelector('.pn-s').clientHeight]));
    assert.equal(left[0], 0);
    assert.equal(top[0], bottom[0]);
    assert.equal(top[1], 0);
    assert(Math.abs(left[2]-top[0]) <= 1 && Math.abs(bottom[1]-top[3]) <= 1);
    assert(Math.abs(left[3]-top[3]-bottom[3]) <= 1 && [left, top, bottom].every(a => a[4] >= 32));
    // The third pane alone requests live refresh. No keypress should be necessary.
    await page.evaluate(() => { RobotCtrl.io.DO[12] = 1; });
    await page.waitForFunction(() => document.querySelector('#pn-s-2 [data-f="v11"]').textContent.trim() === 'ON');

    await press(dispButton);
    assert.deepEqual(await active(), [1,'DATA']);
    await key('DOWN');
    await key('ITEM');
    await key('DISP');
    await page.keyboard.press('Control+d');
    assert.equal(await page.evaluate(() => TP.ui.entry.paneIdx), 1);
    assert.deepEqual(await active(), [1,'DATA']);
    await key('PREV');
    await key('SHIFT');
    await page.keyboard.press('Control+d');
    await key('SHIFT');
    assert.deepEqual(await active(), [2,'IO']);
    await key('DOWN');
    await key('DOWN');
    await key('DISP');
    assert.deepEqual(await active(), [0,'SELECT']);
    await press('.pn[data-pane="2"] .pn-t > span:first-child');
    assert.deepEqual(await active(), [2,'IO']);
    await disp(6);
    assert.equal(await count(), 1);
    assert.deepEqual(await active(), [2,'IO']);
    await key('DOWN');
    await press('[data-act=maximize]');
    assert.equal(await count(), 3);
    assert.deepEqual(await page.evaluate(() => [TP.ui.panes[1].st.DATA.sel.PR, TP.ui.panes[2].st.IO.sel]), [2,3]);

    // Related Views opens a context-specific submenu and PREV returns to this pane.
    await disp(5);
    assert.equal(await page.locator('.pop.sub .pop-t').textContent(), 'Related Views');
    await press('.pop.sub .pop-i[data-i="0"]');
    assert.deepEqual(await active(), [2,'STATUS']);
    assert.equal(await page.evaluate(() => TP.ui.panes[2].st.STATUS.type), 'SAFE');
    await key('PREV');
    assert.deepEqual(await active(), [2,'IO']);
    await disp(4);
    assert.deepEqual(await active(), [2,'IO']);
    assert.equal(await count(), 1);
    assert.match(await page.locator('.pn-status').textContent(), /World X/);
    await press('[data-act="status-page"][data-i="1"]');
    assert.match(await page.locator('.pn-status').textContent(), /Cycle Start/);
    await disp(4);
    await page.keyboard.press('3');
    assert.match(await page.locator('.pn-status').textContent(), /TP E-Stop/);
    await disp(6);
    assert.equal(await page.locator('.pn-status').count(), 0);
    await disp(6);
    assert.equal(await page.locator('.pn-status').count(), 1);
    await disp(3);

    // Three independent editors survive a double/single round trip.
    const editors = await page.evaluate(() => {
      const names = ['MAIN', 'JOB_01', 'JOB_02'];
      names.forEach((prog, i) => {
        TP.setFocus(i);
        TP.openScreen('EDIT', {prog});
        if (i !== 1) TP.handleKey('DOWN');
      });
      return TP.ui.panes.map(p => [p.st.EDIT.prog, p.st.EDIT.line]);
    });
    assert.deepEqual(editors, [['MAIN',1],['JOB_01',0],['JOB_02',1]]);
    await disp(2);
    assert.equal(await count(), 2);
    await key('DISP');
    assert.deepEqual(await active(), [1,'EDIT']);
    await disp(1);
    assert.deepEqual(await active(), [0,'EDIT']);
    await disp(3);
    assert.deepEqual(await page.evaluate(() => TP.ui.panes.map(p => [p.st.EDIT.prog,p.st.EDIT.line])), editors);
    await disp(6);
    await disp(6);
    assert.equal(await count(), 3);
    await disp(1);
    await disp(6);
    const expanded = alternate ? '#rg.expanded' : '#app.tp-only';
    assert.equal(await page.locator(expanded).count(), 1);
    await disp(6);
    assert.equal(await page.locator(expanded).count(), 0);
    assert.equal(await page.locator('.pn-s').filter({hasText:'Screen error'}).count(), 0);
    assert.deepEqual(errors, []);
    console.log('PASS DISP', file, width, height);
  } finally { await page.close(); }
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
    args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    await verify(browser, 'dist/fanuc-roboguide.html', 1440, 900);
    await verify(browser, 'mobile/index.html', 390, 844);
    await verify(browser, 'mobile/touch.html', 390, 844);
    await verify(browser, 'mobile/touch.html', 320, 568);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
