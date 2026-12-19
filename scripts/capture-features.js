/**
 * Exercise changed tool UIs with mocked dialogs and capture screenshots.
 * Usage: electron scripts/capture-features.js --out=DIR
 */
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { PDFDocument, rgb } = require('@cantoo/pdf-lib');
const fontkit = require('@pdf-lib/fontkit');
const pdfTools = require('../dist-electron/pdf-tools');

app.disableHardwareAcceleration();

const outArg = process.argv.find((a) => a.startsWith('--out='));
const outDir = outArg
  ? outArg.slice(6)
  : path.join(__dirname, '..', 'smoke-output', 'feature-shots');

const fixtureDir = path.join(__dirname, '..', 'smoke-output', 'ui-fixtures');
let pickQueue = [];
let saveDir = path.join(fixtureDir, 'saved');

setTimeout(() => {
  console.error('capture-features timed out');
  app.exit(1);
}, 120000);

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function captureWithRetry(win, tries = 12) {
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

async function writeShot(win, name) {
  const image = await captureWithRetry(win);
  const dest = path.join(outDir, name);
  fs.writeFileSync(dest, image.toPNG());
  console.log('Wrote', dest, fs.statSync(dest).size);
}

async function makePdf(filePath, pages, label, size = [612, 792]) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fs.readFileSync('C:\\Windows\\Fonts\\arial.ttf'));
  for (let i = 0; i < pages; i++) {
    const page = doc.addPage(size);
    page.drawRectangle({
      x: 36,
      y: size[1] - 120,
      width: size[0] - 72,
      height: 70,
      color: rgb(0.22, 0.45, 0.36),
    });
    page.drawText(`${label} — page ${i + 1}`, {
      x: 52,
      y: size[1] - 90,
      size: 20,
      font,
      color: rgb(1, 1, 1),
    });
    page.drawText(`Visible text on page ${i + 1}`, {
      x: 52,
      y: size[1] - 180,
      size: 28,
      font,
      color: rgb(0.08, 0.12, 0.1),
    });
    page.drawText('This line should be readable in Organize previews.', {
      x: 52,
      y: size[1] - 220,
      size: 14,
      font,
      color: rgb(0.12, 0.18, 0.15),
    });
  }
  fs.writeFileSync(filePath, await doc.save());
}

function registerIpc() {
  ipcMain.handle('dialog:openFiles', async (_e, options) => {
    const next = pickQueue.shift();
    if (!next) return [];
    return options && options.multi === false ? [next[0]] : next;
  });
  ipcMain.handle('dialog:saveFile', async (_e, defaultName, _filters, sourcePath) => {
    fs.mkdirSync(saveDir, { recursive: true });
    return path.join(saveDir, defaultName);
  });
  ipcMain.handle('dialog:saveDirectory', async () => {
    fs.mkdirSync(saveDir, { recursive: true });
    return saveDir;
  });
  ipcMain.handle('shell:showItem', async () => undefined);
  ipcMain.handle('pdf:getInfo', async (_e, filePath) => pdfTools.getPdfInfo(filePath));
  ipcMain.handle('pdf:merge', async (_e, paths, outPath) => pdfTools.mergePdfs(paths, outPath));
  ipcMain.handle(
    'pdf:split',
    async (_e, filePath, mode, outDirPath, ranges, splits) =>
      pdfTools.splitPdf(filePath, mode, outDirPath, ranges, splits)
  );
  ipcMain.handle('pdf:organize', async (_e, filePath, outPath, order, deleteIndices) =>
    pdfTools.organizePages(filePath, outPath, order, deleteIndices)
  );
  ipcMain.handle('pdf:watermark', async (_e, filePath, outPath, text, opts) =>
    pdfTools.watermarkPdf(filePath, outPath, text, opts)
  );
  ipcMain.handle('pdf:pageNumbers', async (_e, filePath, outPath, opts) =>
    pdfTools.addPageNumbers(filePath, outPath, opts)
  );
  ipcMain.handle('pdf:removeBookmarks', async (_e, filePath, outPath) =>
    pdfTools.removeBookmarks(filePath, outPath)
  );
  ipcMain.handle('pdf:removeAttachments', async (_e, filePath, outPath) =>
    pdfTools.removeAttachments(filePath, outPath)
  );
  ipcMain.handle('pdf:pagePreviews', async (_e, filePath, scale) =>
    pdfTools.renderPagePreviews(filePath, scale)
  );
}

