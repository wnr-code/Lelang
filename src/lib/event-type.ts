export const EVENT_TYPE_OPTIONS = [
  { value: "pengajian", label: "Pengajian / Acara Keagamaan" },
  { value: "sosial", label: "Sosial" },
  { value: "pembangunan", label: "Pembangunan / Renovasi" },
  { value: "gotong_royong", label: "Gotong Royong" },
  { value: "lainnya", label: "Lainnya" },
] as const;

export type EventType = (typeof EVENT_TYPE_OPTIONS)[number]["value"];

/** Public browsing separates dated activities from multi-day construction projects. */
export type PublicEventGroup = "events" | "projects";

export const PUBLIC_EVENT_GROUP_META: Record<PublicEventGroup, { title: string; description: string }> = {
  events: {
    title: "Acara & Pengajian",
    description: "Pengajian, kegiatan sosial, gotong royong, dan acara lain dengan jadwal serta konfirmasi kehadiran.",
  },
  projects: {
    title: "Proyek Pembangunan",
    description: "Dukung material, perlengkapan, konsumsi pekerja, serta tenaga atau keahlian sesuai kebutuhan proyek.",
  },
};

export function isEventType(value: unknown): value is EventType {
  return typeof value === "string" && EVENT_TYPE_OPTIONS.some((option) => option.value === value);
}

export function normalizeEventType(value: unknown): EventType {
  return isEventType(value) ? value : "lainnya";
}

export function eventTypeLabel(value: unknown): string {
  const type = normalizeEventType(value);
  return EVENT_TYPE_OPTIONS.find((option) => option.value === type)!.label;
}

/** Proyek berjangka bukan acara satu hari yang membutuhkan RSVP atau countdown. */
export function isProjectEvent(value: unknown): boolean {
  return normalizeEventType(value) === "pembangunan";
}

/** Every non-construction event type remains part of the normal events agenda. */
export function publicEventGroup(value: unknown): PublicEventGroup {
  return isProjectEvent(value) ? "projects" : "events";
}

/** Pisahkan daftar publik menurut konteks tanpa mengubah model data event. */
export function groupPublicEvents<T extends { event_type: unknown }>(events: readonly T[]): Record<PublicEventGroup, T[]> {
  const groups: Record<PublicEventGroup, T[]> = {
    events: [],
    projects: [],
  };
  for (const event of events) groups[publicEventGroup(event.event_type)].push(event);
  return groups;
}
