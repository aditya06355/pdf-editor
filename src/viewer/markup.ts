import type { Markup } from './types';

export function selectionMarkups(kind: Markup['kind']): Markup[] {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return [];
  const range = sel.getRangeAt(0);
  const added: Markup[] = [];
  for (const rect of Array.from(range.getClientRects())) {
    const host =
      ((range.startContainer.parentElement || range.startContainer).parentElement?.closest(
        '.pdf-page'
      ) as HTMLElement | null) ||
      (document.elementFromPoint(rect.left + 1, rect.top + 1)?.closest('.pdf-page') as HTMLElement | null);
    if (!host) continue;
    const pageNo = Number(host.dataset.page || '0');
    const box = host.getBoundingClientRect();
    const pdfWidth = Number(host.dataset.pdfWidth) || 0;
    const pdfHeight = Number(host.dataset.pdfHeight) || 0;
    if (!pageNo) continue;
    added.push({
      kind,
      page: pageNo,
      x: ((rect.left - box.left) / box.width) * pdfWidth,
      y: ((box.bottom - rect.bottom) / box.height) * pdfHeight,
      width: (rect.width / box.width) * pdfWidth,
      height: (rect.height / box.height) * pdfHeight,
    });
  }
  return added;
}
