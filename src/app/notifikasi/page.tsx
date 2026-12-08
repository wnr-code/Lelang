import Link from "next/link";
import { Bell, CalendarDays, BookOpen, Archive, ArrowRight, Clock3, Settings2, ChevronRight, Building2 } from "lucide-react";
import { PublicFooter, formatDate } from "@/components/ui";
import { PublicHeader } from "@/components/public-header";
import { getMemberNotifications, type NotifKind } from "@/lib/notifications";
import { getActiveEvents } from "@/lib/queries";
import { eventStartsAt } from "@/lib/event-time";
import { EventCountdown } from "@/components/event-countdown";
import { isProjectEvent } from "@/lib/event-type";
import { OrganicWaveDivider, ORGANIC_WAVE_COLORS } from "@/components/organic-wave-divider";

export const dynamic = "force-dynamic";
export const metadata = { title: "Notifikasi" };

const KIND_LABEL: Record<NotifKind, string> = { acara: "Acara", proyek: "Proyek", pengajian: "Pengajian", arsip: "Laporan" };
const KIND_ICON: Record<NotifKind, React.ComponentType<{ className?: string }>> = {
  acara: CalendarDays,
  proyek: Building2,
  pengajian: BookOpen,
  arsip: Archive,
};

export default async function NotifikasiPage() {
  const [items, events] = await Promise.all([getMemberNotifications(), getActiveEvents()]);
  const agendaEvents = events.filter((ev) => !isProjectEvent(ev.event_type));
  const featuredProject = events.find((ev) => isProjectEvent(ev.event_type));
  const upcoming = agendaEvents
    .map((ev) => ({ ev, starts: eventStartsAt(ev) }))
    .filter((x) => x.starts && x.starts.getTime() > Date.now())
    .sort((a, b) => a.starts!.getTime() - b.starts!.getTime());
  const next = upcoming[0];

  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-10">
        <div className="mt-5 flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
            <Bell className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-xl font-extrabold text-ink">Notifikasi</h1>
            <p className="text-[14px] text-stone-500">Informasi acara, proyek pembangunan, pengajian, dan laporan terbaru.</p>
          </div>
        </div>

        <Link href="/pengaturan" className="card mt-4 flex items-center gap-3 px-4 py-3.5 transition hover:shadow-md">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <Settings2 className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-extrabold text-ink">Kelola notifikasi</span>
            <span className="block text-[12px] font-semibold text-stone-500">Aktifkan / nonaktifkan semua notifikasi di Pengaturan</span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-stone-300" />
        </Link>

        {next ? (
          <section className="card mt-4 overflow-hidden">
            <div className="banner-grad text-white">
              <div className="px-5 pb-1 pt-4">
                <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-widest text-emerald-100">
                  <Clock3 className="h-3.5 w-3.5" /> Acara terdekat
                </p>
                <h2 className="mt-1 text-[18px] font-extrabold">{next.ev.title}</h2>
                <div className="mt-3">
                  <EventCountdown startsAt={next.starts!.toISOString()} />
                </div>
              </div>
              <OrganicWaveDivider
                variant="flow"
                size="sm"
                color={ORGANIC_WAVE_COLORS.white}
              />
            </div>
            <div className="px-5 py-3">
              <Link href={`/kegiatan/${next.ev.slug}`} className="inline-flex items-center gap-1.5 text-[14px] font-extrabold text-emerald-700">
                Lihat kebutuhan &amp; konfirmasi hadir <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </section>
        ) : featuredProject ? (
          <section className="card mt-4 overflow-hidden">
            <div className="banner-grad text-white">
              <div className="px-5 pb-4 pt-4">
                <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-widest text-emerald-100">
                  <Building2 className="h-3.5 w-3.5" /> Proyek pembangunan aktif
                </p>
                <h2 className="mt-1 text-[18px] font-extrabold">{featuredProject.title}</h2>
                <p className="mt-1 text-[12px] font-semibold text-emerald-50">Rencana pengerjaan {formatDate(featuredProject.event_date)}{featuredProject.end_date && featuredProject.end_date !== featuredProject.event_date ? ` – ${formatDate(featuredProject.end_date)}` : ""}</p>
              </div>
              <OrganicWaveDivider
                variant="flow"
                size="sm"
                color={ORGANIC_WAVE_COLORS.white}
              />
            </div>
            <div className="px-5 py-3">
              <Link href={`/kegiatan/${featuredProject.slug}`} className="inline-flex items-center gap-1.5 text-[14px] font-extrabold text-emerald-700">
                Lihat material, konsumsi pekerja &amp; tenaga <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </section>
        ) : null}

        <section className="mt-6">
          <h2 className="mb-3 text-[15px] font-extrabold text-ink">Semua Informasi</h2>
          <div className="space-y-3">
            {items.map((n) => {
              const Icon = KIND_ICON[n.kind];
              return (
                <Link key={n.id} href={n.href} className="card flex gap-3 px-4 py-3.5 transition hover:shadow-md">
                  <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-emerald-50 ring-1 ring-emerald-900/5">
                    {n.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={n.image} alt="" className="h-full w-full object-cover" loading="lazy" />
                    ) : (
                      <Icon className="absolute inset-0 m-auto h-7 w-7 text-emerald-600" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-600">
                      <Icon className="h-3 w-3" /> {KIND_LABEL[n.kind]}
                      {n.fresh && <span className="ml-auto rounded-full bg-gold/20 px-2 py-0.5 text-[11px] text-emerald-800">Baru</span>}
                    </span>
                    <span className="mt-0.5 block text-[15px] font-extrabold leading-snug text-ink">{n.title}</span>
                    <span className="mt-0.5 block text-[13px] leading-relaxed text-stone-500">{n.desc}</span>
                    <span className="mt-1 block text-[12px] font-semibold text-emerald-700">{n.timeLabel}</span>
                  </span>
                  <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-stone-300" />
                </Link>
              );
            })}
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
