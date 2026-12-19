import { contextBridge, ipcRenderer } from 'electron';

export type SplitMode = 'each' | 'ranges' | 'splits';

const api = {
  openFiles: (options?: { filters?: { name: string; extensions: string[] }[]; multi?: boolean }) =>
    ipcRenderer.invoke('dialog:openFiles', options ?? {}),
  openImages: () => ipcRenderer.invoke('dialog:openImages'),
  saveFile: (
    defaultName: string,
    filters?: { name: string; extensions: string[] }[],
    sourcePath?: string
  ) => ipcRenderer.invoke('dialog:saveFile', defaultName, filters, sourcePath),
  saveDirectory: () => ipcRenderer.invoke('dialog:saveDirectory'),
  showItem: (filePath: string) => ipcRenderer.invoke('shell:showItem', filePath),
  readFile: (filePath: string) => ipcRenderer.invoke('fs:readFile', filePath) as Promise<Uint8Array>,
  print: () => ipcRenderer.invoke('window:print') as Promise<boolean>,
  setFullScreen: (on?: boolean) => ipcRenderer.invoke('window:fullscreen', on) as Promise<boolean>,
  getInfo: (filePath: string) => ipcRenderer.invoke('pdf:getInfo', filePath),
  merge: (paths: string[], outPath: string) => ipcRenderer.invoke('pdf:merge', paths, outPath),
  split: (filePath: string, mode: SplitMode, outDir: string, ranges?: string, splits?: string[]) =>
    ipcRenderer.invoke('pdf:split', filePath, mode, outDir, ranges, splits),
  compress: (filePath: string, outPath: string, quality: number) =>
    ipcRenderer.invoke('pdf:compress', filePath, outPath, quality),
  rotate: (filePath: string, outPath: string, degrees: number, pages: 'all' | number[]) =>
    ipcRenderer.invoke('pdf:rotate', filePath, outPath, degrees, pages),
  organize: (filePath: string, outPath: string, order: number[], deleteIndices: number[]) =>
    ipcRenderer.invoke('pdf:organize', filePath, outPath, order, deleteIndices),
  pdfToImages: (filePath: string, outDir: string, format: 'png' | 'jpg', scale: number) =>
    ipcRenderer.invoke('pdf:pdfToImages', filePath, outDir, format, scale),
  imagesToPdf: (imagePaths: string[], outPath: string) =>
    ipcRenderer.invoke('pdf:imagesToPdf', imagePaths, outPath),
  protect: (filePath: string, outPath: string, password: string) =>
    ipcRenderer.invoke('pdf:protect', filePath, outPath, password),
  unlock: (filePath: string, outPath: string, password: string) =>
    ipcRenderer.invoke('pdf:unlock', filePath, outPath, password),
  watermark: (
    filePath: string,
    outPath: string,
    text: string,
    opts?: { opacity?: number; fontSize?: number; rotation?: number }
  ) => ipcRenderer.invoke('pdf:watermark', filePath, outPath, text, opts ?? {}),
  pageNumbers: (
    filePath: string,
    outPath: string,
    opts?: { format?: string; position?: string; start?: number; fontSize?: number }
  ) => ipcRenderer.invoke('pdf:pageNumbers', filePath, outPath, opts ?? {}),
  sign: (filePath: string, outPath: string, opts: Record<string, unknown>) =>
    ipcRenderer.invoke('pdf:sign', filePath, outPath, opts),
  stamp: (filePath: string, outPath: string, opts: Record<string, unknown>) =>
    ipcRenderer.invoke('pdf:stamp', filePath, outPath, opts),
  annotateText: (filePath: string, outPath: string, opts: Record<string, unknown>) =>
    ipcRenderer.invoke('pdf:annotateText', filePath, outPath, opts),
  crop: (filePath: string, outPath: string, opts: Record<string, unknown>) =>
    ipcRenderer.invoke('pdf:crop', filePath, outPath, opts),
  redact: (filePath: string, outPath: string, opts: Record<string, unknown>) =>
    ipcRenderer.invoke('pdf:redact', filePath, outPath, opts),
  pdfToOffice: (filePath: string, outPath: string, format: 'docx' | 'xlsx' | 'pptx') =>
    ipcRenderer.invoke('pdf:pdfToOffice', filePath, outPath, format),
  officeToPdf: (filePath: string, outPath: string) =>
    ipcRenderer.invoke('pdf:officeToPdf', filePath, outPath),
  openOffice: () => ipcRenderer.invoke('dialog:openOffice'),
  removeBookmarks: (filePath: string, outPath: string) =>
    ipcRenderer.invoke('pdf:removeBookmarks', filePath, outPath),
  removeAttachments: (filePath: string, outPath: string) =>
    ipcRenderer.invoke('pdf:removeAttachments', filePath, outPath),
  pagePreviews: (filePath: string, scale?: number) =>
    ipcRenderer.invoke('pdf:pagePreviews', filePath, scale),
  addHighlights: (
    filePath: string,
    outPath: string,
    highlights: Array<{
      page: number;
      x: number;
      y: number;
      width: number;
      height: number;
      color?: { r: number; g: number; b: number };
    }>
  ) => ipcRenderer.invoke('pdf:addHighlights', filePath, outPath, highlights),
};

contextBridge.exposeInMainWorld('pdfEditor', api);

export type PdfEditorApi = typeof api;
