export function asBytes(data: Uint8Array | ArrayBuffer | { data?: number[] }) {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (data && Array.isArray((data as { data?: number[] }).data)) {
    return Uint8Array.from((data as { data: number[] }).data);
  }
  return new Uint8Array(data as ArrayBuffer);
}
