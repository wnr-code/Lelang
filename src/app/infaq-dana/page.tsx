import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  HandCoins,
  MessageCircle,
  ShieldCheck,
  Users,
} from "lucide-react";
import { PublicHeader } from "@/components/public-header";
import { PublicFooter } from "@/components/ui";
import { CopyAccountButton } from "@/components/infaq-copy-account";
import { InfaqConfirmationForm } from "@/components/infaq-confirmation-form";
import { InfaqSeparationNote } from "@/components/infaq-dana-link";
import { InfoHint } from "@/components/info-hint";
import { OrganicWaveDivider, ORGANIC_WAVE_COLORS } from "@/components/organic-wave-divider";
import { getActiveEvents, getEventBySlug, getPublicCashDonations } from "@/lib/queries";
import {
  INFAQ_BANK_ACCOUNTS,
  INFAQ_CONFIRM_WA_DISPLAY,
  INFAQ_ADMIN_WA_DISPLAY,
  infaqTransparencyWhatsappLink,
  wibToday,
} from "@/lib/infaq-dana";
import { formatWIBDate } from "@/lib/event-time";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Infaq Dana",
  description:
    "Salurkan infaq melalui transfer BCA atau Mandiri, pilih tujuan umum maupun kegiatan, lalu konfirmasi melalui WhatsApp.",
};

