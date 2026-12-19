import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

export { pdfjsLib };

export function viewerAssetUrl(folder: 'cmaps' | 'standard_fonts') {
  return new URL(`${folder}/`, window.location.href).href;
}

export type OutlineNode = {
  title: string;
  dest: string | unknown[] | null;
  items: OutlineNode[];
};

export async function destToPage(
  pdf: pdfjsLib.PDFDocumentProxy,
  dest: string | unknown[] | null
): Promise<number | null> {
  if (!dest) return null;
  const resolved = typeof dest === 'string' ? await pdf.getDestination(dest) : dest;
  if (!resolved || !resolved[0]) return null;
  try {
    const index = await pdf.getPageIndex(resolved[0] as { num: number; gen: number });
    return index + 1;
  } catch {
    return null;
  }
}
