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
import { InfaqSeparationNote } from "@/components/infaq-dana-link";
import { getEventBySlug, getPublicCashDonations } from "@/lib/queries";
import {
  INFAQ_BANK_ACCOUNT,
  INFAQ_BANK_HOLDER,
  INFAQ_BANK_NAME,
  INFAQ_CONFIRM_WA_DISPLAY,
  infaqWhatsappLink,
} from "@/lib/infaq-dana";
import { formatWIBDate } from "@/lib/event-time";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Infaq Dana",
  description:
    "Infaq dana manual melalui transfer BCA dan konfirmasi WhatsApp. Dicatat terpisah dari lelang barang/tenaga; nominal tidak ditampilkan publik.",
};

export default async function InfaqDanaPage({
  searchParams,
}: {
  searchParams: Promise<{ kegiatan?: string }>;
}) {
  const sp = await searchParams;
  const event = sp.kegiatan ? await getEventBySlug(sp.kegiatan) : undefined;
  if (sp.kegiatan && (!event || event.status === "draft")) notFound();
  const donations = await getPublicCashDonations(event?.id);
  const waHref = infaqWhatsappLink(event?.title);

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
          <div className="banner-grad px-5 py-6 text-white">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 text-gold ring-1 ring-white/20">
              <HandCoins className="h-6 w-6" />
            </span>
            <p className="mt-3 text-[11px] font-bold uppercase tracking-widest text-emerald-100">
              Jalur Bantuan Manual
            </p>
            <h1 className="mt-1 text-2xl font-extrabold">Infaq Dana</h1>
            <p className="mt-1.5 max-w-lg text-[13px] leading-relaxed text-emerald-50">
              {event ? (
                <>Untuk <b>{event.title}</b>. </>
              ) : null}
              Transfer ke rekening panitia, lalu konfirmasi lewat WhatsApp. Pencatatan dilakukan
              manual setelah dana benar-benar masuk.
            </p>
          </div>
          <div className="space-y-4 px-5 py-5">
            <InfaqSeparationNote />

            <div className="rounded-2xl bg-amber-50 px-4 py-4 ring-1 ring-amber-200">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800">
                Rekening tujuan · {INFAQ_BANK_NAME}
              </p>
              <p className="mt-1 text-[26px] font-extrabold tracking-wide text-ink tabular-nums">
                {INFAQ_BANK_ACCOUNT}
              </p>
              <p className="text-sm font-bold text-stone-600">a.n. {INFAQ_BANK_HOLDER}</p>
              <div className="mt-3">
                <CopyAccountButton />
              </div>
            </div>

            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary w-full py-3"
            >
              <MessageCircle className="h-4 w-4" /> Konfirmasi via WhatsApp
            </a>
            <p className="-mt-2 text-center text-[11px] text-stone-400">
              Konfirmasi: {INFAQ_CONFIRM_WA_DISPLAY} · sertakan nama dan tanggal transfer
            </p>
          </div>
        </section>

        <section className="mt-5">
          <h2 className="mb-3 text-[15px] font-extrabold text-ink">Cara Infaq Dana</h2>
          <ol className="card space-y-3.5 px-5 py-5">
            {[
              ["Transfer manual", `Kirim ke ${INFAQ_BANK_NAME} ${INFAQ_BANK_ACCOUNT} a.n. ${INFAQ_BANK_HOLDER}. Tidak ada pembayaran melalui website.`],
              ["Konfirmasi ke panitia", `Hubungi WhatsApp ${INFAQ_CONFIRM_WA_DISPLAY}. Sertakan nama, tanggal transfer, dan bukti bila ada.`],
              ["Panitia memeriksa rekening", "Setelah dana benar-benar masuk, panitia mencatatnya. Pesan WhatsApp saja belum dianggap dana diterima."],
              ["Catatan publik diperbarui", "Nama ditampilkan sesuai pilihan yang dicatat panitia. Nominal tidak dipublikasikan."],
            ].map(([title, desc], i) => (
              <li key={title} className="flex items-start gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-extrabold text-white">
                  {i + 1}
                </span>
                <span>
                  <span className="block text-[13px] font-extrabold text-ink">{title}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-stone-500">{desc}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-5 grid gap-2.5 sm:grid-cols-2">
          <div className="card flex items-start gap-3 px-4 py-4">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
            <div>
              <p className="text-[13px] font-extrabold text-ink">Pencatatan privat</p>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-stone-500">
                Nominal dan nama pengirim hanya untuk pembukuan panitia. Tidak masuk laporan lelang barang/tenaga.
              </p>
            </div>
          </div>
          <div className="card flex items-start gap-3 px-4 py-4">
            <ClipboardCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
            <div>
              <p className="text-[13px] font-extrabold text-ink">Bukan pembayaran otomatis</p>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-stone-500">
                Tidak ada payment gateway, kode bayar, target rupiah, atau nominal pada papan lelang.
              </p>
            </div>
          </div>
        </section>

        <section className="mt-7">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-[15px] font-extrabold text-ink">
              <Users className="h-4 w-4 text-emerald-700" /> Catatan Publik
            </h2>
            {event && (
              <Link href="/infaq-dana" className="text-[12px] font-bold text-emerald-700">
                Semua kegiatan
              </Link>
            )}
          </div>
          <p className="mb-3 text-[11.5px] leading-relaxed text-stone-400">
            {event ? `Khusus ${event.title}. ` : ""}
            Hanya infaq yang sudah diverifikasi panitia dan diizinkan untuk ditampilkan. Nama tanpa
            nominal — ucapan terima kasih, bukan papan peringkat donasi.
          </p>

          {donations.length === 0 ? (
            <div className="card flex flex-col items-center gap-2 px-6 py-9 text-center">
              <CheckCircle2 className="h-9 w-9 text-emerald-200" />
              <p className="text-sm font-bold text-stone-600">Belum ada catatan publik</p>
              <p className="max-w-sm text-xs leading-relaxed text-stone-400">
                Catatan akan muncul setelah panitia memverifikasi transfer dan mengizinkan nama ditampilkan.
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
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-label="Terverifikasi" />
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="mt-7 rounded-[22px] bg-emerald-50 px-5 py-4 ring-1 ring-emerald-100">
          <p className="text-[13px] font-extrabold text-emerald-900">Ingin membantu berupa barang atau tenaga?</p>
          <p className="mt-1 text-xs leading-relaxed text-emerald-800/80">
            Gunakan papan lelang kebutuhan. Tulis jumlah barang atau waktu ketersediaan, bukan nominal uang.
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