import { useState } from 'react';
import { defaultSaveName } from '../lib/paths';
import { FileChips, StatusBox } from './shared';
import type { Status } from './types';

export function PdfToOfficeTool() {
  const [file, setFile] = useState<string | null>(null);
  const [format, setFormat] = useState<'docx' | 'xlsx' | 'pptx'>('docx');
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
    const filters =
      format === 'docx'
        ? [{ name: 'Word', extensions: ['docx'] }]
        : format === 'xlsx'
          ? [{ name: 'Excel', extensions: ['xlsx'] }]
          : [{ name: 'PowerPoint', extensions: ['pptx'] }];
    const officeFeature = format === 'docx' ? 'word' : format === 'xlsx' ? 'excel' : 'ppt';
    const out = await window.pdfEditor.saveFile(defaultSaveName(file, officeFeature, format), filters, file);
    if (!out) return;
    setBusy(true);
    try {
      const result = await window.pdfEditor.pdfToOffice(file, out, format);
      setStatus({
        kind: 'ok',
        message: `Exported (${result.detail}).\n${result.outPath}\nBest-effort offline conversion — layout may differ from the PDF.`,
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
          Choose PDF
        </button>
      </div>
      <FileChips files={file ? [file] : []} />
      <div className="field">
        <label htmlFor="fmt-off">Output format</label>
        <select
          id="fmt-off"
          value={format}
          onChange={(e) => setFormat(e.target.value as 'docx' | 'xlsx' | 'pptx')}
        >
          <option value="docx">Word (.docx) — text/layout reconstruction</option>
          <option value="xlsx">Excel (.xlsx) — text lines as rows</option>
          <option value="pptx">PowerPoint (.pptx) — one slide image per page</option>
        </select>
      </div>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={run}>
        {busy ? 'Converting…' : 'Convert & save'}
      </button>
      <StatusBox status={status} />
    </>
  );
}
