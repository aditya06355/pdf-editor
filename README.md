# PDF Editor

Offline Windows desktop PDF editor with iLovePDF-style tools. Built with **Electron + React + TypeScript**. PDFs stay on your PC — nothing is uploaded.

## Features

| Category | Tool | Status |
|----------|------|--------|
| Viewer | Open/view PDFs, continuous/single/two-page view, thumbnails, zoom, fit, rotate, search, bookmarks, links, forms, comments, attachments, layers, signatures, properties, print options, save copy/Save As, recent files | Ready |
| Organize | Merge, Split, Compress, Rotate, Organize pages, Remove bookmarks, Remove attachments | Ready |
| Convert | PDF → JPG/PNG, JPG/PNG → PDF | Ready |
| Convert | PDF ↔ Word/Excel/PPT | Ready (best-effort offline; see limits) |
| Secure | Protect, Unlock, Watermark, Page numbers | Ready |
| Edit | Sign, Stamp, Text note, Crop, Redact | Ready |

## Requirements

- Windows 10/11
- Node.js 20+ (for development)
- npm 10+

## Quick start (development)

```powershell
cd C:\Aditya\pdf-editor
npm install
npm start
```

`npm start` builds the UI + Electron main process, then opens the desktop app.

### Hot reload (optional)

```powershell
npm run electron:dev
```

## Build Windows installer

```powershell
npm run dist
```

Installer output:

```text
release\PDF Editor-Setup-1.0.0.exe
```

Unpacked app (no installer):

```powershell
npm run dist:dir
```

Then run `release\win-unpacked\PDF Editor.exe`.

## Smoke test (no UI)

```powershell
npm run smoke
npm run matrix
npm run viewer-test
```

`npm run smoke` creates sample PDFs under `smoke-output\` and exercises merge, split, rotate, watermark, page numbers, protect/unlock, images↔PDF, bookmarks, attachments, page previews, and highlights. `npm run matrix` repeats the tools against varied fixtures. `npm run viewer-test` opens the built app and checks the reader controls. Default save names use the original filename plus the feature, such as `invoice-merged.pdf`.

## Project layout

```text
electron/           Main process, IPC, PDF and Office tools
src/                React hub
src/viewer/         Adobe-style offline PDF viewer, sidebar, and page renderer
src/tool-panels/    One panel per editing tool
src/lib/            Shared filename helpers
scripts/            Smoke, matrix, and viewer tests
release/            electron-builder output (after npm run dist)
```

## Privacy

All processing is local via `pdf-lib` / `pdfjs`. No cloud API keys and no third-party PDF uploads.

## Author

Aditya Maheshwari — [github.com/aditya06355/pdf-editor](https://github.com/aditya06355/pdf-editor)
