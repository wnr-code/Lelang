import Link from "next/link";
import Image from "next/image";
import {
  CalendarDays, PackageOpen, Megaphone, Package,
  Users, ChevronRight, SearchCheck, ClipboardList, BookOpenText, Building2,
} from "lucide-react";
import { PublicFooter, relativeTime } from "@/components/ui";
import { PublicHeader } from "@/components/public-header";
import { getActiveEvents, getLatestAnnouncement, getPublicImpact } from "@/lib/queries";
import { ROUTINE, nextMalamJumatKe4, formatRoutineDate } from "@/lib/routine";
import { EventCarousel } from "@/components/event-carousel";
import { AnimatedGavel } from "@/components/animated-gavel";
import { ShareBanner } from "@/components/share-banner";
import { PublicImpactStrip } from "@/components/public-impact";
import { eventStartsAt } from "@/lib/event-time";
import { groupPublicEvents, isProjectEvent } from "@/lib/event-type";
import { InfaqDanaLinkCard } from "@/components/infaq-dana-link";
import { HikmahCard, HikamPrinciples } from "@/components/hikmah-card";
import { hikmahForDate } from "@/lib/hikam";
import { InfoHint } from "@/components/info-hint";
import { OrganicWaveDivider, ORGANIC_WAVE_COLORS } from "@/components/organic-wave-divider";
import { FloatingLeaves } from "@/components/floating-leaves";
import { HomeHeroIllustrations } from "@/components/home-hero-illustrations";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [events, latestInfo, impact] = await Promise.all([
    getActiveEvents(), getLatestAnnouncement(), getPublicImpact(),
  ]);
  const nextRoutine = nextMalamJumatKe4();
  const groupedEvents = groupPublicEvents(events);
  const agendaEvents = groupedEvents.events;
  const projects = groupedEvents.projects;
  const first = events[0];
  const recapHref = events.length > 0 ? "/rekap" : "/arsip";
  // Tautan Infaq Dana mengutamakan acara berikutnya; bila tidak ada, gunakan proyek aktif.
  const upcoming = agendaEvents
    .map((ev) => ({ ev, starts: eventStartsAt(ev) }))
    .filter((x) => x.starts && x.starts.getTime() > Date.now())
    .sort((a, b) => a.starts!.getTime() - b.starts!.getTime());
  const featuredProject = projects[0];
  const donationEvent = upcoming[0]?.ev ?? agendaEvents[0] ?? featuredProject;

  const menu = [
    { href: "/lelang", title: "Lelang Kebaikan", desc: "Acara & Proyek", img: "/images/gavel.webp", tile: "bg-amber-100", ic: "text-amber-600" },
    { href: "/informasi", title: "Agenda Kegiatan", desc: "Lihat Jadwal & Info", icon: CalendarDays, tile: "bg-emerald-100", ic: "text-emerald-700" },
    { href: first ? `/kegiatan/${first.slug}` : "/lelang", title: first && isProjectEvent(first.event_type) ? "Proyek Pembangunan" : "Kebutuhan Kegiatan", desc: "Lihat & Dukung", icon: first && isProjectEvent(first.event_type) ? Building2 : Package, tile: "bg-orange-100", ic: "text-orange-500" },
    { href: "/tentang", title: "Profil", desc: "Struktur & Kontak", icon: Users, tile: "bg-emerald-100", ic: "text-emerald-700" },
  ];

  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader />
      <main className="mx-auto w-full max-w-3xl flex-1">
        {/* ---------- Hero: lima ilustrasi berganti, daun dan gelombang organik ---------- */}
        <section className="relative overflow-hidden">
          <HomeHeroIllustrations />
          <FloatingLeaves
            variant="sprig"
            tone="green"
            className="right-2 top-20 z-[1] h-14 w-14 opacity-75 sm:right-5 sm:top-24 sm:h-16 sm:w-16"
          />
          <div className="relative z-10 px-4 pb-1 pt-8">
            <div className="max-w-[72%] sm:max-w-[56%]">
              <div className="flex items-start gap-2">
                {/* Palu mengetuk beranimasi — sama dengan loader & banner Lelang Live. */}
                <AnimatedGavel size={48} className="mt-1" />
                <h1 className="text-[38px] font-extrabold leading-[0.98] tracking-tight text-emerald-900 sm:text-[54px]">
                  Lelang<br /><span className="text-emerald-700">Kebaikan</span>
                </h1>
              </div>
              <p className="mt-2 text-[15px] font-bold italic text-emerald-800 sm:text-lg">Bersama dalam Kebaikan</p>
              <p className="mt-1 text-[12px] font-medium leading-relaxed text-ink/70 sm:text-[13px]">
                Dari Kita Untuk Kita — Berbagi, Menguatkan, Meraih Ridha Allah
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <Link
                  href="/tentang"
                  className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-800 to-emerald-600 px-4 py-2 text-[12px] font-extrabold text-white shadow-md shadow-emerald-800/25 transition active:scale-[0.98]"
                >
                  Tentang <ChevronRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/tutorial"
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-4 py-2 text-[12px] font-extrabold text-emerald-800 shadow-sm ring-1 ring-emerald-900/10 transition hover:bg-white active:scale-[0.98]"
                >
                  <BookOpenText className="h-3.5 w-3.5" /> Tutorial
                </Link>
                <ShareBanner url="/" label="Bagikan" className="rounded-full" />
              </div>
            </div>

          </div>
          <OrganicWaveDivider
            variant="hero"
            size="lg"
            color={ORGANIC_WAVE_COLORS.page}
            accent="#c6ebd3"
            className="relative z-10"
          />
        </section>

        {/* ---------- Kegiatan lelang aktif: semua jenis dalam satu marquee ---------- */}
        <section id="kegiatan" className="scroll-mt-24 px-4 pt-1">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-[15px] font-extrabold text-ink">Kegiatan Lelang Aktif</h2>
              <p className="mt-0.5 text-[11px] text-stone-400">Acara dan proyek aktif tampil bersama di sini.</p>
            </div>
            <Link href="/lelang" className="inline-flex items-center gap-0.5 text-[12px] font-bold text-emerald-700">
              Lihat Semua <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {events.length === 0 ? (
            <div className="card flex flex-col items-center gap-2 px-4 py-7 text-center">
              <PackageOpen className="h-8 w-8 text-emerald-300" />
              <p className="text-sm font-bold text-stone-600">Belum ada kegiatan aktif</p>
              <p className="text-xs text-stone-400">Acara dan proyek aktif akan tampil di bagian ini.</p>
            </div>
          ) : (
            <EventCarousel events={events} />
          )}
        </section>


        {/* ---------- Informasi Kegiatan ---------- */}
        <section id="informasi" className="mt-7 scroll-mt-24 px-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[15px] font-extrabold text-ink">Informasi Kegiatan</h2>
            <Link href="/informasi" className="inline-flex items-center gap-0.5 text-[12px] font-bold text-emerald-700">
              Lihat Semua <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <Link href="/informasi" className="card flex items-center gap-3 px-3 py-3 transition hover:shadow-md">
            <span className="flex h-[62px] w-[62px] shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-emerald-100">
              {latestInfo?.image_path ? (
                <Image src={latestInfo.image_path} alt="" width={124} height={124} className="h-full w-full object-cover" />
              ) : (
                <Megaphone className="h-8 w-8 text-emerald-700" strokeWidth={1.8} />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-[15px] font-extrabold text-ink">
                <span className="truncate">{latestInfo?.title || "Pengumuman"}</span>
                <span className="inline-flex shrink-0 items-center gap-1 text-[12px] font-bold text-emerald-600">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Baru
                </span>
              </p>
              <p className="mt-0.5 line-clamp-2 text-[13px] leading-relaxed text-stone-500">
                {latestInfo?.body || (first
                  ? isProjectEvent(first.event_type)
                    ? `Mari dukung proyek pembangunan ${first.title} dengan material, konsumsi pekerja, dan tenaga bersama Cigatas.`
                    : `Mari dukung kegiatan ${first.title} bersama Cigatas. Kebutuhan: barang, sembako & tenaga.`
                  : `${ROUTINE.title} — ${formatRoutineDate(nextRoutine)}, ${ROUTINE.time}.`)}
              </p>
              <p className="mt-1 text-[11px] text-stone-400">
                {latestInfo ? relativeTime(latestInfo.updated_at || latestInfo.created_at) : (first ? relativeTime(first.created_at) : ROUTINE.place)}
              </p>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-stone-300" />
          </Link>
        </section>

        {/* ---------- Angka kebaikan bersama (dulu hanya di dasbor panitia) ---------- */}
        <PublicImpactStrip impact={impact} recapHref={recapHref} />

        {/* ---------- Ruh aplikasi: Ilmu Hikam, tanpa peringkat kebaikan ---------- */}
        <section className="mt-7 px-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="text-[15px] font-extrabold text-ink">Ruh Lelang Kebaikan</h2>
                <InfoHint title="Tentang Ruh Lelang Kebaikan">
                  <p>
                    Pesan hikmah berganti setiap hari sebagai pengingat, bukan untuk membanggakan
                    diri. Lima prinsipnya menjadi cara mengelola kegiatan: ikhlas, tawadhu,
                    ta’awun, syukur, dan amanah.
                  </p>
                  <p>
                    Pengingat Cigatas ini terinspirasi Ilmu Hikam, bukan kutipan kitab dan bukan
                    atas nama ulama tertentu. Nama konsep <b>Lelang Kebaikan Bersama</b> juga
                    berbeda dari angka <b>Kebaikan Bersama</b> di beranda.
                  </p>
                </InfoHint>
              </div>
              <p className="mt-0.5 text-[11.5px] text-stone-400">Bukan prestasi, bukan tempat mencari pengakuan.</p>
            </div>
            <Link href="/tentang#hikam" className="inline-flex shrink-0 items-center gap-0.5 text-[12px] font-bold text-emerald-700">
              Pelajari <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <HikmahCard message={hikmahForDate()} />
          <div className="mt-2.5">
            <HikamPrinciples compact />
          </div>
        </section>

        {/* ---------- Menu Utama ---------- */}
        <section className="mt-7 px-4">
          <h2 className="mb-3 text-[15px] font-extrabold text-ink">Menu Utama</h2>
          <div className="grid grid-cols-2 gap-2.5">
            {menu.map((m) => (
              <Link key={m.title} href={m.href} className="card flex items-center gap-2.5 px-3 py-3 transition hover:shadow-md active:scale-[0.99]">
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${m.tile}`}>
                  {m.img ? (
                    <Image src={m.img} alt="" width={88} height={88} className="h-8 w-8 object-contain" />
                  ) : (
                    m.icon && <m.icon className={`h-[22px] w-[22px] ${m.ic}`} strokeWidth={1.9} />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-extrabold leading-tight text-ink">{m.title}</p>
                  <p className="mt-0.5 truncate text-[11px] text-stone-400">{m.desc}</p>
                </div>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-stone-300" />
              </Link>
            ))}
          </div>
          <div className="mt-2.5">
            <InfaqDanaLinkCard
              href={donationEvent ? `/infaq-dana?kegiatan=${donationEvent.slug}` : "/infaq-dana"}
              title="Infaq Dana"
              description="Transfer bank, lalu konfirmasi. Jumlah infaq tidak ditampilkan."
            />
          </div>
          <Link
            href="/lacak"
            className="mt-2.5 flex items-center gap-2.5 rounded-2xl bg-white/70 px-3 py-2.5 ring-1 ring-emerald-900/5 transition hover:bg-white"
          >
            <SearchCheck className="h-4 w-4 shrink-0 text-emerald-700" />
            <span className="flex-1 text-[12px] font-bold text-stone-600">
              Lacak bantuan saya <span className="font-medium text-stone-400">· kode CGT-xxxxxx</span>
            </span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-stone-300" />
          </Link>
          <Link
            href={recapHref}
            className="mt-2.5 flex items-center gap-2.5 rounded-2xl bg-white/70 px-3 py-2.5 ring-1 ring-emerald-900/5 transition hover:bg-white"
          >
            <ClipboardList className="h-4 w-4 shrink-0 text-emerald-700" />
            <span className="flex-1 text-[12px] font-bold text-stone-600">
              Rekap kegiatan <span className="font-medium text-stone-400">· pilih kegiatan untuk melihat hasil</span>
            </span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-stone-300" />
          </Link>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
