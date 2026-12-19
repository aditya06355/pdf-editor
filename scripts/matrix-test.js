/**
 * Vigorous matrix test for PDF Editor tools.
 * Generates fixtures, runs operations, writes JSON results.
 */
const fs = require('fs');
const path = require('path');
const { PDFDocument, rgb, StandardFonts } = require('@cantoo/pdf-lib');
const fontkit = require('@pdf-lib/fontkit');

const ROOT = path.join(__dirname, '..');
const FIX = path.join(ROOT, 'matrix-fixtures');
const OUT = path.join(ROOT, 'matrix-output');
const RESULTS = path.join(OUT, 'results.json');

const tools = require('../dist-electron/pdf-tools.js');
const office = require('../dist-electron/office-tools.js');

function ensure(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function bytesOf(p) {
  return fs.existsSync(p) ? fs.statSync(p).size : 0;
}

function fmt(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function memMB() {
  return Math.round((process.memoryUsage().heapUsed / (1024 * 1024)) * 10) / 10;
}

async function embedArial(doc, bold = false) {
  doc.registerFontkit(fontkit);
  const file = bold ? 'C:\\Windows\\Fonts\\arialbd.ttf' : 'C:\\Windows\\Fonts\\arial.ttf';
  return doc.embedFont(fs.readFileSync(file));
}

/** Solid JPEG via canvas */
function makeJpeg(filePath, w, h, color) {
  const { createCanvas } = require('@napi-rs/canvas');
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ffffff';
  ctx.font = `${Math.max(16, Math.floor(w / 20))}px sans-serif`;
  ctx.fillText(`${w}x${h}`, 20, 40);
  fs.writeFileSync(filePath, canvas.toBuffer('image/jpeg', 0.85));
}

/** PNG with transparency (signature-like strokes) */
function makeTransparentPng(filePath, w, h, stroke) {
  const { createCanvas } = require('@napi-rs/canvas');
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  // transparent background
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = Math.max(3, Math.floor(w / 80));
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w * 0.1, h * 0.65);
  ctx.quadraticCurveTo(w * 0.35, h * 0.1, w * 0.55, h * 0.55);
  ctx.quadraticCurveTo(w * 0.75, h * 0.95, w * 0.9, h * 0.35);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w * 0.15, h * 0.75);
  ctx.lineTo(w * 0.45, h * 0.75);
  ctx.stroke();
  fs.writeFileSync(filePath, canvas.toBuffer('image/png'));
}

async function makeTextPdf(filePath, pages, title, paragraphs = 3) {
  const doc = await PDFDocument.create();
  const font = await embedArial(doc);
  const bold = await embedArial(doc, true);
  const lorem =
    'Offline PDF editing keeps documents on this Windows PC. Merge, split, compress, rotate, protect, watermark, sign, and stamp without uploading files to third-party servers.';
  for (let i = 0; i < pages; i++) {
    const page = doc.addPage([612, 792]);
    page.drawText(`${title} — page ${i + 1}`, { x: 48, y: 740, size: 18, font: bold, color: rgb(0.1, 0.2, 0.15) });
    let y = 700;
    for (let p = 0; p < paragraphs; p++) {
      const line = `${lorem} (${p + 1})`;
      page.drawText(line.slice(0, 95), { x: 48, y, size: 11, font, color: rgb(0.15, 0.15, 0.15) });
      y -= 18;
      page.drawText(line.slice(95, 190) || lorem.slice(0, 90), { x: 48, y, size: 11, font, color: rgb(0.15, 0.15, 0.15) });
      y -= 28;
    }
  }
  fs.writeFileSync(filePath, await doc.save());
}

async function makeImageHeavyPdf(filePath, pages, jpegPath) {
  const doc = await PDFDocument.create();
  const jpgBytes = fs.readFileSync(jpegPath);
  const image = await doc.embedJpg(jpgBytes);
  const font = await embedArial(doc);
  for (let i = 0; i < pages; i++) {
    const page = doc.addPage([612, 792]);
    const scale = Math.min(516 / image.width, 500 / image.height);
    const w = image.width * scale;
    const h = image.height * scale;
    page.drawImage(image, { x: 48, y: 792 - 48 - h, width: w, height: h });
    page.drawText(`Image-heavy page ${i + 1}`, { x: 48, y: 36, size: 12, font, color: rgb(0.2, 0.2, 0.2) });
  }
  fs.writeFileSync(filePath, await doc.save());
}

