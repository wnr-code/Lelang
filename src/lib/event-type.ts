export const EVENT_TYPE_OPTIONS = [
  { value: "pengajian", label: "Pengajian / Acara Keagamaan" },
  { value: "sosial", label: "Sosial" },
  { value: "pembangunan", label: "Pembangunan / Renovasi" },
  { value: "gotong_royong", label: "Gotong Royong" },
  { value: "lainnya", label: "Lainnya" },
] as const;

export type EventType = (typeof EVENT_TYPE_OPTIONS)[number]["value"];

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
