import * as fs from 'fs';
import * as path from 'path';
import { pathToFileURL } from 'url';
import { PDFDocument, degrees, rgb, StandardFonts, PDFName } from '@cantoo/pdf-lib';
import * as os from 'os';
import { loadPdfJs } from './pdfjs-load';

export type SplitMode = 'each' | 'ranges' | 'splits';

export interface WatermarkOptions {
  opacity?: number;
  fontSize?: number;
  rotation?: number;
  color?: { r: number; g: number; b: number };
}

export interface PageNumberOptions {
  format?: string;
  position?:
    | 'bottom-center'
    | 'bottom-right'
    | 'bottom-left'
    | 'top-center'
    | 'top-left'
    | 'top-right';
  start?: number;
  fontSize?: number;
}

export interface PdfInfo {
  pageCount: number;
  title?: string;
  encrypted: boolean;
}

export type PagePlacement = 'all' | 'last' | number[];

export type CornerPosition =
  | 'bottom-right'
  | 'bottom-left'
  | 'top-right'
  | 'top-left'
  | 'center';

export interface SignOptions {
  /** Absolute path to PNG/JPG signature image (optional if text provided) */
  imagePath?: string;
  /** Typed signature text (used when no image, or as fallback) */
  text?: string;
  pages?: PagePlacement;
  position?: CornerPosition;
  /** Max width of signature on the page (points) */
  maxWidth?: number;
  opacity?: number;
  margin?: number;
}

export type StampStyle = 'approved' | 'rejected' | 'draft' | 'confidential' | 'custom';

export interface StampOptions {
  style?: StampStyle;
  /** Custom stamp label when style is custom (or override) */
  label?: string;
  /** Optional image stamp (PNG/JPG) instead of drawn badge */
  imagePath?: string;
  pages?: PagePlacement;
  position?: CornerPosition;
  maxWidth?: number;
  opacity?: number;
  margin?: number;
  rotation?: number;
}

export interface AnnotateTextOptions {
  text: string;
  pages?: PagePlacement;
  position?: CornerPosition;
  fontSize?: number;
  color?: { r: number; g: number; b: number };
  margin?: number;
}

export interface CropOptions {
  /** Inset from each edge in PDF points (default 36 = 0.5"). */
  margin?: number;
  /** Or explicit crop box in page coordinates (origin bottom-left). */
  box?: { x: number; y: number; width: number; height: number };
  pages?: PagePlacement;
}

export interface RedactOptions {
  /** Case-insensitive phrases to black out wherever they appear. */
  keywords?: string[];
  /** Explicit rectangles in PDF points (origin bottom-left), applied to selected pages. */
  boxes?: Array<{ x: number; y: number; width: number; height: number }>;
  pages?: PagePlacement;
  color?: { r: number; g: number; b: number };
}

function resolvePageIndices(doc: PDFDocument, pages: PagePlacement = 'all'): number[] {
  const count = doc.getPageCount();
  if (pages === 'all') return doc.getPageIndices();
  if (pages === 'last') return [count - 1];
  return pages.map((p) => p - 1).filter((i) => i >= 0 && i < count);
}

function cornerXY(
  pageWidth: number,
  pageHeight: number,
  boxW: number,
  boxH: number,
  position: CornerPosition,
  margin: number
): { x: number; y: number } {
  switch (position) {
    case 'bottom-left':
      return { x: margin, y: margin };
    case 'top-left':
      return { x: margin, y: pageHeight - boxH - margin };
    case 'top-right':
      return { x: pageWidth - boxW - margin, y: pageHeight - boxH - margin };
    case 'center':
      return { x: (pageWidth - boxW) / 2, y: (pageHeight - boxH) / 2 };
    case 'bottom-right':
    default:
      return { x: pageWidth - boxW - margin, y: margin };
  }
}

async function embedImage(doc: PDFDocument, imagePath: string) {
  const bytes = fs.readFileSync(imagePath);
  const ext = path.extname(imagePath).toLowerCase();
  if (ext === '.png') return doc.embedPng(bytes);
  return doc.embedJpg(bytes);
}

