import Image from "next/image";
import Link from "next/link";
import { ArrowDownRight, ArrowLeft, ArrowRight, Building2, HandHeart, PackageOpen } from "lucide-react";
import { PublicFooter } from "@/components/ui";
import { PublicHeader } from "@/components/public-header";
import { AnimatedGavel } from "@/components/animated-gavel";
import { getActiveEvents, getItemsWithStatus } from "@/lib/queries";
import { summarizeAuction } from "@/lib/item-status";
import { groupPublicEvents, PUBLIC_EVENT_GROUP_META, type PublicEventGroup } from "@/lib/event-type";
import { PublicEventCard } from "@/components/public-event-card";

export const dynamic = "force-dynamic";

export default async function LelangPage() {
  const events = await getActiveEvents();
  const eventData = await Promise.all(
    events.map(async (event) => {
      const items = await getItemsWithStatus(event.id, "public");
      return { event, summary: summarizeAuction(items) };
    })
  );
  const summaries = new Map(eventData.map(({ event, summary }) => [event.id, summary]));
  const grouped = groupPublicEvents(events);
  const groupOrder: PublicEventGroup[] = ["events", "projects"];
  const visibleGroups = groupOrder
    .map((key) => ({ key, ...PUBLIC_EVENT_GROUP_META[key], events: grouped[key] }))
    .filter((group) => group.events.length > 0);
  const waitingNeeds = eventData.reduce((total, { summary }) => total + summary.needHelp, 0);

  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-10">
        <Link href="/" className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-stone-400 transition hover:text-emerald-700">
          <ArrowLeft className="h-3.5 w-3.5" /> Kembali ke beranda
        </Link>

        <section aria-labelledby="lelang-hero-title" className="relative isolate mt-3 overflow-hidden rounded-[28px] bg-emerald-950 shadow-[0_16px_38px_-18px_rgba(6,78,46,0.72)] ring-1 ring-emerald-950/10">
          <div className="absolute inset-y-0 right-0 w-[88%]">
            <Image
              src="/images/hero-gotong-royong.webp"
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
              <span className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-gold">Lelang Kebaikan Cigatas</span>
            </div>
            <h1 id="lelang-hero-title" className="mt-3 max-w-[19rem] text-[26px] font-extrabold leading-[1.12] tracking-tight text-white sm:max-w-md sm:text-3xl">
              Pilih cara berbagi yang paling dekat di hati.
            </h1>
            <p className="mt-2 max-w-[25rem] text-[12px] font-medium leading-relaxed text-emerald-50/90 sm:text-sm">
              Agenda acara dan pengajian dipisahkan dari proyek pembangunan. Di dalam proyek, kebutuhan dikelompokkan menjadi material, perlengkapan, konsumsi pekerja, dan tenaga/keahlian.
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5 text-[11px] font-bold text-white ring-1 ring-white/15 backdrop-blur-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                <strong className="tabular-nums">{events.length}</strong> kegiatan &amp; proyek aktif
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5 text-[11px] font-bold text-white ring-1 ring-white/15 backdrop-blur-sm">
                <PackageOpen className="h-3.5 w-3.5 text-gold" />
                <strong className="tabular-nums">{waitingNeeds}</strong> kebutuhan menunggu
              </span>
            </div>

            {visibleGroups.length > 0 && (
              <Link href={`#${visibleGroups[0].key}`} className="mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-gold to-[#f7dda0] px-4 py-2.5 text-xs font-extrabold text-emerald-950 shadow-lg shadow-emerald-950/20 transition hover:-translate-y-0.5 hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-emerald-900 active:scale-[0.98]">
                Jelajahi kebaikan <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            )}
          </div>
        </section>

        {visibleGroups.length > 1 && (
          <nav aria-label="Pilih jenis kegiatan" className="no-scrollbar mt-5 flex gap-2 overflow-x-auto pb-1">
            {visibleGroups.map((group) => (
              <a key={group.key} href={`#${group.key}`} className="inline-flex shrink-0 items-center gap-2 rounded-full bg-white px-3.5 py-2 text-xs font-extrabold text-emerald-800 ring-1 ring-emerald-900/10 transition hover:bg-emerald-50">
                {group.key === "projects" && <Building2 className="h-3.5 w-3.5" />}
                {group.title}
                <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] tabular-nums">{group.events.length}</span>
              </a>
            ))}
          </nav>
        )}

        <section id="daftar" aria-label="Daftar acara dan proyek aktif" className="mt-7 scroll-mt-24 space-y-8">
          {visibleGroups.length === 0 ? (
            <div className="card overflow-hidden rounded-[26px] px-4 py-5 sm:px-5">
              <div className="flex items-start gap-3">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-50 to-amber-50 ring-1 ring-emerald-900/5">
                  <Building2 className="h-8 w-8 text-emerald-700" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-[15px] font-extrabold text-ink">Belum ada kegiatan atau proyek aktif</h2>
                  <p className="mt-1 text-xs leading-relaxed text-stone-500">Panitia sedang menyiapkan agenda dan kebutuhan berikutnya.</p>
                  <Link href="/tutorial" className="mt-3 inline-flex items-center gap-1 text-xs font-extrabold text-emerald-700 hover:text-emerald-900">
                    Kenali cara ikut Lelang Kebaikan <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          ) : visibleGroups.map((group) => (
            <section key={group.key} id={group.key} aria-labelledby={`${group.key}-title`} className="scroll-mt-24">
              <div className="mb-3 flex items-end justify-between gap-3">
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-emerald-700">{group.events.length} aktif</p>
                  <h2 id={`${group.key}-title`} className="mt-1 text-lg font-extrabold leading-tight text-ink">{group.title}</h2>
                  <p className="mt-1 text-xs leading-relaxed text-stone-500">{group.description}</p>
                </div>
                {group.key === "projects" && <Building2 className="mb-1 h-6 w-6 shrink-0 text-emerald-700" />}
              </div>
              <ul className="space-y-3">
                {group.events.map((event) => {
                  const summary = summaries.get(event.id);
                  if (!summary) return null;
                  return <PublicEventCard key={event.id} event={event} summary={summary} />;
                })}
              </ul>
            </section>
          ))}
        </section>

        <section className="relative mt-7 overflow-hidden rounded-[26px] bg-gradient-to-br from-amber-50 via-white to-emerald-50 p-4 ring-1 ring-amber-200/60 sm:p-5">
          <span className="pointer-events-none absolute -right-5 -top-7 opacity-[0.08]" aria-hidden="true"><Building2 className="h-32 w-32" /></span>
          <div className="relative flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white text-emerald-700 shadow-sm ring-1 ring-emerald-900/5">
              <HandHeart className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-amber-800">Berbeda dari lelang biasa</p>
              <h2 className="mt-1 text-[14px] font-extrabold leading-snug text-ink">Yang kita tawarkan adalah bantuan, bukan harga.</h2>
              <p className="mt-1 text-xs leading-relaxed text-stone-600">Untuk proyek pembangunan, material, perlengkapan, konsumsi pekerja, dan tenaga tetap menjadi kategori kebutuhan di dalam satu proyek.</p>
              <Link href="/tutorial" className="mt-3 inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-700 transition hover:text-emerald-900">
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
