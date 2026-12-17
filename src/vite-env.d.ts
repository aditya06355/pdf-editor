/// <reference types="vite/client" />

import type { PdfEditorApi } from '../electron/preload';

declare global {
  interface Window {
    pdfEditor: PdfEditorApi;
  }
}

export {};
