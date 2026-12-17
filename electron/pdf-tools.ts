import * as fs from 'fs';
import * as path from 'path';
import { pathToFileURL } from 'url';
import { PDFDocument, degrees, rgb, StandardFonts } from '@cantoo/pdf-lib';

export type SplitMode = 'each' | 'ranges';

export interface WatermarkOptions {
  opacity?: number;
  fontSize?: number;
  rotation?: number;
  color?: { r: number; g: number; b: number };
}

export interface PageNumberOptions {
  format?: string;
  position?: 'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-center';
  start?: number;
  fontSize?: number;
}

export interface PdfInfo {
  pageCount: number;
  title?: string;
  encrypted: boolean;
}

function ensureDir(dir: string) {
  fs.mkdirSync(dir, { recursive: true });
}

async function loadPdf(filePath: string, password?: string) {
  const bytes = fs.readFileSync(filePath);
  try {
    return await PDFDocument.load(bytes, {
      ignoreEncryption: !password,
      password,
      updateMetadata: false,
    });
  } catch (err) {
    if (password) {
      return await PDFDocument.load(bytes, {
        password,
        ignoreEncryption: false,
        updateMetadata: false,
      });
    }
    throw err;
  }
}

export async function getPdfInfo(filePath: string): Promise<PdfInfo> {
  const bytes = fs.readFileSync(filePath);
  let encrypted = false;
  try {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    encrypted = doc.isEncrypted;
    return {
      pageCount: doc.getPageCount(),
      title: doc.getTitle() || undefined,
      encrypted,
    };
  } catch {
    return { pageCount: 0, encrypted: true };
  }
}

export async function mergePdfs(paths: string[], outPath: string): Promise<{ outPath: string; pageCount: number }> {
  const merged = await PDFDocument.create();
  for (const p of paths) {
    const doc = await loadPdf(p);
    const pages = await merged.copyPages(doc, doc.getPageIndices());
    pages.forEach((page) => merged.addPage(page));
  }
  const bytes = await merged.save();
  fs.writeFileSync(outPath, bytes);
  return { outPath, pageCount: merged.getPageCount() };
}

export async function splitPdf(
  filePath: string,
  mode: SplitMode,
  outDir: string,
  ranges?: string
): Promise<{ files: string[] }> {
  ensureDir(outDir);
  const doc = await loadPdf(filePath);
  const base = path.basename(filePath, path.extname(filePath));
  const files: string[] = [];

  if (mode === 'each') {
    for (let i = 0; i < doc.getPageCount(); i++) {
      const out = await PDFDocument.create();
      const [page] = await out.copyPages(doc, [i]);
      out.addPage(page);
      const outPath = path.join(outDir, `${base}-page-${i + 1}.pdf`);
      fs.writeFileSync(outPath, await out.save());
      files.push(outPath);
    }
  } else {
    const parsed = parseRanges(ranges || '1', doc.getPageCount());
    for (let r = 0; r < parsed.length; r++) {
      const indices = parsed[r];
      const out = await PDFDocument.create();
      const pages = await out.copyPages(doc, indices);
      pages.forEach((p) => out.addPage(p));
      const label = `${indices[0] + 1}-${indices[indices.length - 1] + 1}`;
      const outPath = path.join(outDir, `${base}-pages-${label}.pdf`);
      fs.writeFileSync(outPath, await out.save());
      files.push(outPath);
    }
  }
  return { files };
}

/** Parse "1-3,5,7-9" into zero-based page index groups */
function parseRanges(input: string, pageCount: number): number[][] {
  const groups: number[][] = [];
  for (const part of input.split(',').map((s) => s.trim()).filter(Boolean)) {
    if (part.includes('-')) {
      const [a, b] = part.split('-').map((n) => parseInt(n.trim(), 10));
      const start = Math.max(1, a);
      const end = Math.min(pageCount, b);
      const indices: number[] = [];
      for (let i = start; i <= end; i++) indices.push(i - 1);
      if (indices.length) groups.push(indices);
    } else {
      const n = parseInt(part, 10);
      if (n >= 1 && n <= pageCount) groups.push([n - 1]);
    }
  }
  return groups;
}

