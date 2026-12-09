import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, MapPin, Clock3, ArrowRight, ClipboardList } from "lucide-react";
import { PublicFooter, formatDate } from "@/components/ui";
import { PublicHeader } from "@/components/public-header";
import { EventRecapBody } from "@/components/event-recap";
import { RecapDownload } from "@/components/recap-download";
import { getEventBySlug, getItemsWithStatus, getSurplus, getPhotos } from "@/lib/queries";
import { formatEventTime } from "@/lib/event-time";
import { InfoHint } from "@/components/info-hint";
import { isProjectEvent } from "@/lib/event-type";
import { OrganicWaveDivider, ORGANIC_WAVE_COLORS } from "@/components/organic-wave-divider";

export const dynamic = "force-dynamic";
export const metadata = { title: "Rekap Pemenuhan" };

/**
 * Rekap pemenuhan publik — berlaku untuk kegiatan aktif maupun yang sudah selesai/diarsipkan.
 * Inilah target tombol "Pratinjau publik" di panel laporan panitia (sebelumnya /arsip yang 404
 * untuk kegiatan aktif). Hanya data publik, tanpa nomor WA anggota maupun jumlah uang.
 */
export default async function RekapPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await getEventBySlug(slug);
  if (!event || event.status === "draft") notFound();

  const items = await getItemsWithStatus(event.id, "public");
  const surplus = await getSurplus(event.id);
  const photos = await getPhotos(event.id);

  const fulfilled = items.filter((i) => i.status === "fulfilled").length;
  const isProject = isProjectEvent(event.event_type);
  const statusLabel = event.status === "active"
    ? isProject ? "Proyek Aktif" : "Kegiatan Aktif"
    : isProject ? "Proyek Selesai" : event.status === "completed" ? "Selesai" : "Arsip";
  const period = `${formatDate(event.event_date)}${event.end_date && event.end_date !== event.event_date ? ` – ${formatDate(event.end_date)}` : ""}`;

  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-10">
        <Link
          href={event.status === "active" ? "/rekap" : event.status === "completed" || event.status === "archived" ? "/arsip" : "/"}
          className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-stone-400 hover:text-emerald-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {event.status === "active" ? "Semua rekap aktif" : event.status === "completed" || event.status === "archived" ? "Semua arsip" : "Beranda"}
        </Link>

        <section className="card mt-3 overflow-hidden">
          <div className="banner-grad text-white">
            <div className="px-5 pb-2 pt-5">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-emerald-100">
                <ClipboardList className="h-3.5 w-3.5" /> {isProject ? "Rekap Proyek" : "Rekap Pemenuhan"} · {statusLabel}
              </p>
              <h1 className="mt-1 text-2xl font-extrabold">{event.title}</h1>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-emerald-50">
                <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" />{isProject ? `Periode rencana: ${period}` : period}</span>
                {!isProject && event.event_time && <span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" />{formatEventTime(event.event_time)}</span>}
                {event.location && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{event.location}</span>}
              </div>
              <p className="mt-3 inline-flex rounded-full bg-white/15 px-3 py-1 text-[12px] font-bold">
                {fulfilled} dari {items.length} {isProject ? "kebutuhan proyek terpenuhi" : "kebutuhan terpenuhi"}
              </p>
            </div>
            <OrganicWaveDivider
              variant="calm"
              size="md"
              color={event.description ? ORGANIC_WAVE_COLORS.white : ORGANIC_WAVE_COLORS.page}
            />
          </div>
          {event.description && (
            <div className="px-5 py-4">
              <p className="text-sm leading-relaxed text-stone-600">{event.description}</p>
            </div>
          )}
        </section>

        {event.status === "active" && (
          <Link href={`/kegiatan/${event.slug}`} className="mt-3 inline-flex items-center gap-1.5 text-[14px] font-extrabold text-emerald-700 hover:underline">
            {isProject ? "Lihat kebutuhan material, konsumsi & tenaga" : "Lihat kebutuhan & ikut berinfaq"} <ArrowRight className="h-4 w-4" />
          </Link>
        )}

        <div className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-emerald-900 ring-1 ring-emerald-100">
          <span className="min-w-0 flex-1">{isProject ? "Rekap ini mencatat material, perlengkapan, konsumsi pekerja, dan tenaga/keahlian proyek." : "Rekap ini untuk bantuan barang dan tenaga."}</span>
          <InfoHint title="Bantuan Dana" label="Infaq Dana" variant="chip">
            <p>
              Untuk berbagi dalam bentuk dana, silakan kunjungi halaman Infaq Dana. Transfer
              dilakukan melalui rekening yang tertera, lalu kirim konfirmasi.
            </p>
            <Link href={`/infaq-dana?kegiatan=${event.slug}`} className="btn-secondary w-full py-2.5 text-xs">
              Lihat Infaq Dana
            </Link>
          </InfoHint>
        </div>

        <RecapDownload slug={event.slug} eventTitle={event.title} />

        <EventRecapBody items={items} surplus={surplus} photos={photos} project={isProject} />
      </main>
      <PublicFooter />
    </div>
  );
}
