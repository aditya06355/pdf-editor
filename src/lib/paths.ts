export function basename(p: string) {
  return p.replace(/\\/g, '/').split('/').pop() || p;
}

export function fileStem(p: string) {
  const name = basename(p);
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(0, i) : name;
}

export function defaultSaveName(
  source: string | string[] | null | undefined,
  feature: string,
  ext = 'pdf'
) {
  const first = Array.isArray(source) ? source[0] : source;
  if (!first) return `${feature}.${ext}`;
  return `${fileStem(first)}-${feature}.${ext}`;
}

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}
