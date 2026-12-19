import { useState } from 'react';
import { FileChips, StatusBox } from './shared';
import type { Status } from './types';

export function PdfToImagesTool() {
  const [file, setFile] = useState<string | null>(null);
  const [format, setFormat] = useState<'png' | 'jpg'>('png');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  async function pick() {
    const paths = await window.pdfEditor.openFiles({ multi: false });
    if (paths[0]) setFile(paths[0]);
  }

  async function run() {
    if (!file) {
      setStatus({ kind: 'err', message: 'Select a PDF first.' });
      return;
    }
    const dir = await window.pdfEditor.saveDirectory();
    if (!dir) return;
    setBusy(true);
    try {
      const result = await window.pdfEditor.pdfToImages(file, dir, format, 2);
      setStatus({
        kind: 'ok',
        message: `Exported ${result.files.length} file(s) to ${dir}`,
      });
      if (result.files[0]) window.pdfEditor.showItem(result.files[0]);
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
          Choose PDF
        </button>
      </div>
      <FileChips files={file ? [file] : []} />
      <div className="field">
        <label htmlFor="fmt">Image format</label>
        <select id="fmt" value={format} onChange={(e) => setFormat(e.target.value as 'png' | 'jpg')}>
          <option value="png">PNG</option>
          <option value="jpg">JPG</option>
        </select>
      </div>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={run}>
        {busy ? 'Exporting…' : 'Export images'}
      </button>
      <StatusBox status={status} />
    </>
  );
}
