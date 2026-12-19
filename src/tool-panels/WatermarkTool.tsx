import { useState } from 'react';
import { defaultSaveName } from '../lib/paths';
import { FileChips, StatusBox } from './shared';
import type { Status } from './types';

export function WatermarkTool() {
  const [file, setFile] = useState<string | null>(null);
  const [text, setText] = useState('CONFIDENTIAL');
  const [opacity, setOpacity] = useState(0.25);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  async function pick() {
    const paths = await window.pdfEditor.openFiles({ multi: false });
    if (paths[0]) setFile(paths[0]);
  }

  async function run() {
    if (!file || !text.trim()) {
      setStatus({ kind: 'err', message: 'Choose a PDF and enter watermark text.' });
      return;
    }
    const out = await window.pdfEditor.saveFile(defaultSaveName(file, 'watermarked'), undefined, file);
    if (!out) return;
    setBusy(true);
    try {
      const result = await window.pdfEditor.watermark(file, out, text, { opacity, fontSize: 52 });
      setStatus({ kind: 'ok', message: `Watermark applied.\n${result.outPath}` });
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
        <label htmlFor="wm">Watermark text</label>
        <input id="wm" value={text} onChange={(e) => setText(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="op">Opacity ({opacity.toFixed(2)})</label>
        <input
          id="op"
          type="range"
          min={0.05}
          max={0.8}
          step={0.05}
          value={opacity}
          onChange={(e) => setOpacity(Number(e.target.value))}
        />
      </div>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={run}>
        {busy ? 'Applying…' : 'Apply watermark'}
      </button>
      <StatusBox status={status} />
    </>
  );
}
