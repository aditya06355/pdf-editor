/**
 * Rasterize watermark/page-number outputs and check centering + black numbers.
 */
const fs = require('fs');
const path = require('path');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const tools = require('../dist-electron/pdf-tools');

async function main() {
  const outDir = path.join(__dirname, '..', 'smoke-output', 'visual-check');
  fs.mkdirSync(outDir, { recursive: true });

  const mixed = path.join(__dirname, '..', 'smoke-output', 'wm-mixed.pdf');
  const numbered = path.join(__dirname, '..', 'smoke-output', 'numbered.pdf');

  const wmDir = path.join(outDir, 'wm');
  const pnDir = path.join(outDir, 'pn');
  await tools.pdfToImages(mixed, wmDir, 'png', 1.2);
  await tools.pdfToImages(numbered, pnDir, 'png', 1.2);

  const wmFiles = fs.readdirSync(wmDir).filter((f) => f.endsWith('.png')).sort();
  for (const f of wmFiles) {
    const img = await loadImage(path.join(wmDir, f));
    const canvas = createCanvas(img.width, img.height);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, img.width, img.height).data;
    let sx = 0;
    let sy = 0;
    let n = 0;
    for (let y = 0; y < img.height; y++) {
      for (let x = 0; x < img.width; x++) {
        const i = (y * img.width + x) * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        if (r < 248 || g < 248 || b < 248) {
          sx += x;
          sy += y;
          n++;
        }
      }
    }
    if (n < 40) throw new Error(`No watermark ink on ${f}`);
    const cx = sx / n;
    const cy = sy / n;
    const dx = Math.abs(cx - img.width / 2) / img.width;
    const dy = Math.abs(cy - img.height / 2) / img.height;
    console.log(
      `wm ${f}: centroid (${cx.toFixed(1)}, ${cy.toFixed(1)}) page ${img.width}x${img.height} offset ${(dx * 100).toFixed(1)}%,${(dy * 100).toFixed(1)}%`
    );
    if (dx > 0.12 || dy > 0.12) {
      throw new Error(`Watermark off-center on ${f}: ${dx.toFixed(3)}, ${dy.toFixed(3)}`);
    }
  }

  const pnFile = fs.readdirSync(pnDir).filter((f) => f.endsWith('.png')).sort()[0];
  const img = await loadImage(path.join(pnDir, pnFile));
  const canvas = createCanvas(img.width, img.height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const region = ctx.getImageData(Math.floor(img.width * 0.62), 0, Math.floor(img.width * 0.38), 90).data;
  let darkest = 255;
  for (let i = 0; i < region.length; i += 4) {
    const v = Math.min(region[i], region[i + 1], region[i + 2]);
    if (v < darkest) darkest = v;
  }
  console.log('page number darkest channel in top-right:', darkest);
  if (darkest > 40) throw new Error(`Page numbers look grey, darkest=${darkest}`);

  const dest = path.join(outDir, 'wm-page1.png');
  fs.copyFileSync(path.join(wmDir, wmFiles[0]), dest);
  console.log('VISUAL OK');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
