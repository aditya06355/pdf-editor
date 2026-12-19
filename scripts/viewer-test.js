/**
 * Open the built app, load a multi-page PDF in the viewer, and exercise Adobe-style controls.
 */
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
  const { PDFDocument, rgb, PDFName, PDFString } = require('@cantoo/pdf-lib');
const fontkit = require('@pdf-lib/fontkit');
const pdfTools = require('../dist-electron/pdf-tools');

app.disableHardwareAcceleration();

const outArg = process.argv.find((a) => a.startsWith('--out='));
const outDir = outArg ? outArg.slice(6) : path.join(__dirname, '..', 'smoke-output', 'viewer-shots');
const fixtureDir = path.join(__dirname, '..', 'smoke-output', 'viewer-fixtures');

setTimeout(() => {
  console.error('viewer-test timed out');
  app.exit(1);
}, 180000);

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function captureWithRetry(win, tries = 12) {
  for (let i = 0; i < tries; i++) {
    await sleep(300);
    const image = await win.capturePage();
    if (!image.isEmpty() && image.getSize().width > 0) return image;
  }
  throw new Error('empty capture');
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
  const outlineRef = doc.context.nextRef();
  const firstRef = doc.context.nextRef();
  const secondRef = doc.context.nextRef();
  const outline = doc.context.obj({ Type: 'Outlines', Count: 2 });
  outline.set(PDFName.of('First'), firstRef);
  outline.set(PDFName.of('Last'), secondRef);
  const first = doc.context.obj({
    Title: PDFString.of('Chapter 1'),
    Dest: [pages[0].ref, 'XYZ', null, null, null],
  });
  first.set(PDFName.of('Parent'), outlineRef);
  first.set(PDFName.of('Next'), secondRef);
  const second = doc.context.obj({
    Title: PDFString.of('Chapter 3'),
    Dest: [pages[2].ref, 'XYZ', null, null, null],
  });
  second.set(PDFName.of('Parent'), outlineRef);
  second.set(PDFName.of('Prev'), firstRef);
  doc.context.assign(outlineRef, outline);
  doc.context.assign(firstRef, first);
  doc.context.assign(secondRef, second);
  doc.catalog.set(PDFName.of('Outlines'), outlineRef);
  const annotRef = doc.context.nextRef();
  const annot = doc.context.obj({
    Type: 'Annot',
    Subtype: 'Text',
    Rect: [520, 700, 548, 728],
    Contents: PDFString.of('Review this invoice'),
    Name: 'Comment',
    Open: false,
  });
  doc.context.assign(annotRef, annot);
  pages[0].node.set(PDFName.of('Annots'), doc.context.obj([annotRef]));
  fs.writeFileSync(filePath, await doc.save());
}

const ipcState = { openPath: '', print: 0, fullscreen: 0 };

function registerIpc() {
  ipcMain.handle('dialog:openFiles', async () => [ipcState.openPath]);
  ipcMain.handle('dialog:saveFile', async (_e, defaultName) => path.join(fixtureDir, defaultName));
  ipcMain.handle('fs:readFile', async (_e, filePath) => fs.readFileSync(filePath));
  ipcMain.handle('pdf:getInfo', async (_e, filePath) => pdfTools.getPdfInfo(filePath));
  ipcMain.handle('pdf:addHighlights', async (_e, filePath, outPath, highlights) =>
    pdfTools.addHighlights(filePath, outPath, highlights)
  );
  ipcMain.handle('shell:showItem', async () => undefined);
  ipcMain.handle('window:print', async () => {
    ipcState.print += 1;
    return true;
  });
  ipcMain.handle('window:fullscreen', async () => {
    ipcState.fullscreen += 1;
    return true;
  });
}

