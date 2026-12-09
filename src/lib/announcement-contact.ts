export type AnnouncementContactChannel = "whatsapp" | "phone";

export type AnnouncementContactTarget = {
  channel: AnnouncementContactChannel;
  href: string | null;
};

const PHONE_NUMBER_PATTERN = /\+?\d(?:[\d\s().-]{5,}\d)/gu;
const WHATSAPP_LABEL_PATTERN = /\b(?:whatsapp|wa(?:\.me)?)\b/giu;
const PHONE_LABEL_PATTERN = /\b(?:tlp|telp|telepon|telephone|tel|phone|call)\b/giu;
const CONTACT_CONTEXT_PATTERN = /\b(?:whatsapp|wa(?:\.me)?|tlp|telp|telepon|telephone|tel|phone|call|konfirmasi|hubungi|kontak|narahubung)\b/iu;

type ChannelLabel = {
  channel: AnnouncementContactChannel;
  index: number;
  length: number;
};

function channelLabels(text: string): ChannelLabel[] {
  const labels: ChannelLabel[] = [];
  const patterns = [
    { channel: "whatsapp" as const, pattern: WHATSAPP_LABEL_PATTERN },
    { channel: "phone" as const, pattern: PHONE_LABEL_PATTERN },
  ];

  for (const { channel, pattern } of patterns) {
    for (const match of text.matchAll(pattern)) {
      labels.push({ channel, index: match.index ?? 0, length: match[0].length });
    }
  }
  return labels;
}

function digitsOnly(value: string): string {
  return value.replace(/\D/gu, "");
}

function normalizeIndonesianWhatsAppNumber(raw: string, digits: string): string {
  if (raw.trim().startsWith("+")) return digits;
  if (digits.startsWith("00")) return digits.slice(2);
  if (digits.startsWith("62")) return digits;
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  return `62${digits}`;
}

function isPlausibleUnlabelledNumber(raw: string, digits: string): boolean {
  return raw.trim().startsWith("+")
    || digits.startsWith("0")
    || digits.startsWith("62")
    || digits.startsWith("8");
}

/**
 * Resolve an announcement contact to WhatsApp or the phone dialer.
 * Confirmation/contact lines default to WhatsApp; explicit WA/WhatsApp and
 * Tlp/Telp/Telepon labels take precedence based on proximity to the number.
 */
export function getAnnouncementContactTarget(text: string): AnnouncementContactTarget {
  const labels = channelLabels(text);
  const numbers = [...text.matchAll(PHONE_NUMBER_PATTERN)];

  for (const match of numbers) {
    const raw = match[0];
    const digits = digitsOnly(raw);
    if (digits.length < 7 || digits.length > 15) continue;

    const index = match.index ?? 0;
    const nearestLabel = labels.reduce<ChannelLabel | null>((nearest, label) => {
      const distance = Math.abs(label.index + label.length / 2 - (index + raw.length / 2));
      if (!nearest) return label;
      const nearestDistance = Math.abs(nearest.index + nearest.length / 2 - (index + raw.length / 2));
      return distance < nearestDistance ? label : nearest;
    }, null);
    if (!nearestLabel && !isPlausibleUnlabelledNumber(raw, digits)) continue;

    const channel = nearestLabel?.channel ?? "whatsapp";
    if (channel === "phone") {
      return { channel, href: `tel:${raw.replace(/[^\d+]/gu, "")}` };
    }

    const waNumber = normalizeIndonesianWhatsAppNumber(raw, digits);
    return { channel, href: waNumber ? `https://wa.me/${waNumber}` : null };
  }

  return { channel: labels.sort((a, b) => a.index - b.index)[0]?.channel ?? "whatsapp", href: null };
}

/** Detect a labelled contact line even when the editor did not prefix it with 📞. */
export function isAnnouncementContactLine(text: string): boolean {
  return CONTACT_CONTEXT_PATTERN.test(text) && getAnnouncementContactTarget(text).href !== null;
}
