/**
 * Launch the built app briefly and capture the main window.
 */
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');

app.disableHardwareAcceleration();

const outArg = process.argv.find((a) => a.startsWith('--out='));
const outPath = outArg
  ? outArg.slice(6)
  : path.join(__dirname, '..', 'smoke-output', 'ui-hub.png');

async function captureWithRetry(win, tries = 8) {
  for (let i = 0; i < tries; i++) {
    await new Promise((r) => setTimeout(r, 400));
    const image = await win.capturePage();
    if (!image.isEmpty() && image.getSize().width > 0) return image;
    const image2 = await win.webContents.capturePage();
    if (!image2.isEmpty() && image2.getSize().width > 0) return image2;
  }
  throw new Error('capturePage returned empty after retries');
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    show: true,
    backgroundColor: '#0f1c17',
    webPreferences: {
      preload: path.join(__dirname, '..', 'dist-electron', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  await win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  await win.webContents.executeJavaScript(
    `Promise.all([document.fonts.ready, new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))])`
  );
  // Force a layout paint
  win.setSize(1280, 841);
  await new Promise((r) => setTimeout(r, 500));
  win.setSize(1280, 840);

  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const hub = await captureWithRetry(win);
  fs.writeFileSync(outPath, hub.toPNG());
  console.log('Wrote', outPath, fs.statSync(outPath).size, 'bytes');

  await win.webContents.executeJavaScript(`
    (() => {
      const buttons = [...document.querySelectorAll('.tool-tile')];
      const merge = buttons.find(b => b.textContent.includes('Merge PDF'));
      if (merge) merge.click();
      return !!merge;
    })()
  `);
  await new Promise((r) => setTimeout(r, 600));
  const mergeShot = await captureWithRetry(win);
  const mergePath = outPath.replace(/\.png$/i, '-merge.png');
  fs.writeFileSync(mergePath, mergeShot.toPNG());
  console.log('Wrote', mergePath, fs.statSync(mergePath).size, 'bytes');

  // Back + Convert filter shot
  await win.webContents.executeJavaScript(`
    (() => {
      const back = document.querySelector('.back-btn');
      if (back) back.click();
      return true;
    })()
  `);
  await new Promise((r) => setTimeout(r, 500));
  await win.webContents.executeJavaScript(`
    (() => {
      const btn = [...document.querySelectorAll('.category-nav button')]
        .find(b => b.textContent.trim() === 'Convert');
      if (btn) btn.click();
      return !!btn;
    })()
  `);
  await new Promise((r) => setTimeout(r, 500));
  const convertShot = await captureWithRetry(win);
  const convertPath = outPath.replace(/\.png$/i, '-convert.png');
  fs.writeFileSync(convertPath, convertShot.toPNG());
  console.log('Wrote', convertPath, fs.statSync(convertPath).size, 'bytes');

  app.quit();
}).catch((err) => {
  console.error(err);
  app.exit(1);
});
