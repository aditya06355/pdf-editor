import { BrowserWindow, dialog, ipcMain, shell } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import * as pdfTools from './pdf-tools';
import * as officeTools from './office-tools';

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

  ipcMain.handle('window:print', async (e) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    if (!win) return false;
    return await new Promise<boolean>((resolve) => {
      win.webContents.print({ silent: false, printBackground: true }, (ok) => resolve(ok));
    });
  });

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
