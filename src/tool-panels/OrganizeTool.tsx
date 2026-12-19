import { useState } from 'react';
import { defaultSaveName, moveItem } from '../lib/paths';
import { FileChips, StatusBox } from './shared';
import type { Status } from './types';

export function OrganizeTool() {
  const [file, setFile] = useState<string | null>(null);
  const [order, setOrder] = useState<number[]>([]);
  const [previews, setPreviews] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  async function pick() {
    const paths = await window.pdfEditor.openFiles({ multi: false });
    if (!paths[0]) return;
    setFile(paths[0]);
    setStatus({ kind: 'info', message: 'Loading page previews…' });
    try {
      const info = await window.pdfEditor.getInfo(paths[0]);
      setOrder(Array.from({ length: info.pageCount }, (_, i) => i + 1));
      const shots = await window.pdfEditor.pagePreviews(paths[0], 0.9);
      const map: Record<number, string> = {};
      for (const shot of shots) map[shot.page] = shot.dataUrl;
      setPreviews(map);
      setStatus(null);
    } catch (e) {
      setStatus({ kind: 'err', message: String(e) });
    }
  }

  function remove(index: number) {
    setOrder((prev) => prev.filter((_, i) => i !== index));
  }

  async function run() {
    if (!file || !order.length) {
      setStatus({ kind: 'err', message: 'Select a PDF and keep at least one page.' });
      return;
    }
    const out = await window.pdfEditor.saveFile(defaultSaveName(file, 'organized'), undefined, file);
    if (!out) return;
    setBusy(true);
    try {
      const result = await window.pdfEditor.organize(file, out, order, []);
      setStatus({
        kind: 'ok',
        message: `Saved ${result.pageCount} pages.\n${result.outPath}`,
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
      {order.length > 0 && (
        <>
          <p className="desc">
            Drag previews to reorder. Original page number is on top; the new order number is at the
            bottom.
          </p>
          <div className="preview-grid">
            {order.map((page, i) => (
              <div
                key={`${page}-${i}`}
                className={`preview-card${dragIndex === i ? ' dragging' : ''}`}
                draggable
                onDragStart={() => setDragIndex(i)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIndex === null) return;
                  setOrder((prev) => moveItem(prev, dragIndex, i));
                  setDragIndex(null);
                }}
                onDragEnd={() => setDragIndex(null)}
                onPointerDown={(e) => {
                  if ((e.target as HTMLElement).closest('button')) return;
                  setDragIndex(i);
                }}
                onPointerOver={() => {
                  if (dragIndex === null || dragIndex === i) return;
                  setOrder((prev) => moveItem(prev, dragIndex, i));
                  setDragIndex(i);
                }}
                onPointerUp={() => setDragIndex(null)}
              >
                <div className="preview-orig">Page {page}</div>
                {previews[page] ? (
                  <img src={previews[page]} alt={`Original page ${page}`} />
                ) : (
                  <div className="preview-fallback">p{page}</div>
                )}
                <div className="preview-new">{i + 1}</div>
                <button type="button" className="preview-del" onClick={() => remove(i)} title="Delete page">
                  ✕
                </button>
              </div>
            ))}
          </div>
        </>
      )}
      <button type="button" className="btn btn-primary" disabled={busy} onClick={run}>
        {busy ? 'Saving…' : 'Save organized PDF'}
      </button>
      <StatusBox status={status} />
    </>
  );
}
