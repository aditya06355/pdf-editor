import { basename } from '../lib/paths';
import type { Status } from './types';

export function StatusBox({ status }: { status: Status }) {
  if (!status) return null;
  return <div className={`status ${status.kind}`}>{status.message}</div>;
}

export function FileChips({ files }: { files: string[] }) {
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

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}
