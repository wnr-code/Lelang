export type VideoByteRange = { start: number; end: number };

export function parseVideoByteRange(value: string, totalSize: number): VideoByteRange | null {
  if (!Number.isSafeInteger(totalSize) || totalSize <= 0) return null;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(value.trim());
  if (!match || (!match[1] && !match[2])) return null;

  if (!match[1]) {
    const suffixLength = Number(match[2]);
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) return null;
    return { start: Math.max(totalSize - suffixLength, 0), end: totalSize - 1 };
  }

  const start = Number(match[1]);
  const requestedEnd = match[2] ? Number(match[2]) : totalSize - 1;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(requestedEnd)) return null;
  if (start >= totalSize || requestedEnd < start) return null;
  return { start, end: Math.min(requestedEnd, totalSize - 1) };
}
