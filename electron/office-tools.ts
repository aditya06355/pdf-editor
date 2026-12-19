import * as fs from 'fs';
import * as path from 'path';
import { PDFDocument, StandardFonts, rgb } from '@cantoo/pdf-lib';
import { loadEsm, loadPdfJs } from './pdfjs-load';
const fontkit = require('@pdf-lib/fontkit');

export type OfficeFormat = 'docx' | 'xlsx' | 'pptx';

function ensureExt(outPath: string, ext: string) {
  if (!outPath.toLowerCase().endsWith(ext)) {
    throw new Error(`Output path must end with ${ext}`);
  }
}

async function embedFont(doc: PDFDocument) {
  try {
    doc.registerFontkit(fontkit);
    const arial = 'C:\\Windows\\Fonts\\arial.ttf';
    if (fs.existsSync(arial)) return doc.embedFont(fs.readFileSync(arial));
  } catch {
    /* fall through */
  }
  return doc.embedFont(StandardFonts.Helvetica);
}

/** Best-effort PDF → DOCX via pdf-to-docx-browser (pure JS, offline). */
export async function pdfToDocx(filePath: string, outPath: string): Promise<{ outPath: string; words?: number; pages?: number }> {
  ensureExt(outPath, '.docx');
  // CJS-friendly load (package ships ESM types)
  const mod = await loadEsm<{
    pdfToDocx?: (input: Buffer, opts: { mode: string; images: boolean }) => Promise<{ docx: Uint8Array; report?: { words?: number; pages?: number } }>;
    default?: { pdfToDocx?: (input: Buffer, opts: { mode: string; images: boolean }) => Promise<{ docx: Uint8Array; report?: { words?: number; pages?: number } }> };
  }>('pdf-to-docx-browser');
  const convert = mod.pdfToDocx || mod.default?.pdfToDocx;
  if (!convert) throw new Error('pdf-to-docx-browser API not found');
  const input = fs.readFileSync(filePath);
  const { docx, report } = await convert(input, { mode: 'plain', images: true });
  fs.writeFileSync(outPath, Buffer.from(docx));
  return { outPath, words: report?.words, pages: report?.pages };
}

/** Best-effort PDF → XLSX: one sheet, rows of extracted text lines per page. */
export async function pdfToXlsx(filePath: string, outPath: string): Promise<{ outPath: string; rows: number }> {
  ensureExt(outPath, '.xlsx');
  const ExcelJS = require('exceljs');
  const pdfjs = await loadPdfJs();
  const data = new Uint8Array(fs.readFileSync(filePath));
  const pdf = await pdfjs.getDocument({ data, useSystemFonts: true, isEvalSupported: false }).promise;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('PDF Text');
  sheet.columns = [
    { header: 'Page', key: 'page', width: 10 },
    { header: 'Line', key: 'line', width: 12 },
    { header: 'Text', key: 'text', width: 80 },
  ];
  let rows = 0;
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const lines: string[] = [];
    let buf = '';
    let lastY: number | null = null;
    for (const item of content.items as any[]) {
      if (!item.str) continue;
      const y = item.transform?.[5];
      if (lastY !== null && Math.abs(y - lastY) > 6) {
        if (buf.trim()) lines.push(buf.trim());
        buf = item.str;
      } else {
        buf += (buf && !buf.endsWith(' ') && !item.str.startsWith(' ') ? ' ' : '') + item.str;
      }
      lastY = y;
    }
    if (buf.trim()) lines.push(buf.trim());
    lines.forEach((text, idx) => {
      sheet.addRow({ page: i, line: idx + 1, text });
      rows++;
    });
  }
  await workbook.xlsx.writeFile(outPath);
  return { outPath, rows };
}

