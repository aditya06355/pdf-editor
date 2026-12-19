import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { basename, defaultSaveName } from '../lib/paths';
import { normalizeAttachments } from './attachments';
import { asBytes } from './bytes';
import { collectFormValues } from './forms';
import { selectionMarkups } from './markup';
import { PdfPage } from './PdfPage';
import { pdfjsLib, viewerAssetUrl, type OutlineNode } from './pdfjs';
import type {
  AttachmentItem,
  CommentItem,
  CommentTool,
  FitMode,
  LayerItem,
  Markup,
  Sidebar,
  SignatureItem,
  ViewMode,
} from './types';
import { ViewerSidebar } from './ViewerSidebar';
import './viewer.css';

export function PdfViewer({ onBack }: { onBack: () => void }) {
  const [filePath, setFilePath] = useState<string | null>(null);
  const [pdf, setPdf] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [page, setPage] = useState(1);
  const [scale, setScale] = useState(1.15);
  const [fit, setFit] = useState<FitMode>('width');
  const [rotation, setRotation] = useState(0);
  const [viewMode, setViewMode] = useState<ViewMode>('continuous');
  const [sidebar, setSidebar] = useState<Sidebar>('thumbs');
  const [outline, setOutline] = useState<OutlineNode[]>([]);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [layers, setLayers] = useState<LayerItem[]>([]);
  const [signatures, setSignatures] = useState<SignatureItem[]>([]);
  const [optionalContent, setOptionalContent] = useState<unknown>(null);
  const [layerTick, setLayerTick] = useState(0);
  const [query, setQuery] = useState('');
  const [findOpen, setFindOpen] = useState(false);
  const [matches, setMatches] = useState<number[]>([]);
  const [matchIndex, setMatchIndex] = useState(0);
  const [password, setPassword] = useState('');
  const [needPassword, setNeedPassword] = useState(false);
  const [status, setStatus] = useState('Open a PDF to start reading.');
  const [markups, setMarkups] = useState<Markup[]>([]);
  const [tool, setTool] = useState<CommentTool>('select');
  const [thumbs, setThumbs] = useState<Record<number, string>>({});
  const [recent, setRecent] = useState<string[]>([]);
  const [properties, setProperties] = useState<Record<string, string> | null>(null);
  const [placeKind, setPlaceKind] = useState<'note' | 'textbox' | null>(null);
  const [placePage, setPlacePage] = useState(1);
  const [placeX, setPlaceX] = useState(0);
  const [placeY, setPlaceY] = useState(0);
  const [placeText, setPlaceText] = useState('');
  const [formValues, setFormValues] = useState<Record<string, string | boolean>>({});
  const [stageSize, setStageSize] = useState({ width: 800, height: 700 });
  const [printOpen, setPrintOpen] = useState(false);
  const [printPages, setPrintPages] = useState<'all' | 'current' | 'range'>('all');
  const [printRange, setPrintRange] = useState('1');
  const [printLandscape, setPrintLandscape] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const findPanelRef = useRef<HTMLDivElement>(null);
  const printPanelRef = useRef<HTMLDivElement>(null);
  const placePanelRef = useRef<HTMLDivElement>(null);
  const propsPanelRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const hostRefs = useRef<Record<number, (el: HTMLDivElement | null) => void>>({});
  const pendingPath = useRef<string | null>(null);

  const hostRefFor = useCallback((n: number) => {
    if (!hostRefs.current[n]) {
      hostRefs.current[n] = (el) => {
        pageRefs.current[n] = el;
      };
    }
    return hostRefs.current[n];
  }, []);

  const title = filePath ? basename(filePath) : 'PDF viewer';

  const refreshRecent = useCallback(async () => {
    setRecent(await window.pdfEditor.listRecent());
  }, []);

  useEffect(() => {
    void refreshRecent();
  }, [refreshRecent]);

  const openPath = useCallback(
    async (path: string, pwd?: string) => {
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
        setMarkups([]);
        setFormValues({});
        setThumbs({});
        setRecent(await window.pdfEditor.addRecent(path));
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
            fieldType?: string;
            fieldName?: string;
          }>) {
            if (!a.subtype || a.subtype === 'Link' || a.subtype === 'Widget') continue;
            found.push({
              page: i,
              subtype: a.subtype,
              contents: a.contents || a.contentsObj?.str || '',
            });
          }
        }
        setComments(found);
        try {
          const fromPdfjs = normalizeAttachments(await doc.getAttachments());
          if (fromPdfjs.length) setAttachments(fromPdfjs);
          else setAttachments(await window.pdfEditor.listAttachments(path));
        } catch {
          try {
            setAttachments(await window.pdfEditor.listAttachments(path));
          } catch {
            setAttachments([]);
          }
        }
        try {
          const fromAnnots: SignatureItem[] = [];
          for (let i = 1; i <= doc.numPages; i++) {
            const annots = await (await doc.getPage(i)).getAnnotations();
            for (const a of annots as Array<{ fieldType?: string; fieldName?: string }>) {
              if (a.fieldType === 'Sig') fromAnnots.push({ name: a.fieldName || 'Signature', page: i });
            }
          }
          if (fromAnnots.length) setSignatures(fromAnnots);
          else setSignatures(await window.pdfEditor.listSignatures(path));
        } catch {
          try {
            setSignatures(await window.pdfEditor.listSignatures(path));
          } catch {
            setSignatures([]);
          }
        }
        try {
          const config = await doc.getOptionalContentConfig();
          const groups = config.getGroups() || {};
          const nextLayers: LayerItem[] = Object.keys(groups).map((id) => ({
            id,
            name: groups[id]?.name || id,
            visible: !!config.isVisible(id),
          }));
          setOptionalContent(config);
          setLayers(nextLayers);
        } catch {
          setOptionalContent(null);
          setLayers([]);
        }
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
    },
    []
  );

  async function pickAndOpen() {
    const paths = await window.pdfEditor.openFiles({ multi: false });
    if (paths[0]) await openPath(paths[0]);
  }

  const jumpTo = useCallback((n: number) => {
    setPage(n);
  }, []);

  const handleScale = useCallback((next: number) => {
    setScale((current) => (Math.abs(current - next) > 0.005 ? next : current));
  }, []);

  const handleFormChange = useCallback((name: string, value: string | boolean) => {
    setFormValues((prev) => (prev[name] === value ? prev : { ...prev, [name]: value }));
  }, []);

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
        setPrintOpen(true);
      } else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void saveAs();
      } else if (e.ctrlKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void saveCopy();
      } else if (e.key === 'F11') {
        e.preventDefault();
        void window.pdfEditor.setFullScreen();
      } else if (e.key === 'Escape') {
        void window.pdfEditor.setFullScreen(false);
        setPrintOpen(false);
        setProperties(null);
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        setPage((n) => Math.min(pageCount || 1, n + (viewMode === 'two' ? 2 : 1)));
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        setPage((n) => Math.max(1, n - (viewMode === 'two' ? 2 : 1)));
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pageCount, viewMode, filePath, markups]);

  useEffect(() => {
    const el = pageRefs.current[page];
    el?.scrollIntoView({ block: 'start' });
  }, [page, pdf, scale, rotation, fit, viewMode]);

  useEffect(() => {
    if (findOpen) findPanelRef.current?.scrollIntoView({ block: 'nearest' });
  }, [findOpen]);

  useEffect(() => {
    if (printOpen) printPanelRef.current?.scrollIntoView({ block: 'nearest' });
  }, [printOpen]);

  useEffect(() => {
    if (placeKind) placePanelRef.current?.scrollIntoView({ block: 'nearest' });
  }, [placeKind]);

  useEffect(() => {
    if (properties) propsPanelRef.current?.scrollIntoView({ block: 'nearest' });
  }, [properties]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const sync = () => {
      const width = el.clientWidth;
      const height = el.clientHeight;
      setStageSize((prev) =>
        Math.abs(prev.width - width) < 2 && Math.abs(prev.height - height) < 2 ? prev : { width, height }
      );
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    return () => observer.disconnect();
  }, [pdf, sidebar]);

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

  function applySelection(kind: 'highlight' | 'underline' | 'strike') {
    const added = selectionMarkups(kind);
    if (!added.length) {
      setStatus('Select text on a page, then apply the comment tool.');
      return;
    }
    setMarkups((prev) => [...prev, ...added]);
    setStatus(`Added ${added.length} ${kind} mark(s). Save a copy to keep them.`);
  }

  function highlightSelection() {
    applySelection('highlight');
  }

  async function saveHighlights() {
    await saveEdited('highlighted');
  }

  async function saveCopy() {
    if (!filePath) {
      setStatus('Open a PDF first.');
      return;
    }
    const out = await window.pdfEditor.saveFile(defaultSaveName(filePath, 'copy'), undefined, filePath);
    if (!out) return;
    const result = await window.pdfEditor.copyPdf(filePath, out);
    setStatus(`Saved a copy to ${result.outPath}`);
    window.pdfEditor.showItem(result.outPath);
  }

  async function saveAs() {
    await saveEdited('edited');
  }

  async function saveEdited(feature: string) {
    if (!filePath) {
      setStatus('Open a PDF first.');
      return;
    }
    const merged: Record<string, string | boolean> = {};
    for (const item of collectFormValues()) merged[item.name] = item.value;
    Object.assign(merged, formValues);
    const savedForms = Object.entries(merged).map(([name, value]) => ({ name, value }));
    if (!markups.length && !savedForms.length) {
      const out = await window.pdfEditor.saveFile(defaultSaveName(filePath, feature), undefined, filePath);
      if (!out) return;
      const result = await window.pdfEditor.copyPdf(filePath, out);
      setStatus(`Saved ${result.outPath}`);
      window.pdfEditor.showItem(result.outPath);
      return;
    }
    const out = await window.pdfEditor.saveFile(defaultSaveName(filePath, feature), undefined, filePath);
    if (!out) return;
    const result = await window.pdfEditor.saveViewerEdits(filePath, out, markups, savedForms);
    setStatus(`Saved ${result.markups} markup(s) and ${result.fields} form field(s) to ${result.outPath}`);
    window.pdfEditor.showItem(result.outPath);
  }

  async function showProperties() {
    if (!filePath) return;
    const info = await window.pdfEditor.documentProperties(filePath);
    let title = info.title;
    let author = info.author;
    let subject = info.subject;
    let keywords = info.keywords;
    let creator = info.creator;
    let producer = info.producer;
    if (pdf) {
      try {
        const meta = await pdf.getMetadata();
        const bag = (meta?.info || {}) as Record<string, string>;
        title = title || bag.Title;
        author = author || bag.Author;
        subject = subject || bag.Subject;
        keywords = keywords || bag.Keywords;
        creator = creator || bag.Creator;
        producer = producer || bag.Producer;
      } catch {
        /* disk metadata is enough */
      }
    }
    setProperties({
      Name: info.fileName,
      Pages: String(pdf?.numPages || info.pageCount),
      Size: `${info.fileSize} bytes`,
      Title: title || '—',
      Author: author || '—',
      Subject: subject || '—',
      Keywords: keywords || '—',
      Creator: creator || '—',
      Producer: producer || '—',
      Created: info.creationDate || '—',
      Modified: info.modificationDate || '—',
      Encrypted: info.encrypted ? 'Yes' : 'No',
    });
  }

  async function runPrint() {
    const ranges =
      printPages === 'current'
        ? [{ from: page - 1, to: page - 1 }]
        : printPages === 'range'
          ? printRange
              .split(',')
              .map((part) => {
                const [a, b] = part.split('-').map((n) => Number(n.trim()));
                if (!a) return null;
                return { from: a - 1, to: (b || a) - 1 };
              })
              .filter((r): r is { from: number; to: number } => !!r)
          : undefined;
    await window.pdfEditor.print({
      landscape: printLandscape,
      printBackground: true,
      pageRanges: ranges,
    });
    setPrintOpen(false);
  }

  const pages = useMemo(() => Array.from({ length: pageCount }, (_, i) => i + 1), [pageCount]);
  const visiblePages = useMemo(() => {
    if (viewMode === 'single') return [page];
    if (viewMode === 'two') return page < pageCount ? [page, page + 1] : [page];
    return pages;
  }, [viewMode, page, pageCount, pages]);

  return (
    <div className="viewer">
      <div className="viewer-body">
        <aside className="viewer-rail viewer-toolbar">
        <button type="button" className="back-btn" onClick={onBack}>
          ← All tools
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => void pickAndOpen()}>
          Open
        </button>
        <button type="button" className="icon-btn" onClick={() => void saveCopy()} disabled={!filePath}>
          Save a copy
        </button>
        <button type="button" className="icon-btn" onClick={() => void saveAs()} disabled={!filePath}>
          Save As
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
        <button
          type="button"
          className={`icon-btn${sidebar === 'attachments' ? ' active' : ''}`}
          onClick={() => setSidebar((s) => (s === 'attachments' ? null : 'attachments'))}
        >
          Attachments
        </button>
        <button
          type="button"
          className={`icon-btn${sidebar === 'layers' ? ' active' : ''}`}
          onClick={() => setSidebar((s) => (s === 'layers' ? null : 'layers'))}
        >
          Layers
        </button>
        <button
          type="button"
          className={`icon-btn${sidebar === 'signatures' ? ' active' : ''}`}
          onClick={() => setSidebar((s) => (s === 'signatures' ? null : 'signatures'))}
        >
          Signatures
        </button>
        <button type="button" className="icon-btn" onClick={() => setPage((n) => Math.max(1, n - (viewMode === 'two' ? 2 : 1)))}>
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
        <button
          type="button"
          className="icon-btn"
          onClick={() => setPage((n) => Math.min(pageCount || 1, n + (viewMode === 'two' ? 2 : 1)))}
        >
          Next
        </button>
        <button type="button" className={`icon-btn${fit === 'width' ? ' active' : ''}`} onClick={() => setFit('width')}>
          Fit width
        </button>
        <button type="button" className={`icon-btn${fit === 'page' ? ' active' : ''}`} onClick={() => setFit('page')}>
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
        <button
          type="button"
          className={`icon-btn${viewMode === 'continuous' ? ' active' : ''}`}
          onClick={() => setViewMode('continuous')}
        >
          Continuous
        </button>
        <button
          type="button"
          className={`icon-btn${viewMode === 'single' ? ' active' : ''}`}
          onClick={() => setViewMode('single')}
        >
          Single page
        </button>
        <button
          type="button"
          className={`icon-btn${viewMode === 'two' ? ' active' : ''}`}
          onClick={() => {
            setViewMode('two');
            setFit('width');
          }}
        >
          Two page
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
        <button type="button" className={`icon-btn${tool === 'highlight' ? ' active' : ''}`} onClick={() => { setTool('highlight'); highlightSelection(); }}>
          Highlight
        </button>
        <button type="button" className={`icon-btn${tool === 'underline' ? ' active' : ''}`} onClick={() => { setTool('underline'); applySelection('underline'); }}>
          Underline
        </button>
        <button type="button" className={`icon-btn${tool === 'strike' ? ' active' : ''}`} onClick={() => { setTool('strike'); applySelection('strike'); }}>
          Strikethrough
        </button>
        <button type="button" className={`icon-btn${tool === 'note' ? ' active' : ''}`} onClick={() => setTool(tool === 'note' ? 'select' : 'note')}>
          Sticky note
        </button>
        <button type="button" className={`icon-btn${tool === 'ink' ? ' active' : ''}`} onClick={() => setTool(tool === 'ink' ? 'select' : 'ink')}>
          Draw
        </button>
        <button type="button" className={`icon-btn${tool === 'textbox' ? ' active' : ''}`} onClick={() => setTool(tool === 'textbox' ? 'select' : 'textbox')}>
          Text box
        </button>
        <button type="button" className="icon-btn" onClick={() => void saveHighlights()}>
          Save highlights
        </button>
        <button type="button" className="icon-btn" onClick={() => setPrintOpen(true)}>
          Print
        </button>
        <button type="button" className="icon-btn" onClick={() => void showProperties()} disabled={!filePath}>
          Properties
        </button>
        <button type="button" className="icon-btn" onClick={() => void window.pdfEditor.setFullScreen()}>
          Full screen
        </button>
      {findOpen && (
        <div className="viewer-find" ref={findPanelRef}>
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
                  (document.querySelector('[aria-label="Find text"]') as HTMLInputElement | null)?.value || query;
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
            <span>{matches.length ? `${matchIndex + 1} / ${matches.length}` : '0 / 0'}</span>
        </div>
      )}
      {printOpen && (
        <div className="viewer-print" ref={printPanelRef}>
          <strong>Print options</strong>
          <label>
            <input type="radio" checked={printPages === 'all'} onChange={() => setPrintPages('all')} /> All pages
          </label>
          <label>
            <input type="radio" checked={printPages === 'current'} onChange={() => setPrintPages('current')} /> Current page
          </label>
          <label>
            <input type="radio" checked={printPages === 'range'} onChange={() => setPrintPages('range')} /> Range
          </label>
          <input aria-label="Print range" value={printRange} onChange={(e) => setPrintRange(e.target.value)} />
          <label>
            <input type="checkbox" checked={printLandscape} onChange={(e) => setPrintLandscape(e.target.checked)} /> Landscape
          </label>
          <button type="button" className="btn btn-primary" onClick={() => void runPrint()}>
            Print now
          </button>
          <button type="button" className="icon-btn" onClick={() => setPrintOpen(false)}>
            Cancel
          </button>
        </div>
      )}
      {placeKind && (
        <div className="viewer-place" ref={placePanelRef}>
          <strong>{placeKind === 'note' ? 'Sticky note' : 'Text box'}</strong>
          <input
            autoFocus
            aria-label={placeKind === 'note' ? 'Sticky note text' : 'Text box text'}
            value={placeText}
            onChange={(e) => setPlaceText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                (e.currentTarget.nextElementSibling as HTMLButtonElement | null)?.click();
              }
            }}
            placeholder="Type the comment"
          />
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              if (!placeText.trim()) return;
              setMarkups((prev) => [
                ...prev,
                {
                  kind: placeKind,
                  page: placePage,
                  x: placeX,
                  y: placeY,
                  width: placeKind === 'textbox' ? 160 : 16,
                  height: placeKind === 'textbox' ? 36 : 16,
                  text: placeText.trim(),
                },
              ]);
              setStatus(`Added a ${placeKind === 'note' ? 'sticky note' : 'text box'}. Save a copy to keep it.`);
              setPlaceKind(null);
              setPlaceText('');
              setTool('select');
            }}
          >
            Add
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              setPlaceKind(null);
              setPlaceText('');
            }}
          >
            Cancel
          </button>
        </div>
      )}
      {properties && (
        <div className="viewer-props" ref={propsPanelRef}>
          <strong>Document properties</strong>
          {Object.entries(properties).map(([k, v]) => (
            <span key={k}>
              {k}: {v}
            </span>
          ))}
          <button type="button" className="icon-btn" onClick={() => setProperties(null)}>
            Close
          </button>
        </div>
      )}
        </aside>
        {sidebar && pdf && (
          <ViewerSidebar
            sidebar={sidebar}
            pdf={pdf}
            pages={pages}
            page={page}
            thumbs={thumbs}
            outline={outline}
            comments={comments}
            markups={markups}
            attachments={attachments}
            layers={layers}
            signatures={signatures}
            filePath={filePath}
            onPage={setPage}
            onStatus={setStatus}
            onToggleLayer={(id) => {
              const layer = layers.find((item) => item.id === id);
              if (!layer) return;
              const config = optionalContent as { setVisibility?: (layerId: string, visible: boolean) => void } | null;
              const next = !layer.visible;
              config?.setVisibility?.(id, next);
              setLayers((prev) => prev.map((item) => (item.id === id ? { ...item, visible: next } : item)));
              setLayerTick((n) => n + 1);
            }}
          />
        )}
        <div
          className={`viewer-stage${viewMode === 'two' ? ' two-page' : ''}`}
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
              {recent.length > 0 && (
                <div className="viewer-recent">
                  <strong>Recent files</strong>
                  {recent.map((item) => (
                    <button key={item} type="button" className="outline-item" onClick={() => void openPath(item)}>
                      {basename(item)}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={async () => setRecent(await window.pdfEditor.clearRecent())}
                  >
                    Clear recent
                  </button>
                </div>
              )}
            </div>
          )}
          {pdf &&
            visiblePages.map((n) => (
              <PdfPage
                key={`${n}-${rotation}-${fit}-${viewMode}-${fit === 'custom' ? scale : 'fit'}-${layerTick}`}
                pdf={pdf}
                pageNumber={n}
                scale={scale}
                fit={fit}
                rotation={rotation}
                stageWidth={stageSize.width}
                stageHeight={stageSize.height}
                viewMode={viewMode}
                query={query}
                markups={markups.filter((h) => h.page === n)}
                tool={tool}
                optionalContent={optionalContent}
                layerTick={layerTick}
                formValues={formValues}
                onFormChange={handleFormChange}
                onScale={handleScale}
                onJump={jumpTo}
                onPlace={(pageNo, x, y) => {
                  if (tool !== 'note' && tool !== 'textbox') return;
                  setPlaceKind(tool);
                  setPlacePage(pageNo);
                  setPlaceX(x);
                  setPlaceY(y);
                  setPlaceText('');
                }}
                onInk={(pageNo, points) => {
                  const xs = points.map((p) => p.x);
                  const ys = points.map((p) => p.y);
                  setMarkups((prev) => [
                    ...prev,
                    {
                      kind: 'ink',
                      page: pageNo,
                      x: Math.min(...xs),
                      y: Math.min(...ys),
                      width: Math.max(...xs) - Math.min(...xs) || 1,
                      height: Math.max(...ys) - Math.min(...ys) || 1,
                      points,
                    },
                  ]);
                  setStatus('Added a drawing. Save a copy to keep it.');
                }}
                hostRef={hostRefFor(n)}
              />
            ))}
        </div>
        <aside className="viewer-zoom">
          <button type="button" className="icon-btn" aria-label="Zoom in" onClick={() => zoomBy(0.1)}>
            +
          </button>
          <span>{Math.round(scale * 100)}%</span>
          <button type="button" className="icon-btn" aria-label="Zoom out" onClick={() => zoomBy(-0.1)}>
            −
          </button>
        </aside>
      </div>
      <div className="viewer-status">{status}</div>
    </div>
  );
}
