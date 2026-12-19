import type { FormValue } from './types';

export function collectFormValues(): FormValue[] {
  const values: FormValue[] = [];
  const seen = new Set<string>();
  const nodes = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
    '.annotationLayer input, .annotationLayer textarea, .annotationLayer select'
  );
  for (const node of nodes) {
    const name = node.getAttribute('name') || node.getAttribute('data-element-id') || '';
    if (!name || seen.has(name + node.type)) continue;
    seen.add(name + node.type);
    if (node instanceof HTMLInputElement && (node.type === 'checkbox' || node.type === 'radio')) {
      if (node.type === 'radio' && !node.checked) continue;
      values.push({ name, value: node.type === 'checkbox' ? node.checked : node.value || true });
      continue;
    }
    values.push({ name, value: node.value });
  }
  return values;
}
