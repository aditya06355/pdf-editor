/**
 * Headless smoke test for PDF tools (no Electron window).
 */
const fs = require('fs');
const path = require('path');
const { PDFDocument, rgb } = require('@cantoo/pdf-lib');
const fontkit = require('@pdf-lib/fontkit');

async function createSamplePdf(filePath, pages, label) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  // Embed a system TTF so PDF→image smoke renders text (Type1 standard fonts are flaky in node canvas)
  const arialPath = 'C:\\Windows\\Fonts\\arial.ttf';
  const fontBytes = fs.readFileSync(arialPath);
  const font = await doc.embedFont(fontBytes);
  for (let i = 0; i < pages; i++) {
    const page = doc.addPage([612, 792]);
    page.drawRectangle({
      x: 48,
      y: 640,
      width: 516,
      height: 100,
      color: rgb(0.22, 0.45, 0.36),
    });
    page.drawText(`${label} - page ${i + 1}`, {
      x: 72,
      y: 700,
      size: 22,
      font,
      color: rgb(1, 1, 1),
    });
    page.drawText('PDF Editor smoke sample', {
      x: 72,
      y: 660,
      size: 14,
      font,
      color: rgb(0.85, 0.95, 0.9),
    });
  }
  fs.writeFileSync(filePath, await doc.save());
}