export default async function InfaqDanaPage({
  searchParams,
}: {
  searchParams: Promise<{ kegiatan?: string }>;
}) {
  const sp = await searchParams;
  const event = sp.kegiatan ? await getEventBySlug(sp.kegiatan) : undefined;
  if (sp.kegiatan && (!event || event.status === "draft")) notFound();
  const [donations, activeEvents] = await Promise.all([
    getPublicCashDonations(event?.id),
    getActiveEvents(),
  ]);
  const formEvents = event && !activeEvents.some((item) => item.slug === event.slug)
    ? [event, ...activeEvents]
    : activeEvents;
  const transparencyTreasurerHref = infaqTransparencyWhatsappLink("bendahara");
  const transparencyAdminHref = infaqTransparencyWhatsappLink("admin");

  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-10">
        <div className="mt-4">
          <Link
            href={event ? `/kegiatan/${event.slug}` : "/"}
            className="inline-flex items-center gap-1 text-xs font-bold text-stone-400 hover:text-emerald-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {event ? "Kembali ke kegiatan" : "Kembali ke beranda"}
          </Link>
        </div>

        <section className="card mt-3 overflow-hidden">
          <div className="banner-grad text-white">
            <div className="px-5 pb-2 pt-6">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 text-gold ring-1 ring-white/20">
                <HandCoins className="h-6 w-6" />
              </span>
              <p className="mt-3 text-[11px] font-bold uppercase tracking-widest text-emerald-100">
                Berbagi Melalui Transfer
              </p>
              <h1 className="mt-1 text-2xl font-extrabold">Infaq Dana</h1>
              <p className="mt-1.5 max-w-lg text-[13px] leading-relaxed text-emerald-50">
                {event ? (
                  <>Untuk <b>{event.title}</b>. </>
                ) : null}
                Bila ingin berbagi dalam bentuk dana, transfer ke rekening yang tersedia, lalu sampaikan
                konfirmasi melalui WhatsApp. Semoga menjadi kebaikan yang bermanfaat.
              </p>
            </div>
            <OrganicWaveDivider
              variant="flow"
              size="md"
              color={ORGANIC_WAVE_COLORS.white}
            />
          </div>
          <div className="space-y-4 px-5 py-5">
            <InfaqSeparationNote />

            <div className="grid gap-3 sm:grid-cols-2">
              {INFAQ_BANK_ACCOUNTS.map((account) => (
                <div key={account.name} className="rounded-2xl bg-amber-50 px-4 py-4 ring-1 ring-amber-200">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800">
                    Rekening tujuan · {account.name}
                  </p>
                  <p className="mt-1 text-[26px] font-extrabold tracking-wide text-ink tabular-nums">
                    {account.number}
                  </p>
                  <p className="text-sm font-bold text-stone-600">a.n. {account.holder}</p>
                  <div className="mt-3">
                    <CopyAccountButton account={account.number} bankName={account.name} />
                  </div>
                </div>
              ))}
            </div>

            <InfaqConfirmationForm
              events={formEvents.map(({ slug, title }) => ({ slug, title }))}
              initialEventSlug={event?.slug}
              today={wibToday()}
            />
          </div>
        </section>

        <section className="mt-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-extrabold text-ink">Cara Infaq Dana</h2>
            <InfoHint title="Catatan Infaq Dana" label="Penting" variant="chip">
              <p>
                Konfirmasi WhatsApp belum berarti uang sudah diterima. Pengurus lebih dahulu
                mencocokkan transfer dengan rekening.
              </p>
              <p>
                Nama dapat ditampilkan setelah infaq diterima dan sesuai izin Anda. Jumlah infaq
                tidak ditampilkan.
              </p>
            </InfoHint>
          </div>
          <ol className="space-y-2">
            {[
              {
                title: "Transfer sesuai kemampuan",
                desc: "Pilih rekening BCA atau Mandiri yang tersedia di atas. Transfer dilakukan langsung melalui bank, bukan melalui website.",
              },
              {
                title: "Kirim konfirmasi",
                desc: `Isi formulir konfirmasi dan buka WhatsApp ${INFAQ_CONFIRM_WA_DISPLAY}. Setelah chat terbuka, lampirkan bukti transfer sendiri bila ada.`,
              },
              {
                title: "Dana sudah masuk",
                desc: "Pengurus memeriksa rekening dan memastikan dana sudah masuk. Konfirmasi WhatsApp saja belum berarti dana diterima.",
              },
              {
                title: "Terima kasih disampaikan",
                desc: "Setelah dana diterima, nama Anda dapat tampil di halaman ini jika Anda izinkan. Saat konfirmasi, pilih tampilkan nama, tampil sebagai Hamba Allah, atau tidak menampilkan nama. Jumlah infaq tidak ditampilkan.",
              },
            ].map(({ title, desc }, i) => (
              <li key={title} className="card flex items-center gap-3 px-4 py-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-extrabold text-white">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1 text-[13px] font-extrabold text-ink">{title}</span>
                <InfoHint title={title}>{desc}</InfoHint>
              </li>
            ))}
          </ol>
        </section>

        <section
          className="relative mt-5 overflow-hidden rounded-[24px] border border-emerald-100 bg-gradient-to-br from-white via-white to-emerald-50 shadow-sm"
          aria-labelledby="infaq-transparency-title"
        >
          <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-emerald-100/70 blur-2xl" />
          <div className="relative p-4 sm:p-5">
            <div className="flex items-start gap-3.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-700 text-white shadow-sm ring-4 ring-emerald-100">
                <ClipboardCheck className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-emerald-700">Keterbukaan Dana</p>
                <h2 id="infaq-transparency-title" className="mt-0.5 text-[15px] font-extrabold leading-snug text-emerald-950 sm:text-base">
                  Laporan &amp; Transparansi Infaq Dana
                </h2>
                <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-stone-600">
                  Ingin mengetahui ringkasan penerimaan, penggunaan, atau alokasi dana Infaq Dana? Silakan minta laporan atau penjelasan kepada Admin atau Bendahara melalui WhatsApp.
                </p>
              </div>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <a
                href={transparencyTreasurerHref}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex min-h-[76px] items-center justify-between gap-3 rounded-2xl border border-emerald-100 bg-white/90 px-3.5 py-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                aria-label={`WhatsApp Bendahara ${INFAQ_CONFIRM_WA_DISPLAY}`}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 group-hover:bg-emerald-100">
                    <MessageCircle className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-emerald-700">Bendahara</span>
                    <span className="block truncate text-xs font-extrabold text-ink">Jono Sujono</span>
                    <span className="block text-[11px] text-stone-500">{INFAQ_CONFIRM_WA_DISPLAY}</span>
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-emerald-700 transition-transform group-hover:translate-x-0.5" />
              </a>
              <a
                href={transparencyAdminHref}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex min-h-[76px] items-center justify-between gap-3 rounded-2xl border border-emerald-100 bg-white/90 px-3.5 py-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                aria-label={`WhatsApp Admin ${INFAQ_ADMIN_WA_DISPLAY}`}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 group-hover:bg-emerald-100">
                    <MessageCircle className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-emerald-700">Admin</span>
                    <span className="block text-xs font-extrabold text-ink">WhatsApp</span>
                    <span className="block text-[11px] text-stone-500">{INFAQ_ADMIN_WA_DISPLAY}</span>
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-emerald-700 transition-transform group-hover:translate-x-0.5" />
              </a>
            </div>
          </div>
        </section>

        <section className="mt-5 grid gap-2.5 sm:grid-cols-2">
          <div className="card flex items-center gap-3 px-4 py-3.5">
            <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-700" />
            <p className="min-w-0 flex-1 text-[13px] font-extrabold text-ink">Nama boleh tampil, jumlah infaq tidak</p>
            <InfoHint title="Nama dan Jumlah Infaq">
              <p>
                Kami hanya mencantumkan nama yang Anda izinkan: nama Anda, Hamba Allah, atau
                tanpa nama. Jumlah infaq dan nama rekening pengirim tidak ditampilkan.
              </p>
              <p>Tidak ada urutan berdasarkan jumlah pemberian.</p>
            </InfoHint>
          </div>
          <div className="card flex items-center gap-3 px-4 py-3.5">
            <ClipboardCheck className="h-5 w-5 shrink-0 text-emerald-700" />
            <p className="min-w-0 flex-1 text-[13px] font-extrabold text-ink">Mudah &amp; langsung</p>
            <InfoHint title="Transfer Langsung">
              <p>
                Anda transfer langsung melalui bank, lalu kirim konfirmasi. Tidak ada pembayaran
                melalui website.
              </p>
            </InfoHint>
          </div>
        </section>

        <section className="mt-7">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <h2 className="flex items-center gap-2 text-[15px] font-extrabold text-ink">
                <Users className="h-4 w-4 text-emerald-700" /> Terima Kasih, Orang Baik
              </h2>
              <InfoHint title="Tentang Ucapan Terima Kasih">
                <p>
                  {event ? `Khusus ${event.title}. ` : ""}
                  Nama ditampilkan setelah infaq diterima dan jika Anda berkenan. Jumlah infaq
                  tidak ditampilkan.
                </p>
                <p>
                  Anda dapat memilih tampil dengan nama, tampil sebagai Hamba Allah, atau tidak
                  menampilkan nama.
                </p>
              </InfoHint>
            </div>
            {event && (
              <Link href="/infaq-dana" className="text-[12px] font-bold text-emerald-700">
                Semua kegiatan
              </Link>
            )}
          </div>

          {donations.length === 0 ? (
            <div className="card flex flex-col items-center gap-2 px-6 py-9 text-center">
              <CheckCircle2 className="h-9 w-9 text-emerald-200" />
              <p className="text-sm font-bold text-stone-600">Belum ada nama yang ditampilkan</p>
              <p className="max-w-sm text-xs leading-relaxed text-stone-400">
                Setelah infaq diterima, nama yang berkenan akan tampil di sini sebagai ucapan terima kasih.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {donations.map((d) => (
                <article key={d.id} className="card flex items-start gap-3 px-4 py-3.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-sm font-extrabold text-emerald-800">
                    {d.public_name.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm font-extrabold text-ink">{d.public_name}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-stone-500">
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays className="h-3 w-3" /> {formatWIBDate(d.donated_on)}
                      </span>
                      {d.purpose && <span>· {d.purpose}</span>}
                    </p>
                    {!event && (
                      <p className="mt-0.5 text-[11px] font-semibold text-emerald-700">
                        {d.event_slug ? (
                          <Link href={`/kegiatan/${d.event_slug}`} className="hover:underline">
                            {d.event_title}
                          </Link>
                        ) : (
                          d.event_title
                        )}
                      </p>
                    )}
                  </div>
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-label="Infaq diterima" />
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="mt-7 rounded-[22px] bg-emerald-50 px-5 py-4 ring-1 ring-emerald-100">
          <p className="text-[13px] font-extrabold text-emerald-900">Ingin membantu dengan barang atau tenaga?</p>
          <p className="mt-1 text-xs leading-relaxed text-emerald-800/80">
            Lihat kebutuhan kegiatan, lalu pilih yang ingin Anda bantu.
          </p>
          <Link
            href={event ? `/kegiatan/${event.slug}` : "/#kegiatan"}
            className="btn-secondary mt-3 w-full py-2.5 text-xs"
          >
            Lihat Kebutuhan <ArrowRight className="h-4 w-4" />
          </Link>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
