'use strict';
const { app, BrowserWindow, Menu, dialog, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

const isSmoke = process.argv.includes('--smoke-test');

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    show: !isSmoke,
    title: 'FANUC ROBOGUIDE V10 Studio',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    backgroundColor: '#0f141b',
    webPreferences: {
      ...(isSmoke ? { partition: 'roboguide-smoke' } : {}),
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  if (!isSmoke) win.maximize();

  const indexPath = path.join(__dirname, 'app', 'index.html');
  win.loadFile(indexPath);

  if (isSmoke) {
    const errors = [];
    win.webContents.on('console-message', (_e, level, msg) => {
      if (level >= 3) errors.push(`console.error: ${msg}`);
    });
    win.webContents.on('did-fail-load', (_e, code, desc) => {
      errors.push(`did-fail-load: ${code} ${desc}`);
    });
    win.webContents.on('did-finish-load', async () => {
      try {
        await new Promise(r => setTimeout(r, 900));
        const res = await win.webContents.executeJavaScript(`
          (function() {
            const report = {};
            report.hasThree = typeof THREE !== 'undefined' && THREE.REVISION;
            report.hasV10 = !!(window.V10Shell && window.PathTools && window.PlcSim && window.TP);
            report.hasBridge = !!(window.ElectronBridge && window.ElectronBridge.isDesktop);
            report.canvasCount = document.querySelectorAll('#canvas-container canvas').length;
            V10Shell.switchTab('path');
            PathTools.open();
            report.path = V10Shell.getActiveDrawer() === 'path';
            V10Shell.closeAllDrawers();
            V10Shell.switchTab('home');
            V10Shell.openQuickDrop();
            report.assets = document.querySelectorAll('[data-qasset]').length;
            V10Shell.openWorkcellEditor();
            report.workcell = App.isWorkcellEditorOpen();
            V10Shell.openPlc();
            report.plc = PlcSim.isOpen();
            V10Shell.closeAllDrawers();
            TP.handleKey('DISP');
            TP.handleNum('3');
            report.panes = document.querySelectorAll('#ls-main .pn').length;
            report.renderCalls = Scene3D.getInternals().renderer.info.render.calls;
            V10Shell.toggleTheme();
            report.lightThemeActive = document.body.classList.contains('theme-light');
            V10Shell.toggleTheme();
            report.svgIconCount = document.querySelectorAll('#toolbar svg, #titlebar svg').length;
            return report;
          })();
        `);
        console.log('SMOKE_RESULT:', JSON.stringify(res));
        if (errors.length) {
          console.error('SMOKE_ERRORS:', errors.join(' | '));
          app.exit(1);
          return;
        }
        if (!res.hasThree || !res.hasV10 || !res.hasBridge || !res.lightThemeActive || res.svgIconCount < 15 ||
            !res.path || !res.workcell || !res.plc || res.assets < 6 || res.panes !== 3 ||
            res.canvasCount !== 1 || !res.renderCalls) {
          console.error('SMOKE_ASSERT_FAIL:', JSON.stringify(res));
          app.exit(1);
          return;
        }
        app.exit(0);
      } catch (err) {
        console.error('SMOKE_EXCEPTION:', err && err.message || err);
        app.exit(1);
      }
    });
  }
}

ipcMain.handle('export-tp-folder', async (_event, files) => {
  try {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: 'USB (UD1/) .TP 일괄 저장 폴더 선택',
      properties: ['openDirectory', 'createDirectory']
    });
    if (canceled || !filePaths || !filePaths.length) return { ok: false, canceled: true };
    const dir = filePaths[0];
    let count = 0;
    for (const f of files || []) {
      const rawBase = path.basename(String(f.name || 'PROG.TP')).replace(/[^A-Za-z0-9_.-]/g, '_');
      const safeName = /\.tp$/i.test(rawBase) ? rawBase : `${rawBase}.TP`;
      fs.writeFileSync(path.join(dir, safeName), Buffer.from(f.data));
      count++;
    }
    return { ok: true, dir, count };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : String(err) };
  }
});

app.whenReady().then(() => {
  const template = [
    {
      label: '파일',
      submenu: [
        { role: 'reload', label: '새로고침' },
        { type: 'separator' },
        { role: 'quit', label: '종료' }
      ]
    },
    {
      label: '보기',
      submenu: [
        { role: 'togglefullscreen', label: '전체화면' },
        { role: 'zoomIn', label: '확대' },
        { role: 'zoomOut', label: '축소' },
        { role: 'resetZoom', label: '기본 배율' },
        { type: 'separator' },
        { role: 'toggleDevTools', label: '개발자 도구' }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
