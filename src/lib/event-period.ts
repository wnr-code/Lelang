import type { EventRow } from "./types";

type EventPeriodInfo = Pick<EventRow, "event_date" | "end_date">;

function validCalendarDate(value: unknown): string | null {
  const date = String(value ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const [year, month, day] = date.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) return null;
  return date;
}

/**
 * Tanggal akhir yang direncanakan untuk ditampilkan sebagai pengingat.
 * Tanggal akhir yang rusak atau sebelum tanggal mulai diabaikan; tanggal mulai
 * dipakai sebagai fallback untuk acara satu hari.
 */
export function plannedEventEndDate(event: EventPeriodInfo): string | null {
  const start = validCalendarDate(event.event_date);
  const end = validCalendarDate(event.end_date);
  if (end && (!start || end >= start)) return end;
  return start;
}

/** Hari ini dalam WIB, format YYYY-MM-DD agar stabil terhadap zona server/perangkat. */
export function wibToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** True bila tanggal akhir rencana sudah lewat; ini hanya pengingat, bukan arsip otomatis. */
export function isPlannedEventEndDatePassed(event: EventPeriodInfo, now: Date = new Date()): boolean {
  const endDate = plannedEventEndDate(event);
  return endDate !== null && endDate < wibToday(now);
}
