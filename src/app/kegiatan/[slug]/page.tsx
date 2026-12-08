import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, MapPin, ArrowLeft, Clock3, ClipboardList, HandHeart, CalendarClock, Building2 } from "lucide-react";
import { PublicFooter, ProgressBar, formatDate } from "@/components/ui";
import { PublicHeader } from "@/components/public-header";
import { AuctionBoard } from "@/components/auction-board";
import { EventCountdown } from "@/components/event-countdown";
import { LelangTitle } from "@/components/lelang-title";
import { LelangLive } from "@/components/lelang-live";
import { EventRsvp } from "@/components/event-rsvp";
import { ShareBanner } from "@/components/share-banner";
import { getEventBySlug, getItemsWithStatus, getPanitiaWa } from "@/lib/queries";
import { ProposalForm } from "@/components/proposal-form";
import { eventStartsAt, formatEventTime, formatWIBDateTime, fulfillmentDeadline, formatDeadlineWIB, FULFILLMENT_DEADLINE_LABEL } from "@/lib/event-time";
import { summarizeAuction } from "@/lib/item-status";
import { eventTypeLabel, isProjectEvent } from "@/lib/event-type";
import { InfaqDanaLinkCard } from "@/components/infaq-dana-link";
import { InfoHint } from "@/components/info-hint";
import { OrganicWaveDivider, ORGANIC_WAVE_COLORS } from "@/components/organic-wave-divider";

export const dynamic = "force-dynamic";

