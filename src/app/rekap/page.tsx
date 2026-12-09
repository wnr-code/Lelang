import Link from "next/link";
import { Archive, ArrowLeft, ArrowRight, ClipboardList } from "lucide-react";
import { PublicFooter, formatDate } from "@/components/ui";
import { PublicHeader } from "@/components/public-header";
import { PublicRecapIndex } from "@/components/public-recap-index";
import { getActiveEvents } from "@/lib/queries";
import { formatEventTime } from "@/lib/event-time";
import { isProjectEvent } from "@/lib/event-type";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Rekap Kegiatan Aktif",
  description: "Pilih rekap kegiatan atau proyek aktif dan lihat hasil pemenuhan serta unduhan laporan publik.",
};

export default async function PublicRecapIndexPage() {
  const events = await getActiveEvents();
  const recapEvents = events.map((event) => ({
    slug: event.slug,
    title: event.title,
    location: event.location,
    event_type: event.event_type,
    dateLabel: formatDate(event.event_date),
    endDateLabel: event.end_date && event.end_date !== event.event_date ? formatDate(event.end_date) : "",
    timeLabel: !isProjectEvent(event.event_type) && event.event_time ? formatEventTime(event.event_time) : "",
    dateSearchText: [event.event_date, event.end_date, event.event_time].filter(Boolean).join(" "),
  }));

  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-10">
        <Link href="/" className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-stone-400 transition hover:text-emerald-700">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Kembali ke beranda
        </Link>

        <section aria-labelledby="recap-index-title" className="relative mt-3 overflow-hidden rounded-[28px] bg-gradient-to-br from-emerald-950 via-emerald-900 to-emerald-800 px-5 py-5 text-white shadow-[0_16px_38px_-18px_rgba(6,78,46,0.72)] ring-1 ring-emerald-950/10 sm:px-7 sm:py-7">
          <span className="pointer-events-none absolute -bottom-10 -right-5 opacity-[0.08]" aria-hidden="true"><ClipboardList className="h-40 w-40" /></span>
          <div className="relative">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.16em] text-emerald-50 ring-1 ring-white/15">
              <ClipboardList className="h-3.5 w-3.5 text-amber-200" aria-hidden="true" /> Rekap publik
            </span>
            <h1 id="recap-index-title" className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">Rekap Kegiatan Aktif</h1>
            <p className="mt-2 max-w-xl text-[12px] leading-relaxed text-emerald-50/90 sm:text-sm">
              Pilih kegiatan atau proyek untuk melihat hasil pemenuhan dan mengunduh laporan publiknya.
            </p>
            <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-bold ring-1 ring-white/15">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" aria-hidden="true" />
              {events.length.toLocaleString("id-ID")} kegiatan &amp; proyek aktif
            </span>
          </div>
        </section>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-emerald-50 px-4 py-3 ring-1 ring-emerald-900/5">
          <p className="text-[11px] leading-relaxed text-emerald-900">Rekap kegiatan yang sudah selesai tetap tersedia di arsip.</p>
          <Link href="/arsip" className="inline-flex shrink-0 items-center gap-1 text-[11px] font-extrabold text-emerald-800 hover:text-emerald-950">
            Lihat rekap selesai <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {events.length === 0 ? (
          <section className="card mt-5 px-5 py-8 text-center" aria-labelledby="empty-recap-title">
            <Archive className="mx-auto h-9 w-9 text-emerald-600" aria-hidden="true" />
            <h2 id="empty-recap-title" className="mt-3 text-base font-extrabold text-ink">Belum ada kegiatan aktif untuk direkap</h2>
            <p className="mt-1 text-sm text-stone-500">Rekap kegiatan yang telah selesai bisa dilihat di arsip.</p>
            <Link href="/arsip" className="btn-primary mt-4 inline-flex px-4 py-2.5 text-xs">
              <Archive className="h-4 w-4" aria-hidden="true" /> Buka arsip kegiatan
            </Link>
          </section>
        ) : (
          <PublicRecapIndex events={recapEvents} />
        )}
      </main>
      <PublicFooter />
    </div>
  );
}
