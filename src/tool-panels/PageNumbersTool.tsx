import { useState } from 'react';
import { defaultSaveName } from '../lib/paths';
import { FileChips, StatusBox } from './shared';
import type { Status } from './types';

export function PageNumbersTool() {
  const [file, setFile] = useState<string | null>(null);
  const [position, setPosition] = useState('bottom-center');
  const [format, setFormat] = useState('{n} / {total}');
  const [fontSize, setFontSize] = useState(12);
  const [pageCount, setPageCount] = useState(12);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  async function pick() {
    const paths = await window.pdfEditor.openFiles({ multi: false });
    if (!paths[0]) return;
    setFile(paths[0]);
    try {
      const info = await window.pdfEditor.getInfo(paths[0]);
      setPageCount(info.pageCount || 1);
    } catch {
      setPageCount(1);
    }
  }

  async function run() {
    if (!file) {
      setStatus({ kind: 'err', message: 'Select a PDF first.' });
      return;
    }
    const out = await window.pdfEditor.saveFile(defaultSaveName(file, 'numbered'), undefined, file);
    if (!out) return;
    setBusy(true);
    try {
      const result = await window.pdfEditor.pageNumbers(file, out, {
        position,
        format,
        start: 1,
        fontSize,
      });
      setStatus({ kind: 'ok', message: `Page numbers added.\n${result.outPath}` });
      window.pdfEditor.showItem(result.outPath);
    } catch (e) {
      setStatus({ kind: 'err', message: String(e) });
    } finally {
      setBusy(false);
    }
  }

  const sampleTotal = pageCount || 12;
  const sampleSlash = `1 / ${sampleTotal}`;
  const samplePage = 'Page 1';

  return (
    <>
      <div className="row">
        <button type="button" className="btn btn-secondary" onClick={pick}>
          Choose PDF
        </button>
      </div>
      <FileChips files={file ? [file] : []} />
      <div className="field">
        <label htmlFor="pos">Position</label>
        <select id="pos" value={position} onChange={(e) => setPosition(e.target.value)}>
          <option value="top-left">Top left</option>
          <option value="top-center">Top center</option>
          <option value="top-right">Top right</option>
          <option value="bottom-left">Bottom left</option>
          <option value="bottom-center">Bottom center</option>
          <option value="bottom-right">Bottom right</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="fmt-pn">Number style</label>
        <select id="fmt-pn" value={format} onChange={(e) => setFormat(e.target.value)}>
          <option value="{n} / {total}">{sampleSlash}</option>
          <option value="Page {n}">{samplePage}</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="pn-size">Font size</label>
        <div className="stepper">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setFontSize((n) => Math.max(8, n - 1))}
            aria-label="Decrease font size"
          >
            −
          </button>
          <span id="pn-size">{fontSize} pt</span>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setFontSize((n) => Math.min(48, n + 1))}
            aria-label="Increase font size"
          >
            +
          </button>
        </div>
      </div>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={run}>
        {busy ? 'Numbering…' : 'Add page numbers'}
      </button>
      <StatusBox status={status} />
    </>
  );
}