function ensureDir(dir: string) {
  fs.mkdirSync(dir, { recursive: true });
}

/** Embed a Windows TTF so stamped text rasterizes in pdf.js (Type1 Helvetica is flaky). */
async function embedUiFont(doc: PDFDocument, bold = false) {
  const fontkit = require('@pdf-lib/fontkit');
  doc.registerFontkit(fontkit);
  const file = bold ? 'C:\\Windows\\Fonts\\arialbd.ttf' : 'C:\\Windows\\Fonts\\arial.ttf';
  if (fs.existsSync(file)) {
    return doc.embedFont(fs.readFileSync(file));
  }
  return doc.embedFont(bold ? StandardFonts.HelveticaBold : StandardFonts.Helvetica);
}

async function loadPdf(filePath: string, password?: string, opts?: { allowEncrypted?: boolean }) {
  const bytes = fs.readFileSync(filePath);
  const allowEncrypted = opts?.allowEncrypted === true;

  if (password) {
    return await PDFDocument.load(bytes, {
      password,
      ignoreEncryption: false,
      updateMetadata: false,
    });
  }

  // Probe encryption without permanently loading via ignoreEncryption for editing
  const probe = await PDFDocument.load(bytes, {
    ignoreEncryption: true,
    updateMetadata: false,
  });
  if (probe.isEncrypted && !allowEncrypted) {
    throw new Error(
      'This PDF is password-protected. Use Unlock PDF first, then run this tool on the unlocked file.'
    );
  }
  if (probe.getPageCount() === 0) {
    throw new Error('PDF appears empty or corrupt (0 pages). Re-export or repair the file.');
  }
  return probe;
}

