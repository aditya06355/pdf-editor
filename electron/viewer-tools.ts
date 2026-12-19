import * as fs from 'fs';
import {
  PDFCheckBox,
  PDFDict,
  PDFDocument,
  PDFDropdown,
  PDFName,
  PDFRadioGroup,
  PDFSignature,
  PDFString,
  PDFHexString,
  PDFTextField,
  StandardFonts,
  rgb,
} from '@cantoo/pdf-lib';

export type MarkupKind = 'highlight' | 'underline' | 'strike' | 'note' | 'ink' | 'textbox';

export interface ViewerMarkup {
  kind: MarkupKind;
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
  text?: string;
  points?: Array<{ x: number; y: number }>;
  color?: { r: number; g: number; b: number };
}

export interface FormValue {
  name: string;
  value: string | boolean;
}

export interface DocumentProperties {
  filePath: string;
  fileName: string;
  fileSize: number;
  pageCount: number;
  title?: string;
  author?: string;
  subject?: string;
  keywords?: string;
  creator?: string;
  producer?: string;
  creationDate?: string;
  modificationDate?: string;
  encrypted: boolean;
}

async function loadEditable(filePath: string) {
  const bytes = fs.readFileSync(filePath);
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  if (doc.isEncrypted) {
    throw new Error('This PDF is password-protected. Use Unlock PDF first, then save viewer edits.');
  }
  return doc;
}

function pageOrSkip(doc: PDFDocument, pageNumber: number) {
  const index = pageNumber - 1;
  if (index < 0 || index >= doc.getPageCount()) return null;
  return doc.getPage(index);
}

export async function getDocumentProperties(filePath: string): Promise<DocumentProperties> {
  const stat = fs.statSync(filePath);
  const doc = await PDFDocument.load(fs.readFileSync(filePath), {
    ignoreEncryption: true,
    updateMetadata: false,
  });
  return {
    filePath,
    fileName: filePath.split(/[/\\]/).pop() || filePath,
    fileSize: stat.size,
    pageCount: doc.getPageCount(),
    title: doc.getTitle() || undefined,
    author: doc.getAuthor() || undefined,
    subject: doc.getSubject() || undefined,
    keywords: doc.getKeywords() || undefined,
    creator: doc.getCreator() || undefined,
    producer: doc.getProducer() || undefined,
    creationDate: doc.getCreationDate()?.toISOString(),
    modificationDate: doc.getModificationDate()?.toISOString(),
    encrypted: doc.isEncrypted,
  };
}

