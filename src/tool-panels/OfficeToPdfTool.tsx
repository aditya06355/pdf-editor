import { useState } from 'react';
import { defaultSaveName } from '../lib/paths';
import { FileChips, StatusBox } from './shared';
import type { Status } from './types';

export function OfficeToPdfTool() {
  const [file, setFile] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  async function pick() {
    const paths = await window.pdfEditor.openOffice();
    if (paths[0]) setFile(paths[0]);
  }

  async function run() {
    if (!file) {
      setStatus({ kind: 'err', message: 'Select a DOCX, XLSX, or PPTX file.' });
      return;
    }
    const out = await window.pdfEditor.saveFile(defaultSaveName(file, 'pdf'), undefined, file);
    if (!out) return;
    setBusy(true);
    try {
      const result = await window.pdfEditor.officeToPdf(file, out);
      setStatus({
        kind: 'ok',
        message: `Created ${result.pageCount} page(s) (${result.detail}).\n${result.outPath}`,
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
          Choose Office file
        </button>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={run}>
          {busy ? 'Converting…' : 'Convert to PDF'}
        </button>
      </div>
      <FileChips files={file ? [file] : []} />
      <p className="desc">
        DOCX uses text extraction; XLSX dumps the first sheet; PPTX embeds media images as pages. For
        pixel-perfect Office conversion, install LibreOffice later.
      </p>
      <StatusBox status={status} />
    </>
  );
}
