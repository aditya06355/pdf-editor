/**
 * Open the built viewer and capture the current layout.
 * Usage: electron scripts/capture-viewer-layout.js --out=path.png
 */
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { PDFDocument, rgb, PDFName, PDFString } = require('@cantoo/pdf-lib');
const fontkit = require('@pdf-lib/fontkit');
const pdfTools = require('../dist-electron/pdf-tools');
const viewerTools = require('../dist-electron/viewer-tools');

app.disableHardwareAcceleration();

const outArg = process.argv.find((a) => a.startsWith('--out='));
const outPath = outArg
  ? outArg.slice(6)
  : path.join(__dirname, '..', 'smoke-output', 'viewer-layout.png');
const fixtureDir = path.join(__dirname, '..', 'smoke-output', 'viewer-fixtures');

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function makeFixture(filePath) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fs.readFileSync('C:\\Windows\\Fonts\\arial.ttf'));
  for (let i = 0; i < 4; i++) {
    const page = doc.addPage([612, 792]);
    page.drawText(`Chapter ${i + 1}`, { x: 56, y: 720, size: 28, font, color: rgb(0.1, 0.25, 0.18) });
    page.drawText('Searchable invoice text for the offline viewer.', {
      x: 56,
      y: 680,
      size: 16,
      font,
      color: rgb(0.12, 0.16, 0.14),
    });
    page.drawText(`Page body ${i + 1}: Aditya Maheshwari PDF Editor.`, {
      x: 56,
      y: 650,
      size: 14,
      font,
    });
  }
  const pages = doc.getPages();
  const form = doc.getForm();
  const field = form.createTextField('invoice.number');
  field.setText('INV-100');
  field.addToPage(pages[0], { x: 56, y: 560, width: 180, height: 22 });
  doc.setTitle('Viewer sample');
  fs.writeFileSync(filePath, await doc.save());
}

const ipcState = { openPath: '', recent: [] };

function registerIpc() {
  ipcMain.handle('dialog:openFiles', async () => [ipcState.openPath]);
  ipcMain.handle('dialog:saveFile', async (_e, defaultName) => path.join(fixtureDir, defaultName));
  ipcMain.handle('fs:readFile', async (_e, filePath) => fs.readFileSync(filePath));
  ipcMain.handle('fs:writeFile', async (_e, filePath, data) => {
    fs.writeFileSync(filePath, Buffer.from(data));
    return { outPath: filePath, size: Buffer.from(data).length };
  });
  ipcMain.handle('fs:writeTemp', async (_e, name, data) => {
    const dest = path.join(fixtureDir, 'opened-' + name);
    fs.writeFileSync(dest, Buffer.from(data));
    return dest;
  });
  ipcMain.handle('shell:openPath', async () => '');
  ipcMain.handle('pdf:documentProperties', async (_e, filePath) => viewerTools.getDocumentProperties(filePath));
  ipcMain.handle('pdf:listAttachments', async (_e, filePath) => viewerTools.listAttachments(filePath));
  ipcMain.handle('pdf:saveAttachment', async (_e, filePath, name, outPath) =>
    viewerTools.saveAttachment(filePath, name, outPath)
  );
  ipcMain.handle('pdf:copyPdf', async (_e, filePath, outPath) => viewerTools.copyPdf(filePath, outPath));
  ipcMain.handle('pdf:listSignatures', async (_e, filePath) => viewerTools.listSignatureFields(filePath));
  ipcMain.handle('pdf:saveViewerEdits', async (_e, filePath, outPath, markups, formValues) =>
    viewerTools.saveViewerEdits(filePath, outPath, markups, formValues)
  );
  ipcMain.handle('recent:list', async () => ipcState.recent);
  ipcMain.handle('recent:add', async (_e, filePath) => {
    ipcState.recent = [filePath, ...ipcState.recent.filter((p) => p !== filePath)];
    return ipcState.recent;
  });
  ipcMain.handle('recent:clear', async () => {
    ipcState.recent = [];
    return [];
  });
  ipcMain.handle('shell:showItem', async () => undefined);
  ipcMain.handle('shell:openExternal', async () => true);
  ipcMain.handle('window:print', async () => true);
  ipcMain.handle('window:fullscreen', async () => true);
  ipcMain.handle('pdf:getInfo', async (_e, filePath) => pdfTools.getPdfInfo(filePath));
}

app.whenReady().then(async () => {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.mkdirSync(fixtureDir, { recursive: true });
  const fixture = path.join(fixtureDir, 'viewer-layout.pdf');
  await makeFixture(fixture);
  ipcState.openPath = fixture;
  registerIpc();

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
  await sleep(1200);
  await win.webContents.executeJavaScript(
    `([...document.querySelectorAll('button')].find(b=>b.textContent.includes('Open PDF viewer'))||{}).click?.()`
  );
  await sleep(400);
  await win.webContents.executeJavaScript(
    `([...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Open PDF' || b.textContent.trim()==='Open')||{}).click?.()`
  );
  for (let i = 0; i < 30; i++) {
    await sleep(250);
    const canvases = await win.webContents.executeJavaScript(
      `document.querySelectorAll('.pdf-page canvas').length`
    );
    if (canvases >= 1) break;
  }
  await sleep(800);
  const image = await win.capturePage();
  fs.writeFileSync(outPath, image.toPNG());
  console.log('Wrote', outPath, fs.statSync(outPath).size);
  app.quit();
}).catch((err) => {
  console.error(err);
  app.exit(1);
});
