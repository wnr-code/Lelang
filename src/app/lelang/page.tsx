import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Clock3,
  Gavel,
  MapPin,
  PackageCheck,
  PackageOpen,
} from "lucide-react";
import { EmptyState, PublicFooter, formatDate } from "@/components/ui";
import { PublicHeader } from "@/components/public-header";
import { getActiveEvents, getItemsWithStatus } from "@/lib/queries";
import { summarizeAuction } from "@/lib/item-status";
import { formatEventTime } from "@/lib/event-time";

export const dynamic = "force-dynamic";

export default async function LelangPage() {
  const events = await getActiveEvents();
  const eventData = await Promise.all(
    events.map(async (event) => {
      const items = await getItemsWithStatus(event.id, "public");
      return { event, summary: summarizeAuction(items) };
    })
  );

  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-10">
        <Link
          href="/"
          className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-stone-400 transition hover:text-emerald-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Kembali ke beranda
        </Link>

        <section className="mt-3">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <Gavel className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-emerald-700">
                Lelang Kebaikan Cigatas
              </p>
              <h1 className="mt-0.5 text-xl font-extrabold text-ink">Daftar Lelang Aktif</h1>
              <p className="mt-1 text-xs leading-relaxed text-stone-500">
                Pilih kegiatan yang masih aktif, lalu buka detailnya untuk melihat kebutuhan dan ikut membantu.
              </p>
            </div>
          </div>

          <div className="mt-5">
            {eventData.length === 0 ? (
              <EmptyState
                icon={<Gavel className="h-10 w-10" />}
                title="Belum ada lelang aktif"
                subtitle="Kegiatan baru akan muncul di sini saat lelangnya dibuka oleh panitia."
              />
            ) : (
              <>
                <p className="mb-3 text-xs font-bold text-stone-500" aria-live="polite">
                  {events.length} lelang aktif
                </p>
                <ul className="space-y-3">
                  {eventData.map(({ event, summary }) => {
                    const eventTime = formatEventTime(event.event_time);
                    return (
                      <li key={event.id}>
                        <Link
                          href={`/kegiatan/${event.slug}`}
                          aria-label={`Lihat detail lelang ${event.title}`}
                          className="card group block px-4 py-4 transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 sm:px-5"
                        >
                          <div className="flex items-start gap-3">
                            <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                              <Gavel className="h-5 w-5" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <h2 className="break-words text-[15px] font-extrabold leading-snug text-ink">
                                  {event.title}
                                </h2>
                                <span className="chip shrink-0 bg-emerald-100 text-emerald-800">Aktif</span>
                              </div>
                              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold text-stone-500">
                                <span className="inline-flex items-center gap-1">
                                  <CalendarDays className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                                  {formatDate(event.event_date)}
                                </span>
                                {eventTime && (
                                  <span className="inline-flex items-center gap-1">
                                    <Clock3 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                                    {eventTime}
                                  </span>
                                )}
                                {event.location && (
                                  <span className="inline-flex items-center gap-1">
                                    <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                                    {event.location}
                                  </span>
                                )}
                              </div>
                            </div>
                            <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-stone-300 transition group-hover:translate-x-0.5 group-hover:text-emerald-700" aria-hidden="true" />
                          </div>

                          {event.description && (
                            <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-stone-500">
                              {event.description}
                            </p>
                          )}

                          <div className="mt-3 flex flex-wrap gap-2 border-t border-stone-100 pt-3 text-[11px] font-bold">
                            {summary.total > 0 ? (
                              <>
                                <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-amber-800">
                                  <PackageOpen className="h-3.5 w-3.5" />
                                  {summary.needHelp} masih butuh bantuan
                                </span>
                                <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-emerald-800">
                                  <PackageCheck className="h-3.5 w-3.5" />
                                  {summary.fulfilled}/{summary.total} kebutuhan terpenuhi
                                </span>
                              </>
                            ) : (
                              <span className="text-stone-400">Kebutuhan belum ditambahkan</span>
                            )}
                            <span className="ml-auto inline-flex items-center gap-1 self-center text-emerald-700">
                              Lihat detail <ArrowRight className="h-3 w-3" aria-hidden="true" />
                            </span>
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
