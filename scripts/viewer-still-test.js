/**
 * Open a PDF in the built viewer and confirm the page canvas stays still.
 */
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const pdfTools = require('../dist-electron/pdf-tools');
const viewerTools = require('../dist-electron/viewer-tools');

app.disableHardwareAcceleration();

const fixtureDir = path.join(__dirname, '..', 'smoke-output', 'viewer-fixtures');
const fixture = path.join(fixtureDir, 'viewer-layout.pdf');

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function hash(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

app.whenReady().then(async () => {
  if (!fs.existsSync(fixture)) throw new Error('missing fixture ' + fixture);
  ipcMain.handle('dialog:openFiles', async () => [fixture]);
  ipcMain.handle('dialog:saveFile', async (_e, defaultName) => path.join(fixtureDir, defaultName));
  ipcMain.handle('fs:readFile', async (_e, filePath) => fs.readFileSync(filePath));
  ipcMain.handle('pdf:documentProperties', async (_e, filePath) => viewerTools.getDocumentProperties(filePath));
  ipcMain.handle('pdf:listAttachments', async (_e, filePath) => viewerTools.listAttachments(filePath));
  ipcMain.handle('pdf:listSignatures', async (_e, filePath) => viewerTools.listSignatureFields(filePath));
  ipcMain.handle('recent:list', async () => []);
  ipcMain.handle('recent:add', async (_e, filePath) => [filePath]);
  ipcMain.handle('recent:clear', async () => []);
  ipcMain.handle('shell:showItem', async () => undefined);
  ipcMain.handle('shell:openExternal', async () => true);
  ipcMain.handle('window:print', async () => true);
  ipcMain.handle('window:fullscreen', async () => true);
  ipcMain.handle('pdf:getInfo', async (_e, filePath) => pdfTools.getPdfInfo(filePath));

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
  await sleep(1000);
  await win.webContents.executeJavaScript(
    `([...document.querySelectorAll('button')].find(b=>b.textContent.includes('Open PDF viewer'))||{}).click?.()`
  );
  await sleep(300);
  await win.webContents.executeJavaScript(
    `([...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Open PDF' || b.textContent.trim()==='Open')||{}).click?.()`
  );

  let ready = false;
  for (let i = 0; i < 30; i++) {
    await sleep(200);
    const canvases = await win.webContents.executeJavaScript(`document.querySelectorAll('.pdf-page canvas').length`);
    if (canvases >= 1) {
      ready = true;
      break;
    }
  }
  if (!ready) throw new Error('viewer did not open');
  await sleep(1200);

  const layout = await win.webContents.executeJavaScript(`({
    header: !!document.querySelector('.topbar'),
    brand: document.body.innerText.includes('for Aditya Maheshwari'),
    rail: !!document.querySelector('.viewer-rail'),
    zoom: !!document.querySelector('.viewer-zoom'),
    zoomText: document.querySelector('.viewer-zoom')?.innerText || '',
    railText: document.querySelector('.viewer-rail')?.innerText || '',
    topButtons: [...document.querySelectorAll('.viewer > .viewer-toolbar')].length
  })`);
  console.log('layout', layout);
  if (layout.header || layout.brand) throw new Error('viewer still shows the app header');
  if (!layout.rail || !layout.zoom) throw new Error('viewer rails missing');
  if (!/\\+|−|-/.test(layout.zoomText) && !layout.zoomText.includes('+')) {
    throw new Error('zoom controls missing on the right: ' + layout.zoomText);
  }
  for (const label of ['Open', 'Save As', 'Continuous', 'Find', 'Highlight', 'Print', 'Properties', 'Full screen']) {
    if (!layout.railText.includes(label)) throw new Error('left rail missing ' + label);
  }
  const lastVisible = await win.webContents.executeJavaScript(`(() => {
    const rail = document.querySelector('.viewer-rail');
    const last = [...rail.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Full screen');
    if (!last) return false;
    const rb = rail.getBoundingClientRect();
    const bb = last.getBoundingClientRect();
    return bb.bottom <= rb.bottom + 1 && bb.top >= rb.top - 1;
  })()`);
  console.log('full screen visible', lastVisible);

  async function sample() {
    return win.webContents.executeJavaScript(`(() => {
      const canvas = document.querySelector('.pdf-page canvas');
      const page = document.querySelector('.pdf-page');
      const box = page.getBoundingClientRect();
      return { data: canvas.toDataURL('image/png'), x: box.x, y: box.y, w: box.width, h: box.height };
    })()`);
  }

  const first = await sample();
  await sleep(1500);
  const second = await sample();
  await sleep(1500);
  const third = await sample();
  const h1 = hash(first.data);
  const h2 = hash(second.data);
  const h3 = hash(third.data);
  console.log('still', { h1, h2, h3, first: { x: first.x, y: first.y, w: first.w, h: first.h }, third: { x: third.x, y: third.y } });
  if (h1 !== h2 || h2 !== h3) throw new Error('page canvas changed while idle');
  if (Math.abs(first.x - third.x) > 0.5 || Math.abs(first.y - third.y) > 0.5) {
    throw new Error('page position moved while idle');
  }
  console.log('VIEWER STILL OK');
  app.quit();
}).catch((err) => {
  console.error(err);
  app.exit(1);
});