export async function compressPdf(
  filePath: string,
  outPath: string,
  quality: number
): Promise<{ outPath: string; beforeBytes: number; afterBytes: number }> {
  const beforeBytes = fs.statSync(filePath).size;
  const src = await loadPdf(filePath);
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, src.getPageIndices());
  pages.forEach((p) => out.addPage(p));

  // Strip document info / metadata for a modest size win; quality hint reserved for future image recompression
  out.setTitle('');
  out.setAuthor('');
  out.setSubject('');
  out.setKeywords([]);
  out.setProducer('PDF Editor');
  out.setCreator('PDF Editor');

  const useObjectStreams = quality < 80;
  const bytes = await out.save({ useObjectStreams });
  fs.writeFileSync(outPath, bytes);
  return { outPath, beforeBytes, afterBytes: bytes.length };
}

export async function rotatePdf(
  filePath: string,
  outPath: string,
  angle: number,
  pages: 'all' | number[]
): Promise<{ outPath: string }> {
  const doc = await loadPdf(filePath);
  const indices = pages === 'all' ? doc.getPageIndices() : pages.map((p) => p - 1);
  for (const i of indices) {
    const page = doc.getPage(i);
    const current = page.getRotation().angle;
    page.setRotation(degrees((current + angle) % 360));
  }
  fs.writeFileSync(outPath, await doc.save());
  return { outPath };
}

export async function organizePages(
  filePath: string,
  outPath: string,
  order: number[],
  deleteIndices: number[]
): Promise<{ outPath: string; pageCount: number }> {
  const src = await loadPdf(filePath);
  const deleteSet = new Set(deleteIndices.map((i) => i - 1));
  const finalOrder = (order.length ? order.map((i) => i - 1) : src.getPageIndices()).filter(
    (i) => !deleteSet.has(i)
  );
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, finalOrder);
  pages.forEach((p) => out.addPage(p));
  fs.writeFileSync(outPath, await out.save());
  return { outPath, pageCount: out.getPageCount() };
}

export async function imagesToPdf(imagePaths: string[], outPath: string): Promise<{ outPath: string; pageCount: number }> {
  const doc = await PDFDocument.create();
  for (const imgPath of imagePaths) {
    const bytes = fs.readFileSync(imgPath);
    const ext = path.extname(imgPath).toLowerCase();
    let image;
    if (ext === '.png') {
      image = await doc.embedPng(bytes);
    } else {
      image = await doc.embedJpg(bytes);
    }
    const page = doc.addPage([image.width, image.height]);
    page.drawImage(image, { x: 0, y: 0, width: image.width, height: image.height });
  }
  fs.writeFileSync(outPath, await doc.save());
  return { outPath, pageCount: doc.getPageCount() };
}

export async function protectPdf(filePath: string, outPath: string, password: string): Promise<{ outPath: string }> {
  const doc = await loadPdf(filePath);
  doc.encrypt({
    userPassword: password,
    ownerPassword: password,
    permissions: {
      printing: 'highResolution',
      modifying: false,
      copying: false,
      annotating: false,
      fillingForms: false,
      contentAccessibility: true,
      documentAssembly: false,
    },
  });
  fs.writeFileSync(outPath, await doc.save());
  return { outPath };
}

export async function unlockPdf(filePath: string, outPath: string, password: string): Promise<{ outPath: string }> {
  const doc = await loadPdf(filePath, password);
  // Re-save without encryption
  const out = await PDFDocument.create();
  const pages = await out.copyPages(doc, doc.getPageIndices());
  pages.forEach((p) => out.addPage(p));
  fs.writeFileSync(outPath, await out.save());
  return { outPath };
}