app.whenReady().then(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  fs.mkdirSync(fixtureDir, { recursive: true });
  const fixture = path.join(fixtureDir, 'viewer-sample.pdf');
  await makeFixture(fixture);
  const locked = path.join(fixtureDir, 'viewer-locked.pdf');
  await pdfTools.protectPdf(fixture, locked, 'secret123');
  ipcState.openPath = fixture;
  registerIpc();

  const win = new BrowserWindow({
    width: 1280,
    height: 900,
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
  await sleep(1600);
  win.show();
  win.focus();
  await writeShot(win, 'viewer-hub.png');

  await runJs(win, `([...document.querySelectorAll('button')].find(b=>b.textContent.includes('Open PDF viewer'))||{}).click?.()`);
  await sleep(400);
  await runJs(win, `([...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Open PDF' || b.textContent.trim()==='Open')||{}).click?.()`);

  let ready = false;
  for (let i = 0; i < 30; i++) {
    await sleep(250);
    const info = await runJs(
      win,
      `({ canvases: document.querySelectorAll('.pdf-page canvas').length, thumbs: document.querySelectorAll('.thumb img').length, status: document.querySelector('.viewer-status')?.textContent || '', text: document.querySelector('.textLayer')?.textContent || '' })`
    );
    console.log('viewer wait', info);
    if (info.canvases >= 4) {
      ready = true;
      break;
    }
  }
  if (!ready) throw new Error('viewer did not render pages');
  await writeShot(win, 'viewer-open.png');

  await runJs(win, `([...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Next')||{}).click?.()`);
  await sleep(300);
  const pageAfterNext = await runJs(win, `document.querySelector('.viewer-pagebox input')?.value`);
  if (String(pageAfterNext) !== '2') throw new Error('page navigation failed: ' + pageAfterNext);

  await runJs(win, `([...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='+')||{}).click?.()`);
  await sleep(250);
  await runJs(win, `([...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Fit page')||{}).click?.()`);
  await sleep(300);
  await runJs(win, `([...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Rotate right')||{}).click?.()`);
  await sleep(400);
  const pageAfterRotate = await runJs(win, `document.querySelector('.viewer-pagebox input')?.value`);
  if (String(pageAfterRotate) !== '2') throw new Error('page box drifted after rotate: ' + pageAfterRotate);
  await writeShot(win, 'viewer-rotate.png');
  await runJs(win, `([...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Rotate left')||{}).click?.()`);
  await sleep(300);
  await runJs(win, `([...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Fit width')||{}).click?.()`);
  await sleep(250);
  await runJs(win, `([...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Actual size')||{}).click?.()`);
  await sleep(250);
  const actualZoom = await runJs(win, `document.querySelector('.viewer-toolbar')?.innerText || ''`);
  if (!/100%/.test(actualZoom)) throw new Error('actual size did not set 100%: ' + actualZoom.slice(0, 120));

  await runJs(win, `([...document.querySelectorAll('.viewer-toolbar button')].find(b=>b.textContent.trim()==='Find')||{}).click?.()`);
  await sleep(250);
  const typed = await runJs(
    win,
    `(() => { const i=document.querySelector('[aria-label="Find text"]'); if(!i) return false; const proto=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value'); proto.set.call(i,'invoice'); i.dispatchEvent(new Event('input',{bubbles:true})); return i.value; })()`
  );
  if (typed !== 'invoice') throw new Error('find box missing');
  await runJs(win, `([...document.querySelectorAll('.viewer-find button')].find(b=>b.textContent.trim()==='Find')||{}).click?.()`);
  await sleep(900);
  const findStatus = await runJs(win, `document.querySelector('.viewer-status')?.textContent || ''`);
  console.log('find status', findStatus);
  if (!/contain/i.test(findStatus)) {
    throw new Error('find did not report matches: ' + findStatus);
  }
  const findMark = await runJs(
    win,
    `(() => { const m=[...document.querySelectorAll('.textLayer .highlight')][0]; if(!m) return null; const r=m.getBoundingClientRect(); return { count: document.querySelectorAll('.textLayer .highlight').length, w: r.width, h: r.height, text: m.textContent }; })()`
  );
  console.log('find mark', findMark);
  if (!findMark || findMark.count < 1 || findMark.h < 6 || findMark.h > 64 || findMark.w < 8) {
    throw new Error('find highlight geometry looks wrong: ' + JSON.stringify(findMark));
  }
  await writeShot(win, 'viewer-find.png');
  await runJs(win, `([...document.querySelectorAll('.viewer-find button')].find(b=>b.textContent.trim()==='Next match')||{}).click?.()`);
  await sleep(300);
  const pageAfterMatch = await runJs(win, `document.querySelector('.viewer-pagebox input')?.value`);
  if (String(pageAfterMatch) !== '2') throw new Error('next match did not move to page 2: ' + pageAfterMatch);

  await runJs(win, `([...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Bookmarks')||{}).click?.()`);
  await sleep(300);
  await writeShot(win, 'viewer-bookmarks.png');
  const bookmarkText = await runJs(win, `document.querySelector('.viewer-sidebar')?.innerText || ''`);
  console.log('bookmarks', bookmarkText);
  if (!/Chapter 1/.test(bookmarkText) || !/Chapter 3/.test(bookmarkText)) {
    throw new Error('bookmark titles missing: ' + bookmarkText);
  }
  await runJs(win, `([...document.querySelectorAll('.outline-item')].find(b=>b.textContent.trim()==='Chapter 3')||{}).click?.()`);
  await sleep(400);
  const pageAfterBookmark = await runJs(win, `document.querySelector('.viewer-pagebox input')?.value`);
  if (String(pageAfterBookmark) !== '3') throw new Error('bookmark jump failed: ' + pageAfterBookmark);

  await runJs(win, `([...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Comments')||{}).click?.()`);
  await sleep(300);
  const commentsText = await runJs(win, `document.querySelector('.viewer-sidebar')?.innerText || ''`);
  console.log('comments', commentsText);
  if (!/Review this invoice/.test(commentsText)) throw new Error('comments missing: ' + commentsText);
  await writeShot(win, 'viewer-comments.png');

  const selected = await runJs(
    win,
    `(() => { const span=[...document.querySelectorAll('.textLayer span')].find(s=>/invoice/i.test(s.textContent||'')); if(!span) return ''; const range=document.createRange(); range.selectNodeContents(span); const sel=window.getSelection(); sel.removeAllRanges(); sel.addRange(range); return sel.toString(); })()`
  );
  console.log('selected', selected);
  if (!/invoice/i.test(selected)) throw new Error('text selection failed: ' + selected);
  await runJs(win, `([...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Highlight')||{}).click?.()`);
  await sleep(250);
  const highlightStatus = await runJs(win, `document.querySelector('.viewer-status')?.textContent || ''`);
  if (!/highlight/i.test(highlightStatus)) throw new Error('highlight did not apply: ' + highlightStatus);
  await runJs(win, `([...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Save highlights')||{}).click?.()`);
  await sleep(700);
  const savedHighlight = path.join(fixtureDir, 'viewer-sample-highlighted.pdf');
  if (!fs.existsSync(savedHighlight) || fs.statSync(savedHighlight).size < 500) {
    throw new Error('highlighted PDF was not saved');
  }
  await writeShot(win, 'viewer-highlight.png');

  await runJs(win, `([...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Print')||{}).click?.()`);
  await runJs(win, `([...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Full screen')||{}).click?.()`);
  await sleep(200);
  if (ipcState.print < 1 || ipcState.fullscreen < 1) {
    throw new Error('print or fullscreen was not requested');
  }

  ipcState.openPath = locked;
  await runJs(win, `([...document.querySelectorAll('.viewer-toolbar button')].find(b=>b.textContent.trim()==='Open')||{}).click?.()`);
  await sleep(800);
  const lockedStatus = await runJs(win, `document.querySelector('.viewer-status')?.textContent || document.body.innerText`);
  console.log('locked status', lockedStatus);
  const unlocked = await runJs(
    win,
    `(() => { const i=document.querySelector('.viewer-password input'); if(!i) return false; const proto=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value'); proto.set.call(i,'secret123'); i.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('.viewer-password button')?.click(); return true; })()`
  );
  if (!unlocked) throw new Error('password prompt missing: ' + lockedStatus);
  let unlockedReady = false;
  for (let i = 0; i < 24; i++) {
    await sleep(250);
    const canvases = await runJs(win, `document.querySelectorAll('.pdf-page canvas').length`);
    if (canvases >= 4) {
      unlockedReady = true;
      break;
    }
  }
  if (!unlockedReady) throw new Error('password unlock did not open the PDF');
  await writeShot(win, 'viewer-unlocked.png');

  const textLayer = await runJs(win, `document.querySelector('.textLayer')?.textContent || ''`);
  if (!/invoice|Chapter|Aditya/i.test(textLayer)) {
    throw new Error('text layer missing selectable text: ' + textLayer.slice(0, 80));
  }

  const toolsStillThere = await runJs(
    win,
    `(() => { document.querySelector('.back-btn')?.click(); return true; })()`
  );
  await sleep(400);
  const tileCount = await runJs(win, `document.querySelectorAll('.tool-tile').length`);
  console.log('tool tiles after viewer', tileCount, toolsStillThere);
  if (tileCount < 19) throw new Error('existing tools missing from hub: ' + tileCount);

  console.log('VIEWER TEST OK');
  app.quit();
}).catch((err) => {
  console.error(err);
  app.exit(1);
});
