/** Electron's CommonJS main process cannot require() ESM; keep a real import(). */
export async function loadEsm<T>(specifier: string): Promise<T> {
  const importer = new Function('specifier', 'return import(specifier)') as (
    specifier: string
  ) => Promise<T>;
  return importer(specifier);
}

export async function loadPdfJs(): Promise<typeof import('pdfjs-dist/legacy/build/pdf.mjs')> {
  return loadEsm('pdfjs-dist/legacy/build/pdf.mjs');
}