async function makeMixedPdf(filePath, pages, jpegPath) {
  const doc = await PDFDocument.create();
  const font = await embedArial(doc);
  const jpgBytes = fs.readFileSync(jpegPath);
  const image = await doc.embedJpg(jpgBytes);
  for (let i = 0; i < pages; i++) {
    const page = doc.addPage([612, 792]);
    page.drawText(`Mixed content — page ${i + 1}`, { x: 48, y: 740, size: 16, font, color: rgb(0.1, 0.25, 0.2) });
    if (i % 2 === 0) {
      const scale = Math.min(400 / image.width, 280 / image.height);
      page.drawImage(image, { x: 48, y: 400, width: image.width * scale, height: image.height * scale });
    } else {
      page.drawText('Text-only alternate page for mixed documents.', { x: 48, y: 680, size: 12, font });
      page.drawRectangle({ x: 48, y: 500, width: 200, height: 120, color: rgb(0.85, 0.92, 0.88) });
    }
  }
  fs.writeFileSync(filePath, await doc.save());
}

const cases = [];

function record(tool, fixture, ok, detail, meta = {}) {
  cases.push({
    tool,
    fixture,
    ok,
    detail: String(detail).slice(0, 500),
    ...meta,
    at: new Date().toISOString(),
  });
  const mark = ok ? 'PASS' : 'FAIL';
  const timing = meta.ms != null ? ` ${meta.ms}ms` : '';
  const heap = meta.heapDeltaMB != null ? ` Δheap ${meta.heapDeltaMB}MB` : '';
  console.log(`[${mark}] ${tool} :: ${fixture} — ${detail}${timing}${heap}`);
}

async function run(name, fixture, fn) {
  const heapBefore = memMB();
  const t0 = Date.now();
  try {
    const detail = await fn();
    const ms = Date.now() - t0;
    const heapAfter = memMB();
    record(name, fixture, true, detail || 'ok', {
      ms,
      heapBeforeMB: heapBefore,
      heapAfterMB: heapAfter,
      heapDeltaMB: Math.round((heapAfter - heapBefore) * 10) / 10,
    });
  } catch (err) {
    const ms = Date.now() - t0;
    record(
      name,
      fixture,
      false,
      err && err.stack ? err.stack.split('\n').slice(0, 4).join(' | ') : String(err),
      { ms, heapBeforeMB: heapBefore, heapAfterMB: memMB() }
    );
  }
}

