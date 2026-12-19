import { useState } from 'react';
import { FileChips, StatusBox } from './shared';
import type { Status } from './types';

export function SplitTool() {
  const [file, setFile] = useState<string | null>(null);
  const [mode, setMode] = useState<'each' | 'splits'>('splits');
  const [splits, setSplits] = useState<string[]>(['1-2', '3']);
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
    if (mode === 'splits' && !splits.some((s) => s.trim())) {
      setStatus({ kind: 'err', message: 'Add at least one split with pages or ranges.' });
      return;
    }
    const dir = await window.pdfEditor.saveDirectory();
    if (!dir) return;
    setBusy(true);
    try {
      const result = await window.pdfEditor.split(file, mode, dir, undefined, splits);
      setStatus({
        kind: 'ok',
        message: `Created ${result.files.length} file(s) in ${dir}`,
      });
      if (result.files[0]) window.pdfEditor.showItem(result.files[0]);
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
        <label htmlFor="split-mode">Split mode</label>
        <select
          id="split-mode"
          value={mode}
          onChange={(e) => setMode(e.target.value as 'each' | 'splits')}
        >
          <option value="each">Every page</option>
          <option value="splits">Multiple splits</option>
        </select>
      </div>
      {mode === 'splits' && (
        <>
          <p className="desc">
            Each split becomes one PDF. Use ranges like 1-3 and individual pages like 5. The same
            page can appear in more than one split.
          </p>
          <ol className="order-list">
            {splits.map((spec, i) => (
              <li key={i} className="order-item">
                <span className="order-num">{i + 1}</span>
                <input
                  className="split-input"
                  value={spec}
                  placeholder="e.g. 1-3,5,8"
                  aria-label={`Split ${i + 1} pages`}
                  onChange={(e) =>
                    setSplits((prev) => prev.map((v, idx) => (idx === i ? e.target.value : v)))
                  }
                />
                <button
                  type="button"
                  onClick={() => setSplits((prev) => prev.filter((_, idx) => idx !== i))}
                  disabled={splits.length === 1}
                >
                  ✕
                </button>
              </li>
            ))}
          </ol>
          <div className="row">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setSplits((prev) => [...prev, ''])}
            >
              Add split
            </button>
          </div>
        </>
      )}
      <button type="button" className="btn btn-primary" disabled={busy} onClick={run}>
        {busy ? 'Splitting…' : 'Split & save'}
      </button>
      <StatusBox status={status} />
    </>
  );
}
