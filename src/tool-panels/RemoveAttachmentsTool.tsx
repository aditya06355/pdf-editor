import { useState } from 'react';
import { defaultSaveName } from '../lib/paths';
import { FileChips, StatusBox } from './shared';
import type { Status } from './types';

export function RemoveAttachmentsTool() {
  const [file, setFile] = useState<string | null>(null);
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
    const out = await window.pdfEditor.saveFile(
      defaultSaveName(file, 'no-attachments'),
      undefined,
      file
    );
    if (!out) return;
    setBusy(true);
    try {
      const result = await window.pdfEditor.removeAttachments(file, out);
      setStatus({
        kind: 'ok',
        message:
          result.removed > 0
            ? `Removed ${result.removed} attachment(s).\n${result.outPath}`
            : `This PDF had no attachments. Saved a copy.\n${result.outPath}`,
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
      <button type="button" className="btn btn-primary" disabled={busy} onClick={run}>
        {busy ? 'Removing…' : 'Remove attachments & save'}
      </button>
      <StatusBox status={status} />
    </>
  );
}
