import Link from "next/link";
import { Archive, ArrowLeft, ArrowRight, CalendarDays, ClipboardList, PackageCheck, Recycle, Camera, Building2 } from "lucide-react";
import { PublicFooter, formatDate, EmptyState } from "@/components/ui";
import { PublicHeader } from "@/components/public-header";
import { getArchivedEvents, getItemsWithStatus, getSurplus, getPhotos } from "@/lib/queries";
import { eventTypeLabel, groupPublicEvents, type PublicEventGroup } from "@/lib/event-type";

export const dynamic = "force-dynamic";

export default async function ArchivePage() {
  const events = await getArchivedEvents();
  const eventData = await Promise.all(
    events.map(async (ev) => ({
      ev,
      items: await getItemsWithStatus(ev.id, "public"),
      surplus: await getSurplus(ev.id),
      photos: await getPhotos(ev.id),
    }))
  );
  const grouped = groupPublicEvents(eventData.map((row) => ({ ...row, event_type: row.ev.event_type })));
  const groupOrder: PublicEventGroup[] = ["events", "projects"];

  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-10">
        <Link href="/" className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-stone-400 hover:text-emerald-700">
          <ArrowLeft className="h-3.5 w-3.5" /> Kembali ke papan
        </Link>
        <section className="mt-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <Archive className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-extrabold text-ink">Arsip Acara &amp; Proyek Cigatas</h1>
              <p className="text-xs text-stone-400">Rekam jejak kebaikan, dipisahkan antara agenda acara dan proyek pembangunan.</p>
            </div>
          </div>

          <div className="mt-5 flex flex-col gap-3 rounded-[22px] bg-emerald-50 px-4 py-3.5 ring-1 ring-emerald-900/5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-700 ring-1 ring-emerald-900/5">
                <ClipboardList className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[12px] font-extrabold text-ink">Rekap kegiatan aktif</p>
                <p className="mt-0.5 text-[11px] text-stone-500">Lihat laporan untuk kegiatan dan proyek yang masih berjalan.</p>
              </div>
            </div>
            <Link href="/rekap" className="inline-flex items-center gap-1 self-start text-[11px] font-extrabold text-emerald-800 hover:text-emerald-950 sm:self-auto">
              Buka rekap <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-5 space-y-6">
            {events.length === 0 && (
              <EmptyState icon={<Archive className="h-10 w-10" />} title="Belum ada arsip" subtitle="Acara atau proyek yang selesai akan tampil di sini." />
            )}
            {groupOrder.map((groupKey) => {
              const rows = grouped[groupKey];
              if (rows.length === 0) return null;
              const project = groupKey === "projects";
              return (
                <section key={groupKey} aria-labelledby={`archive-${groupKey}`}>
                  <div className="mb-3 flex items-end justify-between gap-3">
                    <div>
                      <h2 id={`archive-${groupKey}`} className="text-[15px] font-extrabold text-ink">{project ? "Proyek Pembangunan Selesai" : "Acara & Pengajian Terdahulu"}</h2>
                      <p className="mt-0.5 text-[11px] text-stone-400">{rows.length} arsip</p>
                    </div>
                    {project && <Building2 className="mb-1 h-5 w-5 text-emerald-700" />}
                  </div>
                  <div className="space-y-3">
                    {rows.map(({ ev, items, surplus, photos }) => {
                      const fulfilled = items.filter((i) => i.status === "fulfilled").length;
                      const period = `${formatDate(ev.event_date)}${ev.end_date && ev.end_date !== ev.event_date ? ` – ${formatDate(ev.end_date)}` : ""}`;
                      return (
                        <Link key={ev.id} href={`/arsip/${ev.slug}`} className="card block px-5 py-4 transition hover:shadow-md">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-base font-extrabold text-ink">{ev.title}</h3>
                                <span className="chip bg-amber-50 text-amber-800">{eventTypeLabel(ev.event_type)}</span>
                              </div>
                              <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-stone-400">
                                {project ? <Building2 className="h-3.5 w-3.5" /> : <CalendarDays className="h-3.5 w-3.5" />}
                                {project ? `Periode rencana: ${period}` : period}
                              </p>
                            </div>
                            <span className="chip shrink-0 bg-stone-100 text-stone-600">{project ? "Proyek selesai" : "Selesai"}</span>
                          </div>
                          <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-stone-500">{ev.description}</p>
                          <div className="mt-3 flex flex-wrap gap-2 text-[12px] font-bold text-stone-500">
                            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-emerald-700">
                              <PackageCheck className="h-3.5 w-3.5" /> {fulfilled}/{items.length} {project ? "kebutuhan terpenuhi" : "terpenuhi"}
                            </span>
                            {surplus.length > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-amber-700">
                                <Recycle className="h-3.5 w-3.5" /> {surplus.length} sisa barang
                              </span>
                            )}
                            {photos.length > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-1 text-sky-700">
                                <Camera className="h-3.5 w-3.5" /> {photos.length} foto
                              </span>
                            )}
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
