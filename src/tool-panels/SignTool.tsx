import { useState } from 'react';
import { defaultSaveName } from '../lib/paths';
import { FileChips, StatusBox } from './shared';
import type { Status } from './types';

export function SignTool() {
  const [file, setFile] = useState<string | null>(null);
  const [sigImage, setSigImage] = useState<string | null>(null);
  const [text, setText] = useState('Aditya Maheshwari');
  const [pages, setPages] = useState<'last' | 'all'>('last');
  const [position, setPosition] = useState('bottom-right');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  async function pickPdf() {
    const paths = await window.pdfEditor.openFiles({ multi: false });
    if (paths[0]) setFile(paths[0]);
  }

  async function pickSig() {
    const paths = await window.pdfEditor.openImages();
    if (paths[0]) setSigImage(paths[0]);
  }

  async function run() {
    if (!file) {
      setStatus({ kind: 'err', message: 'Select a PDF first.' });
      return;
    }
    if (!sigImage && !text.trim()) {
      setStatus({ kind: 'err', message: 'Choose a signature image or enter typed text.' });
      return;
    }
    const out = await window.pdfEditor.saveFile(defaultSaveName(file, 'signed'), undefined, file);
    if (!out) return;
    setBusy(true);
    try {
      const result = await window.pdfEditor.sign(file, out, {
        imagePath: sigImage || undefined,
        text: sigImage ? undefined : text,
        pages,
        position,
        maxWidth: 180,
      });
      setStatus({ kind: 'ok', message: `Signature applied.\n${result.outPath}` });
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
        <button type="button" className="btn btn-secondary" onClick={pickSig}>
          Choose signature image
        </button>
      </div>
      <FileChips files={[file, sigImage].filter(Boolean) as string[]} />
      <div className="field">
        <label htmlFor="sig-text">Typed signature (used if no image)</label>
        <input id="sig-text" value={text} onChange={(e) => setText(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="sig-pages">Pages</label>
        <select id="sig-pages" value={pages} onChange={(e) => setPages(e.target.value as 'last' | 'all')}>
          <option value="last">Last page only</option>
          <option value="all">Every page</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="sig-pos">Position</label>
        <select id="sig-pos" value={position} onChange={(e) => setPosition(e.target.value)}>
          <option value="bottom-right">Bottom right</option>
          <option value="bottom-left">Bottom left</option>
          <option value="top-right">Top right</option>
          <option value="top-left">Top left</option>
          <option value="center">Center</option>
        </select>
      </div>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={run}>
        {busy ? 'Signing…' : 'Sign & save'}
      </button>
      <StatusBox status={status} />
    </>
  );
}
