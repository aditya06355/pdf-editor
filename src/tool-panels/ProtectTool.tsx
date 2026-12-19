import { useState } from 'react';
import { defaultSaveName } from '../lib/paths';
import { FileChips, StatusBox } from './shared';
import type { Status } from './types';

export function ProtectTool() {
  const [file, setFile] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  async function pick() {
    const paths = await window.pdfEditor.openFiles({ multi: false });
    if (paths[0]) setFile(paths[0]);
  }

  async function run() {
    if (!file || !password) {
      setStatus({ kind: 'err', message: 'Choose a PDF and enter a password.' });
      return;
    }
    const out = await window.pdfEditor.saveFile(defaultSaveName(file, 'protected'), undefined, file);
    if (!out) return;
    setBusy(true);
    try {
      const result = await window.pdfEditor.protect(file, out, password);
      setStatus({ kind: 'ok', message: `Password-protected PDF saved.\n${result.outPath}` });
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
        <label htmlFor="pw">Password</label>
        <input
          id="pw"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
        />
      </div>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={run}>
        {busy ? 'Protecting…' : 'Protect & save'}
      </button>
      <StatusBox status={status} />
    </>
  );
}
