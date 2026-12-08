import Image from "next/image";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Clock3,
  HandHeart,
  MapPin,
  PackageCheck,
  PackageOpen,
} from "lucide-react";
import { PublicFooter, formatDate } from "@/components/ui";
import { PublicHeader } from "@/components/public-header";
import { AnimatedGavel } from "@/components/animated-gavel";
import { GavelBrandIcon } from "@/components/gavel-brand-icon";
import { getActiveEvents, getItemsWithStatus } from "@/lib/queries";
import { summarizeAuction } from "@/lib/item-status";
import { formatEventTime } from "@/lib/event-time";
import { eventTypeLabel } from "@/lib/event-type";

export const dynamic = "force-dynamic";

export default async function LelangPage() {
  const events = await getActiveEvents();
  const eventData = await Promise.all(
    events.map(async (event) => {
      const items = await getItemsWithStatus(event.id, "public");
      return { event, summary: summarizeAuction(items) };
    })
  );
  const waitingNeeds = eventData.reduce((total, { summary }) => total + summary.needHelp, 0);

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

        <section
          aria-labelledby="lelang-hero-title"
          className="relative isolate mt-3 overflow-hidden rounded-[28px] bg-emerald-950 shadow-[0_16px_38px_-18px_rgba(6,78,46,0.72)] ring-1 ring-emerald-950/10"
        >
          <div className="absolute inset-y-0 right-0 w-[88%]">
            <Image
              src="/images/hero-illustration-lelang-majelis.webp"
              alt=""
              fill
              priority
              sizes="(max-width: 768px) 88vw, 560px"
              className="object-cover object-[68%_center]"
            />
          </div>
          <div className="absolute inset-0 bg-gradient-to-r from-emerald-950 via-emerald-950/90 to-emerald-950/35" />
          <div className="pointer-events-none absolute -left-12 -top-16 h-52 w-52 rounded-full border border-gold/15" />
          <div className="pointer-events-none absolute -bottom-16 right-8 h-44 w-44 rounded-full border border-white/10" />

          <div className="relative px-5 py-5 sm:px-7 sm:py-7">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 py-1.5 pl-2 pr-3 ring-1 ring-white/15 backdrop-blur-sm">
              <AnimatedGavel size={28} />
              <span className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-gold">
                Lelang Kebaikan Cigatas
              </span>
            </div>
            <h1
              id="lelang-hero-title"
              className="mt-3 max-w-[19rem] text-[26px] font-extrabold leading-[1.12] tracking-tight text-white sm:max-w-md sm:text-3xl"
            >
              Temukan kebaikan yang sedang menunggu.
            </h1>
            <p className="mt-2 max-w-[24rem] text-[12px] font-medium leading-relaxed text-emerald-50/90 sm:text-sm">
              Pilih kegiatan yang dekat di hati, lihat kebutuhan yang masih terbuka, lalu ikut membantu sesuai kemampuan.
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5 text-[11px] font-bold text-white ring-1 ring-white/15 backdrop-blur-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                <strong className="tabular-nums">{events.length}</strong> lelang aktif
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5 text-[11px] font-bold text-white ring-1 ring-white/15 backdrop-blur-sm">
                <PackageOpen className="h-3.5 w-3.5 text-gold" />
                <strong className="tabular-nums">{waitingNeeds}</strong> kebutuhan menunggu
              </span>
            </div>

            {events.length > 0 && (
              <Link
                href="#daftar"
                className="mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-gold to-[#f7dda0] px-4 py-2.5 text-xs font-extrabold text-emerald-950 shadow-lg shadow-emerald-950/20 transition hover:-translate-y-0.5 hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-emerald-900 active:scale-[0.98]"
              >
                Jelajahi kegiatan <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            )}
          </div>
        </section>

        <section id="daftar" aria-labelledby="lelang-list-title" className="mt-7 scroll-mt-24">
          <div className="mb-1 flex items-end justify-between gap-3">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-emerald-700">
                Pilih cara berbagi
              </p>
              <h2 id="lelang-list-title" className="mt-1 text-lg font-extrabold leading-tight text-ink">
                Kebaikan yang sedang berjalan
              </h2>
            </div>
            {events.length > 0 && (
              <span className="mb-0.5 inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-extrabold text-emerald-800">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                {events.length} aktif
              </span>
            )}
          </div>
          <p className="mb-4 text-xs leading-relaxed text-stone-500">
            Ketuk satu kegiatan untuk mengintip kebutuhan, progres, dan cara ikut membantu.
          </p>

          {eventData.length === 0 ? (
            <div className="card overflow-hidden rounded-[26px] px-4 py-5 sm:px-5">
              <div className="flex items-start gap-3">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-50 to-amber-50 ring-1 ring-emerald-900/5">
                  <GavelBrandIcon size={48} />
                </span>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-extrabold text-ink">Belum ada lelang aktif</h3>
                  <p className="mt-1 text-xs leading-relaxed text-stone-500">
                    Panitia sedang menyiapkan kegiatan berikutnya. Sambil menunggu, kenali dulu cara ikut Lelang Kebaikan.
                  </p>
                  <Link
                    href="/tutorial"
                    className="mt-3 inline-flex items-center gap-1 text-xs font-extrabold text-emerald-700 hover:text-emerald-900"
                  >
                    Kenali cara ikut lelang <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <ul className="space-y-3">
              {eventData.map(({ event, summary }) => {
                const eventTime = formatEventTime(event.event_time);
                const progress = summary.total > 0
                  ? Math.min(100, Math.round((summary.fulfilled / summary.total) * 100))
                  : 0;
                const needText = summary.needHelp > 0
                  ? `${summary.needHelp} kebutuhan masih menunggu bantuan`
                  : summary.fulfilled === summary.total
                    ? "Alhamdulillah, semua kebutuhan terpenuhi"
                    : "Tidak ada kebutuhan yang sedang dibuka";

                return (
                  <li key={event.id}>
                    <Link
                      href={`/kegiatan/${event.slug}`}
                      aria-label={`Lihat detail lelang ${event.title}`}
                      className="card group relative block overflow-hidden rounded-[26px] px-4 py-4 shadow-[0_8px_24px_rgba(7,91,53,0.07)] ring-1 ring-emerald-900/5 transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgba(7,91,53,0.13)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 motion-reduce:transition-none sm:px-5"
                    >
                      <span className="absolute inset-y-4 left-0 w-1 rounded-r-full bg-gradient-to-b from-gold via-emerald-500 to-emerald-800" aria-hidden="true" />
                      <div className="pl-1">
                        <div className="flex items-start gap-3">
                          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-50 to-amber-50 ring-1 ring-emerald-900/5 transition-transform duration-300 group-hover:scale-105">
                            <GavelBrandIcon size={42} className="drop-shadow-[0_2px_3px_rgba(7,91,53,0.18)]" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <span className="chip shrink-0 bg-emerald-100 text-emerald-800">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" /> Aktif
                              </span>
                              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                                Kegiatan lelang
                              </span>
                              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[9px] font-extrabold text-amber-800">
                                {eventTypeLabel(event.event_type)}
                              </span>
                            </div>
                            <h3 className="mt-1 break-words text-[16px] font-extrabold leading-snug text-ink">
                              {event.title}
                            </h3>
                          </div>
                          <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 transition group-hover:bg-emerald-700 group-hover:text-white">
                            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                          </span>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 text-[11px] font-semibold text-stone-500">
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
                              <span className="break-words">{event.location}</span>
                            </span>
                          )}
                        </div>

                        {event.description && (
                          <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-stone-500">
                            {event.description}
                          </p>
                        )}

                        {summary.total > 0 ? (
                          <div className="mt-4 rounded-[18px] bg-[#f4faf5] p-3.5 ring-1 ring-emerald-900/5">
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-[11px] font-bold text-stone-500">Progres kebaikan</span>
                              <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-extrabold text-emerald-800">
                                <PackageCheck className="h-3.5 w-3.5" />
                                {summary.fulfilled}/{summary.total} terpenuhi
                              </span>
                            </div>
                            <div
                              className="mt-2 h-2 overflow-hidden rounded-full bg-white ring-1 ring-emerald-900/5"
                              role="progressbar"
                              aria-label={`Progres kebutuhan ${event.title}`}
                              aria-valuemin={0}
                              aria-valuemax={summary.total}
                              aria-valuenow={summary.fulfilled}
                            >
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-emerald-700 via-emerald-500 to-emerald-400 transition-[width] duration-500 motion-reduce:transition-none"
                                style={{ width: `${progress}%` }}
                              />
                            </div>
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-2">
                              <span className={`inline-flex items-center gap-1.5 text-[11px] font-extrabold ${summary.needHelp > 0 ? "text-amber-800" : "text-emerald-800"}`}>
                                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-amber-700 shadow-sm">
                                  <PackageOpen className="h-3.5 w-3.5" />
                                </span>
                                {needText}
                              </span>
                              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-700">
                                Lihat kebutuhan <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                              </span>
                            </div>
                          </div>
                        ) : (
                          <p className="mt-4 rounded-2xl bg-stone-50 px-3.5 py-3 text-[11px] font-semibold text-stone-500 ring-1 ring-stone-200/60">
                            Kebutuhan kegiatan sedang disiapkan panitia.
                          </p>
                        )}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="relative mt-5 overflow-hidden rounded-[26px] bg-gradient-to-br from-amber-50 via-white to-emerald-50 p-4 ring-1 ring-amber-200/60 sm:p-5">
          <span className="pointer-events-none absolute -right-5 -top-7 opacity-[0.08]" aria-hidden="true">
            <GavelBrandIcon size={132} />
          </span>
          <div className="relative flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white text-emerald-700 shadow-sm ring-1 ring-emerald-900/5">
              <HandHeart className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-amber-800">
                Berbeda dari lelang biasa
              </p>
              <h2 className="mt-1 text-[14px] font-extrabold leading-snug text-ink">
                Yang kita tawarkan adalah bantuan, bukan harga.
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-stone-600">
                Lelang Kebaikan mengajak kita berbagi barang dan tenaga, bersama-sama sesuai kemampuan.
              </p>
              <Link
                href="/tutorial"
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-700 transition hover:text-emerald-900"
              >
                Kenali cara ikut lelang <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
