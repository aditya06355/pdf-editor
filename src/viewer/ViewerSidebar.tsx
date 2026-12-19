import { OutlineList } from './OutlineList';
import { destToPage, pdfjsLib, type OutlineNode } from './pdfjs';
import type { AttachmentItem, CommentItem, LayerItem, Markup, Sidebar, SignatureItem } from './types';

export function ViewerSidebar({
  sidebar,
  pdf,
  pages,
  page,
  thumbs,
  outline,
  comments,
  markups,
  attachments,
  layers,
  signatures,
  filePath,
  onPage,
  onStatus,
  onToggleLayer,
}: {
  sidebar: Exclude<Sidebar, null>;
  pdf: pdfjsLib.PDFDocumentProxy;
  pages: number[];
  page: number;
  thumbs: Record<number, string>;
  outline: OutlineNode[];
  comments: CommentItem[];
  markups: Markup[];
  attachments: AttachmentItem[];
  layers: LayerItem[];
  signatures: SignatureItem[];
  filePath: string | null;
  onPage: (page: number) => void;
  onStatus: (status: string) => void;
  onToggleLayer: (id: string) => void;
}) {
  return (
    <aside className="viewer-sidebar">
      {sidebar === 'thumbs' &&
        pages.map((n) => (
          <button
            key={n}
            type="button"
            className={`thumb${n === page ? ' active' : ''}`}
            onClick={() => onPage(n)}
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
              const n = await destToPage(pdf, dest);
              if (n) onPage(n);
            }}
          />
        ) : (
          <p className="comment-item">No bookmarks in this PDF.</p>
        ))}
      {sidebar === 'comments' &&
        (comments.length || markups.length ? (
          <>
            {comments.map((c, i) => (
              <button key={`${c.page}-${i}`} type="button" className="outline-item" onClick={() => onPage(c.page)}>
                p{c.page} · {c.subtype}
                {c.contents ? ` — ${c.contents}` : ''}
              </button>
            ))}
            {markups.map((m, i) => (
              <button key={`m-${i}`} type="button" className="outline-item" onClick={() => onPage(m.page)}>
                p{m.page} · {m.kind}
                {m.text ? ` — ${m.text}` : ''}
              </button>
            ))}
          </>
        ) : (
          <p className="comment-item">No comments or markup annotations.</p>
        ))}
      {sidebar === 'attachments' &&
        (attachments.length ? (
          attachments.map((att) => (
            <div key={att.name} className="comment-item">
              <div>
                {att.name} · {att.size} bytes
              </div>
              <button
                type="button"
                className="outline-item"
                onClick={async () => {
                  try {
                    if (att.content?.length) {
                      const tmp = await window.pdfEditor.writeTemp(att.name, att.content);
                      await window.pdfEditor.openPath(tmp);
                      onStatus(`Opened attachment ${att.name}`);
                      return;
                    }
                    if (!filePath) return;
                    const tmp = await window.pdfEditor.writeTemp(att.name, new Uint8Array());
                    await window.pdfEditor.saveAttachment(filePath, att.name, tmp);
                    await window.pdfEditor.openPath(tmp);
                    onStatus(`Opened attachment ${att.name}`);
                  } catch (err) {
                    onStatus(String(err));
                  }
                }}
              >
                View attachment
              </button>
              <button
                type="button"
                className="outline-item"
                onClick={async () => {
                  if (!filePath) return;
                  const out = await window.pdfEditor.saveFile(att.name, [{ name: 'File', extensions: ['*'] }], filePath);
                  if (!out) return;
                  if (att.content?.length) await window.pdfEditor.writeFile(out, att.content);
                  else await window.pdfEditor.saveAttachment(filePath, att.name, out);
                  onStatus(`Saved attachment ${att.name}`);
                }}
              >
                Save attachment
              </button>
            </div>
          ))
        ) : (
          <p className="comment-item">No attachments in this PDF.</p>
        ))}
      {sidebar === 'layers' &&
        (layers.length ? (
          layers.map((layer) => (
            <label key={layer.id} className="comment-item">
              <input type="checkbox" checked={layer.visible} onChange={() => onToggleLayer(layer.id)} /> {layer.name}
            </label>
          ))
        ) : (
          <p className="comment-item">This PDF has no layers.</p>
        ))}
      {sidebar === 'signatures' &&
        (signatures.length ? (
          signatures.map((sig) => (
            <p key={sig.name} className="comment-item">
              {sig.name}
              {sig.page ? ` · page ${sig.page}` : ' · signature field'}
            </p>
          ))
        ) : (
          <p className="comment-item">No signature fields in this PDF.</p>
        ))}
    </aside>
  );
}