/** Best-effort PDF → PPTX: one slide per page as a rendered image. */
export async function pdfToPptx(filePath: string, outPath: string): Promise<{ outPath: string; slides: number }> {
  ensureExt(outPath, '.pptx');
  const PptxGenJS = require('pptxgenjs');
  const { pdfToImages } = require('./pdf-tools');
  const tmpDir = path.join(path.dirname(outPath), `.pptx-pages-${Date.now()}`);
  fs.mkdirSync(tmpDir, { recursive: true });
  try {
    const { files } = await pdfToImages(filePath, tmpDir, 'png', 1.5);
    const pptx = new PptxGenJS();
    for (const img of files) {
      const slide = pptx.addSlide();
      slide.addImage({ path: img, x: 0, y: 0, w: '100%', h: '100%' });
    }
    await pptx.writeFile({ fileName: outPath });
    return { outPath, slides: files.length };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

export async function pdfToOffice(
  filePath: string,
  outPath: string,
  format: OfficeFormat
): Promise<{ outPath: string; detail: string }> {
  if (format === 'docx') {
    const r = await pdfToDocx(filePath, outPath);
    return { outPath: r.outPath, detail: `docx pages=${r.pages ?? '?'} words=${r.words ?? '?'}` };
  }
  if (format === 'xlsx') {
    const r = await pdfToXlsx(filePath, outPath);
    return { outPath: r.outPath, detail: `xlsx rows=${r.rows}` };
  }
  const r = await pdfToPptx(filePath, outPath);
  return { outPath: r.outPath, detail: `pptx slides=${r.slides}` };
}

/** DOCX → PDF: extract text with mammoth, lay out simple pages. */
export async function docxToPdf(filePath: string, outPath: string): Promise<{ outPath: string; pageCount: number }> {
  const mammoth = require('mammoth');
  const result = await mammoth.extractRawText({ path: filePath });
  const text = String(result.value || '').replace(/\r\n/g, '\n').trim() || '(Empty document)';
  const doc = await PDFDocument.create();
  const font = await embedFont(doc);
  const fontSize = 11;
  const lineHeight = 16;
  const margin = 54;
  const pageWidth = 612;
  const pageHeight = 792;
  const maxWidth = pageWidth - margin * 2;
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push('');
      continue;
    }
    let line = '';
    for (const w of words) {
      const trial = line ? `${line} ${w}` : w;
      if (font.widthOfTextAtSize(trial, fontSize) > maxWidth) {
        if (line) lines.push(line);
        line = w;
      } else {
        line = trial;
      }
    }
    if (line) lines.push(line);
  }
  let page = doc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;
  for (const line of lines) {
    if (y < margin + lineHeight) {
      page = doc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }
    if (line) {
      page.drawText(line, { x: margin, y, size: fontSize, font, color: rgb(0.1, 0.1, 0.1) });
    }
    y -= lineHeight;
  }
  fs.writeFileSync(outPath, await doc.save());
  return { outPath, pageCount: doc.getPageCount() };
}

/** XLSX → PDF: first sheet as a simple text table. */
export async function xlsxToPdf(filePath: string, outPath: string): Promise<{ outPath: string; pageCount: number }> {
  const ExcelJS = require('exceljs');
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new Error('Workbook has no sheets');
  const doc = await PDFDocument.create();
  const font = await embedFont(doc);
  const fontSize = 9;
  const margin = 36;
  const pageWidth = 792; // landscape letter
  const pageHeight = 612;
  let page = doc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;
  sheet.eachRow({ includeEmpty: false }, (row: any) => {
    const cells: string[] = [];
    row.eachCell({ includeEmpty: true }, (cell: any) => {
      cells.push(String(cell.value ?? '').slice(0, 40));
    });
    const line = cells.join(' | ');
    if (y < margin + 12) {
      page = doc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }
    page.drawText(line.slice(0, 140), {
      x: margin,
      y,
      size: fontSize,
      font,
      color: rgb(0.1, 0.1, 0.1),
    });
    y -= 12;
  });
  fs.writeFileSync(outPath, await doc.save());
  return { outPath, pageCount: doc.getPageCount() };
}

/**
 * PPTX → PDF: extract embedded images from the package and place one per page.
 * Text-only slides without pictures become a note page. No LibreOffice.
 */
export async function pptxToPdf(filePath: string, outPath: string): Promise<{ outPath: string; pageCount: number; note: string }> {
  const JSZip = require('jszip');
  const zip = await JSZip.loadAsync(fs.readFileSync(filePath));
  const media = Object.keys(zip.files).filter((n) => /^ppt\/media\//i.test(n));
  const doc = await PDFDocument.create();
  let images = 0;
  for (const name of media) {
    const lower = name.toLowerCase();
    if (!/\.(png|jpg|jpeg)$/i.test(lower)) continue;
    const bytes = await zip.files[name].async('nodebuffer');
    let image;
    try {
      image = lower.endsWith('.png') ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
    } catch {
      continue;
    }
    const page = doc.addPage([image.width, image.height]);
    page.drawImage(image, { x: 0, y: 0, width: image.width, height: image.height });
    images++;
  }
  if (!images) {
    const font = await embedFont(doc);
    const page = doc.addPage([612, 792]);
    page.drawText('PPTX had no extractable PNG/JPEG media.', {
      x: 48,
      y: 720,
      size: 14,
      font,
      color: rgb(0.3, 0.2, 0.1),
    });
    page.drawText('Install LibreOffice for fuller PPTX→PDF conversion.', {
      x: 48,
      y: 690,
      size: 12,
      font,
      color: rgb(0.4, 0.4, 0.4),
    });
  }
  fs.writeFileSync(outPath, await doc.save());
  return {
    outPath,
    pageCount: doc.getPageCount(),
    note: images
      ? `Embedded ${images} media image(s) as pages (best-effort, not full slide layout).`
      : 'No media images found; placeholder page written.',
  };
}

export async function officeToPdf(
  filePath: string,
  outPath: string
): Promise<{ outPath: string; pageCount: number; detail: string }> {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.docx') {
    const r = await docxToPdf(filePath, outPath);
    return { ...r, detail: 'docx text layout' };
  }
  if (ext === '.xlsx' || ext === '.xls') {
    const r = await xlsxToPdf(filePath, outPath);
    return { ...r, detail: 'xlsx first sheet as text table' };
  }
  if (ext === '.pptx') {
    const r = await pptxToPdf(filePath, outPath);
    return { outPath: r.outPath, pageCount: r.pageCount, detail: r.note };
  }
  throw new Error('Supported Office inputs: .docx, .xlsx, .pptx');
}
