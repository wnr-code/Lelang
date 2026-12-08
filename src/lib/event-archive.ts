// Kapan sebuah kegiatan dianggap "arsip" untuk dasbor panitia.
//
// Arsip mengikuti status yang ditetapkan panitia, bukan tanggal rencana. Tanggal
// akhir bisa bergeser—terutama untuk proyek pembangunan—jadi kegiatan berstatus
// aktif tetap menampilkan pengajuan sampai panitia menandainya selesai, arsip,
// atau dibatalkan.
import type { EventRow } from "./types";

export type EventArchiveInfo = Pick<EventRow, "status">;

export type ArchiveReason = "completed" | "archived" | "cancelled";

/** Sebab kegiatan masuk arsip, atau null bila statusnya belum final. */
export function archiveReason(ev: EventArchiveInfo): ArchiveReason | null {
  if (ev.status === "completed") return "completed";
  if (ev.status === "archived") return "archived";
  if (ev.status === "cancelled") return "cancelled";
  return null;
}

export function isEventArchived(ev: EventArchiveInfo): boolean {
  return archiveReason(ev) !== null;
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
    default:
      return "";
  }
}

/** Status pengajuan yang masih menuntut tindakan panitia. */
export const NEEDS_ACTION = new Set(["pending", "needs_confirmation"]);