export async function watermarkPdf(
  filePath: string,
  outPath: string,
  text: string,
  opts: WatermarkOptions = {}
): Promise<{ outPath: string }> {
  const doc = await loadPdf(filePath);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontSize = opts.fontSize ?? 48;
  const opacity = opts.opacity ?? 0.25;
  const rotation = opts.rotation ?? -45;
  const color = opts.color ?? { r: 0.6, g: 0.6, b: 0.6 };

  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const textWidth = font.widthOfTextAtSize(text, fontSize);
    page.drawText(text, {
      x: width / 2 - textWidth / 2,
      y: height / 2,
      size: fontSize,
      font,
      color: rgb(color.r, color.g, color.b),
      opacity,
      rotate: degrees(rotation),
    });
  }
  fs.writeFileSync(outPath, await doc.save());
  return { outPath };
}

export async function addPageNumbers(
  filePath: string,
  outPath: string,
  opts: PageNumberOptions = {}
): Promise<{ outPath: string }> {
  const doc = await loadPdf(filePath);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontSize = opts.fontSize ?? 12;
  const start = opts.start ?? 1;
  const position = opts.position ?? 'bottom-center';
  const format = opts.format ?? '{n} / {total}';
  const total = doc.getPageCount();

  doc.getPages().forEach((page, i) => {
    const { width, height } = page.getSize();
    const label = format.replace('{n}', String(start + i)).replace('{total}', String(total));
    const textWidth = font.widthOfTextAtSize(label, fontSize);
    let x = (width - textWidth) / 2;
    let y = 24;
    if (position === 'bottom-right') {
      x = width - textWidth - 36;
    } else if (position === 'bottom-left') {
      x = 36;
    } else if (position === 'top-center') {
      y = height - 36;
    }
    page.drawText(label, {
      x,
      y,
      size: fontSize,
      font,
      color: rgb(0.2, 0.2, 0.2),
    });
  });

  fs.writeFileSync(outPath, await doc.save());
  return { outPath };
}

/**
 * PDF → images via pdfjs in the main process.
 * Uses dynamic import so the build still works if worker setup differs.
 */
export async function pdfToImages(
  filePath: string,
  outDir: string,
  format: 'png' | 'jpg',
  scale: number
): Promise<{ files: string[] }> {
  ensureDir(outDir);
  const { createCanvas } = require('@napi-rs/canvas') as typeof import('@napi-rs/canvas');
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');

  const standardFontDataUrl = pathToFileURL(
    path.join(path.dirname(require.resolve('pdfjs-dist/package.json')), 'standard_fonts') + path.sep
  ).href;

  const canvasFactory = {
    create(width: number, height: number) {
      const canvas = createCanvas(width, height);
      const context = canvas.getContext('2d');
      return { canvas, context };
    },
    reset(canvasAndContext: { canvas: any }, width: number, height: number) {
      canvasAndContext.canvas.width = width;
      canvasAndContext.canvas.height = height;
    },
    destroy(canvasAndContext: { canvas: any; context: any }) {
      canvasAndContext.canvas.width = 0;
      canvasAndContext.canvas.height = 0;
      canvasAndContext.canvas = null;
      canvasAndContext.context = null;
    },
  };

  const data = new Uint8Array(fs.readFileSync(filePath));
  const loadingTask = pdfjs.getDocument({
    data,
    useSystemFonts: true,
    standardFontDataUrl,
    canvasFactory,
    isEvalSupported: false,
  } as any);
  const pdf = await loadingTask.promise;
  const base = path.basename(filePath, path.extname(filePath));
  const files: string[] = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: scale || 2 });
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({
      canvasContext: context as any,
      viewport,
      canvasFactory,
    } as any).promise;
    const outPath = path.join(outDir, `${base}-page-${i}.${format}`);
    const buf =
      format === 'jpg'
        ? canvas.toBuffer('image/jpeg')
        : canvas.toBuffer('image/png');
    fs.writeFileSync(outPath, buf);
    files.push(outPath);
  }
  return { files };
}
