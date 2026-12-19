import { useState } from 'react';
import { defaultSaveName } from '../lib/paths';
import { FileChips, StatusBox, formatBytes } from './shared';
import type { Status } from './types';

export function CompressTool() {
  const [file, setFile] = useState<string | null>(null);
  const [quality, setQuality] = useState(70);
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
    const out = await window.pdfEditor.saveFile(defaultSaveName(file, 'compressed'), undefined, file);
    if (!out) return;
    setBusy(true);
    try {
      const result = await window.pdfEditor.compress(file, out, quality);
      const pct = result.beforeBytes
        ? Math.round((1 - result.afterBytes / result.beforeBytes) * 100)
        : 0;
      setStatus({
        kind: 'ok',
        message: `Before: ${formatBytes(result.beforeBytes)} → After: ${formatBytes(result.afterBytes)} (${pct}% smaller).\nSaved: ${result.outPath}`,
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
        <label htmlFor="quality">Compression bias ({quality})</label>
        <input
          id="quality"
          type="range"
          min={40}
          max={100}
          value={quality}
          onChange={(e) => setQuality(Number(e.target.value))}
        />
      </div>
      <p className="desc">
        Offline compression rewrites the PDF with object streams and stripped metadata. Image-heavy
        PDFs may need a later recompression pass for larger savings.
      </p>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={run}>
        {busy ? 'Compressing…' : 'Compress & save'}
      </button>
      <StatusBox status={status} />
    </>
  );
}
