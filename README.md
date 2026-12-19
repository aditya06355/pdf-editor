# PDF Editor

Offline Windows desktop PDF editor with iLovePDF-style tools. Built with **Electron + React + TypeScript**. PDFs stay on your PC — nothing is uploaded.

## Features

| Category | Tool | Status |
|----------|------|--------|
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
```

Creates sample PDFs under `smoke-output\` and exercises merge, split, rotate, watermark, page numbers, protect/unlock, images↔PDF, bookmarks, attachments, and page previews. Default save names use the original filename plus the feature, such as `invoice-merged.pdf`.

## Project layout

```text
electron/     Electron main + PDF tool implementations
src/          React hub UI
scripts/      Smoke test
release/      electron-builder output (after npm run dist)
```

## Privacy

All processing is local via `pdf-lib` / `pdfjs`. No cloud API keys and no third-party PDF uploads.

## Author

Aditya Maheshwari — [github.com/aditya06355/pdf-editor](https://github.com/aditya06355/pdf-editor)
