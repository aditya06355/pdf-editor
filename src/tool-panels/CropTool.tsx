import { useState } from 'react';
import { defaultSaveName } from '../lib/paths';
import { FileChips, StatusBox } from './shared';
import type { Status } from './types';

export function CropTool() {
  const [file, setFile] = useState<string | null>(null);
  const [margin, setMargin] = useState(36);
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
    const out = await window.pdfEditor.saveFile(defaultSaveName(file, 'cropped'), undefined, file);
    if (!out) return;
    setBusy(true);
    try {
      const result = await window.pdfEditor.crop(file, out, { margin, pages: 'all' });
      setStatus({
        kind: 'ok',
        message: `Cropped ${result.pageCount} page(s) with ${margin}pt margins.\n${result.outPath}`,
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
        <label htmlFor="crop-m">Margin inset (points) — {margin}pt ≈ {(margin / 72).toFixed(2)} in</label>
        <input
          id="crop-m"
          type="range"
          min={12}
          max={96}
          value={margin}
          onChange={(e) => setMargin(Number(e.target.value))}
        />
      </div>
      <p className="desc">Sets each page CropBox, trimming equal margins from all sides.</p>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={run}>
        {busy ? 'Cropping…' : 'Crop & save'}
      </button>
      <StatusBox status={status} />
    </>
  );
}
