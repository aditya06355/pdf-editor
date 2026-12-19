import { useState } from 'react';
import type { ToolDef } from './tools';

type Status = { kind: 'ok' | 'err' | 'info'; message: string } | null;

function basename(p: string) {
  return p.replace(/\\/g, '/').split('/').pop() || p;
}

function fileStem(p: string) {
  const name = basename(p);
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(0, i) : name;
}

function defaultSaveName(
  source: string | string[] | null | undefined,
  feature: string,
  ext = 'pdf'
) {
  const first = Array.isArray(source) ? source[0] : source;
  if (!first) return `${feature}.${ext}`;
  return `${fileStem(first)}-${feature}.${ext}`;
}

function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function ToolWorkspace({ tool, onBack }: { tool: ToolDef; onBack: () => void }) {
  return (
    <div className="workspace">
      <div className="workspace-header">
        <div>
          <button type="button" className="back-btn" onClick={onBack}>
            ← All tools
          </button>
        </div>
      </div>
      <div className="panel">
        <h2>{tool.name}</h2>
        <p className="desc">{tool.description}</p>
        {tool.status === 'stub' ? <StubBody tool={tool} /> : <ReadyBody tool={tool} />}
      </div>
    </div>
  );
}

function StubBody({ tool }: { tool: ToolDef }) {
  return (
    <div className="stub-note">
      <strong>{tool.name}</strong> is listed for iLovePDF parity but is not implemented yet.
    </div>
  );
}

function ReadyBody({ tool }: { tool: ToolDef }) {
  switch (tool.id) {
    case 'merge':
      return <MergeTool />;
    case 'split':
      return <SplitTool />;
    case 'compress':
      return <CompressTool />;
    case 'rotate':
      return <RotateTool />;
    case 'organize':
      return <OrganizeTool />;
    case 'remove-bookmarks':
      return <RemoveBookmarksTool />;
    case 'remove-attachments':
      return <RemoveAttachmentsTool />;
    case 'pdf-to-images':
      return <PdfToImagesTool />;
    case 'images-to-pdf':
      return <ImagesToPdfTool />;
    case 'protect':
      return <ProtectTool />;
    case 'unlock':
      return <UnlockTool />;
    case 'watermark':
      return <WatermarkTool />;
    case 'page-numbers':
      return <PageNumbersTool />;
    case 'sign':
      return <SignTool />;
    case 'stamp':
      return <StampTool />;
    case 'annotate':
      return <AnnotateTool />;
    case 'crop':
      return <CropTool />;
    case 'redact':
      return <RedactTool />;
    case 'pdf-to-office':
      return <PdfToOfficeTool />;
    case 'office-to-pdf':
      return <OfficeToPdfTool />;
    default:
      return <div className="status err">Unknown tool.</div>;
  }
}

function StatusBox({ status }: { status: Status }) {
  if (!status) return null;
  return <div className={`status ${status.kind}`}>{status.message}</div>;
}

function FileChips({ files }: { files: string[] }) {
  if (!files.length) return null;
  return (
    <div className="row">
      {files.map((f) => (
        <div key={f} className="file-chip">
          <span title={f}>{basename(f)}</span>
        </div>
      ))}
    </div>
  );
}

