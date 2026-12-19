import type { OutlineNode } from './pdfjs';

export function OutlineList({
  nodes,
  onJump,
  depth = 0,
}: {
  nodes: OutlineNode[];
  onJump: (dest: string | unknown[] | null) => void;
  depth?: number;
}) {
  return (
    <>
      {nodes.map((node, i) => (
        <div key={`${node.title}-${i}`} style={{ paddingLeft: depth * 10 }}>
          <button type="button" className="outline-item" onClick={() => onJump(node.dest)}>
            {node.title || 'Untitled'}
          </button>
          {node.items?.length ? <OutlineList nodes={node.items} onJump={onJump} depth={depth + 1} /> : null}
        </div>
      ))}
    </>
  );
}
