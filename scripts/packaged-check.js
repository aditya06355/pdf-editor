/**
 * Exercise PDF tools from the unpacked Windows build (asar + native canvas).
 */
const { app } = require('electron');
const path = require('path');
const fs = require('fs');

const unpacked = path.join(__dirname, '..', 'release', 'win-unpacked', 'resources');
const tools = require(path.join(unpacked, 'app.asar', 'dist-electron', 'pdf-tools.js'));
const office = require(path.join(unpacked, 'app.asar', 'dist-electron', 'office-tools.js'));
const sample = path.join(__dirname, '..', 'smoke-output', 'merged.pdf');
const outDir = path.join(__dirname, '..', 'smoke-output', 'packaged-check');

app.whenReady().then(async () => {
  if (!fs.existsSync(sample)) throw new Error('missing smoke sample ' + sample);
  fs.mkdirSync(outDir, { recursive: true });
  const info = await tools.getPdfInfo(sample);
  if (info.pageCount < 1) throw new Error('packaged getInfo failed');
  const previews = await tools.renderPagePreviews(sample, 0.6);
  if (!previews.length || !previews[0].dataUrl.startsWith('data:image/png')) {
    throw new Error('packaged previews failed');
  }
  const images = await tools.pdfToImages(sample, path.join(outDir, 'images'), 'png', 1);
  if (!images.files.length) throw new Error('packaged pdfToImages failed');
  await office.pdfToOffice(sample, path.join(outDir, 'packaged.docx'), 'docx');
  console.log('PACKAGED CHECK OK', {
    pages: info.pageCount,
    previews: previews.length,
    images: images.files.length,
  });
  app.quit();
}).catch((err) => {
  console.error(err);
  app.exit(1);
});
