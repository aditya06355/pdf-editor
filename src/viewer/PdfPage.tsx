import { useEffect, useRef } from 'react';
import { pdfjsLib } from './pdfjs';
import type { FitMode, HighlightMark } from './types';

export function PdfPage({
  pdf,
  pageNumber,
  scale,
  fit,
  rotation,
  stageWidth,
  stageHeight,
  query,
  highlights,
  onScale,
  hostRef,
}: {
  pdf: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  fit: FitMode;
  rotation: number;
  stageWidth: number;
  stageHeight: number;
  query: string;
  highlights: HighlightMark[];
  onScale: (scale: number) => void;
  hostRef: (el: HTMLDivElement | null) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const annotRef = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    hostRef(host.current);
    return () => hostRef(null);
  }, [hostRef]);

  useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<unknown> } | null = null;
    (async () => {
      const page = await pdf.getPage(pageNumber);
      const base = page.getViewport({ scale: 1, rotation });
      let nextScale = scale;
      if (fit === 'width') nextScale = Math.max(0.4, (stageWidth - 48) / base.width);
      if (fit === 'page') {
        nextScale = Math.max(
          0.4,
          Math.min((stageWidth - 48) / base.width, (stageHeight - 48) / base.height)
        );
      }
      if (fit === 'actual') nextScale = 1;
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
      renderTask = page.render({ canvasContext: ctx, viewport });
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
            linkService: {
              externalLinkEnabled: true,
              getDestinationHash: () => '#',
              getAnchorUrl: () => '#',
              setHash: () => undefined,
              executeNamedAction: () => undefined,
              executeSetOCGState: () => undefined,
              goToDestination: async () => undefined,
              goToPage: () => undefined,
              addLinkAttributes: (link: HTMLAnchorElement, url: string) => {
                link.href = url;
              },
            } as never,
            renderForms: false,
          });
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
    })().catch(() => undefined);
    return () => {
      cancelled = true;
      try {
        renderTask?.cancel();
      } catch {
        /* ignore */
      }
    };
  }, [pdf, pageNumber, scale, fit, rotation, stageWidth, stageHeight, query, onScale]);

  return (
    <div className="pdf-page" data-page={pageNumber} ref={host}>
      <canvas ref={canvasRef} />
      <div className="textLayer" ref={textRef} />
      <div className="annotationLayer" ref={annotRef} />
      {highlights.map((h, i) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            left: `${(h.x / (Number(host.current?.dataset.pdfWidth) || 1)) * 100}%`,
            top: `${
              (((Number(host.current?.dataset.pdfHeight) || 1) - h.y - h.height) /
                (Number(host.current?.dataset.pdfHeight) || 1)) *
              100
            }%`,
            width: `${(h.width / (Number(host.current?.dataset.pdfWidth) || 1)) * 100}%`,
            height: `${(h.height / (Number(host.current?.dataset.pdfHeight) || 1)) * 100}%`,
            background: 'rgba(255, 214, 10, 0.38)',
            pointerEvents: 'none',
          }}
        />
      ))}
    </div>
  );
}
