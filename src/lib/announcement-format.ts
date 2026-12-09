import { isAnnouncementContactLine } from "@/lib/announcement-contact";

export type AnnouncementPaymentField = {
  kind: "bank" | "account" | "owner";
  value: string;
};

export type AnnouncementGreetingVariant = "opening" | "closing";

export type AnnouncementBlock =
  | { type: "paragraph"; text: string }
  | { type: "date"; text: string }
  | { type: "payment"; rows: AnnouncementPaymentField[] }
  | { type: "phone"; text: string }
  | { type: "greeting"; variant: AnnouncementGreetingVariant; text: string };

const PAYMENT_MARKERS: Array<{ kind: AnnouncementPaymentField["kind"]; marker: RegExp; removeLabel: RegExp }> = [
  { kind: "bank", marker: /^🏦(?:\uFE0F)?\s*/u, removeLabel: /^(?:bank)\s*[:：-]?\s*/iu },
  { kind: "account", marker: /^💳(?:\uFE0F)?\s*/u, removeLabel: /^(?:no(?:mor)?\.?\s*rekening)\s*[:：-]?\s*/iu },
  { kind: "owner", marker: /^👤(?:\uFE0F)?\s*/u, removeLabel: /^(?:atas\s+nama)\s*[:：-]?\s*/iu },
];

const OPENING_GREETING_PATTERN = /(?<![\p{L}\p{N}])assalamu[\s'’‘`´-]*alaikum(?:[\s,.:;!?-]+(?:wr\.?\s*wb\.?|warahmatullahi[\s-]+wabarakatuh))?(?![\p{L}\p{N}])[\s.,!?;:]*/giu;
const CLOSING_GREETING_PATTERN = /(?<![\p{L}\p{N}])wassalamu[\s'’‘`´-]*alaikum(?:[\s,.:;!?-]+(?:wr\.?\s*wb\.?|warahmatullahi[\s-]+wabarakatuh))?(?![\p{L}\p{N}])[\s.,!?;:]*/giu;
const URL_PATTERN = /\b(?:https?:\/\/|www\.)[^\s<>"'`]+/giu;

const ARABIC_GREETINGS = {
  openingShort: "السَّلَامُ عَلَيْكُمْ",
  openingFull: "السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ وَبَرَكَاتُهُ",
  closingShort: "وَالسَّلَامُ عَلَيْكُمْ",
  closingFull: "وَالسَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ وَبَرَكَاتُهُ",
} as const;

type GreetingSegment =
  | { type: "text"; text: string }
  | { type: "greeting"; variant: AnnouncementGreetingVariant; text: string };

function splitGreetingLine(line: string): GreetingSegment[] | null {
  const matches: Array<{ start: number; end: number; variant: AnnouncementGreetingVariant; text: string }> = [];
  const urlRanges = [...line.matchAll(URL_PATTERN)].map((match) => {
    const start = match.index ?? 0;
    return { start, end: start + match[0].length };
  });
  const patterns = [
    { variant: "opening" as const, pattern: OPENING_GREETING_PATTERN },
    { variant: "closing" as const, pattern: CLOSING_GREETING_PATTERN },
  ];

  for (const { variant, pattern } of patterns) {
    for (const match of line.matchAll(pattern)) {
      const matchedText = match[0];
      const extended = /(?:\bwr\.?\s*wb\.?|\bwarahmatullahi[\s-]+wabarakatuh\b)/iu.test(matchedText);
      const text = variant === "opening"
        ? extended ? ARABIC_GREETINGS.openingFull : ARABIC_GREETINGS.openingShort
        : extended ? ARABIC_GREETINGS.closingFull : ARABIC_GREETINGS.closingShort;
      const start = match.index ?? 0;
      if (urlRanges.some((range) => start >= range.start && start < range.end)) continue;
      matches.push({ start, end: start + matchedText.length, variant, text });
    }
  }

  if (matches.length === 0) return null;
  matches.sort((a, b) => a.start - b.start || b.end - a.end);

  const segments: GreetingSegment[] = [];
  let cursor = 0;
  const appendText = (value: string) => {
    const text = value.trim();
    if (text) segments.push({ type: "text", text });
  };

  for (const match of matches) {
    if (match.start < cursor) continue;
    appendText(line.slice(cursor, match.start));
    segments.push({ type: "greeting", variant: match.variant, text: match.text });
    cursor = match.end;
  }
  appendText(line.slice(cursor));
  return segments;
}

function paymentField(line: string): AnnouncementPaymentField | null {
  const trimmed = line.trim();
  for (const field of PAYMENT_MARKERS) {
    if (!field.marker.test(trimmed)) continue;
    const value = trimmed.replace(field.marker, "").replace(field.removeLabel, "").trim();
    return value ? { kind: field.kind, value } : null;
  }
  return null;
}

function nextNonEmptyLine(lines: string[], start: number): number {
  let index = start;
  while (index < lines.length && !lines[index].trim()) index += 1;
  return index;
}

/**
 * Format commonly labelled announcement lines into reusable visual blocks.
 * The plain-text editor stays backward compatible; no extra fields are stored.
 */
export function parseAnnouncementBlocks(body: string): AnnouncementBlock[] {
  const lines = body.replace(/\r\n?/gu, "\n").split("\n");
  const blocks: AnnouncementBlock[] = [];
  let paragraphLines: string[] = [];
  let index = 0;

  const flushParagraph = () => {
    const text = paragraphLines.join("\n").trim();
    if (text) blocks.push({ type: "paragraph", text });
    paragraphLines = [];
  };

  while (index < lines.length) {
    const line = lines[index];
    const trimmed = line.trim();
    const firstPaymentField = paymentField(line);

    if (firstPaymentField) {
      flushParagraph();
      const rows = [firstPaymentField];
      index += 1;
      while (index < lines.length) {
        if (!lines[index].trim()) {
          const nextIndex = nextNonEmptyLine(lines, index);
          if (nextIndex < lines.length && paymentField(lines[nextIndex])) {
            index = nextIndex;
            continue;
          }
          break;
        }
        const row = paymentField(lines[index]);
        if (!row) break;
        rows.push(row);
        index += 1;
      }
      blocks.push({ type: "payment", rows });
      continue;
    }

    if (trimmed.startsWith("📅")) {
      flushParagraph();
      const text = trimmed.replace(/^📅(?:\uFE0F)?\s*/u, "").trim();
      if (text) blocks.push({ type: "date", text });
      index += 1;
      continue;
    }

    if (trimmed.startsWith("📞")) {
      flushParagraph();
      const text = trimmed.replace(/^📞(?:\uFE0F)?\s*/u, "").trim();
      if (text) blocks.push({ type: "phone", text });
      index += 1;
      continue;
    }

    if (isAnnouncementContactLine(trimmed)) {
      flushParagraph();
      blocks.push({ type: "phone", text: trimmed });
      index += 1;
      continue;
    }

    if (!trimmed) {
      flushParagraph();
      index += 1;
      continue;
    }

    const greetingSegments = splitGreetingLine(line);
    if (greetingSegments) {
      for (const segment of greetingSegments) {
        if (segment.type === "greeting") {
          flushParagraph();
          blocks.push(segment);
        } else {
          paragraphLines.push(segment.text);
        }
      }
    } else {
      paragraphLines.push(line);
    }
    index += 1;
  }

  flushParagraph();
  return blocks;
}
