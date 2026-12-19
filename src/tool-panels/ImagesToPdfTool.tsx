import { useState } from 'react';
import { defaultSaveName } from '../lib/paths';
import { FileChips, StatusBox } from './shared';
import type { Status } from './types';

export function ImagesToPdfTool() {
  const [files, setFiles] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  async function pick() {
    const paths = await window.pdfEditor.openImages();
    if (paths.length) setFiles(paths);
  }

  async function run() {
    if (!files.length) {
      setStatus({ kind: 'err', message: 'Select at least one image.' });
      return;
    }
    const out = await window.pdfEditor.saveFile(defaultSaveName(files, 'pdf'), undefined, files[0]);
    if (!out) return;
    setBusy(true);
    try {
      const result = await window.pdfEditor.imagesToPdf(files, out);
      setStatus({
        kind: 'ok',
        message: `Created PDF with ${result.pageCount} pages.\n${result.outPath}`,
      });
      window.pdfEditor.showItem(result.outPath);
    } catch (e) {
      setStatus({ kind: 'err', message: String(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="row">
        <button type="button" className="btn btn-secondary" onClick={pick}>
          Choose images
        </button>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={run}>
          {busy ? 'Building…' : 'Create PDF'}
        </button>
      </div>
      <FileChips files={files} />
      <StatusBox status={status} />
    </>
  );
}
