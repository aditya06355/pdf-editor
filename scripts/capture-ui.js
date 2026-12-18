/**
 * Launch the built app briefly and capture key screens (light theme + sign/stamp).
 */
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');

app.disableHardwareAcceleration();

const outArg = process.argv.find((a) => a.startsWith('--out='));
const outPath = outArg
  ? outArg.slice(6)
  : path.join(__dirname, '..', 'smoke-output', 'ui-hub.png');

setTimeout(() => {
  console.error('capture-ui timed out');
  app.exit(1);
}, 60000);

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function captureWithRetry(win, tries = 10) {
  for (let i = 0; i < tries; i++) {
    await sleep(300);
    const image = await win.capturePage();
    const size = image.getSize();
    if (!image.isEmpty() && size.width > 0) return image;
  }
  throw new Error('capturePage returned empty after retries');
}

async function runJs(win, code) {
  return win.webContents.executeJavaScript(code);
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    show: true,
    backgroundColor: '#f7faf8',
    webPreferences: {
      preload: path.join(__dirname, '..', 'dist-electron', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  await win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  await sleep(2000);
  win.show();
  win.focus();
  // Nudge size — first capturePage is often empty on this host
  for (const h of [841, 840, 842, 840]) {
    win.setSize(1280, h);
    await sleep(250);
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const hub = await captureWithRetry(win);
  fs.writeFileSync(outPath, hub.toPNG());
  console.log('Wrote', outPath, fs.statSync(outPath).size);

  // Filter Edit so Sign/Stamp tiles are on-screen
  const editOk = await runJs(
    win,
    `([...document.querySelectorAll('.category-nav button')].find(b => b.textContent.trim()==='Edit')||{}).click?.(); document.querySelector('.category-nav button.active')?.textContent || ''`
  );
  console.log('edit filter:', editOk);
  await sleep(500);

  const editShot = await captureWithRetry(win);
  const editPath = outPath.replace(/\.png$/i, '-edit.png');
  fs.writeFileSync(editPath, editShot.toPNG());
  console.log('Wrote', editPath, fs.statSync(editPath).size);

  const signed = await runJs(
    win,
    `(() => { const t=[...document.querySelectorAll('.tool-tile')].find(b=>b.textContent.includes('Sign PDF')); if(!t) return false; t.click(); return true; })()`
  );
  console.log('opened sign:', signed);
  await sleep(700);
  const signShot = await captureWithRetry(win);
  const signPath = outPath.replace(/\.png$/i, '-sign.png');
  fs.writeFileSync(signPath, signShot.toPNG());
  console.log('Wrote', signPath, fs.statSync(signPath).size);

  await runJs(win, `document.querySelector('.back-btn')?.click()`);
  await sleep(400);
  await runJs(
    win,
    `([...document.querySelectorAll('.category-nav button')].find(b => b.textContent.trim()==='Edit')||{}).click?.()`
  );
  await sleep(300);
  const stamped = await runJs(
    win,
    `(() => { const t=[...document.querySelectorAll('.tool-tile')].find(b=>b.textContent.includes('Stamp PDF')); if(!t) return false; t.click(); return true; })()`
  );
  console.log('opened stamp:', stamped);
  await sleep(700);
  const stampShot = await captureWithRetry(win);
  const stampPath = outPath.replace(/\.png$/i, '-stamp.png');
  fs.writeFileSync(stampPath, stampShot.toPNG());
  console.log('Wrote', stampPath, fs.statSync(stampPath).size);

  console.log('done');
  app.quit();
}).catch((err) => {
  console.error(err);
  app.exit(1);
});
