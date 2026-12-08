import { redirect } from "next/navigation";
import { Inbox, Archive } from "lucide-react";
import { isPanitia } from "@/lib/auth";
import { getSubmissions, getAllEvents } from "@/lib/queries";
import { SubmissionCard } from "@/components/panitia-submissions";
import { SubmissionFilters } from "@/components/submission-filters";
import { PurgeRejectedButton } from "@/components/purge-rejected";
import { ArchiveNoticeCard, ArchiveBanner, ArchivedSubmissionCard, ArsipGroupBadge } from "@/components/pengajuan-arsip";
import { EmptyState, formatDate } from "@/components/ui";
import { archiveReason, archiveReasonLabel, NEEDS_ACTION } from "@/lib/event-archive";
import type { EventRow } from "@/lib/types";

export const dynamic = "force-dynamic";

const FILTERS: { key: string; label: string }[] = [
  { key: "all", label: "Semua" },
  { key: "pending", label: "Menunggu" },
  { key: "needs_confirmation", label: "Konfirmasi" },
  { key: "approved", label: "Disetujui" },
  { key: "done", label: "Diterima" },
  { key: "rejected", label: "Ditolak" },
];
const VALID = new Set(["all", "pending", "needs_confirmation", "approved", "done", "rejected"]);

export default async function PengajuanPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; event?: string; arsip?: string }>;
}) {
  if (!(await isPanitia())) redirect("/panitia/login");
  const sp = await searchParams;
  // Default "Semua": kartu tetap terlihat setelah status berubah (tidak pindah tab / tidak hilang).
  const status = sp.status && VALID.has(sp.status) ? sp.status : "all";
  const requestedEventId = sp.event ? Number(sp.event) : undefined;

  const events = await getAllEvents();
  const reasonById = new Map<number, ReturnType<typeof archiveReason>>(
    events.map((e) => [e.id, archiveReason(e)]),
  );
  const isArchived = (eventId: number) => reasonById.get(eventId) != null;

  // Tautan lama (?event=<kegiatan arsip>) otomatis membuka bagian Arsip, bukan layar kosong.
  const requested = requestedEventId ? events.find((e) => e.id === requestedEventId) : undefined;
  const scope: "aktif" | "arsip" =
    sp.arsip === "1" || (requested ? isArchived(requested.id) : false) ? "arsip" : "aktif";
  const wantArchive = scope === "arsip";

  // Satu kueri untuk semua pengajuan, lalu dibagi di sini. Jumlah pada tab, kartu
  // arsip, dan daftar karena itu selalu cocok satu sama lain.
  const all = await getSubmissions(undefined, "all");
  const eventId = requested && isArchived(requested.id) === wantArchive ? requested.id : undefined;
  const inEvent = eventId ? all.filter((s) => s.event_id === eventId) : all;
  const inScope = inEvent.filter((s) => isArchived(s.event_id) === wantArchive);
  const subs = status === "all" ? inScope : inScope.filter((s) => s.status === status);

  const counts = inScope.reduce<Record<string, number>>((acc, s) => {
    acc[s.status] = (acc[s.status] ?? 0) + 1;
    return acc;
  }, {});
  const filters = FILTERS.map((f) => ({ ...f, count: f.key === "all" ? inScope.length : counts[f.key] ?? 0 }));
  const pendingCount = counts.pending ?? 0;
  // Jumlah ditolak pada cakupan yang sedang dilihat (sebelum saringan status),
  // jadi tombol sampah tetap terlihat walau tab yang dibuka bukan "Ditolak".
  const rejectedCount = inScope.filter((s) => s.status === "rejected").length;
  const eventTitle = eventId ? events.find((e) => e.id === eventId)?.title ?? "" : "";

  // Ringkasan lintas cakupan (tanpa filter) untuk saklar dan kartu arsip.
  const archivedAll = all.filter((s) => isArchived(s.event_id));
  const archivedWaiting = archivedAll.filter((s) => NEEDS_ACTION.has(s.status)).length;
  const scopeCounts = { aktif: all.length - archivedAll.length, arsip: archivedAll.length };

  const scopedEvents = events.filter((e) => isArchived(e.id) === wantArchive);
  const groups: { event: EventRow; rows: typeof subs }[] = wantArchive
    ? scopedEvents
        .map((event) => ({ event, rows: subs.filter((s) => s.event_id === event.id) }))
        .filter((g) => g.rows.length > 0)
    : [];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-extrabold text-ink">{wantArchive ? "Pengajuan Arsip" : "Kelola Pengajuan"}</h1>
          <p className="mt-0.5 text-sm text-stone-500">
            {wantArchive
              ? "Kegiatan yang ditandai selesai, diarsipkan, atau dibatalkan oleh panitia. Dipisah dari dasbor aktif."
              : `${pendingCount > 0 ? `${pendingCount} menunggu konfirmasi.` : "Tidak ada yang menunggu."} Satu tombol memajukan status pengajuan; kegiatan berstatus Aktif tetap di sini sampai panitia mengubah statusnya.`}
          </p>
          <p className="mt-1 text-[12px] text-stone-400">
            Disetujui ≠ diterima fisik. Jumlah diterima hanya bertambah saat ditandai diterima.
          </p>
        </div>
        <PurgeRejectedButton count={rejectedCount} scope={scope} eventId={eventId} eventTitle={eventTitle} />
      </div>

      <SubmissionFilters
        filters={filters}
        status={status}
        eventId={eventId}
        events={scopedEvents.map((e) => ({ id: e.id, title: e.title }))}
        scope={scope}
        scopeCounts={scopeCounts}
      />

      {wantArchive && <ArchiveBanner total={archivedAll.length} waiting={archivedWaiting} />}

      {subs.length === 0 ? (
        <EmptyState
          icon={wantArchive ? <Archive className="h-10 w-10" /> : <Inbox className="h-10 w-10" />}
          title={wantArchive ? "Arsip kosong" : "Tidak ada pengajuan aktif"}
          subtitle={
            wantArchive
              ? "Belum ada pengajuan dari kegiatan yang ditandai selesai, diarsipkan, atau dibatalkan."
              : "Pengajuan dari kegiatan berstatus Aktif tetap tampil meski tanggal rencana lewat, sampai panitia mengubah status kegiatan."
          }
        />
      ) : wantArchive ? (
        // Kartu simple, dikelompokkan per kegiatan dengan label ARSIP yang tegas.
        <div className="space-y-5">
          {groups.map(({ event, rows }) => (
            <section key={event.id}>
              <div className="mb-2 flex items-start gap-2.5">
                <ArsipGroupBadge />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-extrabold leading-tight text-ink">{event.title}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-stone-400">
                    {formatDate(event.event_date)}{event.end_date && event.end_date !== event.event_date ? ` – ${formatDate(event.end_date)}` : ""} · {archiveReasonLabel(reasonById.get(event.id) ?? null)} · {rows.length} pengajuan
                  </p>
                </div>
              </div>
              <div className="space-y-2">
                {rows.map((s) => <ArchivedSubmissionCard key={s.id} sub={s} />)}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {subs.map((s) => <SubmissionCard key={s.id} sub={s} />)}
        </div>
      )}

      {!wantArchive && <ArchiveNoticeCard total={archivedAll.length} waiting={archivedWaiting} />}
    </div>
  );
}
