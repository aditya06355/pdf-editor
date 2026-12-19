import { useEffect, useRef } from 'react';
import { destToPage, pdfjsLib } from './pdfjs';
import type { CommentTool, FitMode, Markup, ViewMode } from './types';

export function PdfPage({
  pdf,
  pageNumber,
  scale,
  fit,
  rotation,
  stageWidth,
  stageHeight,
  viewMode,
  query,
  markups,
  tool,
  optionalContent,
  layerTick,
  formValues,
  onScale,
  onJump,
  onPlace,
  onInk,
  onFormChange,
  hostRef,
}: {
  pdf: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  fit: FitMode;
  rotation: number;
  stageWidth: number;
  stageHeight: number;
  viewMode: ViewMode;
  query: string;
  markups: Markup[];
  tool: CommentTool;
  optionalContent: unknown;
  layerTick: number;
  formValues: Record<string, string | boolean>;
  onScale: (scale: number) => void;
  onJump: (page: number) => void;
  onPlace: (page: number, x: number, y: number) => void;
  onInk: (page: number, points: Array<{ x: number; y: number }>) => void;
  onFormChange: (name: string, value: string | boolean) => void;
  hostRef: (el: HTMLDivElement | null) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const annotRef = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const inkPoints = useRef<Array<{ x: number; y: number }>>([]);
  const formValuesRef = useRef(formValues);
  formValuesRef.current = formValues;
  const renderedKey = useRef('');

  useEffect(() => {
    hostRef(host.current);
    return () => hostRef(null);
  }, [hostRef, pageNumber]);

  useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<unknown> } | null = null;
    (async () => {
      const page = await pdf.getPage(pageNumber);
      const base = page.getViewport({ scale: 1, rotation });
      const usableWidth = viewMode === 'two' ? (stageWidth - 64) / 2 : stageWidth - 48;
      let nextScale = scale;
      if (fit === 'width') nextScale = Math.max(0.4, usableWidth / base.width);
      if (fit === 'page') {
        nextScale = Math.max(0.4, Math.min(usableWidth / base.width, (stageHeight - 48) / base.height));
      }
      if (fit === 'actual') nextScale = 1;
      const renderKey = [
        pdf.fingerprints?.[0] || '',
        pageNumber,
        fit,
        fit === 'custom' ? scale : nextScale,
        rotation,
        stageWidth,
        stageHeight,
        viewMode,
        query,
        layerTick,
      ].join('|');
      if (renderedKey.current === renderKey && canvasRef.current?.width) return;
      if (fit !== 'custom' && Math.abs(nextScale - scale) > 0.01) onScale(nextScale);
      const viewport = page.getViewport({ scale: nextScale, rotation });
      const canvas = canvasRef.current;
      const textDiv = textRef.current;
      const annotDiv = annotRef.current;
      if (!canvas || !textDiv || cancelled) return;
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;
      if (host.current) {
        host.current.style.width = `${viewport.width}px`;
        host.current.style.height = `${viewport.height}px`;
        host.current.style.setProperty('--scale-factor', String(nextScale));
        host.current.dataset.pdfWidth = String(base.width);
        host.current.dataset.pdfHeight = String(base.height);
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      renderTask = page.render({
        canvasContext: ctx,
        viewport,
        optionalContentConfigPromise: optionalContent ? Promise.resolve(optionalContent) : undefined,
      } as never);
      await renderTask.promise;
      if (cancelled) return;
      textDiv.replaceChildren();
      textDiv.style.width = `${viewport.width}px`;
      textDiv.style.height = `${viewport.height}px`;
      textDiv.style.setProperty('--scale-factor', String(nextScale));
      const textLayer = new pdfjsLib.TextLayer({
        textContentSource: await page.getTextContent(),
        container: textDiv,
        viewport,
      });
      await textLayer.render();
      if (query.trim()) {
        const q = query.toLowerCase();
        for (const div of textLayer.textDivs) {
          if ((div.textContent || '').toLowerCase().includes(q)) div.classList.add('highlight');
        }
      }
      if (annotDiv) {
        annotDiv.replaceChildren();
        annotDiv.style.width = `${viewport.width}px`;
        annotDiv.style.height = `${viewport.height}px`;
        annotDiv.style.setProperty('--scale-factor', String(nextScale));
        try {
          const annotations = await page.getAnnotations();
          const layer = new pdfjsLib.AnnotationLayer({
            div: annotDiv,
            page,
            viewport,
            accessibilityManager: null,
            annotationCanvasMap: null,
            annotationEditorUIManager: null,
            structTreeLayer: null,
          });
          await layer.render({
            viewport,
            div: annotDiv,
            annotations,
            page,
            renderForms: true,
            linkService: {
              externalLinkEnabled: true,
              getDestinationHash: () => '#',
              getAnchorUrl: (url: string) => url || '#',
              setHash: () => undefined,
              executeNamedAction: () => undefined,
              executeSetOCGState: () => undefined,
              goToDestination: async (dest: string | unknown[]) => {
                const n = await destToPage(pdf, dest);
                if (n) onJump(n);
              },
              goToPage: (n: number) => onJump(n),
              addLinkAttributes: (link: HTMLAnchorElement, url: string) => {
                link.href = url;
                link.rel = 'noopener noreferrer';
                link.addEventListener('click', (ev) => {
                  ev.preventDefault();
                  if (/^(https?:|mailto:)/i.test(url)) void window.pdfEditor.openExternal(url);
                });
              },
            } as never,
          });
          for (const annot of annotations as Array<{ id?: string; fieldName?: string }>) {
            if (!annot.id || !annot.fieldName) continue;
            const node = annotDiv.querySelector(`[data-element-id="${CSS.escape(annot.id)}"]`);
            if (node instanceof HTMLElement) node.setAttribute('name', annot.fieldName);
            node?.querySelectorAll('input, textarea, select').forEach((el) => {
              el.setAttribute('name', annot.fieldName as string);
            });
          }
          for (const input of annotDiv.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
            'input, textarea, select'
          )) {
            const name = input.getAttribute('name') || '';
            if (name && name in formValuesRef.current) {
              const stored = formValuesRef.current[name];
              if (input instanceof HTMLInputElement && (input.type === 'checkbox' || input.type === 'radio')) {
                input.checked = Boolean(stored);
              } else {
                input.value = String(stored);
              }
            }
            const sync = () => {
              const field = input.getAttribute('name');
              if (!field) return;
              if (input instanceof HTMLInputElement && input.type === 'checkbox') onFormChange(field, input.checked);
              else onFormChange(field, input.value);
            };
            input.addEventListener('input', sync);
            input.addEventListener('change', sync);
          }
          for (const img of annotDiv.querySelectorAll('img')) {
            if (!img.complete || img.naturalWidth === 0) img.style.display = 'none';
            img.addEventListener('error', () => {
              img.style.display = 'none';
            });
          }
        } catch {
          /* comments still listed in the sidebar */
        }
      }
      if (!cancelled) renderedKey.current = renderKey;
    })().catch(() => undefined);
    return () => {
      cancelled = true;
      try {
        renderTask?.cancel();
      } catch {
        /* ignore */
      }
    };
  }, [
    pdf,
    pageNumber,
    scale,
    fit,
    rotation,
    stageWidth,
    stageHeight,
    viewMode,
    query,
    optionalContent,
    layerTick,
  ]);

  function pdfPoint(ev: React.PointerEvent<HTMLDivElement>) {
    const el = host.current;
    if (!el) return null;
    const box = el.getBoundingClientRect();
    const pdfWidth = Number(el.dataset.pdfWidth) || 1;
    const pdfHeight = Number(el.dataset.pdfHeight) || 1;
    return {
      x: ((ev.clientX - box.left) / box.width) * pdfWidth,
      y: ((box.bottom - ev.clientY) / box.height) * pdfHeight,
    };
  }

  return (
    <div
      className={`pdf-page${tool !== 'select' ? ' marking' : ''}`}
      data-page={pageNumber}
      ref={host}
      onPointerDown={(ev) => {
        if (tool === 'ink') {
          const pt = pdfPoint(ev);
          if (pt) inkPoints.current = [pt];
          (ev.currentTarget as HTMLDivElement).setPointerCapture(ev.pointerId);
        } else if (tool === 'note' || tool === 'textbox') {
          const pt = pdfPoint(ev);
          if (pt) onPlace(pageNumber, pt.x, pt.y);
        }
      }}
      onPointerMove={(ev) => {
        if (tool !== 'ink' || !inkPoints.current.length) return;
        const pt = pdfPoint(ev);
        if (pt) inkPoints.current.push(pt);
      }}
      onPointerUp={() => {
        if (tool === 'ink' && inkPoints.current.length > 1) {
          onInk(pageNumber, inkPoints.current);
        }
        inkPoints.current = [];
      }}
    >
      <canvas ref={canvasRef} />
      <div className="textLayer" ref={textRef} />
      <div className="annotationLayer" ref={annotRef} />
      {markups.map((h, i) => (
        <div
          key={i}
          className={`markup markup-${h.kind}`}
          style={{
            position: 'absolute',
            left: `${(h.x / (Number(host.current?.dataset.pdfWidth) || 1)) * 100}%`,
            top: `${
              (((Number(host.current?.dataset.pdfHeight) || 1) - h.y - h.height) /
                (Number(host.current?.dataset.pdfHeight) || 1)) *
              100
            }%`,
            width: `${(Math.max(h.width, h.kind === 'note' ? 16 : 1) / (Number(host.current?.dataset.pdfWidth) || 1)) * 100}%`,
            height: `${(Math.max(h.height, h.kind === 'note' ? 16 : 1) / (Number(host.current?.dataset.pdfHeight) || 1)) * 100}%`,
            pointerEvents: 'none',
          }}
        >
          {h.text ? <span>{h.text}</span> : null}
        </div>
      ))}
    </div>
  );
}