async function buildFixtures() {
  ensure(FIX);
  ensure(path.join(FIX, 'images'));
  ensure(path.join(FIX, 'signatures'));

  // Images
  const smallJpg = path.join(FIX, 'images', 'photo-small.jpg');
  const largeJpg = path.join(FIX, 'images', 'photo-large.jpg');
  const stampPng = path.join(FIX, 'images', 'stamp-badge.png');
  makeJpeg(smallJpg, 320, 240, '#3d6f8b');
  makeJpeg(largeJpg, 1600, 1200, '#2f7a5b');
  makeTransparentPng(stampPng, 240, 120, '#1f5c43');

  // Signatures
  const sigSmall = path.join(FIX, 'signatures', 'sig-small-transparent.png');
  const sigLarge = path.join(FIX, 'signatures', 'sig-large-transparent.png');
  const sigJpeg = path.join(FIX, 'signatures', 'sig-photo.jpg');
  makeTransparentPng(sigSmall, 200, 80, '#0a2540');
  makeTransparentPng(sigLarge, 900, 360, '#102a43');
  makeJpeg(sigJpeg, 600, 200, '#f5f0e8');
  // Overlay faux ink on jpeg via second canvas pass already filled — fine for matrix
  const adityaSig = 'C:\\Aditya\\signature Aditya.png';

  // PDFs
  const small1 = path.join(FIX, 'small-1page-text.pdf');
  const small3 = path.join(FIX, 'small-3page-text.pdf');
  const medium10 = path.join(FIX, 'medium-10page-text.pdf');
  const large30 = path.join(FIX, 'large-30page-text.pdf');
  const imgHeavy = path.join(FIX, 'image-heavy-5page.pdf');
  const mixed = path.join(FIX, 'mixed-8page.pdf');
  const singleImg = path.join(FIX, 'single-page-image.pdf');

  await makeTextPdf(small1, 1, 'Small single', 4);
  await makeTextPdf(small3, 3, 'Small multi', 5);
  await makeTextPdf(medium10, 10, 'Medium text', 8);
  await makeTextPdf(large30, 30, 'Large text', 10);
  await makeImageHeavyPdf(imgHeavy, 5, largeJpg);
  await makeMixedPdf(mixed, 8, smallJpg);
  await makeImageHeavyPdf(singleImg, 1, smallJpg);

  // Tiny + scan-like multi-MB
  const tiny = path.join(FIX, 'tiny-blank.pdf');
  {
    const doc = await PDFDocument.create();
    doc.addPage([200, 200]);
    fs.writeFileSync(tiny, await doc.save());
  }
  const scanJpg = path.join(FIX, 'images', 'scan-page.jpg');
  makeJpeg(scanJpg, 2400, 3200, '#e8e4dc'); // ~phone-scan dimensions
  const scanHeavy = path.join(FIX, 'scan-heavy-8page.pdf');
  await makeImageHeavyPdf(scanHeavy, 8, scanJpg);

  // Truncated / malformed
  const truncated = path.join(FIX, 'truncated.pdf');
  fs.writeFileSync(truncated, fs.readFileSync(small1).subarray(0, 200));
  const garbage = path.join(FIX, 'garbage.pdf');
  fs.writeFileSync(garbage, Buffer.from('%PDF-1.4\nnot a real pdf stream<<<<'));

  // Password-protected from small3
  const protectedPdf = path.join(FIX, 'protected-small3.pdf');
  await tools.protectPdf(small3, protectedPdf, 'matrix-secret');

  const catalog = {
    small1,
    small3,
    medium10,
    large30,
    imgHeavy,
    mixed,
    singleImg,
    tiny,
    scanHeavy,
    scanJpg,
    truncated,
    garbage,
    protectedPdf,
    smallJpg,
    largeJpg,
    stampPng,
    sigSmall,
    sigLarge,
    sigJpeg,
    adityaSig: fs.existsSync(adityaSig) ? adityaSig : null,
  };

  const sizes = {};
  for (const [k, v] of Object.entries(catalog)) {
    if (v && fs.existsSync(v)) sizes[k] = { path: v, bytes: bytesOf(v), human: fmt(bytesOf(v)) };
  }
  fs.writeFileSync(path.join(FIX, 'catalog.json'), JSON.stringify(sizes, null, 2));
  console.log('\n=== Fixtures ===');
  for (const [k, s] of Object.entries(sizes)) console.log(`  ${k}: ${s.human}`);
  return catalog;
}

