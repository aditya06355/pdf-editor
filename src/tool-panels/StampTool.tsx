import { useState } from 'react';
import { defaultSaveName } from '../lib/paths';
import { FileChips, StatusBox } from './shared';
import type { Status } from './types';

export function StampTool() {
  const [file, setFile] = useState<string | null>(null);
  const [style, setStyle] = useState('approved');
  const [label, setLabel] = useState('');
  const [stampImage, setStampImage] = useState<string | null>(null);
  const [pages, setPages] = useState<'all' | 'last'>('all');
  const [position, setPosition] = useState('top-right');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  async function pickPdf() {
    const paths = await window.pdfEditor.openFiles({ multi: false });
    if (paths[0]) setFile(paths[0]);
  }

  async function pickImage() {
    const paths = await window.pdfEditor.openImages();
    if (paths[0]) setStampImage(paths[0]);
  }

  async function run() {
    if (!file) {
      setStatus({ kind: 'err', message: 'Select a PDF first.' });
      return;
    }
    const out = await window.pdfEditor.saveFile(defaultSaveName(file, 'stamped'), undefined, file);
    if (!out) return;
    setBusy(true);
    try {
      const result = await window.pdfEditor.stamp(file, out, {
        style: stampImage ? 'custom' : style,
        label: label || undefined,
        imagePath: stampImage || undefined,
        pages,
        position,
        rotation: -12,
      });
      setStatus({ kind: 'ok', message: `Stamp applied.\n${result.outPath}` });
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
        <button type="button" className="btn btn-secondary" onClick={pickPdf}>
          Choose PDF
        </button>
        <button type="button" className="btn btn-secondary" onClick={pickImage}>
          Optional stamp image
        </button>
      </div>
      <FileChips files={[file, stampImage].filter(Boolean) as string[]} />
      <div className="field">
        <label htmlFor="stamp-style">Stamp style</label>
        <select id="stamp-style" value={style} onChange={(e) => setStyle(e.target.value)} disabled={!!stampImage}>
          <option value="approved">APPROVED</option>
          <option value="rejected">REJECTED</option>
          <option value="draft">DRAFT</option>
          <option value="confidential">CONFIDENTIAL</option>
          <option value="custom">Custom label</option>
        </select>
      </div>
      {(style === 'custom' || !!label) && !stampImage && (
        <div className="field">
          <label htmlFor="stamp-label">Custom label</label>
          <input
            id="stamp-label"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g. PAID"
          />
        </div>
      )}
      <div className="field">
        <label htmlFor="stamp-pages">Pages</label>
        <select id="stamp-pages" value={pages} onChange={(e) => setPages(e.target.value as 'all' | 'last')}>
          <option value="all">Every page</option>
          <option value="last">Last page only</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="stamp-pos">Position</label>
        <select id="stamp-pos" value={position} onChange={(e) => setPosition(e.target.value)}>
          <option value="top-right">Top right</option>
          <option value="top-left">Top left</option>
          <option value="bottom-right">Bottom right</option>
          <option value="bottom-left">Bottom left</option>
          <option value="center">Center</option>
        </select>
      </div>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={run}>
        {busy ? 'Stamping…' : 'Stamp & save'}
      </button>
      <StatusBox status={status} />
    </>
  );
}
