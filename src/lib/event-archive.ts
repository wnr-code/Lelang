// Kapan sebuah kegiatan dianggap "arsip" untuk dasbor panitia.
//
// Dua sebab: (1) statusnya sudah selesai/diarsipkan, atau (2) seluruh periode
// kegiatan sudah lewat. Untuk acara/proyek multi-hari, tanggal akhir yang menjadi
// batas arsip; tanggal mulai saja tidak cukup. Perbandingan memakai HARI dalam
// WIB, sehingga kegiatan yang berakhir hari ini tetap aktif sampai hari berganti.
import type { EventRow } from "./types";

export type EventArchiveInfo = Pick<EventRow, "status" | "event_date"> & Partial<Pick<EventRow, "end_date">>;

export type ArchiveReason = "completed" | "archived" | "cancelled" | "lewat";

/** Hari ini dalam WIB, format "YYYY-MM-DD" — stabil terhadap zona waktu server. */
export function wibToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Sebab kegiatan masuk arsip, atau null bila masih aktif. */
export function archiveReason(ev: EventArchiveInfo, now: Date = new Date()): ArchiveReason | null {
  if (ev.status === "completed") return "completed";
  if (ev.status === "archived") return "archived";
  if (ev.status === "cancelled") return "cancelled";
  const startDate = String(ev.event_date ?? "").slice(0, 10);
  const endDate = String(ev.end_date ?? "").slice(0, 10);
  const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);
  // End date must be valid and cannot predate a valid start date. If legacy or
  // damaged data has no valid period end, fall back to the start date safely.
  const date = validDate(endDate) && (!validDate(startDate) || endDate >= startDate)
    ? endDate
    : startDate;
  if (validDate(date) && date < wibToday(now)) return "lewat";
  return null;
}

export function isEventArchived(ev: EventArchiveInfo, now: Date = new Date()): boolean {
  return archiveReason(ev, now) !== null;
}

/** Keterangan singkat untuk label di kartu arsip. */
export function archiveReasonLabel(reason: ArchiveReason | null): string {
  switch (reason) {
    case "completed":
      return "Kegiatan selesai";
    case "archived":
      return "Diarsipkan panitia";
    case "cancelled":
      return "Kegiatan dibatalkan";
    case "lewat":
      return "Periode kegiatan sudah berakhir";
    default:
      return "";
  }
}

/** Status pengajuan yang masih menuntut tindakan panitia. */
export const NEEDS_ACTION = new Set(["pending", "needs_confirmation"]);