function MergeTool() {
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

function SplitTool() {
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

function CompressTool() {
  const [file, setFile] = useState<string | null>(null);
  const [quality, setQuality] = useState(70);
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
    const out = await window.pdfEditor.saveFile(defaultSaveName(file, 'compressed'), undefined, file);
    if (!out) return;
    setBusy(true);
    try {
      const result = await window.pdfEditor.compress(file, out, quality);
      const pct = result.beforeBytes
        ? Math.round((1 - result.afterBytes / result.beforeBytes) * 100)
        : 0;
      setStatus({
        kind: 'ok',
        message: `Before: ${formatBytes(result.beforeBytes)} → After: ${formatBytes(result.afterBytes)} (${pct}% smaller).\nSaved: ${result.outPath}`,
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
        <label htmlFor="quality">Compression bias ({quality})</label>
        <input
          id="quality"
          type="range"
          min={40}
          max={100}
          value={quality}
          onChange={(e) => setQuality(Number(e.target.value))}
        />
      </div>
      <p className="desc">
        Offline compression rewrites the PDF with object streams and stripped metadata. Image-heavy
        PDFs may need a later recompression pass for larger savings.
      </p>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={run}>
        {busy ? 'Compressing…' : 'Compress & save'}
      </button>
      <StatusBox status={status} />
    </>
  );
}

function RotateTool() {
  const [file, setFile] = useState<string | null>(null);
  const [angle, setAngle] = useState(90);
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
    const out = await window.pdfEditor.saveFile(defaultSaveName(file, 'rotated'), undefined, file);
    if (!out) return;
    setBusy(true);
    try {
      const result = await window.pdfEditor.rotate(file, out, angle, 'all');
      setStatus({ kind: 'ok', message: `Rotated all pages by ${angle}°.\nSaved: ${result.outPath}` });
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
        <label htmlFor="angle">Rotation</label>
        <select id="angle" value={angle} onChange={(e) => setAngle(Number(e.target.value))}>
          <option value={90}>90° clockwise</option>
          <option value={180}>180°</option>
          <option value={270}>270° clockwise</option>
        </select>
      </div>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={run}>
        {busy ? 'Rotating…' : 'Rotate & save'}
      </button>
      <StatusBox status={status} />
    </>
  );
}

function OrganizeTool() {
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
      const shots = await window.pdfEditor.pagePreviews(paths[0], 0.28);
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

function PdfToImagesTool() {
  const [file, setFile] = useState<string | null>(null);
  const [format, setFormat] = useState<'png' | 'jpg'>('png');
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
    const dir = await window.pdfEditor.saveDirectory();
    if (!dir) return;
    setBusy(true);
    try {
      const result = await window.pdfEditor.pdfToImages(file, dir, format, 2);
      setStatus({
        kind: 'ok',
        message: `Exported ${result.files.length} file(s) to ${dir}`,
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
        <label htmlFor="fmt">Image format</label>
        <select id="fmt" value={format} onChange={(e) => setFormat(e.target.value as 'png' | 'jpg')}>
          <option value="png">PNG</option>
          <option value="jpg">JPG</option>
        </select>
      </div>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={run}>
        {busy ? 'Exporting…' : 'Export images'}
      </button>
      <StatusBox status={status} />
    </>
  );
}

function ImagesToPdfTool() {
  const [files, setFiles] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  async function pick() {
    const paths = await window.pdfEditor.openImages();
    if (paths.length) setFiles(paths);
  }

  async function run() {
    if (!files.length) {
      setStatus({ kind: 'err', message: 'Select at least one image.' });
      return;
    }
    const out = await window.pdfEditor.saveFile(defaultSaveName(files, 'pdf'), undefined, files[0]);
    if (!out) return;
    setBusy(true);
    try {
      const result = await window.pdfEditor.imagesToPdf(files, out);
      setStatus({
        kind: 'ok',
        message: `Created PDF with ${result.pageCount} pages.\n${result.outPath}`,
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
          Choose images
        </button>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={run}>
          {busy ? 'Building…' : 'Create PDF'}
        </button>
      </div>
      <FileChips files={files} />
      <StatusBox status={status} />
    </>
  );
}

function ProtectTool() {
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

function UnlockTool() {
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
      setStatus({ kind: 'err', message: 'Choose a PDF and enter its password.' });
      return;
    }
    const out = await window.pdfEditor.saveFile(defaultSaveName(file, 'unlocked'), undefined, file);
    if (!out) return;
    setBusy(true);
    try {
      const result = await window.pdfEditor.unlock(file, out, password);
      setStatus({ kind: 'ok', message: `Unlocked PDF saved.\n${result.outPath}` });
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
        <label htmlFor="upw">Current password</label>
        <input
          id="upw"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
        />
      </div>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={run}>
        {busy ? 'Unlocking…' : 'Unlock & save'}
      </button>
      <StatusBox status={status} />
    </>
  );
}

function WatermarkTool() {
  const [file, setFile] = useState<string | null>(null);
  const [text, setText] = useState('CONFIDENTIAL');
  const [opacity, setOpacity] = useState(0.25);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  async function pick() {
    const paths = await window.pdfEditor.openFiles({ multi: false });
    if (paths[0]) setFile(paths[0]);
  }

  async function run() {
    if (!file || !text.trim()) {
      setStatus({ kind: 'err', message: 'Choose a PDF and enter watermark text.' });
      return;
    }
    const out = await window.pdfEditor.saveFile(defaultSaveName(file, 'watermarked'), undefined, file);
    if (!out) return;
    setBusy(true);
    try {
      const result = await window.pdfEditor.watermark(file, out, text, { opacity, fontSize: 52 });
      setStatus({ kind: 'ok', message: `Watermark applied.\n${result.outPath}` });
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
        <label htmlFor="wm">Watermark text</label>
        <input id="wm" value={text} onChange={(e) => setText(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="op">Opacity ({opacity.toFixed(2)})</label>
        <input
          id="op"
          type="range"
          min={0.05}
          max={0.8}
          step={0.05}
          value={opacity}
          onChange={(e) => setOpacity(Number(e.target.value))}
        />
      </div>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={run}>
        {busy ? 'Applying…' : 'Apply watermark'}
      </button>
      <StatusBox status={status} />
    </>
  );
}

function PageNumbersTool() {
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

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function SignTool() {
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

function StampTool() {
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

function CropTool() {
  const [file, setFile] = useState<string | null>(null);
  const [margin, setMargin] = useState(36);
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
    const out = await window.pdfEditor.saveFile(defaultSaveName(file, 'cropped'), undefined, file);
    if (!out) return;
    setBusy(true);
    try {
      const result = await window.pdfEditor.crop(file, out, { margin, pages: 'all' });
      setStatus({
        kind: 'ok',
        message: `Cropped ${result.pageCount} page(s) with ${margin}pt margins.\n${result.outPath}`,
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
        <label htmlFor="crop-m">Margin inset (points) — {margin}pt ≈ {(margin / 72).toFixed(2)} in</label>
        <input
          id="crop-m"
          type="range"
          min={12}
          max={96}
          value={margin}
          onChange={(e) => setMargin(Number(e.target.value))}
        />
      </div>
      <p className="desc">Sets each page CropBox, trimming equal margins from all sides.</p>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={run}>
        {busy ? 'Cropping…' : 'Crop & save'}
      </button>
      <StatusBox status={status} />
    </>
  );
}

function RedactTool() {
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

function PdfToOfficeTool() {
  const [file, setFile] = useState<string | null>(null);
  const [format, setFormat] = useState<'docx' | 'xlsx' | 'pptx'>('docx');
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
    const filters =
      format === 'docx'
        ? [{ name: 'Word', extensions: ['docx'] }]
        : format === 'xlsx'
          ? [{ name: 'Excel', extensions: ['xlsx'] }]
          : [{ name: 'PowerPoint', extensions: ['pptx'] }];
    const officeFeature = format === 'docx' ? 'word' : format === 'xlsx' ? 'excel' : 'ppt';
    const out = await window.pdfEditor.saveFile(defaultSaveName(file, officeFeature, format), filters, file);
    if (!out) return;
    setBusy(true);
    try {
      const result = await window.pdfEditor.pdfToOffice(file, out, format);
      setStatus({
        kind: 'ok',
        message: `Exported (${result.detail}).\n${result.outPath}\nBest-effort offline conversion — layout may differ from the PDF.`,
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
        <label htmlFor="fmt-off">Output format</label>
        <select
          id="fmt-off"
          value={format}
          onChange={(e) => setFormat(e.target.value as 'docx' | 'xlsx' | 'pptx')}
        >
          <option value="docx">Word (.docx) — text/layout reconstruction</option>
          <option value="xlsx">Excel (.xlsx) — text lines as rows</option>
          <option value="pptx">PowerPoint (.pptx) — one slide image per page</option>
        </select>
      </div>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={run}>
        {busy ? 'Converting…' : 'Convert & save'}
      </button>
      <StatusBox status={status} />
    </>
  );
}

function OfficeToPdfTool() {
  const [file, setFile] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  async function pick() {
    const paths = await window.pdfEditor.openOffice();
    if (paths[0]) setFile(paths[0]);
  }

  async function run() {
    if (!file) {
      setStatus({ kind: 'err', message: 'Select a DOCX, XLSX, or PPTX file.' });
      return;
    }
    const out = await window.pdfEditor.saveFile(defaultSaveName(file, 'pdf'), undefined, file);
    if (!out) return;
    setBusy(true);
    try {
      const result = await window.pdfEditor.officeToPdf(file, out);
      setStatus({
        kind: 'ok',
        message: `Created ${result.pageCount} page(s) (${result.detail}).\n${result.outPath}`,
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
          Choose Office file
        </button>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={run}>
          {busy ? 'Converting…' : 'Convert to PDF'}
        </button>
      </div>
      <FileChips files={file ? [file] : []} />
      <p className="desc">
        DOCX uses text extraction; XLSX dumps the first sheet; PPTX embeds media images as pages. For
        pixel-perfect Office conversion, install LibreOffice later.
      </p>
      <StatusBox status={status} />
    </>
  );
}

function AnnotateTool() {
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

function RemoveBookmarksTool() {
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
    const out = await window.pdfEditor.saveFile(defaultSaveName(file, 'no-bookmarks'), undefined, file);
    if (!out) return;
    setBusy(true);
    try {
      const result = await window.pdfEditor.removeBookmarks(file, out);
      setStatus({
        kind: 'ok',
        message: result.removed
          ? `Bookmarks removed.\n${result.outPath}`
          : `This PDF had no bookmarks. Saved a copy.\n${result.outPath}`,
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
        {busy ? 'Removing…' : 'Remove bookmarks & save'}
      </button>
      <StatusBox status={status} />
    </>
  );
}

function RemoveAttachmentsTool() {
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