app.whenReady().then(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  fs.mkdirSync(fixtureDir, { recursive: true });
  fs.mkdirSync(saveDir, { recursive: true });

  const invoice = path.join(fixtureDir, 'invoice.pdf');
  const appendix = path.join(fixtureDir, 'appendix.pdf');
  const mixed = path.join(fixtureDir, 'mixed-sizes.pdf');
  await makePdf(invoice, 4, 'Invoice');
  await makePdf(appendix, 2, 'Appendix');
  const mixedDoc = await PDFDocument.create();
  mixedDoc.registerFontkit(fontkit);
  const font = await mixedDoc.embedFont(fs.readFileSync('C:\\Windows\\Fonts\\arial.ttf'));
  for (const [w, h, label] of [
    [612, 792, 'Letter'],
    [842, 595, 'Landscape'],
    [400, 400, 'Square'],
  ]) {
    const page = mixedDoc.addPage([w, h]);
    page.drawText(`${label} ${w}x${h}`, { x: 24, y: h / 2, size: 18, font, color: rgb(0.1, 0.2, 0.16) });
  }
  fs.writeFileSync(mixed, await mixedDoc.save());

  registerIpc();

  const win = new BrowserWindow({
    width: 1280,
    height: 980,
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
  await sleep(1800);
  win.show();
  win.focus();
  for (const h of [981, 980]) {
    win.setSize(1280, h);
    await sleep(200);
  }

  await writeShot(win, 'hub-light.png');

  async function openTool(name) {
    await runJs(win, `document.querySelector('.back-btn')?.click()`);
    await sleep(250);
    await runJs(
      win,
      `([...document.querySelectorAll('.category-nav button')].find(b => b.textContent.trim()==='All')||{}).click?.()`
    );
    await sleep(200);
    const ok = await runJs(
      win,
      `(() => { const t=[...document.querySelectorAll('.tool-tile')].find(b=>b.textContent.includes(${JSON.stringify(name)})); if(!t) return false; t.click(); return true; })()`
    );
    if (!ok) throw new Error('Could not open tool ' + name);
    await sleep(400);
  }

  await openTool('Merge PDF');
  pickQueue = [[invoice, appendix]];
  await runJs(win, `([...document.querySelectorAll('button')].find(b=>b.textContent.includes('Choose PDFs'))||{}).click?.()`);
  await sleep(400);
  await runJs(win, `([...document.querySelectorAll('.order-item button')].find(b=>b.textContent.trim()==='↓')||{}).click?.()`);
  await sleep(250);
  const mergeNames = await runJs(
    win,
    `[...document.querySelectorAll('.order-name')].map(n=>n.textContent).join(' | ')`
  );
  console.log('merge order:', mergeNames);
  await writeShot(win, 'merge-reorder.png');

  await openTool('Split PDF');
  pickQueue = [[invoice]];
  await runJs(win, `([...document.querySelectorAll('button')].find(b=>b.textContent.includes('Choose PDF'))||{}).click?.()`);
  await sleep(300);
  await runJs(win, `([...document.querySelectorAll('button')].find(b=>b.textContent.includes('Add split'))||{}).click?.()`);
  await sleep(150);
  await runJs(
    win,
    `(() => { const inputs=[...document.querySelectorAll('.split-input')]; const last=inputs[inputs.length-1]; if(!last) return false; last.value='2,4'; last.dispatchEvent(new Event('input',{bubbles:true})); last.dispatchEvent(new Event('change',{bubbles:true})); return inputs.length; })()`
  );
  await sleep(200);
  await writeShot(win, 'split-multi.png');

  await openTool('Organize pages');
  pickQueue = [[invoice]];
  await runJs(win, `([...document.querySelectorAll('button')].find(b=>b.textContent.includes('Choose PDF'))||{}).click?.()`);
  for (let i = 0; i < 20; i++) {
    await sleep(250);
    const n = await runJs(win, `document.querySelectorAll('.preview-card img').length`);
    if (n >= 4) break;
  }
  await writeShot(win, 'organize-previews.png');
  await runJs(win, `document.querySelectorAll('.preview-card')[0]?.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))`);
  await sleep(150);
  await runJs(win, `document.querySelectorAll('.preview-card')[2]?.dispatchEvent(new PointerEvent('pointerover',{bubbles:true}))`);
  await sleep(150);
  await runJs(win, `document.querySelectorAll('.preview-card')[2]?.dispatchEvent(new PointerEvent('pointerup',{bubbles:true}))`);
  await sleep(150);
  const reordered = await runJs(
    win,
    `[...document.querySelectorAll('.preview-orig')].map(n=>n.textContent).join(',') + ' / ' + [...document.querySelectorAll('.preview-new')].map(n=>n.textContent).join(',')`
  );
  console.log('organize order after drag:', reordered);
  await writeShot(win, 'organize-reordered.png');

  await openTool('Page numbers');
  await writeShot(win, 'page-numbers-ui.png');
  const pnOptions = await runJs(
    win,
    `({
      positions: [...document.querySelectorAll('#pos option')].map(o=>o.textContent),
      formats: [...document.querySelectorAll('#fmt-pn option')].map(o=>o.textContent),
      size: document.querySelector('#pn-size')?.textContent || ''
    })`
  );
  console.log('page number ui:', JSON.stringify(pnOptions));

  await openTool('Watermark');
  pickQueue = [[mixed]];
  await runJs(win, `([...document.querySelectorAll('button')].find(b=>b.textContent.includes('Choose PDF'))||{}).click?.()`);
  await sleep(300);
  await writeShot(win, 'watermark-ui.png');

  await openTool('Remove bookmarks');
  win.focus();
  await sleep(400);
  await writeShot(win, 'remove-bookmarks.png');

  await openTool('Remove attachments');
  win.focus();
  await sleep(400);
  await writeShot(win, 'remove-attachments.png');

  console.log('done');
  app.quit();
}).catch((err) => {
  console.error(err);
  app.exit(1);
});
