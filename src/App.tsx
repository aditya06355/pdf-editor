import { useMemo, useState } from 'react';
import { CATEGORIES, TOOLS, ToolCategory, ToolDef } from './tools';
import { ToolWorkspace } from './ToolWorkspace';
import { PdfViewer } from './viewer/PdfViewer';

export default function App() {
  const [category, setCategory] = useState<ToolCategory | 'All'>('All');
  const [active, setActive] = useState<ToolDef | null>(null);
  const [viewer, setViewer] = useState(false);

  const visible = useMemo(
    () => (category === 'All' ? TOOLS : TOOLS.filter((t) => t.category === category)),
    [category]
  );

  if (viewer) {
    return (
      <div className="app">
        <Topbar onOpenViewer={() => setViewer(true)} />
        <main className="main main-viewer">
          <PdfViewer onBack={() => setViewer(false)} />
        </main>
      </div>
    );
  }

  if (active) {
    return (
      <div className="app">
        <Topbar onOpenViewer={() => setViewer(true)} />
        <main className="main">
          <ToolWorkspace tool={active} onBack={() => setActive(null)} />
        </main>
      </div>
    );
  }

  return (
    <div className="app">
      <Topbar onOpenViewer={() => setViewer(true)} />
      <main className="main">
        <section className="hero">
          <h1>Read and edit PDFs, offline</h1>
          <p>
            Open a PDF like a desktop reader, then merge, split, convert, protect, and watermark on
            your Windows PC — files never leave this machine.
          </p>
          <div className="row" style={{ marginTop: '1rem' }}>
            <button type="button" className="btn btn-primary" onClick={() => setViewer(true)}>
              Open PDF viewer
            </button>
          </div>
        </section>

        <nav className="category-nav" aria-label="Tool categories">
          <button
            type="button"
            className={category === 'All' ? 'active' : ''}
            onClick={() => setCategory('All')}
          >
            All
          </button>
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              className={category === c ? 'active' : ''}
              onClick={() => setCategory(c)}
            >
              {c}
            </button>
          ))}
        </nav>

        <div className="tool-grid">
          {visible.map((tool, i) => (
            <button
              key={tool.id}
              type="button"
              className="tool-tile"
              style={{ ['--tile-accent' as string]: tool.accent, animationDelay: `${i * 0.03}s` }}
              onClick={() => setActive(tool)}
            >
              <h3>{tool.name}</h3>
              <p>{tool.description}</p>
              <span className={`badge ${tool.status}`}>
                {tool.status === 'ready' ? 'Ready' : 'Coming soon'}
              </span>
            </button>
          ))}
        </div>
      </main>
    </div>
  );
}

function Topbar({ onOpenViewer }: { onOpenViewer: () => void }) {
  return (
    <header className="topbar">
      <div className="brand">
        <div className="brand-name">PDF Editor</div>
        <div className="brand-tag">for Aditya Maheshwari</div>
      </div>
      <div className="topbar-actions">
        <button type="button" className="btn btn-secondary" onClick={onOpenViewer}>
          Viewer
        </button>
        <div className="offline-pill">100% offline</div>
      </div>
    </header>
  );
}