export default async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await getEventBySlug(slug);
  if (!event || event.status === "draft") notFound();

  const items = await getItemsWithStatus(event.id, "public");
  const panitiaWa = await getPanitiaWa();
  const isActive = event.status === "active";
  const isProject = isProjectEvent(event.event_type);
  // Proyek berjangka tidak diperlakukan sebagai satu acara yang dimulai pada jam tertentu.
  const starts = isProject ? null : eventStartsAt(event);
  const timeText = isProject ? "" : formatEventTime(event.event_time);
  const stats = summarizeAuction(items);
  // Satu sumber angka untuk ringkasan progres dan banner acara.
  const progress = { total: stats.total, fulfilled: stats.fulfilled };
  const deadline = isProject ? null : fulfillmentDeadline(event.event_date);
  const progressPct = progress.total > 0 ? Math.round((progress.fulfilled / progress.total) * 100) : 0;

  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-10">
        <div className="mt-4 flex items-center justify-between gap-3">
          <Link href="/lelang" className="inline-flex items-center gap-1 text-xs font-bold text-stone-400 hover:text-emerald-700">
            <ArrowLeft className="h-3.5 w-3.5" /> Kembali ke daftar lelang
          </Link>
          <ShareBanner
            url={`/kegiatan/${event.slug}`}
            title={`Lelang Kebaikan — ${event.title}`}
            text={isProject
              ? `Yuk dukung proyek pembangunan ${event.title} melalui material dan tenaga bersama Cigatas! #UlahTinggalAngger`
              : `Yuk bantu penuhi kebutuhan ${event.title} bersama Cigatas! #UlahTinggalAngger`}
            label="Bagikan"
          />
        </div>

        <section className="card mt-3 overflow-hidden">
          <div className="banner-grad text-white">
            <div className="px-5 pb-2 pt-5">
              <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-100">
                {event.status === "cancelled"
                  ? isProject ? "Proyek Dibatalkan" : "Kegiatan Dibatalkan"
                  : isActive
                    ? isProject ? "Proyek Pembangunan Aktif" : "Kegiatan Aktif"
                    : isProject ? "Proyek Selesai" : "Kegiatan Selesai"}
              </p>
              <h1 className="mt-1 text-2xl font-extrabold">{event.title}</h1>
              <span className="mt-2 inline-flex rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-extrabold text-white ring-1 ring-white/20">{eventTypeLabel(event.event_type)}</span>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-emerald-50">
                <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" />{isProject ? "Rencana pengerjaan: " : ""}{formatDate(event.event_date)}{event.end_date && event.end_date !== event.event_date ? ` – ${formatDate(event.end_date)}` : ""}</span>
                {!isProject && timeText && <span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" />{timeText}</span>}
                {event.location && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{event.location}</span>}
              </div>
              {isActive && starts && (
                <div className="mt-4">
                  <EventCountdown startsAt={starts.toISOString()} />
                </div>
              )}
            </div>
            <OrganicWaveDivider
              variant="dune"
              size="md"
              color={ORGANIC_WAVE_COLORS.white}
            />
          </div>
          <div className="px-5 py-4">
            <p className="text-sm leading-relaxed text-stone-600">{event.description}</p>
            {!isProject && (
              <div className="mt-4">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-bold text-stone-500">Progres pemenuhan</span>
                  <span className="font-extrabold text-emerald-700">{progress.fulfilled} dari {progress.total} item</span>
                </div>
                <ProgressBar value={progress.fulfilled} max={progress.total} />
              </div>
            )}
            <Link href={`/rekap/${event.slug}`} className="btn-secondary mt-4 w-full py-2.5 text-xs">
              <ClipboardList className="h-4 w-4" /> {isProject ? "Lihat Rekap Proyek" : "Lihat Rekap Pemenuhan"}
            </Link>
          </div>
        </section>

        {/* Tampilkan ajakan dan status lelang tepat setelah ringkasan acara agar langsung terlihat. */}
        {isActive && (
          <section className="mt-5" aria-label={isProject ? "Progres proyek pembangunan" : "Status lelang"}>
            {isProject ? (
              <div className="card overflow-hidden border-l-4 border-emerald-600 px-5 py-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                    <Building2 className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-extrabold uppercase tracking-widest text-emerald-700">Proyek pembangunan aktif</p>
                    <h2 className="mt-1 text-[17px] font-extrabold leading-tight text-ink">Dukungan Material &amp; Tenaga</h2>
                    <p className="mt-1 text-[12px] leading-relaxed text-stone-500">Pilih kebutuhan proyek sesuai kelompoknya: material/perlengkapan, konsumsi pekerja, atau tenaga/keahlian.</p>
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between gap-3 text-xs">
                  <span className="font-bold text-stone-500">Kebutuhan proyek terpenuhi</span>
                  <span className="shrink-0 font-extrabold text-emerald-700">{progress.fulfilled}/{progress.total} · {progressPct}%</span>
                </div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-emerald-100" role="progressbar" aria-label="Progres kebutuhan proyek" aria-valuenow={progress.fulfilled} aria-valuemin={0} aria-valuemax={progress.total}>
                  <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-700 transition-all" style={{ width: `${progressPct}%` }} />
                </div>
                <p className="mt-2 text-[12px] font-semibold text-stone-500">
                  {stats.needHelp > 0 ? `${stats.needHelp} kebutuhan masih menunggu dukungan.` : "Alhamdulillah, semua kebutuhan proyek sudah terpenuhi."}
                </p>
              </div>
            ) : (
              <LelangLive
                eventTitle={event.title}
                startsAt={starts ? starts.toISOString() : null}
                deadlineAt={deadline ? deadline.toISOString() : null}
                stats={stats}
                deadlineLabel={deadline ? formatDeadlineWIB(deadline) : ""}
                eventStartLabel={starts ? formatWIBDateTime(starts) : ""}
              />
            )}
          </section>
        )}

        {/* Papan lelang: carousel butuh PJ + grid kartu per kategori */}
        <section className="mt-6" aria-label={isProject ? "Daftar kebutuhan proyek" : "Papan lelang kebutuhan"}>
          <LelangTitle project={isProject} />
          <div className="mt-4">
            <AuctionBoard items={items} isActive={isActive} slug={event.slug} panitiaWa={panitiaWa} eventId={event.id} eventType={event.event_type} />
          </div>
        </section>

        {/* Konsep gotong royong & patungan + target pemenuhan H-2 */}
        {isActive && (
          <section className="card mt-6 px-5 py-4">
            <p className="flex items-center gap-2 text-[13px] font-extrabold text-emerald-800">
              <HandHeart className="h-4 w-4 text-emerald-600" /> {isProject ? "Bantu Proyek Bersama" : "Gotong Royong & Patungan"}
              <InfoHint title={isProject ? "Dukungan Proyek" : "Gotong Royong dan Patungan"}>
                <p>
                  Setiap kebutuhan bisa dipenuhi bersama oleh banyak anggota. Tidak harus satu
                  orang dan boleh sebagian sesuai kemampuan.
                </p>
                {isProject ? (
                  <p>Material, perlengkapan, konsumsi pekerja, serta tenaga/keahlian dicatat sebagai kebutuhan proyek. Koordinasikan penyerahan dengan panitia.</p>
                ) : (
                  <p>Penyerahan barang bisa bertahap sesuai kesanggupan. Koordinasikan dengan panitia. Lelang kebutuhan untuk bantuan barang dan tenaga, tanpa pembayaran uang.</p>
                )}
              </InfoHint>
            </p>
            {deadline && (
              <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-[12px] font-bold leading-relaxed text-emerald-800">
                <CalendarClock className="mt-0.5 h-4 w-4 shrink-0" />
                Target pemenuhan {formatDeadlineWIB(deadline)} ({FULFILLMENT_DEADLINE_LABEL}) sampai 23.59 WIB. Batas akhir penyerahan saat acara dimulai{starts ? `, ${formatWIBDateTime(starts)}` : ""}. Usahakan barang siap sebelum acara.
              </p>
            )}
          </section>
        )}

        <section className="mt-4">
          <InfaqDanaLinkCard
            href={`/infaq-dana?kegiatan=${event.slug}`}
            title="Bantu dengan Infaq Dana"
            description={isProject
              ? "Ingin membantu biaya material atau kebutuhan proyek? Salurkan Infaq Dana melalui rekening yang tersedia, lalu kirim konfirmasi."
              : "Ingin berbagi dalam bentuk dana? Transfer melalui rekening yang tersedia, lalu kirim konfirmasi. Jumlah infaq tidak ditampilkan."}
          />
        </section>

        {isActive && starts && (
          <div className="mt-4">
            <EventRsvp eventId={event.id} eventTitle={event.title} eventSlug={event.slug} startsAt={starts.toISOString()} />
          </div>
        )}

        {isActive && (
          <section className="mt-6">
            <div className="card px-5 py-4">
              <h2 className="text-[15px] font-extrabold text-ink">{isProject ? "Ada kebutuhan proyek yang belum tercantum?" : "Tidak menemukan yang kamu cari?"}</h2>
              <p className="mt-1 text-[12px] leading-relaxed text-stone-500">
                {isProject
                  ? "Usulkan material, perlengkapan, atau keahlian yang dibutuhkan. Panitia akan meninjau sebelum ditambahkan ke proyek."
                  : "Usulkan barang/kebutuhan baru. Panitia akan meninjau dan menyetujui sebelum menjadi kebutuhan resmi kegiatan."}
              </p>
              <div className="mt-3">
                <ProposalForm eventId={event.id} panitiaWa={panitiaWa} />
              </div>
            </div>
          </section>
        )}

        {!isActive && (
          <div className="card mt-6 px-5 py-4 text-center">
            <p className="text-sm font-bold text-stone-600">{event.status === "cancelled"
              ? isProject ? "Proyek ini dibatalkan oleh panitia." : "Kegiatan ini dibatalkan oleh panitia."
              : isProject ? "Proyek ini sudah selesai." : "Kegiatan ini sudah selesai."}</p>
            {event.status !== "cancelled" && <Link href={`/arsip/${event.slug}`} className="btn-secondary mt-3">Lihat Laporan & Arsip</Link>}
          </div>
        )}
      </main>
      <PublicFooter />
    </div>
  );
}
