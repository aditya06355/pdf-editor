import { useState } from 'react';
import { basename, defaultSaveName, moveItem } from '../lib/paths';
import { StatusBox } from './shared';
import type { Status } from './types';

export function MergeTool() {
  const [files, setFiles] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  async function pick() {
    const paths = await window.pdfEditor.openFiles({ multi: true });
    if (paths.length) setFiles((prev) => [...prev, ...paths]);
  }

  async function run() {
    if (files.length < 2) {
      setStatus({ kind: 'err', message: 'Select at least two PDF files.' });
      return;
    }
    const out = await window.pdfEditor.saveFile(defaultSaveName(files, 'merged'), undefined, files[0]);
    if (!out) return;
    setBusy(true);
    setStatus(null);
    try {
      const result = await window.pdfEditor.merge(files, out);
      setStatus({
        kind: 'ok',
        message: `Merged ${files.length} files into ${result.pageCount} pages.\nSaved: ${result.outPath}`,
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
          Choose PDFs
        </button>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={run}>
          {busy ? 'Merging…' : 'Merge & save'}
        </button>
      </div>
      {files.length > 0 && (
        <ol className="order-list">
          {files.map((file, i) => (
            <li
              key={`${file}-${i}`}
              className={`order-item${dragIndex === i ? ' dragging' : ''}`}
              draggable
              onDragStart={() => setDragIndex(i)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragIndex === null) return;
                setFiles((prev) => moveItem(prev, dragIndex, i));
                setDragIndex(null);
              }}
              onDragEnd={() => setDragIndex(null)}
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).closest('button')) return;
                setDragIndex(i);
              }}
              onPointerOver={() => {
                if (dragIndex === null || dragIndex === i) return;
                setFiles((prev) => moveItem(prev, dragIndex, i));
                setDragIndex(i);
              }}
              onPointerUp={() => setDragIndex(null)}
            >
              <span className="order-num">{i + 1}</span>
              <span className="order-name" title={file}>
                {basename(file)}
              </span>
              <button type="button" onClick={() => setFiles((prev) => moveItem(prev, i, i - 1))} disabled={i === 0}>
                ↑
              </button>
              <button
                type="button"
                onClick={() => setFiles((prev) => moveItem(prev, i, i + 1))}
                disabled={i === files.length - 1}
              >
                ↓
              </button>
              <button type="button" onClick={() => setFiles((prev) => prev.filter((_, idx) => idx !== i))}>
                ✕
              </button>
            </li>
          ))}
        </ol>
      )}
      <p className="desc">Drag a row or use the arrows to set merge order. Files merge top to bottom.</p>
      <StatusBox status={status} />
    </>
  );
}