async function main() {
  ensure(OUT);
  fs.rmSync(OUT, { recursive: true, force: true });
  ensure(OUT);

  // Ensure electron tools compiled
  const { execSync } = require('child_process');
  execSync('npx tsc -p tsconfig.electron.json', { cwd: ROOT, stdio: 'inherit' });

  // Re-require after compile
  delete require.cache[require.resolve('../dist-electron/pdf-tools.js')];
  delete require.cache[require.resolve('../dist-electron/office-tools.js')];
  Object.assign(tools, require('../dist-electron/pdf-tools.js'));
  Object.assign(office, require('../dist-electron/office-tools.js'));

  const F = await buildFixtures();
  const o = (name) => path.join(OUT, name);

  // --- Merge ---
  await run('merge', 'small1+small3', async () => {
    const r = await tools.mergePdfs([F.small1, F.small3], o('merged-small.pdf'));
    if (r.pageCount !== 4) throw new Error(`expected 4 pages, got ${r.pageCount}`);
    return `${r.pageCount} pages, ${fmt(bytesOf(r.outPath))}`;
  });
  await run('merge', 'mixed+imgHeavy+medium10', async () => {
    const r = await tools.mergePdfs([F.mixed, F.imgHeavy, F.medium10], o('merged-big.pdf'));
    return `${r.pageCount} pages, ${fmt(bytesOf(r.outPath))}`;
  });
  await run('merge', 'large30+small1', async () => {
    const r = await tools.mergePdfs([F.large30, F.small1], o('merged-large.pdf'));
    return `${r.pageCount} pages, ${fmt(bytesOf(r.outPath))}`;
  });

  // --- Split ---
  await run('split', 'small3 each', async () => {
    const dir = o('split-each');
    const r = await tools.splitPdf(F.small3, 'each', dir);
    if (r.files.length !== 3) throw new Error(`expected 3 files, got ${r.files.length}`);
    return `${r.files.length} files`;
  });
  await run('split', 'medium10 ranges 1-3,5,8-10', async () => {
    const dir = o('split-ranges');
    const r = await tools.splitPdf(F.medium10, 'ranges', dir, '1-3,5,8-10');
    return `${r.files.length} range files`;
  });
  await run('split', 'large30 each (first check count)', async () => {
    const dir = o('split-large');
    const r = await tools.splitPdf(F.large30, 'each', dir);
    if (r.files.length !== 30) throw new Error(`expected 30, got ${r.files.length}`);
    return `${r.files.length} files`;
  });
  await run('split', 'medium10 multiple overlapping splits', async () => {
    const dir = o('split-multi');
    const r = await tools.splitPdf(F.medium10, 'splits', dir, undefined, ['1-3', '3,5', '8-10,1']);
    if (r.files.length !== 3) throw new Error(`expected 3 files, got ${r.files.length}`);
    const { PDFDocument } = require('@cantoo/pdf-lib');
    const counts = [];
    for (const f of r.files) {
      const d = await PDFDocument.load(fs.readFileSync(f));
      counts.push(d.getPageCount());
    }
    if (counts.join(',') !== '3,2,4') throw new Error(`unexpected split counts ${counts.join(',')}`);
    return `counts ${counts.join(',')}`;
  });

  // --- Compress ---
  for (const key of ['small3', 'imgHeavy', 'large30', 'mixed']) {
    await run('compress', key, async () => {
      const r = await tools.compressPdf(F[key], o(`compressed-${key}.pdf`), 60);
      return `${fmt(r.beforeBytes)} → ${fmt(r.afterBytes)}`;
    });
  }

  // --- Rotate ---
  await run('rotate', 'small1 90', async () => {
    await tools.rotatePdf(F.small1, o('rotated-90.pdf'), 90, 'all');
    return '90°';
  });
  await run('rotate', 'imgHeavy 180', async () => {
    await tools.rotatePdf(F.imgHeavy, o('rotated-180.pdf'), 180, 'all');
    return '180°';
  });
  await run('rotate', 'medium10 pages 1,5,10 @ 270', async () => {
    await tools.rotatePdf(F.medium10, o('rotated-partial.pdf'), 270, [1, 5, 10]);
    return 'pages 1,5,10';
  });

  // --- Organize ---
  await run('organize', 'small3 reverse delete none', async () => {
    const r = await tools.organizePages(F.small3, o('org-reverse.pdf'), [3, 2, 1], []);
    if (r.pageCount !== 3) throw new Error('pageCount');
    return `${r.pageCount} pages`;
  });
  await run('organize', 'medium10 drop 2,4,6', async () => {
    const order = [1, 3, 5, 7, 8, 9, 10];
    const r = await tools.organizePages(F.medium10, o('org-drop.pdf'), order, []);
    if (r.pageCount !== 7) throw new Error(`expected 7 got ${r.pageCount}`);
    return `${r.pageCount} pages`;
  });

  // --- PDF → images ---
  await run('pdfToImages', 'small1 png', async () => {
    const r = await tools.pdfToImages(F.small1, o('img-small1'), 'png', 1.5);
    return `${r.files.length} png`;
  });
  await run('pdfToImages', 'imgHeavy jpg', async () => {
    const r = await tools.pdfToImages(F.imgHeavy, o('img-heavy'), 'jpg', 1.0);
    return `${r.files.length} jpg`;
  });
  await run('pdfToImages', 'mixed png', async () => {
    const r = await tools.pdfToImages(F.mixed, o('img-mixed'), 'png', 1.25);
    return `${r.files.length} png`;
  });

  // --- Images → PDF ---
  await run('imagesToPdf', 'smallJpg+largeJpg', async () => {
    const r = await tools.imagesToPdf([F.smallJpg, F.largeJpg], o('from-photos.pdf'));
    if (r.pageCount !== 2) throw new Error('pages');
    return `${r.pageCount} pages ${fmt(bytesOf(r.outPath))}`;
  });
  await run('imagesToPdf', 'png+jpg mix', async () => {
    const r = await tools.imagesToPdf([F.stampPng, F.smallJpg, F.sigSmall], o('from-mixed-images.pdf'));
    return `${r.pageCount} pages`;
  });

  // --- Protect / Unlock ---
  await run('protect', 'small3', async () => {
    await tools.protectPdf(F.small3, o('prot-small3.pdf'), 'test-pass-1');
    return fmt(bytesOf(o('prot-small3.pdf')));
  });
  await run('unlock', 'prot-small3 correct password', async () => {
    await tools.unlockPdf(o('prot-small3.pdf'), o('unlocked-small3.pdf'), 'test-pass-1');
    const info = await tools.getPdfInfo(o('unlocked-small3.pdf'));
    if (info.pageCount !== 3) throw new Error('pages after unlock');
    return `pages=${info.pageCount}`;
  });
  await run('unlock', 'wrong password (expect fail)', async () => {
    try {
      await tools.unlockPdf(o('prot-small3.pdf'), o('unlocked-bad.pdf'), 'wrong-password');
      throw new Error('should have failed with wrong password');
    } catch (e) {
      if (String(e).includes('should have failed')) throw e;
      return `correctly rejected: ${String(e.message || e).slice(0, 120)}`;
    }
  });
  await run('unlock', 'fixture protected-small3', async () => {
    await tools.unlockPdf(F.protectedPdf, o('unlocked-fixture.pdf'), 'matrix-secret');
    return 'ok';
  });
  await run('merge', 'protected without unlock (expect fail)', async () => {
    try {
      await tools.mergePdfs([F.small1, F.protectedPdf], o('merge-prot-bad.pdf'));
      throw new Error('should have blocked encrypted input');
    } catch (e) {
      if (String(e).includes('should have blocked')) throw e;
      return `blocked: ${String(e.message || e).slice(0, 140)}`;
    }
  });
  await run('split', 'out-of-range (expect fail)', async () => {
    try {
      await tools.splitPdf(F.small3, 'ranges', o('split-oob'), '99-100');
      throw new Error('should have rejected empty ranges');
    } catch (e) {
      if (String(e).includes('should have rejected')) throw e;
      return `blocked: ${String(e.message || e).slice(0, 140)}`;
    }
  });

  // --- Watermark / Page numbers ---
  await run('watermark', 'small3', async () => {
    await tools.watermarkPdf(F.small3, o('wm-small3.pdf'), 'CONFIDENTIAL', { opacity: 0.2 });
    return 'ok';
  });
  await run('watermark', 'imgHeavy', async () => {
    await tools.watermarkPdf(F.imgHeavy, o('wm-img.pdf'), 'DRAFT', { opacity: 0.3, fontSize: 64 });
    return 'ok';
  });
  await run('pageNumbers', 'medium10', async () => {
    await tools.addPageNumbers(F.medium10, o('pn-medium.pdf'), { format: 'Page {n} of {total}' });
    return 'ok';
  });
  await run('pageNumbers', 'large30 bottom-right', async () => {
    await tools.addPageNumbers(F.large30, o('pn-large.pdf'), {
      position: 'bottom-right',
      format: '{n}',
    });
    return 'ok';
  });
  await run('pageNumbers', 'small3 top-left 18pt', async () => {
    await tools.addPageNumbers(F.small3, o('pn-top-left.pdf'), {
      position: 'top-left',
      format: '{n} / {total}',
      fontSize: 18,
    });
    return 'ok';
  });
  await run('pageNumbers', 'small3 top-right Page n', async () => {
    await tools.addPageNumbers(F.small3, o('pn-top-right.pdf'), {
      position: 'top-right',
      format: 'Page {n}',
      fontSize: 16,
    });
    return 'ok';
  });
  await run('watermark', 'mixed page sizes', async () => {
    const { PDFDocument } = require('@cantoo/pdf-lib');
    const src = o('mixed-sizes.pdf');
    const doc = await PDFDocument.create();
    doc.addPage([612, 792]);
    doc.addPage([842, 595]);
    doc.addPage([400, 400]);
    fs.writeFileSync(src, await doc.save());
    await tools.watermarkPdf(src, o('wm-mixed-sizes.pdf'), 'CENTER', { opacity: 0.3, fontSize: 40 });
    return 'letter+landscape+square';
  });
  await run('organize', 'page previews small3', async () => {
    const shots = await tools.renderPagePreviews(F.small3, 0.9);
    if (shots.length !== 3) throw new Error(`expected 3 previews, got ${shots.length}`);
    if (!String(shots[0].dataUrl).startsWith('data:image/png')) throw new Error('preview not png');
    const bytes = Buffer.from(String(shots[0].dataUrl).split(',')[1], 'base64').length;
    if (bytes < 4000) throw new Error(`preview PNG too small (${bytes} bytes)`);
    return `${shots.length} previews, ${bytes} bytes`;
  });
  await run('removeBookmarks', 'small3 outlines', async () => {
    const { PDFDocument, PDFName } = require('@cantoo/pdf-lib');
    const src = o('with-bookmarks.pdf');
    const doc = await PDFDocument.load(fs.readFileSync(F.small3));
    doc.catalog.set(PDFName.of('Outlines'), doc.context.obj({ Type: 'Outlines', Count: 0 }));
    fs.writeFileSync(src, await doc.save());
    const r = await tools.removeBookmarks(src, o('no-bookmarks.pdf'));
    const after = await PDFDocument.load(fs.readFileSync(o('no-bookmarks.pdf')));
    if (after.catalog.get(PDFName.of('Outlines'))) throw new Error('outlines remain');
    return `removed=${r.removed}`;
  });
  await run('removeAttachments', 'small3 attached file', async () => {
    const { PDFDocument } = require('@cantoo/pdf-lib');
    const src = o('with-attach.pdf');
    const doc = await PDFDocument.load(fs.readFileSync(F.small3));
    await doc.attach(Buffer.from('matrix attachment'), 'note.txt');
    fs.writeFileSync(src, await doc.save());
    const r = await tools.removeAttachments(src, o('no-attachments.pdf'));
    const after = await PDFDocument.load(fs.readFileSync(o('no-attachments.pdf')));
    if (after.getAttachments().length !== 0) throw new Error('attachments remain');
    return `removed=${r.removed}`;
  });

  // --- Sign ---
  await run('sign', 'typed on small1', async () => {
    await tools.signPdf(F.small1, o('sign-typed-small.pdf'), {
      text: 'Aditya Maheshwari',
      pages: 'last',
      position: 'bottom-right',
    });
    return 'typed';
  });
  await run('sign', 'typed on all large30', async () => {
    await tools.signPdf(F.large30, o('sign-typed-large.pdf'), {
      text: 'A. Maheshwari',
      pages: 'all',
      position: 'bottom-left',
      maxWidth: 140,
    });
    return 'typed all pages';
  });
  await run('sign', 'small transparent PNG', async () => {
    await tools.signPdf(F.mixed, o('sign-png-small.pdf'), {
      imagePath: F.sigSmall,
      pages: 'last',
      position: 'bottom-right',
    });
    return 'png transparent';
  });
  await run('sign', 'large transparent PNG', async () => {
    await tools.signPdf(F.medium10, o('sign-png-large.pdf'), {
      imagePath: F.sigLarge,
      pages: 'last',
      maxWidth: 200,
    });
    return 'large png scaled';
  });
  await run('sign', 'JPEG signature photo', async () => {
    await tools.signPdf(F.small3, o('sign-jpeg.pdf'), {
      imagePath: F.sigJpeg,
      pages: 'all',
      position: 'bottom-right',
      maxWidth: 150,
    });
    return 'jpeg';
  });
  if (F.adityaSig) {
    await run('sign', 'Aditya real signature PNG', async () => {
      await tools.signPdf(F.imgHeavy, o('sign-aditya.pdf'), {
        imagePath: F.adityaSig,
        pages: 'last',
        position: 'bottom-right',
        maxWidth: 180,
      });
      return 'real signature';
    });
  }

  // --- Stamp ---
  for (const style of ['approved', 'rejected', 'draft', 'confidential']) {
    await run('stamp', `${style} on small3`, async () => {
      await tools.stampPdf(F.small3, o(`stamp-${style}.pdf`), {
        style,
        pages: 'all',
        position: 'top-right',
      });
      return style;
    });
  }
  await run('stamp', 'custom PAID on mixed', async () => {
    await tools.stampPdf(F.mixed, o('stamp-custom.pdf'), {
      style: 'custom',
      label: 'PAID',
      pages: 'last',
      position: 'center',
    });
    return 'PAID';
  });
  await run('stamp', 'image stamp PNG', async () => {
    await tools.stampPdf(F.small1, o('stamp-image.pdf'), {
      imagePath: F.stampPng,
      pages: 'all',
      position: 'top-left',
      rotation: -8,
    });
    return 'image stamp';
  });
  await run('stamp', 'image on large30 last', async () => {
    await tools.stampPdf(F.large30, o('stamp-large-last.pdf'), {
      imagePath: F.stampPng,
      pages: 'last',
      position: 'top-right',
    });
    return 'ok';
  });

  // --- Annotate ---
  await run('annotate', 'text note small3', async () => {
    await tools.annotateText(F.small3, o('note-small3.pdf'), {
      text: 'Reviewed 2026-12-18',
      pages: 'all',
      position: 'top-left',
    });
    return 'ok';
  });
  await run('annotate', 'text note imgHeavy last', async () => {
    await tools.annotateText(F.imgHeavy, o('note-img.pdf'), {
      text: 'Photo pages OK',
      pages: 'last',
      position: 'bottom-left',
    });
    return 'ok';
  });

  // --- Combo / stress ---
  await run('combo', 'merge→watermark→sign→stamp', async () => {
    const merged = o('combo-merged.pdf');
    await tools.mergePdfs([F.small1, F.singleImg], merged);
    const wm = o('combo-wm.pdf');
    await tools.watermarkPdf(merged, wm, 'INTERNAL', { opacity: 0.15 });
    const signed = o('combo-signed.pdf');
    await tools.signPdf(wm, signed, {
      imagePath: F.sigSmall,
      pages: 'last',
      position: 'bottom-right',
    });
    const stamped = o('combo-final.pdf');
    await tools.stampPdf(signed, stamped, { style: 'approved', pages: 'all', position: 'top-right' });
    const info = await tools.getPdfInfo(stamped);
    return `pages=${info.pageCount} size=${fmt(bytesOf(stamped))}`;
  });

  await run('combo', 'protect→unlock→pageNumbers→compress', async () => {
    const prot = o('combo2-prot.pdf');
    await tools.protectPdf(F.medium10, prot, 'combo2');
    const unlocked = o('combo2-unlock.pdf');
    await tools.unlockPdf(prot, unlocked, 'combo2');
    const numbered = o('combo2-num.pdf');
    await tools.addPageNumbers(unlocked, numbered, { format: '{n}/{total}' });
    const c = await tools.compressPdf(numbered, o('combo2-out.pdf'), 50);
    return `${fmt(c.beforeBytes)} → ${fmt(c.afterBytes)}`;
  });

  // Evidence rasters
  await run('evidence', 'raster sign-aditya or sign-png', async () => {
    const src = fs.existsSync(o('sign-aditya.pdf')) ? o('sign-aditya.pdf') : o('sign-png-large.pdf');
    const dir = o('evidence-sign');
    const r = await tools.pdfToImages(src, dir, 'png', 1.2);
    return `${r.files.length} pages from ${path.basename(src)}`;
  });
  await run('evidence', 'raster stamp-approved', async () => {
    const r = await tools.pdfToImages(o('stamp-approved.pdf'), o('evidence-stamp'), 'png', 1.2);
    return `${r.files.length} pages`;
  });

  // --- Crop / Redact / Office ---
  await run('crop', 'small3 margin 48', async () => {
    const before = bytesOf(F.small3);
    const r = await tools.cropPdf(F.small3, o('cropped-small3.pdf'), { margin: 48 });
    const after = bytesOf(r.outPath);
    return `pages=${r.pageCount} ${fmt(before)}→${fmt(after)} (${(((after - before) / before) * 100).toFixed(1)}%)`;
  });
  await run('crop', 'scanHeavy margin 24', async () => {
    const r = await tools.cropPdf(F.scanHeavy, o('cropped-scan.pdf'), { margin: 24 });
    return `pages=${r.pageCount} ${fmt(bytesOf(r.outPath))}`;
  });
  await run('redact', 'keywords Offline,PDF', async () => {
    const r = await tools.redactPdf(F.small1, o('redacted-small1.pdf'), { keywords: ['Offline', 'PDF'] });
    return `hits=${r.hits}`;
  });
  await run('redact', 'box on mixed', async () => {
    const r = await tools.redactPdf(F.mixed, o('redacted-box.pdf'), {
      boxes: [{ x: 40, y: 700, width: 200, height: 40 }],
      pages: 'all',
    });
    return `hits=${r.hits}`;
  });
  await run('pdfToOffice', 'docx small1', async () => {
    const r = await office.pdfToOffice(F.small1, o('export.docx'), 'docx');
    return `${r.detail} ${fmt(bytesOf(r.outPath))}`;
  });
  await run('pdfToOffice', 'xlsx medium10', async () => {
    const r = await office.pdfToOffice(F.medium10, o('export.xlsx'), 'xlsx');
    return `${r.detail} ${fmt(bytesOf(r.outPath))}`;
  });
  await run('pdfToOffice', 'pptx small3', async () => {
    const r = await office.pdfToOffice(F.small3, o('export.pptx'), 'pptx');
    return `${r.detail} ${fmt(bytesOf(r.outPath))}`;
  });
  await run('officeToPdf', 'docx roundtrip', async () => {
    const r = await office.officeToPdf(o('export.docx'), o('from-docx.pdf'));
    return `pages=${r.pageCount} ${r.detail}`;
  });
  await run('officeToPdf', 'xlsx roundtrip', async () => {
    const r = await office.officeToPdf(o('export.xlsx'), o('from-xlsx.pdf'));
    return `pages=${r.pageCount}`;
  });

  // --- Metrics-oriented / edge ---
  await run('metrics', 'tiny blank getInfo', async () => {
    const info = await tools.getPdfInfo(F.tiny);
    return `pages=${info.pageCount} ${fmt(bytesOf(F.tiny))}`;
  });
  await run('metrics', 'scanHeavy size+pages', async () => {
    const info = await tools.getPdfInfo(F.scanHeavy);
    return `pages=${info.pageCount} ${fmt(bytesOf(F.scanHeavy))}`;
  });
  await run('metrics', 'merge scan+text latency', async () => {
    const before = bytesOf(F.scanHeavy) + bytesOf(F.small3);
    const r = await tools.mergePdfs([F.scanHeavy, F.small3], o('merged-scan-text.pdf'));
    const after = bytesOf(r.outPath);
    return `pages=${r.pageCount} in=${fmt(before)} out=${fmt(after)}`;
  });
  await run('metrics', 'pdfToImages scanHeavy scale1', async () => {
    const r = await tools.pdfToImages(F.scanHeavy, o('img-scan'), 'jpg', 1.0);
    const total = r.files.reduce((s, f) => s + bytesOf(f), 0);
    return `${r.files.length} jpgs total ${fmt(total)}`;
  });
  await run('edge', 'truncated pdf merge (expect fail)', async () => {
    try {
      await tools.mergePdfs([F.truncated], o('trunc-out.pdf'));
      throw new Error('should fail on truncated');
    } catch (e) {
      if (String(e).includes('should fail')) throw e;
      return `blocked: ${String(e.message || e).slice(0, 120)}`;
    }
  });
  await run('edge', 'garbage pdf info', async () => {
    const info = await tools.getPdfInfo(F.garbage);
    // May report 0 pages / encrypted guess — either is acceptable signal of hard file
    return JSON.stringify(info);
  });
  await run('edge', 'truncated getInfo', async () => {
    const info = await tools.getPdfInfo(F.truncated);
    if (info.pageCount !== 0) throw new Error('expected 0 pages for truncated probe');
    return JSON.stringify(info);
  });
  await run('edge', 'concurrent merges x4', async () => {
    const jobs = [1, 2, 3, 4].map((n) =>
      tools.mergePdfs([F.small1, F.tiny], o(`conc-merge-${n}.pdf`))
    );
    const results = await Promise.all(jobs);
    return results.map((r) => r.pageCount).join(',');
  });

  const passed = cases.filter((c) => c.ok).length;
  const failed = cases.filter((c) => !c.ok).length;
  const timed = cases.filter((c) => typeof c.ms === 'number');
  const summary = {
    total: cases.length,
    passed,
    failed,
    metrics: {
      totalMs: timed.reduce((s, c) => s + c.ms, 0),
      p50Ms: percentile(
        timed.map((c) => c.ms).sort((a, b) => a - b),
        0.5
      ),
      p95Ms: percentile(
        timed.map((c) => c.ms).sort((a, b) => a - b),
        0.95
      ),
      maxMs: Math.max(0, ...timed.map((c) => c.ms)),
      maxHeapDeltaMB: Math.max(0, ...timed.map((c) => c.heapDeltaMB || 0)),
      peakHeapMB: Math.max(0, ...timed.map((c) => c.heapAfterMB || 0)),
    },
    sources: [
      'https://github.com/jddelia/filemorf-lab — correctness before timing; median latency',
      'https://ondelva.com/blog/2026/10/browser-pdf-tools-pdf-lib-pdfjs-traps — heap vs pages/output size',
      'https://github.com/zakiego/pdf-bench — pages/s, hard files (encrypted/truncated), peak memory',
      'https://www.writeouts.com/blog/i-love-pdf — iLovePDF compress/merge processing times & size reduction',
      'https://pixvibe.ai/blog/best-free-pdf-compressor — SSIM/size reduction methodology for compressors',
    ],
    fixtures: JSON.parse(fs.readFileSync(path.join(FIX, 'catalog.json'), 'utf8')),
    cases,
  };
  fs.writeFileSync(RESULTS, JSON.stringify(summary, null, 2));
  console.log(`\n=== SUMMARY ${passed}/${cases.length} passed, ${failed} failed ===`);
  console.log(
    `Metrics: total ${summary.metrics.totalMs}ms | p50 ${summary.metrics.p50Ms}ms | p95 ${summary.metrics.p95Ms}ms | max ${summary.metrics.maxMs}ms | peak heap ${summary.metrics.peakHeapMB}MB`
  );
  console.log('Results:', RESULTS);
  if (failed) process.exitCode = 1;
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor(p * (sorted.length - 1)));
  return sorted[idx];
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
