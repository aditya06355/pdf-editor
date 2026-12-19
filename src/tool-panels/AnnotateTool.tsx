import { useState } from 'react';
import { defaultSaveName } from '../lib/paths';
import { FileChips, StatusBox } from './shared';
import type { Status } from './types';

export function AnnotateTool() {
  const [file, setFile] = useState<string | null>(null);
  const [text, setText] = useState('Reviewed — OK to proceed');
  const [pages, setPages] = useState<'all' | 'last'>('all');
  const [position, setPosition] = useState('top-left');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  async function pick() {
    const paths = await window.pdfEditor.openFiles({ multi: false });
    if (paths[0]) setFile(paths[0]);
  }

  async function run() {
    if (!file || !text.trim()) {
      setStatus({ kind: 'err', message: 'Choose a PDF and enter note text.' });
      return;
    }
    const out = await window.pdfEditor.saveFile(defaultSaveName(file, 'noted'), undefined, file);
    if (!out) return;
    setBusy(true);
    try {
      const result = await window.pdfEditor.annotateText(file, out, {
        text,
        pages,
        position,
        fontSize: 14,
      });
      setStatus({ kind: 'ok', message: `Text note added.\n${result.outPath}` });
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
        <label htmlFor="note">Note text</label>
        <input id="note" value={text} onChange={(e) => setText(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="note-pages">Pages</label>
        <select id="note-pages" value={pages} onChange={(e) => setPages(e.target.value as 'all' | 'last')}>
          <option value="all">Every page</option>
          <option value="last">Last page only</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="note-pos">Position</label>
        <select id="note-pos" value={position} onChange={(e) => setPosition(e.target.value)}>
          <option value="top-left">Top left</option>
          <option value="top-right">Top right</option>
          <option value="bottom-left">Bottom left</option>
          <option value="bottom-right">Bottom right</option>
          <option value="center">Center</option>
        </select>
      </div>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={run}>
        {busy ? 'Adding…' : 'Add note & save'}
      </button>
      <StatusBox status={status} />
    </>
  );
}
