import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import * as pdfTools from './pdf-tools';
import * as officeTools from './office-tools';
import * as viewerTools from './viewer-tools';
import { addRecentFile, clearRecentFiles, listRecentFiles } from './recent';

export function registerIpc() {
  ipcMain.handle('dialog:openFiles', async (_e, options: { filters?: Electron.FileFilter[]; multi?: boolean }) => {
    const result = await dialog.showOpenDialog({
      properties: options.multi === false ? ['openFile'] : ['openFile', 'multiSelections'],
      filters: options.filters ?? [{ name: 'PDF', extensions: ['pdf'] }],
    });
    return result.canceled ? [] : result.filePaths;
  });

  ipcMain.handle('dialog:openImages', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp'] }],
    });
    return result.canceled ? [] : result.filePaths;
  });

  ipcMain.handle(
    'dialog:saveFile',
    async (_e, defaultName: string, filters?: Electron.FileFilter[], sourcePath?: string) => {
      const dir = sourcePath ? path.dirname(sourcePath) : undefined;
      const result = await dialog.showSaveDialog({
        defaultPath: dir ? path.join(dir, defaultName) : defaultName,
        filters: filters ?? [{ name: 'PDF', extensions: ['pdf'] }],
      });
      return result.canceled ? null : result.filePath;
    }
  );

  ipcMain.handle('dialog:saveDirectory', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory', 'createDirectory'],
    });
    return result.canceled ? null : result.filePaths[0];
  });

  ipcMain.handle('dialog:openOffice', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openFile'],
      filters: [
        { name: 'Office', extensions: ['docx', 'xlsx', 'pptx'] },
        { name: 'Word', extensions: ['docx'] },
        { name: 'Excel', extensions: ['xlsx'] },
        { name: 'PowerPoint', extensions: ['pptx'] },
      ],
    });
    return result.canceled ? [] : result.filePaths;
  });

  ipcMain.handle('fs:readFile', async (_e, filePath: string) => fs.readFileSync(filePath));

  ipcMain.handle('fs:writeFile', async (_e, filePath: string, data: Uint8Array) => {
    const buf = Buffer.from(data);
    fs.writeFileSync(filePath, buf);
    return { outPath: filePath, size: buf.length };
  });

  ipcMain.handle('fs:writeTemp', async (_e, name: string, data: Uint8Array) => {
    const safe = path.basename(name) || 'attachment';
    const dest = path.join(app.getPath('temp'), 'pdf-editor-attachments', safe);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, Buffer.from(data));
    return dest;
  });

  ipcMain.handle(
    'window:print',
    async (
      e,
      options?: { landscape?: boolean; printBackground?: boolean; pageRanges?: Array<{ from: number; to: number }> }
    ) => {
      const win = BrowserWindow.fromWebContents(e.sender);
      if (!win) return false;
      return await new Promise<boolean>((resolve) => {
        win.webContents.print(
          {
            silent: false,
            printBackground: options?.printBackground !== false,
            landscape: !!options?.landscape,
            pageRanges: options?.pageRanges,
          },
          (ok) => resolve(ok)
        );
      });
    }
  );

  ipcMain.handle('window:fullscreen', async (e, on?: boolean) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    if (!win) return false;
    const next = typeof on === 'boolean' ? on : !win.isFullScreen();
    win.setFullScreen(next);
    return win.isFullScreen();
  });

  ipcMain.handle('shell:showItem', async (_e, filePath: string) => {
    shell.showItemInFolder(filePath);
  });

  ipcMain.handle('shell:openPath', async (_e, filePath: string) => {
    return shell.openPath(filePath);
  });

  ipcMain.handle('shell:openExternal', async (_e, url: string) => {
    if (!/^(https?:|mailto:)/i.test(url)) return false;
    await shell.openExternal(url);
    return true;
  });

  ipcMain.handle('recent:list', async () => listRecentFiles());
  ipcMain.handle('recent:add', async (_e, filePath: string) => addRecentFile(filePath));
  ipcMain.handle('recent:clear', async () => clearRecentFiles());

  ipcMain.handle('pdf:documentProperties', async (_e, filePath: string) =>
    viewerTools.getDocumentProperties(filePath)
  );
  ipcMain.handle('pdf:listAttachments', async (_e, filePath: string) => viewerTools.listAttachments(filePath));
  ipcMain.handle('pdf:saveAttachment', async (_e, filePath: string, name: string, outPath: string) =>
    viewerTools.saveAttachment(filePath, name, outPath)
  );
  ipcMain.handle('pdf:copyPdf', async (_e, filePath: string, outPath: string) =>
    viewerTools.copyPdf(filePath, outPath)
  );
  ipcMain.handle('pdf:listSignatures', async (_e, filePath: string) => viewerTools.listSignatureFields(filePath));
  ipcMain.handle(
    'pdf:saveViewerEdits',
    async (
      _e,
      filePath: string,
      outPath: string,
      markups: viewerTools.ViewerMarkup[],
      formValues: viewerTools.FormValue[]
    ) => viewerTools.saveViewerEdits(filePath, outPath, markups, formValues)
  );

  ipcMain.handle('pdf:merge', async (_e, paths: string[], outPath: string) => pdfTools.mergePdfs(paths, outPath));
  ipcMain.handle(
    'pdf:split',
    async (_e, filePath: string, mode: pdfTools.SplitMode, outDir: string, ranges?: string, splits?: string[]) =>
      pdfTools.splitPdf(filePath, mode, outDir, ranges, splits)
  );
  ipcMain.handle('pdf:compress', async (_e, filePath: string, outPath: string, quality: number) =>
    pdfTools.compressPdf(filePath, outPath, quality)
  );
  ipcMain.handle('pdf:rotate', async (_e, filePath: string, outPath: string, degrees: number, pages: 'all' | number[]) =>
    pdfTools.rotatePdf(filePath, outPath, degrees, pages)
  );
  ipcMain.handle('pdf:organize', async (_e, filePath: string, outPath: string, order: number[], deleteIndices: number[]) =>
    pdfTools.organizePages(filePath, outPath, order, deleteIndices)
  );
  ipcMain.handle('pdf:pdfToImages', async (_e, filePath: string, outDir: string, format: 'png' | 'jpg', scale: number) =>
    pdfTools.pdfToImages(filePath, outDir, format, scale)
  );
  ipcMain.handle('pdf:imagesToPdf', async (_e, imagePaths: string[], outPath: string) =>
    pdfTools.imagesToPdf(imagePaths, outPath)
  );
  ipcMain.handle('pdf:protect', async (_e, filePath: string, outPath: string, password: string) =>
    pdfTools.protectPdf(filePath, outPath, password)
  );
  ipcMain.handle('pdf:unlock', async (_e, filePath: string, outPath: string, password: string) =>
    pdfTools.unlockPdf(filePath, outPath, password)
  );
  ipcMain.handle('pdf:watermark', async (_e, filePath: string, outPath: string, text: string, opts: pdfTools.WatermarkOptions) =>
    pdfTools.watermarkPdf(filePath, outPath, text, opts)
  );
  ipcMain.handle('pdf:pageNumbers', async (_e, filePath: string, outPath: string, opts: pdfTools.PageNumberOptions) =>
    pdfTools.addPageNumbers(filePath, outPath, opts)
  );
  ipcMain.handle('pdf:sign', async (_e, filePath: string, outPath: string, opts: pdfTools.SignOptions) =>
    pdfTools.signPdf(filePath, outPath, opts)
  );
  ipcMain.handle('pdf:stamp', async (_e, filePath: string, outPath: string, opts: pdfTools.StampOptions) =>
    pdfTools.stampPdf(filePath, outPath, opts)
  );
  ipcMain.handle('pdf:annotateText', async (_e, filePath: string, outPath: string, opts: pdfTools.AnnotateTextOptions) =>
    pdfTools.annotateText(filePath, outPath, opts)
  );
  ipcMain.handle('pdf:crop', async (_e, filePath: string, outPath: string, opts: pdfTools.CropOptions) =>
    pdfTools.cropPdf(filePath, outPath, opts)
  );
  ipcMain.handle('pdf:redact', async (_e, filePath: string, outPath: string, opts: pdfTools.RedactOptions) =>
    pdfTools.redactPdf(filePath, outPath, opts)
  );
  ipcMain.handle('pdf:pdfToOffice', async (_e, filePath: string, outPath: string, format: officeTools.OfficeFormat) =>
    officeTools.pdfToOffice(filePath, outPath, format)
  );
  ipcMain.handle('pdf:officeToPdf', async (_e, filePath: string, outPath: string) =>
    officeTools.officeToPdf(filePath, outPath)
  );
  ipcMain.handle('pdf:removeBookmarks', async (_e, filePath: string, outPath: string) =>
    pdfTools.removeBookmarks(filePath, outPath)
  );
  ipcMain.handle('pdf:removeAttachments', async (_e, filePath: string, outPath: string) =>
    pdfTools.removeAttachments(filePath, outPath)
  );
  ipcMain.handle('pdf:pagePreviews', async (_e, filePath: string, scale?: number) =>
    pdfTools.renderPagePreviews(filePath, scale)
  );
  ipcMain.handle(
    'pdf:addHighlights',
    async (_e, filePath: string, outPath: string, highlights: pdfTools.HighlightMark[]) =>
      pdfTools.addHighlights(filePath, outPath, highlights)
  );
  ipcMain.handle('pdf:getInfo', async (_e, filePath: string) => pdfTools.getPdfInfo(filePath));
}
