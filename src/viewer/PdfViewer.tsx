import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { basename, defaultSaveName } from '../lib/paths';
import { OutlineList } from './OutlineList';
import { PdfPage } from './PdfPage';
import { destToPage, pdfjsLib, viewerAssetUrl, type OutlineNode } from './pdfjs';
import type { CommentItem, FitMode, HighlightMark, Sidebar } from './types';
import './viewer.css';

function asBytes(data: Uint8Array | ArrayBuffer | { data?: number[] }) {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (data && Array.isArray((data as { data?: number[] }).data)) {
    return Uint8Array.from((data as { data: number[] }).data);
  }
  return new Uint8Array(data as ArrayBuffer);
}

export function PdfViewer({ onBack }: { onBack: () => void }) {
  const [filePath, setFilePath] = useState<string | null>(null);
  const [pdf, setPdf] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [page, setPage] = useState(1);
  const [scale, setScale] = useState(1.15);
  const [fit, setFit] = useState<FitMode>('width');
  const [rotation, setRotation] = useState(0);
  const [sidebar, setSidebar] = useState<Sidebar>('thumbs');
  const [outline, setOutline] = useState<OutlineNode[]>([]);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [query, setQuery] = useState('');
  const [findOpen, setFindOpen] = useState(false);
  const [matches, setMatches] = useState<number[]>([]);
  const [matchIndex, setMatchIndex] = useState(0);
  const [password, setPassword] = useState('');
  const [needPassword, setNeedPassword] = useState(false);
  const [status, setStatus] = useState('Open a PDF to start reading.');
  const [highlights, setHighlights] = useState<HighlightMark[]>([]);
  const [thumbs, setThumbs] = useState<Record<number, string>>({});
  const stageRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const pendingPath = useRef<string | null>(null);

  const title = filePath ? basename(filePath) : 'PDF viewer';

  const openPath = useCallback(async (path: string, pwd?: string) => {
    setStatus('Opening…');
    setNeedPassword(false);
    try {
      const raw = await window.pdfEditor.readFile(path);
      const loading = pdfjsLib.getDocument({
        data: asBytes(raw),
        password: pwd,
        cMapUrl: viewerAssetUrl('cmaps'),
        cMapPacked: true,
        standardFontDataUrl: viewerAssetUrl('standard_fonts'),
      });
      const doc = await loading.promise;
      setPdf(doc);
      setFilePath(path);
      setPageCount(doc.numPages);
      setPage(1);
      setHighlights([]);
      setThumbs({});
      const tree = ((await doc.getOutline()) || []) as OutlineNode[];
      setOutline(tree);
      const found: CommentItem[] = [];
      for (let i = 1; i <= doc.numPages; i++) {
        const p = await doc.getPage(i);
        const annots = await p.getAnnotations();
        for (const a of annots as Array<{
          subtype?: string;
          contents?: string;
          contentsObj?: { str?: string };
        }>) {
          if (!a.subtype || a.subtype === 'Link') continue;
          found.push({
            page: i,
            subtype: a.subtype,
            contents: a.contents || a.contentsObj?.str || '',
          });
        }
      }
      setComments(found);
      setStatus(`${basename(path)} · ${doc.numPages} page(s)`);
    } catch (err) {
      const message = String(err);
      if (/password/i.test(message) || (err as { name?: string }).name === 'PasswordException') {
        pendingPath.current = path;
        setPdf(null);
        setFilePath(path);
        setPageCount(0);
        setNeedPassword(true);
        setStatus('This PDF is password-protected.');
        return;
      }
      setStatus(message);
    }
  }, []);

  async function pickAndOpen() {
    const paths = await window.pdfEditor.openFiles({ multi: false });
    if (paths[0]) await openPath(paths[0]);
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        void pickAndOpen();
      } else if (e.ctrlKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFindOpen(true);
      } else if (e.ctrlKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        void window.pdfEditor.print();
      } else if (e.key === 'F11') {
        e.preventDefault();
        void window.pdfEditor.setFullScreen();
      } else if (e.key === 'Escape') {
        void window.pdfEditor.setFullScreen(false);
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        setPage((n) => Math.min(pageCount || 1, n + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        setPage((n) => Math.max(1, n - 1));
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pageCount]);

  useEffect(() => {
    const el = pageRefs.current[page];
    el?.scrollIntoView({ block: 'start' });
  }, [page, pdf, scale, rotation, fit]);

  useEffect(() => {
    if (!pdf) return;
    let cancelled = false;
    (async () => {
      const next: Record<number, string> = {};
      for (let i = 1; i <= pdf.numPages; i++) {
        const p = await pdf.getPage(i);
        const viewport = p.getViewport({ scale: 0.28, rotation });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        await p.render({ canvasContext: ctx, viewport }).promise;
        next[i] = canvas.toDataURL('image/png');
        if (cancelled) return;
      }
      if (!cancelled) setThumbs(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [pdf, rotation]);

  async function runFind(nextQuery = query) {
    if (!pdf || !nextQuery.trim()) {
      setMatches([]);
      return;
    }
    const hits: number[] = [];
    const q = nextQuery.toLowerCase();
    for (let i = 1; i <= pdf.numPages; i++) {
      const text = await (await pdf.getPage(i)).getTextContent();
      const hay = text.items.map((item) => ('str' in item ? item.str : '')).join(' ').toLowerCase();
      if (hay.includes(q)) hits.push(i);
    }
    setMatches(hits);
    setMatchIndex(0);
    if (hits[0]) setPage(hits[0]);
    setStatus(hits.length ? `${hits.length} page(s) contain “${nextQuery}”` : `No matches for “${nextQuery}”`);
  }

  function zoomBy(delta: number) {
    setFit('custom');
    setScale((s) => Math.min(4, Math.max(0.4, Math.round((s + delta) * 100) / 100)));
  }

  async function saveHighlights() {
    if (!filePath || !highlights.length) {
      setStatus('Select text and add a highlight first.');
      return;
    }
    const out = await window.pdfEditor.saveFile(defaultSaveName(filePath, 'highlighted'), undefined, filePath);
    if (!out) return;
    const result = await window.pdfEditor.addHighlights(filePath, out, highlights);
    setStatus(`Saved ${result.count} highlight(s) to ${result.outPath}`);
    window.pdfEditor.showItem(result.outPath);
  }

  function highlightSelection() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
      setStatus('Select text on a page, then click Highlight.');
      return;
    }
    const range = sel.getRangeAt(0);
    const rects = Array.from(range.getClientRects());
    const added: HighlightMark[] = [];
    for (const rect of rects) {
      const pageEl = (range.startContainer.parentElement || range.startContainer).parentElement?.closest(
        '.pdf-page'
      ) as HTMLElement | null;
      const host =
        pageEl ||
        (document.elementFromPoint(rect.left + 1, rect.top + 1)?.closest('.pdf-page') as HTMLElement | null);
      if (!host) continue;
      const pageNo = Number(host.dataset.page || '0');
      const box = host.getBoundingClientRect();
      const canvas = host.querySelector('canvas');
      if (!canvas || !pageNo) continue;
      const scaleX = canvas.width / box.width;
      const scaleY = canvas.height / box.height;
      const pdfWidth = Number(host.dataset.pdfWidth) || 0;
      const pdfHeight = Number(host.dataset.pdfHeight) || 0;
      added.push({
        page: pageNo,
        x: ((rect.left - box.left) / box.width) * pdfWidth,
        y: ((box.bottom - rect.bottom) / box.height) * pdfHeight,
        width: (rect.width / box.width) * pdfWidth,
        height: (rect.height / box.height) * pdfHeight,
      });
    }
    if (!added.length) {
      setStatus('Could not map the selection onto the page.');
      return;
    }
    setHighlights((prev) => [...prev, ...added]);
    setStatus(`Added ${added.length} highlight mark(s). Save a copy to keep them.`);
  }

  const pages = useMemo(() => Array.from({ length: pageCount }, (_, i) => i + 1), [pageCount]);

  return (
    <div className="viewer">
      <div className="viewer-toolbar">
        <button type="button" className="back-btn" onClick={onBack}>
          ← All tools
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => void pickAndOpen()}>
          Open
        </button>
        <button
          type="button"
          className={`icon-btn${sidebar === 'thumbs' ? ' active' : ''}`}
          onClick={() => setSidebar((s) => (s === 'thumbs' ? null : 'thumbs'))}
        >
          Thumbnails
        </button>
        <button
          type="button"
          className={`icon-btn${sidebar === 'outline' ? ' active' : ''}`}
          onClick={() => setSidebar((s) => (s === 'outline' ? null : 'outline'))}
        >
          Bookmarks
        </button>
        <button
          type="button"
          className={`icon-btn${sidebar === 'comments' ? ' active' : ''}`}
          onClick={() => setSidebar((s) => (s === 'comments' ? null : 'comments'))}
        >
          Comments
        </button>
        <button type="button" className="icon-btn" onClick={() => setPage((n) => Math.max(1, n - 1))}>
          Prev
        </button>
        <div className="viewer-pagebox">
          <input
            aria-label="Page number"
            value={page}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (n >= 1 && n <= pageCount) setPage(n);
            }}
          />
          <span>/ {pageCount || 0}</span>
        </div>
        <button type="button" className="icon-btn" onClick={() => setPage((n) => Math.min(pageCount || 1, n + 1))}>
          Next
        </button>
        <button type="button" className="icon-btn" onClick={() => zoomBy(-0.1)}>
          −
        </button>
        <span>{Math.round(scale * 100)}%</span>
        <button type="button" className="icon-btn" onClick={() => zoomBy(0.1)}>
          +
        </button>
        <button
          type="button"
          className={`icon-btn${fit === 'width' ? ' active' : ''}`}
          onClick={() => setFit('width')}
        >
          Fit width
        </button>
        <button
          type="button"
          className={`icon-btn${fit === 'page' ? ' active' : ''}`}
          onClick={() => setFit('page')}
        >
          Fit page
        </button>
        <button
          type="button"
          className={`icon-btn${fit === 'actual' ? ' active' : ''}`}
          onClick={() => {
            setFit('actual');
            setScale(1);
          }}
        >
          Actual size
        </button>
        <button type="button" className="icon-btn" onClick={() => setRotation((r) => (r + 270) % 360)}>
          Rotate left
        </button>
        <button type="button" className="icon-btn" onClick={() => setRotation((r) => (r + 90) % 360)}>
          Rotate right
        </button>
        <button type="button" className="icon-btn" onClick={() => setFindOpen(true)}>
          Find
        </button>
        <button type="button" className="icon-btn" onClick={highlightSelection}>
          Highlight
        </button>
        <button type="button" className="icon-btn" onClick={() => void saveHighlights()}>
          Save highlights
        </button>
        <button type="button" className="icon-btn" onClick={() => void window.pdfEditor.print()}>
          Print
        </button>
        <button type="button" className="icon-btn" onClick={() => void window.pdfEditor.setFullScreen()}>
          Full screen
        </button>
      </div>
      {findOpen && (
        <div className="viewer-toolbar">
          <div className="viewer-find">
            <input
              autoFocus
              aria-label="Find text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void runFind();
              }}
              placeholder="Find in document"
            />
            <button
              type="button"
              className="icon-btn"
              onClick={() => {
                const typed =
                  (document.querySelector('[aria-label="Find text"]') as HTMLInputElement | null)?.value ||
                  query;
                void runFind(typed);
              }}
            >
              Find
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => {
                if (!matches.length) return;
                const next = (matchIndex + 1) % matches.length;
                setMatchIndex(next);
                setPage(matches[next]);
              }}
            >
              Next match
            </button>
            <span>
              {matches.length ? `${matchIndex + 1} / ${matches.length}` : '0 / 0'}
            </span>
          </div>
        </div>
      )}
      <div className="viewer-body">
        {sidebar && pdf && (
          <aside className="viewer-sidebar">
            {sidebar === 'thumbs' &&
              pages.map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`thumb${n === page ? ' active' : ''}`}
                  onClick={() => setPage(n)}
                >
                  {thumbs[n] ? <img src={thumbs[n]} alt={`Page ${n}`} /> : <div>Page {n}</div>}
                  <span>{n}</span>
                </button>
              ))}
            {sidebar === 'outline' &&
              (outline.length ? (
                <OutlineList
                  nodes={outline}
                  onJump={async (dest) => {
                    if (!pdf) return;
                    const n = await destToPage(pdf, dest);
                    if (n) setPage(n);
                  }}
                />
              ) : (
                <p className="comment-item">No bookmarks in this PDF.</p>
              ))}
            {sidebar === 'comments' &&
              (comments.length ? (
                comments.map((c, i) => (
                  <button
                    key={`${c.page}-${i}`}
                    type="button"
                    className="outline-item"
                    onClick={() => setPage(c.page)}
                  >
                    p{c.page} · {c.subtype}
                    {c.contents ? ` — ${c.contents}` : ''}
                  </button>
                ))
              ) : (
                <p className="comment-item">No comments or markup annotations.</p>
              ))}
          </aside>
        )}
        <div
          className="viewer-stage"
          ref={stageRef}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const dropped = e.dataTransfer.files[0] as File & { path?: string };
            if (dropped?.path) void openPath(dropped.path);
          }}
        >
          {!pdf && (
            <div className="viewer-empty">
              <h2>{title}</h2>
              <p>Open a PDF to read, search, print, and mark it up. Files stay on this PC.</p>
              {needPassword && (
                <div className="viewer-password">
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                  />
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => pendingPath.current && void openPath(pendingPath.current, password)}
                  >
                    Unlock
                  </button>
                </div>
              )}
              <button type="button" className="btn btn-primary" onClick={() => void pickAndOpen()}>
                Open PDF
              </button>
            </div>
          )}
          {pdf &&
            pages.map((n) => (
              <PdfPage
                key={`${n}-${rotation}-${fit}-${fit === 'custom' ? scale : 'fit'}`}
                pdf={pdf}
                pageNumber={n}
                scale={scale}
                fit={fit}
                rotation={rotation}
                stageWidth={stageRef.current?.clientWidth || 800}
                stageHeight={stageRef.current?.clientHeight || 700}
                query={query}
                highlights={highlights.filter((h) => h.page === n)}
                onScale={(next) => {
                  if (fit !== 'custom') setScale(next);
                }}
                hostRef={(el) => {
                  pageRefs.current[n] = el;
                }}
              />
            ))}
        </div>
      </div>
      <div className="viewer-status">{status}</div>
    </div>
  );
}
