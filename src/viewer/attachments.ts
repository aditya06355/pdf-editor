import type { AttachmentItem } from './types';

type PdfJsAttachment = {
  filename?: string;
  content?: Uint8Array | ArrayBuffer | number[];
};

function asBytes(content: PdfJsAttachment['content']): Uint8Array | undefined {
  if (!content) return undefined;
  if (content instanceof Uint8Array) return content;
  if (content instanceof ArrayBuffer) return new Uint8Array(content);
  if (Array.isArray(content)) return Uint8Array.from(content);
  return undefined;
}

export function normalizeAttachments(raw: unknown): AttachmentItem[] {
  if (!raw) return [];
  const entries =
    raw instanceof Map
      ? [...raw.entries()]
      : Object.entries(raw as Record<string, PdfJsAttachment>);
  return entries.map(([key, value]) => {
    const att = (value || {}) as PdfJsAttachment;
    const content = asBytes(att.content);
    return {
      name: att.filename || String(key),
      size: content?.length || 0,
      content,
    };
  });
}