async function main() {
  const tools = require('../dist-electron/pdf-tools.js');
  const outDir = path.join(__dirname, '..', 'smoke-output');
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  const a = path.join(outDir, 'a.pdf');
  const b = path.join(outDir, 'b.pdf');
  await createSamplePdf(a, 2, 'Document A');
  await createSamplePdf(b, 3, 'Document B');

  const merged = path.join(outDir, 'merged.pdf');
  const mergeResult = await tools.mergePdfs([a, b], merged);
  console.log('merge:', mergeResult);

  const splitDir = path.join(outDir, 'split');
  const splitResult = await tools.splitPdf(merged, 'each', splitDir);
  console.log('split:', splitResult.files.length, 'files');

  const rotated = path.join(outDir, 'rotated.pdf');
  await tools.rotatePdf(merged, rotated, 90, 'all');
  console.log('rotate: ok');

  const organized = path.join(outDir, 'organized.pdf');
  await tools.organizePages(merged, organized, [5, 4, 3, 2, 1], []);
  console.log('organize: ok');

  const compressed = path.join(outDir, 'compressed.pdf');
  const c = await tools.compressPdf(merged, compressed, 60);
  console.log('compress:', c.beforeBytes, '->', c.afterBytes);

  const watermarked = path.join(outDir, 'watermarked.pdf');
  await tools.watermarkPdf(merged, watermarked, 'SMOKE TEST', { opacity: 0.3 });
  console.log('watermark: ok');

  const numbered = path.join(outDir, 'numbered.pdf');
  await tools.addPageNumbers(merged, numbered, {
    format: '{n} / {total}',
    position: 'top-right',
    fontSize: 14,
  });
  console.log('page numbers: ok');

  const splitsDir = path.join(outDir, 'splits');
  const splitGroups = await tools.splitPdf(merged, 'splits', splitsDir, undefined, ['1-2', '2,5', '3-4']);
  if (splitGroups.files.length !== 3) throw new Error('expected 3 split files');
  const splitA = await PDFDocument.load(fs.readFileSync(splitGroups.files[0]));
  const splitB = await PDFDocument.load(fs.readFileSync(splitGroups.files[1]));
  if (splitA.getPageCount() !== 2 || splitB.getPageCount() !== 2) {
    throw new Error('split groups page counts wrong');
  }
  console.log('multi-split: ok');

  const outlined = path.join(outDir, 'with-outline.pdf');
  const outlineDoc = await PDFDocument.create();
  outlineDoc.addPage();
  outlineDoc.catalog.set(
    require('@cantoo/pdf-lib').PDFName.of('Outlines'),
    outlineDoc.context.obj({ Type: 'Outlines', Count: 0 })
  );
  fs.writeFileSync(outlined, await outlineDoc.save());
  const noBookmarks = path.join(outDir, 'no-bookmarks.pdf');
  const bm = await tools.removeBookmarks(outlined, noBookmarks);
  const bmDoc = await PDFDocument.load(fs.readFileSync(noBookmarks));
  if (bmDoc.catalog.get(require('@cantoo/pdf-lib').PDFName.of('Outlines'))) {
    throw new Error('bookmarks still present');
  }
  console.log('remove bookmarks:', bm.removed);

  const attached = path.join(outDir, 'with-attach.pdf');
  const attachDoc = await PDFDocument.create();
  attachDoc.addPage();
  await attachDoc.attach(Buffer.from('hello attachment'), 'note.txt');
  fs.writeFileSync(attached, await attachDoc.save());
  const noAttach = path.join(outDir, 'no-attachments.pdf');
  const at = await tools.removeAttachments(attached, noAttach);
  const atDoc = await PDFDocument.load(fs.readFileSync(noAttach));
  if (atDoc.getAttachments().length !== 0) throw new Error('attachments still present');
  console.log('remove attachments:', at.removed);

  const mixedSize = path.join(outDir, 'mixed-size.pdf');
  const mixedDoc = await PDFDocument.create();
  mixedDoc.addPage([612, 792]);
  mixedDoc.addPage([842, 595]);
  mixedDoc.addPage([400, 400]);
  fs.writeFileSync(mixedSize, await mixedDoc.save());
  const wmMixed = path.join(outDir, 'wm-mixed.pdf');
  await tools.watermarkPdf(mixedSize, wmMixed, 'CENTER', { opacity: 0.35, fontSize: 36 });
  console.log('watermark mixed sizes: ok');

  const previews = await tools.renderPagePreviews(merged, 0.9);
  if (previews.length !== 5 || !previews[0].dataUrl.startsWith('data:image/png')) {
    throw new Error('page previews failed');
  }
  const previewPng = Buffer.from(previews[0].dataUrl.split(',')[1], 'base64');
  if (previewPng.length < 4000) {
    throw new Error(`page preview PNG too small (${previewPng.length} bytes); text likely missing`);
  }
  console.log('page previews:', previews.length, previewPng.length, 'bytes');

  const protectedPdf = path.join(outDir, 'protected.pdf');
  await tools.protectPdf(merged, protectedPdf, 'secret123');
  console.log('protect: ok');

  const unlocked = path.join(outDir, 'unlocked.pdf');
  await tools.unlockPdf(protectedPdf, unlocked, 'secret123');
  console.log('unlock: ok');

  // Tiny 1x1 PNG
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  );
  const imgPath = path.join(outDir, 'dot.png');
  fs.writeFileSync(imgPath, png);
  const fromImages = path.join(outDir, 'from-images.pdf');
  await tools.imagesToPdf([imgPath], fromImages);
  console.log('imagesToPdf: ok');

  const imgOut = path.join(outDir, 'images');
  const imgResult = await tools.pdfToImages(merged, imgOut, 'png', 1.5);
  console.log('pdfToImages:', imgResult.files.length, 'files');

  const signedText = path.join(outDir, 'signed-text.pdf');
  await tools.signPdf(merged, signedText, {
    text: 'Aditya Maheshwari',
    pages: 'last',
    position: 'bottom-right',
  });
  console.log('sign (text): ok');

  const sigPng = 'C:\\Aditya\\signature Aditya.png';
  if (fs.existsSync(sigPng)) {
    const signedImg = path.join(outDir, 'signed-image.pdf');
    await tools.signPdf(merged, signedImg, {
      imagePath: sigPng,
      pages: 'last',
      position: 'bottom-right',
      maxWidth: 160,
    });
    console.log('sign (image): ok');
  } else {
    console.log('sign (image): skipped (no signature PNG)');
  }

  const stamped = path.join(outDir, 'stamped.pdf');
  await tools.stampPdf(merged, stamped, {
    style: 'approved',
    pages: 'all',
    position: 'top-right',
  });
  console.log('stamp: ok');

  const annotated = path.join(outDir, 'annotated.pdf');
  await tools.annotateText(merged, annotated, {
    text: 'Reviewed offline',
    pages: 'all',
    position: 'top-left',
  });
  console.log('annotate: ok');

  const cropped = path.join(outDir, 'cropped.pdf');
  await tools.cropPdf(merged, cropped, { margin: 36 });
  console.log('crop: ok');

  const redacted = path.join(outDir, 'redacted.pdf');
  await tools.redactPdf(merged, redacted, { keywords: ['Document', 'smoke'] });
  console.log('redact: ok');

  const office = require('../dist-electron/office-tools.js');
  await office.pdfToOffice(a, path.join(outDir, 'smoke.docx'), 'docx');
  console.log('pdf→docx: ok');
  await office.officeToPdf(path.join(outDir, 'smoke.docx'), path.join(outDir, 'from-docx.pdf'));
  console.log('docx→pdf: ok');

  // Visual proof: rasterize stamped + signed pages
  const proofDir = path.join(outDir, 'proof');
  await tools.pdfToImages(stamped, proofDir, 'png', 1.25);
  console.log('proof images:', fs.readdirSync(proofDir).length);

  const highlighted = path.join(outDir, 'highlighted.pdf');
  const hi = await tools.addHighlights(merged, highlighted, [
    { page: 1, x: 72, y: 640, width: 180, height: 18 },
  ]);
  if (hi.count !== 1) throw new Error('highlight save failed');
  console.log('highlight: ok');

  const viewerTools = require('../dist-electron/viewer-tools.js');
  const edited = path.join(outDir, 'viewer-edited.pdf');
  const savedEdits = await viewerTools.saveViewerEdits(
    merged,
    edited,
    [
      { kind: 'underline', page: 1, x: 72, y: 640, width: 160, height: 16 },
      { kind: 'note', page: 1, x: 80, y: 600, width: 16, height: 16, text: 'Check totals' },
    ],
    []
  );
  if (savedEdits.markups !== 2) throw new Error('viewer markup save failed');
  const props = await viewerTools.getDocumentProperties(merged);
  if (props.pageCount !== 5) throw new Error('document properties failed');
  const encryptedCopy = path.join(outDir, 'protected-viewer.pdf');
  await tools.protectPdf(merged, encryptedCopy, 'secret123');
  const lockedAtts = await viewerTools.listAttachments(encryptedCopy);
  if (!Array.isArray(lockedAtts)) throw new Error('encrypted attachment list failed');
  const lockedSigs = await viewerTools.listSignatureFields(encryptedCopy);
  if (!Array.isArray(lockedSigs)) throw new Error('encrypted signature list failed');
  console.log('viewer edits/properties: ok');

  const info = await tools.getPdfInfo(merged);
  console.log('info:', info);

  console.log('\nSMOKE OK — artifacts in', outDir);
}

main().catch((err) => {
  console.error('SMOKE FAILED', err);
  process.exit(1);
});
