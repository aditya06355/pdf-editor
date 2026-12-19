import { app } from 'electron';
import * as fs from 'fs';
import * as path from 'path';

const LIMIT = 12;

function recentPath() {
  return path.join(app.getPath('userData'), 'recent-files.json');
}

export function listRecentFiles(): string[] {
  try {
    const raw = JSON.parse(fs.readFileSync(recentPath(), 'utf8')) as string[];
    return raw.filter((p) => typeof p === 'string' && fs.existsSync(p)).slice(0, LIMIT);
  } catch {
    return [];
  }
}

export function addRecentFile(filePath: string): string[] {
  const next = [filePath, ...listRecentFiles().filter((p) => p !== filePath)].slice(0, LIMIT);
  fs.mkdirSync(path.dirname(recentPath()), { recursive: true });
  fs.writeFileSync(recentPath(), JSON.stringify(next, null, 2));
  return next;
}

export function clearRecentFiles(): string[] {
  fs.mkdirSync(path.dirname(recentPath()), { recursive: true });
  fs.writeFileSync(recentPath(), '[]');
  return [];
}
