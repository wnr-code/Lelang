// Notifikasi anggota: acara terjadwal, proyek pembangunan aktif, pengajian rutin, dan arsip.
// Dipakai oleh lonceng (badge) dan halaman /notifikasi.
import { getActiveEvents, getArchivedEvents } from "./queries";
import { ROUTINE, nextMalamJumatKe4, formatRoutineDate } from "./routine";
import { eventStartsAt, formatEventTime, countdownLabel, formatWIBDate } from "./event-time";
import { isProjectEvent } from "./event-type";
import { relativeTime } from "./time-label";

export type NotifKind = "acara" | "proyek" | "pengajian" | "arsip";

export interface NotifItem {
  id: string;
  kind: NotifKind;
  title: string;
  desc: string;
  /** waktu tampil (ISO atau "YYYY-MM-DD HH:MM:SS"); null bila tidak ada */
  time: string | null;
  timeLabel: string;
  image: string | null;
  href: string;
  fresh: boolean;
}

function short(text: string, max = 110): string {
  const t = text.trim().replace(/\s+/g, " ");
  return t.length > max ? t.slice(0, max - 1) + "…" : t;
}

function projectPeriod(event: { event_date: string | null; end_date: string | null }): string {
  const start = formatWIBDate(event.event_date);
  const end = event.end_date && event.end_date !== event.event_date
    ? ` – ${formatWIBDate(event.end_date)}`
    : "";
  return `${start}${end}`;
}

export async function getMemberNotifications(): Promise<NotifItem[]> {
  const [active, archived] = await Promise.all([getActiveEvents(), getArchivedEvents()]);
  const items: NotifItem[] = [];

  for (const ev of active) {
    const project = isProjectEvent(ev.event_type);
    const starts = project ? null : eventStartsAt(ev);
    const timeText = project ? "" : formatEventTime(ev.event_time);
    items.push({
      id: `${project ? "proyek" : "acara"}-${ev.id}`,
      kind: project ? "proyek" : "acara",
      title: ev.title,
      desc: short(ev.description || (project
        ? "Proyek pembangunan aktif. Dukung material, perlengkapan, konsumsi pekerja, atau tenaga dan keahlian."
        : "Kegiatan Cigatas — buka untuk melihat kebutuhan dan menawarkan bantuan.")),
      time: project ? ev.created_at : starts ? starts.toISOString() : ev.created_at,
      timeLabel: project
        ? `Rencana pengerjaan ${projectPeriod(ev)}`
        : starts
          ? `${starts.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" })}${timeText ? ` · ${timeText}` : ""} · ${countdownLabel(starts)}`
          : `Diumumkan ${relativeTime(ev.created_at)}`,
      image: ev.cover_image || (project ? null : "/images/hero-mosque.webp"),
      href: `/kegiatan/${ev.slug}`,
      fresh: true,
    });
  }

  const next = nextMalamJumatKe4();
  items.push({
    id: "pengajian-rutin",
    kind: "pengajian",
    title: `Pengajian Rutin — ${ROUTINE.title}`,
    desc: short(`${ROUTINE.place} · ${ROUTINE.speaker} (${ROUTINE.speakerRole})`),
    time: next.toISOString(),
    timeLabel: `${formatRoutineDate(next)} · ${ROUTINE.time} · ${countdownLabel(next)}`,
    image: ROUTINE.poster,
    href: "/informasi",
    fresh: true,
  });

  for (const ev of archived.slice(0, 3)) {
    const project = isProjectEvent(ev.event_type);
    items.push({
      id: `${project ? "proyek-arsip" : "arsip"}-${ev.id}`,
      kind: project ? "proyek" : "arsip",
      title: project ? `Proyek selesai: ${ev.title}` : `Laporan: ${ev.title}`,
      desc: short(ev.description || (project
        ? "Panitia telah mengonfirmasi proyek selesai. Lihat rekap pemenuhan dan dokumentasinya."
        : "Kegiatan selesai. Lihat laporan, dokumentasi, dan sisa barang.")),
      time: ev.completed_at || ev.created_at,
      timeLabel: project
        ? `Proyek selesai ${relativeTime(ev.completed_at || ev.created_at)}`
        : `Selesai ${relativeTime(ev.completed_at || ev.created_at)}`,
      image: ev.cover_image || (project ? null : "/images/footer-leaves.webp"),
      href: `/arsip/${ev.slug}`,
      fresh: false,
    });
  }

  items.sort((a, b) => {
    if (a.fresh !== b.fresh) return a.fresh ? -1 : 1;
    const ta = a.time ? new Date(a.time.includes("T") ? a.time : a.time.replace(" ", "T") + "Z").getTime() : 0;
    const tb = b.time ? new Date(b.time.includes("T") ? b.time : b.time.replace(" ", "T") + "Z").getTime() : 0;
    return ta - tb;
  });
  return items;
}

/** Jumlah badge lonceng anggota = acara, proyek aktif, dan pengajian rutin. */
export async function getMemberNotifCount(): Promise<number> {
  const items = await getMemberNotifications();
  return items.filter((i) => i.fresh).length;
}
