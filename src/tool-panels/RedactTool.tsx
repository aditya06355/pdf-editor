import { useState } from 'react';
import { defaultSaveName } from '../lib/paths';
import { FileChips, StatusBox } from './shared';
import type { Status } from './types';

export function RedactTool() {
  const [file, setFile] = useState<string | null>(null);
  const [keywords, setKeywords] = useState('CONFIDENTIAL, SSN');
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
    const list = keywords
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);
    if (!list.length) {
      setStatus({ kind: 'err', message: 'Enter at least one keyword.' });
      return;
    }
    const out = await window.pdfEditor.saveFile(defaultSaveName(file, 'redacted'), undefined, file);
    if (!out) return;
    setBusy(true);
    try {
      const result = await window.pdfEditor.redact(file, out, { keywords: list, pages: 'all' });
      setStatus({
        kind: 'ok',
        message: `Blacked out ${result.hits} match(es).\n${result.outPath}\nNote: visual redaction covers text; forensic recovery of streams may still be possible.`,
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
        <label htmlFor="kw">Keywords (comma-separated)</label>
        <input id="kw" value={keywords} onChange={(e) => setKeywords(e.target.value)} />
      </div>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={run}>
        {busy ? 'Redacting…' : 'Redact & save'}
      </button>
      <StatusBox status={status} />
    </>
  );
}
