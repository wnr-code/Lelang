import { normalizeHttpUrlHostname } from "./site";

export type AnnouncementSegment =
  | { type: "text"; value: string }
  | { type: "link"; value: string; href: string };

const URL_PATTERN = /\b(?:https?:\/\/|www\.)[^\s<>"'`]+/giu;
const CLOSING_TO_OPENING: Record<string, string> = { ")": "(", "]": "[", "}": "{" };

function separateTrailingPunctuation(candidate: string): { url: string; trailing: string } {
  let end = candidate.length;
  while (end > 0) {
    const last = candidate[end - 1];
    if (/[.,!?;:]/u.test(last)) {
      end -= 1;
      continue;
    }
    const opening = CLOSING_TO_OPENING[last];
    if (opening) {
      const prefix = candidate.slice(0, end);
      const openingCount = prefix.split(opening).length - 1;
      const closingCount = prefix.split(last).length - 1;
      if (closingCount > openingCount) {
        end -= 1;
        continue;
      }
    }
    break;
  }
  return { url: candidate.slice(0, end), trailing: candidate.slice(end) };
}

function isWebUrl(value: string): boolean {
  try {
    const protocol = new URL(value).protocol;
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

/** Turn pasted HTTP(S) URLs into safe, renderable announcement link segments. */
export function parseAnnouncementLinks(text: string): AnnouncementSegment[] {
  const segments: AnnouncementSegment[] = [];
  let cursor = 0;

  for (const match of text.matchAll(URL_PATTERN)) {
    const raw = match[0];
    const start = match.index ?? 0;
    const { url, trailing } = separateTrailingPunctuation(raw);
    if (!url) continue;

    if (start > cursor) segments.push({ type: "text", value: text.slice(cursor, start) });
    const href = url.toLowerCase().startsWith("www.") ? `https://${url}` : url;
    const normalizedHref = normalizeHttpUrlHostname(href);
    if (isWebUrl(normalizedHref)) {
      const normalizedValue = url.toLowerCase().startsWith("www.")
        ? normalizedHref.replace(/^https?:\/\//iu, "")
        : normalizedHref;
      segments.push({ type: "link", value: normalizedValue, href: normalizedHref });
      if (trailing) segments.push({ type: "text", value: trailing });
    } else {
      segments.push({ type: "text", value: raw });
    }
    cursor = start + raw.length;
  }

  if (cursor < text.length) segments.push({ type: "text", value: text.slice(cursor) });
  return segments;
}
