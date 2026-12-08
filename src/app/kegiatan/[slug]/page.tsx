import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, MapPin, ArrowLeft, Clock3, ClipboardList, HandHeart, CalendarClock } from "lucide-react";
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
import { eventTypeLabel } from "@/lib/event-type";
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
  const starts = eventStartsAt(event);
  const timeText = formatEventTime(event.event_time);
  const stats = summarizeAuction(items);
  // Satu sumber angka: kartu "Progres pemenuhan" dan banner Lelang Live dibaca
  // dari ringkasan yang sama, jadi tidak mungkin berbeda (dulu dua kueri terpisah).
  const progress = { total: stats.total, fulfilled: stats.fulfilled };
  const deadline = fulfillmentDeadline(event.event_date);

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
            text={`Yuk bantu penuhi kebutuhan ${event.title} bersama Cigatas! #UlahTinggalAngger`}
            label="Bagikan"
          />
        </div>

        <section className="card mt-3 overflow-hidden">
          <div className="banner-grad text-white">
            <div className="px-5 pb-2 pt-5">
              <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-100">
                {event.status === "cancelled" ? "Kegiatan Dibatalkan" : isActive ? "Kegiatan Aktif" : "Kegiatan Selesai"}
              </p>
              <h1 className="mt-1 text-2xl font-extrabold">{event.title}</h1>
              <span className="mt-2 inline-flex rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-extrabold text-white ring-1 ring-white/20">{eventTypeLabel(event.event_type)}</span>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-emerald-50">
                <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" />{formatDate(event.event_date)}{event.end_date && event.end_date !== event.event_date ? ` – ${formatDate(event.end_date)}` : ""}</span>
                {timeText && <span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" />{timeText}</span>}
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
            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-bold text-stone-500">Progres pemenuhan</span>
                <span className="font-extrabold text-emerald-700">{progress.fulfilled} dari {progress.total} item</span>
              </div>
              <ProgressBar value={progress.fulfilled} max={progress.total} />
            </div>
            <Link href={`/rekap/${event.slug}`} className="btn-secondary mt-4 w-full py-2.5 text-xs">
              <ClipboardList className="h-4 w-4" /> Lihat Rekap Pemenuhan
            </Link>
          </div>
        </section>

        {/* Tampilkan ajakan dan status lelang tepat setelah ringkasan acara agar langsung terlihat. */}
        {isActive && (
          <section className="mt-5" aria-label="Status lelang">
            <LelangLive
              eventTitle={event.title}
              startsAt={starts ? starts.toISOString() : null}
              deadlineAt={deadline ? deadline.toISOString() : null}
              stats={stats}
              deadlineLabel={deadline ? formatDeadlineWIB(deadline) : ""}
              eventStartLabel={starts ? formatWIBDateTime(starts) : ""}
            />
          </section>
        )}

        {/* Papan lelang: carousel butuh PJ + grid kartu per kategori */}
        <section className="mt-6" aria-label="Papan lelang kebutuhan">
          <LelangTitle />
          <div className="mt-4">
            <AuctionBoard items={items} isActive={isActive} slug={event.slug} panitiaWa={panitiaWa} eventId={event.id} />
          </div>
        </section>

        {/* Konsep gotong royong & patungan + target pemenuhan H-2 */}
        {isActive && (
          <section className="card mt-6 px-5 py-4">
            <p className="flex items-center gap-2 text-[13px] font-extrabold text-emerald-800">
              <HandHeart className="h-4 w-4 text-emerald-600" /> Gotong Royong &amp; Patungan
              <InfoHint title="Gotong Royong dan Patungan">
                <p>
                  Setiap kebutuhan bisa dipenuhi bersama oleh banyak anggota. Tidak harus satu
                  orang dan boleh sebagian sesuai kemampuan.
                </p>
                <p>
                  Penyerahan barang bisa bertahap sesuai kesanggupan. Koordinasikan dengan panitia.
                  Lelang kebutuhan untuk bantuan barang dan tenaga, tanpa pembayaran uang.
                </p>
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
            description="Ingin berbagi dalam bentuk dana? Transfer melalui rekening yang tersedia, lalu kirim konfirmasi. Jumlah infaq tidak ditampilkan."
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
              <h2 className="text-[15px] font-extrabold text-ink">Tidak menemukan yang kamu cari?</h2>
              <p className="mt-1 text-[12px] leading-relaxed text-stone-500">
                Usulkan barang/kebutuhan baru. Panitia akan meninjau dan menyetujui sebelum menjadi kebutuhan resmi kegiatan.
              </p>
              <div className="mt-3">
                <ProposalForm eventId={event.id} panitiaWa={panitiaWa} />
              </div>
            </div>
          </section>
        )}

        {!isActive && (
          <div className="card mt-6 px-5 py-4 text-center">
            <p className="text-sm font-bold text-stone-600">{event.status === "cancelled" ? "Kegiatan ini dibatalkan oleh panitia." : "Kegiatan ini sudah selesai."}</p>
            {event.status !== "cancelled" && <Link href={`/arsip/${event.slug}`} className="btn-secondary mt-3">Lihat Laporan & Arsip</Link>}
          </div>
        )}
      </main>
      <PublicFooter />
    </div>
  );
}