export async function getPdfInfo(filePath: string): Promise<PdfInfo> {
  const bytes = fs.readFileSync(filePath);
  try {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    return {
      pageCount: doc.getPageCount(),
      title: doc.getTitle() || undefined,
      encrypted: doc.isEncrypted,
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
  ranges?: string,
  splits?: string[]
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
  } else if (mode === 'splits') {
    const specs = (splits || []).map((s) => s.trim()).filter(Boolean);
    if (!specs.length) throw new Error('Add at least one split with page numbers or ranges.');
    for (let s = 0; s < specs.length; s++) {
      const indices = flattenSplitSpec(specs[s], doc.getPageCount());
      if (!indices.length) {
        throw new Error(
          `Split ${s + 1} matched no pages for "${specs[s]}" (document has ${doc.getPageCount()} page(s)).`
        );
      }
      const out = await PDFDocument.create();
      const pages = await out.copyPages(doc, indices);
      pages.forEach((p) => out.addPage(p));
      const outPath = path.join(outDir, `${base}-split-${s + 1}.pdf`);
      fs.writeFileSync(outPath, await out.save());
      files.push(outPath);
    }
  } else {
    const parsed = parseRanges(ranges || '1', doc.getPageCount());
    if (!parsed.length) {
      throw new Error(
        `No pages matched ranges "${ranges || ''}" (document has ${doc.getPageCount()} page(s)).`
      );
    }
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

/** Flatten ranges/pages into one list (order preserved; duplicates allowed across splits). */
function flattenSplitSpec(input: string, pageCount: number): number[] {
  const indices: number[] = [];
  for (const part of input.split(',').map((s) => s.trim()).filter(Boolean)) {
    if (part.includes('-')) {
      const [aRaw, bRaw] = part.split('-');
      const a = parseInt(aRaw.trim(), 10);
      const b = parseInt(bRaw.trim(), 10);
      if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
      const start = Math.min(a, b);
      const end = Math.max(a, b);
      for (let i = start; i <= end; i++) {
        if (i >= 1 && i <= pageCount) indices.push(i - 1);
      }
    } else {
      const n = parseInt(part, 10);
      if (n >= 1 && n <= pageCount) indices.push(n - 1);
    }
  }
  return indices;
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
  const font = await embedUiFont(doc, true);
  const fontSize = opts.fontSize ?? 48;
  const opacity = opts.opacity ?? 0.25;
  const rotation = opts.rotation ?? -45;
  const color = opts.color ?? { r: 0.6, g: 0.6, b: 0.6 };

  for (const page of doc.getPages()) {
    const box = page.getCropBox();
    const width = box.width;
    const height = box.height;
    const originX = box.x;
    const originY = box.y;
    const textWidth = font.widthOfTextAtSize(text, fontSize);
    const textHeight = font.heightAtSize(fontSize);
    const rad = (rotation * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    // Rotate around text origin; offset so the visual center lands on page center
    const ox = textWidth / 2;
    const oy = textHeight / 2;
    const cx = originX + width / 2;
    const cy = originY + height / 2;
    const x = cx - (ox * cos - oy * sin);
    const y = cy - (ox * sin + oy * cos);
    page.drawText(text, {
      x,
      y,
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
  const font = await embedUiFont(doc, false);
  const fontSize = opts.fontSize ?? 12;
  const start = opts.start ?? 1;
  const position = opts.position ?? 'bottom-center';
  const format = opts.format ?? '{n} / {total}';
  const total = doc.getPageCount();

  doc.getPages().forEach((page, i) => {
    const box = page.getCropBox();
    const width = box.width;
    const height = box.height;
    const label = format.replace('{n}', String(start + i)).replace('{total}', String(total));
    const textWidth = font.widthOfTextAtSize(label, fontSize);
    const margin = 36;
    let x = box.x + (width - textWidth) / 2;
    let y = box.y + 24;
    if (position === 'bottom-right') {
      x = box.x + width - textWidth - margin;
    } else if (position === 'bottom-left') {
      x = box.x + margin;
    } else if (position === 'top-center') {
      y = box.y + height - margin;
    } else if (position === 'top-left') {
      x = box.x + margin;
      y = box.y + height - margin;
    } else if (position === 'top-right') {
      x = box.x + width - textWidth - margin;
      y = box.y + height - margin;
    }
    page.drawText(label, {
      x,
      y,
      size: fontSize,
      font,
      color: rgb(0, 0, 0),
    });
  });

  fs.writeFileSync(outPath, await doc.save());
  return { outPath };
}

export async function signPdf(
  filePath: string,
  outPath: string,
  opts: SignOptions
): Promise<{ outPath: string }> {
  const doc = await loadPdf(filePath);
  const pages = resolvePageIndices(doc, opts.pages ?? 'last');
  const position = opts.position ?? 'bottom-right';
  const margin = opts.margin ?? 36;
  const maxWidth = opts.maxWidth ?? 160;
  const opacity = opts.opacity ?? 1;

  if (opts.imagePath) {
    const image = await embedImage(doc, opts.imagePath);
    const scale = Math.min(1, maxWidth / image.width);
    const w = image.width * scale;
    const h = image.height * scale;
    for (const i of pages) {
      const page = doc.getPage(i);
      const { width, height } = page.getSize();
      const { x, y } = cornerXY(width, height, w, h, position, margin);
      page.drawImage(image, { x, y, width: w, height: h, opacity });
    }
  } else {
    const text = (opts.text || '').trim();
    if (!text) throw new Error('Provide a signature image or typed signature text.');
    const font = await doc.embedFont(StandardFonts.HelveticaOblique);
    const fontSize = Math.min(36, Math.max(18, maxWidth / Math.max(text.length * 0.45, 4)));
    const textWidth = font.widthOfTextAtSize(text, fontSize);
    const textHeight = fontSize * 1.2;
    for (const i of pages) {
      const page = doc.getPage(i);
      const { width, height } = page.getSize();
      const { x, y } = cornerXY(width, height, textWidth, textHeight, position, margin);
      page.drawText(text, {
        x,
        y: y + 4,
        size: fontSize,
        font,
        color: rgb(0.05, 0.15, 0.35),
        opacity,
      });
    }
  }

  fs.writeFileSync(outPath, await doc.save());
  return { outPath };
}

const STAMP_PRESETS: Record<
  Exclude<StampStyle, 'custom'>,
  { label: string; color: { r: number; g: number; b: number } }
> = {
  approved: { label: 'APPROVED', color: { r: 0.12, g: 0.55, b: 0.32 } },
  rejected: { label: 'REJECTED', color: { r: 0.75, g: 0.15, b: 0.18 } },
  draft: { label: 'DRAFT', color: { r: 0.35, g: 0.4, b: 0.55 } },
  confidential: { label: 'CONFIDENTIAL', color: { r: 0.7, g: 0.35, b: 0.1 } },
};

export async function stampPdf(
  filePath: string,
  outPath: string,
  opts: StampOptions
): Promise<{ outPath: string }> {
  const doc = await loadPdf(filePath);
  const pages = resolvePageIndices(doc, opts.pages ?? 'all');
  const position = opts.position ?? 'top-right';
  const margin = opts.margin ?? 28;
  const maxWidth = opts.maxWidth ?? 180;
  const opacity = opts.opacity ?? 0.9;
  const rotation = opts.rotation ?? -12;

  if (opts.imagePath) {
    const image = await embedImage(doc, opts.imagePath);
    const scale = Math.min(1, maxWidth / image.width);
    const w = image.width * scale;
    const h = image.height * scale;
    for (const i of pages) {
      const page = doc.getPage(i);
      const { width, height } = page.getSize();
      const { x, y } = cornerXY(width, height, w, h, position, margin);
      page.drawImage(image, {
        x,
        y,
        width: w,
        height: h,
        opacity,
        rotate: degrees(rotation),
      });
    }
  } else {
    const style = opts.style ?? 'approved';
    const preset = style === 'custom' ? null : STAMP_PRESETS[style];
    const rawLabel = (opts.label || preset?.label || '').trim();
    if (style === 'custom' && !opts.imagePath && !rawLabel) {
      throw new Error('Custom stamp requires a label or an image.');
    }
    const label = (rawLabel || preset?.label || 'STAMP').toUpperCase();
    const color = preset?.color ?? { r: 0.15, g: 0.35, b: 0.55 };
    // Prefer embedded TTF on Windows so stamps also rasterize cleanly via pdfjs
    let font;
    try {
      const fontkit = require('@pdf-lib/fontkit');
      doc.registerFontkit(fontkit);
      const arial = 'C:\\Windows\\Fonts\\arialbd.ttf';
      if (fs.existsSync(arial)) {
        font = await doc.embedFont(fs.readFileSync(arial));
      } else {
        font = await doc.embedFont(StandardFonts.HelveticaBold);
      }
    } catch {
      font = await doc.embedFont(StandardFonts.HelveticaBold);
    }
    const fontSize = label.length > 10 ? 16 : 20;
    const textWidth = font.widthOfTextAtSize(label, fontSize);
    const padX = 14;
    const padY = 10;
    const boxW = textWidth + padX * 2;
    const boxH = fontSize + padY * 2;

    for (const i of pages) {
      const page = doc.getPage(i);
      const { width, height } = page.getSize();
      const { x, y } = cornerXY(width, height, boxW, boxH, position, margin);
      page.drawRectangle({
        x,
        y,
        width: boxW,
        height: boxH,
        borderColor: rgb(color.r, color.g, color.b),
        borderWidth: 3,
        color: rgb(1, 1, 1),
        opacity,
        rotate: degrees(rotation),
        borderOpacity: opacity,
      });
      page.drawText(label, {
        x: x + padX,
        y: y + padY,
        size: fontSize,
        font,
        color: rgb(color.r, color.g, color.b),
        opacity,
        rotate: degrees(rotation),
      });
    }
  }

  fs.writeFileSync(outPath, await doc.save());
  return { outPath };
}

export async function annotateText(
  filePath: string,
  outPath: string,
  opts: AnnotateTextOptions
): Promise<{ outPath: string }> {
  const text = (opts.text || '').trim();
  if (!text) throw new Error('Annotation text is required.');
  const doc = await loadPdf(filePath);
  const pages = resolvePageIndices(doc, opts.pages ?? 'all');
  const position = opts.position ?? 'top-left';
  const margin = opts.margin ?? 40;
  const fontSize = opts.fontSize ?? 14;
  const color = opts.color ?? { r: 0.1, g: 0.2, b: 0.45 };
  const font = await doc.embedFont(StandardFonts.Helvetica);

  for (const i of pages) {
    const page = doc.getPage(i);
    const { width, height } = page.getSize();
    const textWidth = font.widthOfTextAtSize(text, fontSize);
    const { x, y } = cornerXY(width, height, textWidth, fontSize, position, margin);
    // Soft highlight behind note
    page.drawRectangle({
      x: x - 6,
      y: y - 4,
      width: textWidth + 12,
      height: fontSize + 10,
      color: rgb(1, 0.95, 0.7),
      opacity: 0.85,
    });
    page.drawText(text, {
      x,
      y: y + 2,
      size: fontSize,
      font,
      color: rgb(color.r, color.g, color.b),
    });
  }

  fs.writeFileSync(outPath, await doc.save());
  return { outPath };
}

export async function cropPdf(
  filePath: string,
  outPath: string,
  opts: CropOptions = {}
): Promise<{ outPath: string; pageCount: number }> {
  const doc = await loadPdf(filePath);
  const pages = resolvePageIndices(doc, opts.pages ?? 'all');
  const margin = opts.margin ?? 36;

  for (const i of pages) {
    const page = doc.getPage(i);
    const { width, height } = page.getSize();
    let x: number;
    let y: number;
    let w: number;
    let h: number;
    if (opts.box) {
      x = opts.box.x;
      y = opts.box.y;
      w = opts.box.width;
      h = opts.box.height;
    } else {
      x = margin;
      y = margin;
      w = Math.max(24, width - margin * 2);
      h = Math.max(24, height - margin * 2);
    }
    if (w <= 0 || h <= 0 || x + w > width + 1 || y + h > height + 1) {
      throw new Error(`Invalid crop box on page ${i + 1}: ${w}×${h} at (${x},${y}) for ${width}×${height}`);
    }
    page.setCropBox(x, y, w, h);
    // Keep media box; viewers honor CropBox for display/print
  }

  fs.writeFileSync(outPath, await doc.save());
  return { outPath, pageCount: pages.length };
}

/**
 * Permanent visual redaction: black rectangles over keywords (via pdfjs text
 * positions) and/or explicit boxes. Underlying content streams are covered but
 * not surgically excised — sufficient for typical offline “blackout” use.
 */
export async function redactPdf(
  filePath: string,
  outPath: string,
  opts: RedactOptions
): Promise<{ outPath: string; hits: number }> {
  const keywords = (opts.keywords || []).map((k) => k.trim()).filter(Boolean);
  const boxes = opts.boxes || [];
  if (!keywords.length && !boxes.length) {
    throw new Error('Provide keywords and/or boxes to redact.');
  }

  const doc = await loadPdf(filePath);
  const pageIndices = resolvePageIndices(doc, opts.pages ?? 'all');
  const color = opts.color ?? { r: 0, g: 0, b: 0 };
  let hits = 0;

  // Explicit boxes
  for (const i of pageIndices) {
    const page = doc.getPage(i);
    for (const box of boxes) {
      page.drawRectangle({
        x: box.x,
        y: box.y,
        width: box.width,
        height: box.height,
        color: rgb(color.r, color.g, color.b),
      });
      hits++;
    }
  }

  if (keywords.length) {
    const pdfjs = await loadPdfJs();
    const data = new Uint8Array(fs.readFileSync(filePath));
    const pdf = await pdfjs.getDocument({ data, useSystemFonts: true, isEvalSupported: false }).promise;
    const lowers = keywords.map((k) => k.toLowerCase());

    for (const i of pageIndices) {
      const page = doc.getPage(i);
      const { height: pageHeight } = page.getSize();
      const pdfPage = await pdf.getPage(i + 1);
      const viewport = pdfPage.getViewport({ scale: 1 });
      const content = await pdfPage.getTextContent();
      for (const item of content.items as any[]) {
        const str = String(item.str || '');
        if (!str.trim()) continue;
        const lower = str.toLowerCase();
        const matched = lowers.some((k) => lower.includes(k));
        if (!matched) continue;
        const tx = item.transform || [1, 0, 0, 1, 0, 0];
        const x = tx[4];
        const yPdfJs = tx[5];
        const fontHeight = Math.abs(tx[3]) || Math.abs(item.height) || 12;
        const width = item.width || fontHeight * str.length * 0.5;
        // pdf.js y is from bottom in PDF user space when scale=1 for standard pages
        const y = yPdfJs - 2;
        page.drawRectangle({
          x: x - 1,
          y,
          width: width + 2,
          height: fontHeight + 4,
          color: rgb(color.r, color.g, color.b),
        });
        hits++;
        void viewport;
        void pageHeight;
      }
    }
  }

  fs.writeFileSync(outPath, await doc.save());
  return { outPath, hits };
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
  const pdfjs = await loadPdfJs();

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
      canvas: canvas as any,
      viewport,
      canvasFactory,
      intent: 'display',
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

export async function removeBookmarks(
  filePath: string,
  outPath: string
): Promise<{ outPath: string; removed: boolean }> {
  const doc = await loadPdf(filePath);
  const outlines = doc.catalog.get(PDFName.of('Outlines'));
  const had = Boolean(outlines);
  if (outlines) doc.catalog.delete(PDFName.of('Outlines'));
  try {
    doc.catalog.delete(PDFName.of('PageMode'));
  } catch {
    /* optional */
  }
  fs.writeFileSync(outPath, await doc.save());
  return { outPath, removed: had };
}

export async function removeAttachments(
  filePath: string,
  outPath: string
): Promise<{ outPath: string; removed: number }> {
  const doc = await loadPdf(filePath);
  const attachments = doc.getAttachments();
  for (const att of attachments) {
    doc.detach(att.name);
  }
  try {
    doc.catalog.delete(PDFName.of('AF'));
  } catch {
    /* optional */
  }
  const names = doc.catalog.lookup(PDFName.of('Names'));
  if (names && typeof (names as any).delete === 'function') {
    try {
      (names as any).delete(PDFName.of('EmbeddedFiles'));
    } catch {
      /* optional */
    }
  }
  fs.writeFileSync(outPath, await doc.save());
  return { outPath, removed: attachments.length };
}

export async function renderPagePreviews(
  filePath: string,
  scale = 0.9
): Promise<Array<{ page: number; dataUrl: string }>> {
  const tmp = path.join(os.tmpdir(), `pdf-editor-preview-${Date.now()}-${Math.random().toString(16).slice(2)}`);
  try {
    const { files } = await pdfToImages(filePath, tmp, 'png', scale);
    return files.map((f, i) => ({
      page: i + 1,
      dataUrl: `data:image/png;base64,${fs.readFileSync(f).toString('base64')}`,
    }));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

export interface HighlightMark {
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
  color?: { r: number; g: number; b: number };
}

export async function addHighlights(
  filePath: string,
  outPath: string,
  highlights: HighlightMark[]
): Promise<{ outPath: string; count: number }> {
  const doc = await loadPdf(filePath);
  let count = 0;
  for (const mark of highlights) {
    const index = mark.page - 1;
    if (index < 0 || index >= doc.getPageCount()) continue;
    const page = doc.getPage(index);
    const color = mark.color ?? { r: 1, g: 0.92, b: 0.23 };
    page.drawRectangle({
      x: mark.x,
      y: mark.y,
      width: Math.max(1, mark.width),
      height: Math.max(1, mark.height),
      color: rgb(color.r, color.g, color.b),
      opacity: 0.38,
      borderWidth: 0,
    });
    count++;
  }
  fs.writeFileSync(outPath, await doc.save());
  return { outPath, count };
}