export async function listAttachments(
  filePath: string
): Promise<Array<{ name: string; size: number }>> {
  try {
    const doc = await PDFDocument.load(fs.readFileSync(filePath), {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    return doc.getAttachments().map((att) => ({
      name: att.name,
      size: att.data?.length || 0,
    }));
  } catch {
    return [];
  }
}

export async function saveAttachment(filePath: string, name: string, outPath: string) {
  const doc = await PDFDocument.load(fs.readFileSync(filePath), {
    ignoreEncryption: true,
    updateMetadata: false,
  });
  const found = doc.getAttachments().find((att) => att.name === name);
  if (!found?.data) throw new Error(`Attachment not found: ${name}`);
  fs.writeFileSync(outPath, Buffer.from(found.data));
  return { outPath, name, size: found.data.length };
}

export async function copyPdf(filePath: string, outPath: string) {
  fs.copyFileSync(filePath, outPath);
  return { outPath };
}

function pdfText(value: PDFString | PDFHexString | undefined) {
  if (!value) return '';
  try {
    return value.decodeText();
  } catch {
    return String(value);
  }
}

export async function listSignatureFields(
  filePath: string
): Promise<Array<{ name: string; page: number | null }>> {
  try {
    const doc = await PDFDocument.load(fs.readFileSync(filePath), {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    const found: Array<{ name: string; page: number | null }> = [];
    doc.getPages().forEach((page, index) => {
      const annots = page.node.Annots();
      if (!annots) return;
      for (let i = 0; i < annots.size(); i++) {
        const annot = annots.lookupMaybe(i, PDFDict);
        if (!annot) continue;
        const ft = annot.lookupMaybe(PDFName.of('FT'), PDFName);
        if (ft?.toString() !== '/Sig') continue;
        const name = pdfText(annot.lookupMaybe(PDFName.of('T'), PDFString, PDFHexString)) || 'Signature';
        found.push({ name, page: index + 1 });
      }
    });
    if (found.length) return found;
    try {
      return doc
        .getForm()
        .getFields()
        .filter((field) => field instanceof PDFSignature)
        .map((field) => ({ name: field.getName(), page: null }));
    } catch {
      return [];
    }
  } catch {
    return [];
  }
}

function applyMarkup(doc: PDFDocument, mark: ViewerMarkup, font: Awaited<ReturnType<PDFDocument['embedFont']>>) {
  const page = pageOrSkip(doc, mark.page);
  if (!page) return false;
  const color = mark.color ?? { r: 0.12, g: 0.28, b: 0.22 };
  if (mark.kind === 'highlight') {
    page.drawRectangle({
      x: mark.x,
      y: mark.y,
      width: Math.max(1, mark.width),
      height: Math.max(1, mark.height),
      color: rgb(1, 0.92, 0.23),
      opacity: 0.38,
      borderWidth: 0,
    });
    return true;
  }
  if (mark.kind === 'underline' || mark.kind === 'strike') {
    const y = mark.kind === 'underline' ? mark.y + 1 : mark.y + mark.height / 2;
    page.drawLine({
      start: { x: mark.x, y },
      end: { x: mark.x + Math.max(1, mark.width), y },
      thickness: 1.4,
      color: rgb(color.r, color.g, color.b),
    });
    return true;
  }
  if (mark.kind === 'note') {
    page.drawRectangle({
      x: mark.x,
      y: mark.y,
      width: 16,
      height: 16,
      color: rgb(1, 0.86, 0.2),
      borderColor: rgb(0.55, 0.42, 0.05),
      borderWidth: 1,
    });
    if (mark.text) {
      page.drawText(mark.text.slice(0, 80), {
        x: mark.x + 20,
        y: mark.y + 3,
        size: 10,
        font,
        color: rgb(0.15, 0.2, 0.16),
      });
    }
    return true;
  }
  if (mark.kind === 'textbox') {
    page.drawRectangle({
      x: mark.x,
      y: mark.y,
      width: Math.max(40, mark.width),
      height: Math.max(18, mark.height),
      borderColor: rgb(0.2, 0.35, 0.28),
      borderWidth: 1,
      color: rgb(1, 1, 0.92),
      opacity: 0.92,
    });
    if (mark.text) {
      page.drawText(mark.text.slice(0, 200), {
        x: mark.x + 4,
        y: mark.y + Math.max(18, mark.height) - 14,
        size: 11,
        font,
        color: rgb(0.12, 0.16, 0.14),
      });
    }
    return true;
  }
  if (mark.kind === 'ink' && mark.points && mark.points.length > 1) {
    for (let i = 1; i < mark.points.length; i++) {
      page.drawLine({
        start: mark.points[i - 1],
        end: mark.points[i],
        thickness: 1.8,
        color: rgb(0.15, 0.28, 0.55),
      });
    }
    return true;
  }
  return false;
}

function applyFormValue(doc: PDFDocument, item: FormValue) {
  const form = doc.getForm();
  const field = form.getFields().find((f) => f.getName() === item.name);
  if (!field) return false;
  if (field instanceof PDFTextField && typeof item.value === 'string') {
    field.setText(item.value);
    return true;
  }
  if (field instanceof PDFCheckBox && typeof item.value === 'boolean') {
    if (item.value) field.check();
    else field.uncheck();
    return true;
  }
  if (field instanceof PDFDropdown && typeof item.value === 'string') {
    field.select(item.value);
    return true;
  }
  if (field instanceof PDFRadioGroup && typeof item.value === 'string') {
    field.select(item.value);
    return true;
  }
  return false;
}

export async function saveViewerEdits(
  filePath: string,
  outPath: string,
  markups: ViewerMarkup[],
  formValues: FormValue[]
): Promise<{ outPath: string; markups: number; fields: number }> {
  const doc = await loadEditable(filePath);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  let markupCount = 0;
  for (const mark of markups) {
    if (applyMarkup(doc, mark, font)) markupCount++;
  }
  let fieldCount = 0;
  if (formValues.length) {
    try {
      for (const item of formValues) {
        if (applyFormValue(doc, item)) fieldCount++;
      }
      doc.getForm().updateFieldAppearances(font);
    } catch {
      /* document may have no AcroForm */
    }
  }
  fs.writeFileSync(outPath, await doc.save());
  return { outPath, markups: markupCount, fields: fieldCount };
}
