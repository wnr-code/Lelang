import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Archive,
  BellRing,
  BookOpenText,
  CalendarCheck2,
  CheckCircle2,
  ClipboardList,
  HandCoins,
  Lightbulb,
  MapPin,
  MessageCircle,
  SearchCheck,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { PublicFooter, formatDate } from "@/components/ui";
import { PublicHeader } from "@/components/public-header";
import { getActiveEvents, getItemsWithStatus } from "@/lib/queries";
import type { ItemStatus } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Tutorial Anggota",
  description:
    "Panduan publik Lelang Kebaikan Cigatas: temukan lelang, kirim bantuan barang atau tenaga, simpan kode, dan lacak statusnya.",
};

const STEP_IMAGES = [
  { src: "/images/tutorial/step-01-beranda.webp", alt: "Ilustrasi beranda Lelang Kebaikan tanpa perlu masuk akun" },
  { src: "/images/tutorial/step-02-menu-lelang.webp", alt: "Ilustrasi memilih menu Lelang dan melihat kegiatan aktif" },
  { src: "/images/tutorial/step-03-kegiatan.webp", alt: "Ilustrasi halaman kegiatan Liqo Akbar dan progres kebutuhan" },
  { src: "/images/tutorial/step-04-kebutuhan.webp", alt: "Ilustrasi memilih kebutuhan berstatus Dibuka" },
  { src: "/images/tutorial/step-05-formulir.webp", alt: "Ilustrasi formulir bantuan barang dengan nama, jumlah, satuan, dan WhatsApp" },
  { src: "/images/tutorial/step-06-kode-lacak.webp", alt: "Ilustrasi kode resi CGT setelah pengajuan terkirim" },
  { src: "/images/tutorial/step-07-pantau.webp", alt: "Ilustrasi halaman pelacakan dengan riwayat status pengajuan" },
  { src: "/images/tutorial/step-08-fitur-lain.webp", alt: "Ilustrasi fitur anggota: usulkan item, konfirmasi hadir, rekap, informasi, Infaq Dana, dan pengaturan" },
];

const STATUS_GUIDE: Array<{ status: ItemStatus; label: string; color: string; description: string }> = [
  { status: "open", label: "Dibuka", color: "bg-sky-500", description: "Belum ada kesediaan. Kamu bisa mulai membantu." },
  { status: "process", label: "Dalam proses", color: "bg-amber-500", description: "Sudah ada yang bersedia, tetapi bantuan belum seluruhnya diterima. Bantuan sebagian tetap bisa ditawarkan." },
  { status: "fulfilled", label: "Terpenuhi", color: "bg-emerald-500", description: "Panitia sudah menandai barang atau tenaga diterima." },
  { status: "closed", label: "Ditutup", color: "bg-stone-400", description: "Kebutuhan ditutup panitia dan tidak menerima pengajuan baru." },
];

const OTHER_FEATURES = [
  {
    icon: Lightbulb,
    href: "event",
    title: "Usulkan kebutuhan",
    description: "Kalau barang atau bantuan yang dicari belum ada, kirim usulan. Usulan menunggu tinjauan panitia sebelum menjadi kebutuhan resmi.",
  },
  {
    icon: CalendarCheck2,
    href: "event",
    title: "Konfirmasi kehadiran",
    description: "Di halaman kegiatan, pilih Hadir atau Tidak. Jawaban tersimpan di perangkat dan bisa diubah nanti.",
  },
  {
    icon: ClipboardList,
    href: "recap",
    title: "Lihat rekap publik",
    description: "Buka rekap kegiatan untuk melihat kebutuhan, progres penerimaan, dokumentasi, dan mengunduh PDF tanpa login.",
  },
  {
    icon: HandCoins,
    href: "/infaq-dana",
    title: "Berbagi melalui Infaq Dana",
    description: "Untuk bantuan uang, buka Infaq Dana, transfer sesuai petunjuk, lalu konfirmasi lewat WhatsApp. Jumlah infaq tidak ditampilkan.",
  },
  {
    icon: BellRing,
    href: "/informasi",
    title: "Informasi & agenda",
    description: "Baca pengumuman, jadwal kegiatan aktif, dan agenda pengajian rutin.",
  },
  {
    icon: SearchCheck,
    href: "/pengaturan",
    title: "Data diri & notifikasi",
    description: "Simpan nama dan nomor WhatsApp di HP ini agar formulir lebih cepat. Atur juga kabar lelang dan pengingat acara.",
  },
  {
    icon: Archive,
    href: "/arsip",
    title: "Riwayat kegiatan",
    description: "Lihat kegiatan yang sudah selesai dan pelajari rekap atau dokumentasinya.",
  },
  {
    icon: MessageCircle,
    href: "/narahubung",
    title: "Hubungi narahubung",
    description: "Jika bingung atau perlu bertanya, pilih narahubung sesuai kebutuhan atau wilayahmu.",
  },
];

const VIDEO_TRANSCRIPT =
  "Assalamu’alaikum. Selamat datang di Lelang Kebaikan Cigatas. Anggota bisa ikut tanpa membuat akun. Buka tautan aplikasi dari WhatsApp atau ketik alamatnya di browser. Dari beranda, tekan menu Lelang di navigasi bawah atau tombol Jelajahi Kegiatan. Pilih kegiatan yang aktif. Contoh saat ini, Liqo Akbar. Baca tanggal, lokasi, dan progresnya, lalu ketuk kartu kegiatan. Pada daftar kebutuhan, cari status Dibuka atau Dalam proses. Misalnya Tisu Makan dan Tisu Halus. Tekan Ikut Lelang. Untuk barang, isi nama panggilan, pilih cara nama ditampilkan, lalu tulis jumlah dan satuannya. Kamu boleh membantu sebagian atau patungan. Untuk bantuan tenaga, tulis hari dan jam ketersediaan; jumlah orang bersifat opsional. Isi nomor WhatsApp agar panitia dapat menghubungi, lalu tekan Kirim Pengajuan. Simpan kode CGT yang muncul; resi juga otomatis tersimpan di perangkat. Buka Lacak Bantuan untuk memantau status. Kesediaan menunggu keputusan panitia dan baru dihitung diterima setelah diverifikasi. Jika kebutuhan belum tersedia, tekan Usulkan Item Baru dan tunggu tinjauan panitia. Di halaman kegiatan kamu juga bisa konfirmasi hadir, membagikan tautan, dan melihat rekap. Buka Informasi untuk agenda dan Pengaturan untuk notifikasi. Untuk berbagi dana, pilih Infaq Dana, transfer sesuai petunjuk, lalu konfirmasi melalui WhatsApp. Semoga kebaikan ini bermanfaat. Wassalamu’alaikum.";

export default async function TutorialPage() {
  const events = await getActiveEvents();
  const exampleEvent = events[0] ?? null;
  const exampleItems = exampleEvent ? await getItemsWithStatus(exampleEvent.id, "public") : [];
  const exampleItem = exampleItems.find((item) => item.status === "open")
    ?? exampleItems.find((item) => item.status === "process")
    ?? null;

  const steps = [
    {
      title: "Buka beranda",
      description: "Buka tautan aplikasi yang dibagikan di WhatsApp atau ketik lelang.cgs.my.id di browser HP. Anggota tidak perlu membuat akun atau memasang aplikasi tambahan.",
      tip: "Kalau formulir pernah dipakai di HP ini, nama dan nomor mungkin sudah terisi otomatis.",
    },
    {
      title: "Pilih menu Lelang",
      description: "Ketuk Lelang di navigasi bawah atau Jelajahi Kegiatan. Daftar menampilkan kegiatan yang sedang aktif beserta progres dan kebutuhan yang masih menunggu bantuan.",
      tip: "Kalau belum ada kegiatan aktif, buka Informasi untuk melihat agenda berikutnya.",
    },
    {
      title: "Buka kegiatan yang ingin dibantu",
      description: exampleEvent
        ? `Contoh kegiatan aktif sekarang: ${exampleEvent.title}. Periksa tanggal${exampleEvent.location ? ` dan lokasi ${exampleEvent.location}` : ""}, lalu ketuk kartunya untuk melihat kebutuhan.`
        : "Pilih satu kegiatan aktif dari daftar untuk melihat jadwal, progres, dan kebutuhan yang tersedia.",
      tip: "Contoh pada video memakai Liqo Akbar; daftar kegiatan dapat berubah.",
    },
    {
      title: "Pilih kebutuhan yang tersedia",
      description: exampleItem
        ? `Cari status Dibuka atau Dalam proses. Contoh kebutuhan yang terlihat sekarang: ${exampleItem.name}. Kebutuhan Dalam proses masih dapat menerima bantuan sebagian.`
        : "Pilih status Dibuka atau Dalam proses, lalu gunakan kategori Sembako, Barang, atau Bantuan Tenaga untuk mencari kebutuhan.",
      tip: "Terpenuhi dan Ditutup tidak menerima pengajuan baru.",
    },
    {
      title: "Isi formulir kesediaan",
      description: "Untuk barang, isi jumlah dan satuan. Untuk tenaga, tulis hari dan jam ketersediaan. Isi nama panggilan serta nomor WhatsApp agar panitia bisa menindaklanjuti.",
      tip: "Pilih nama yang ingin ditampilkan: nama panggilan, Hamba Allah, atau tanpa nama. Nomor WhatsApp hanya untuk panitia.",
    },
    {
      title: "Kirim dan simpan kode CGT",
      description: "Periksa isian lalu tekan Kirim Pengajuan. Kode lacak akan muncul dan resi otomatis tersimpan di perangkat yang sama.",
      tip: "Kesediaan masih menunggu tinjauan panitia; janji bantuan belum dihitung sebagai diterima.",
    },
    {
      title: "Lacak hingga selesai",
      description: "Buka Lacak Bantuan, masukkan kode CGT, lalu lihat status dan catatan panitia. Pengajuan selesai setelah panitia mengonfirmasi bantuan benar-benar diterima.",
      tip: "Jika perlu, panitia akan menghubungi nomor WhatsApp yang kamu isi.",
    },
    {
      title: "Gunakan fitur anggota lainnya",
      description: "Kamu juga dapat mengusulkan kebutuhan, konfirmasi kehadiran, membagikan tautan kegiatan, membaca rekap, mengikuti agenda, dan mengatur notifikasi.",
      tip: "Infaq Dana terpisah dari lelang barang/tenaga: transfer sesuai petunjuk dan konfirmasi lewat WhatsApp.",
    },
  ];

  const eventHref = exampleEvent ? `/kegiatan/${exampleEvent.slug}` : "/lelang";
  const recapHref = exampleEvent ? `/rekap/${exampleEvent.slug}` : "/arsip";

  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-10">
        <section className="relative mt-4 overflow-hidden rounded-[28px] bg-gradient-to-br from-emerald-950 via-emerald-900 to-emerald-700 text-white shadow-[0_18px_44px_-18px_rgba(6,78,46,0.62)]">
          <div className="grid sm:grid-cols-[1.05fr_0.95fr]">
            <div className="relative z-10 px-5 pb-5 pt-6 sm:px-7 sm:py-8">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.14em] ring-1 ring-white/15">
                <BookOpenText className="h-3.5 w-3.5 text-amber-200" /> Panduan untuk anggota
              </span>
              <h1 className="mt-4 max-w-md text-[28px] font-extrabold leading-tight tracking-tight sm:text-3xl">
                Ikut Lelang Kebaikan, langkah demi langkah
              </h1>
              <p className="mt-3 max-w-md text-[13px] leading-relaxed text-emerald-50/90">
                Panduan publik untuk warga dan anggota: temukan kebutuhan, kirim kesediaan, lalu lacak sampai bantuan diterima. Bukan panduan panitia atau bendahara.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <a href="#video" className="inline-flex items-center gap-2 rounded-full bg-amber-300 px-4 py-2.5 text-xs font-extrabold text-emerald-950 transition hover:bg-amber-200">
                  <BookOpenText className="h-4 w-4" /> Tonton video bersuara
                </a>
                <a href="#langkah" className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2.5 text-xs font-extrabold text-white ring-1 ring-white/20 transition hover:bg-white/15">
                  Lihat langkah tertulis <ArrowRight className="h-4 w-4" />
                </a>
              </div>
            </div>
            <div className="relative min-h-[220px] overflow-hidden sm:min-h-full">
              <Image
                src="/images/tutorial-hero.webp"
                alt="Anggota masyarakat menggunakan ponsel untuk bergotong royong membantu kegiatan"
                fill
                priority
                sizes="(max-width: 640px) 100vw, 45vw"
                className="object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-emerald-950/45 via-transparent to-transparent sm:bg-gradient-to-r sm:from-emerald-900/50 sm:via-transparent sm:to-transparent" />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/15 bg-emerald-950/25 px-5 py-3 text-[11px] font-bold text-emerald-50 sm:px-7">
            <span className="inline-flex items-center gap-1.5"><UsersRound className="h-4 w-4 text-amber-200" /> Tanpa akun</span>
            <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-amber-200" /> Nomor WhatsApp untuk panitia</span>
            <span className="inline-flex items-center gap-1.5"><MessageCircle className="h-4 w-4 text-amber-200" /> Barang, sembako, atau tenaga</span>
          </div>
        </section>

        <section id="video" className="mt-7 scroll-mt-24" aria-labelledby="video-title">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-emerald-700">Video panduan bersuara</p>
              <h2 id="video-title" className="mt-1 text-xl font-extrabold tracking-tight text-ink">Tonton cara ikut lelang</h2>
            </div>
            <span className="chip bg-emerald-100 text-emerald-800">± 1 menit 39 detik</span>
          </div>
          <div className="overflow-hidden rounded-[24px] bg-stone-950 shadow-[0_12px_32px_rgba(7,91,53,0.16)] ring-1 ring-emerald-900/10">
            <video
              controls
              playsInline
              preload="metadata"
              poster="/images/tutorial-hero.webp"
              className="aspect-video w-full bg-stone-950"
              aria-label="Video bersuara tutorial publik Lelang Kebaikan Cigatas"
            >
              <source src="/videos/panduan-lelang-kebaikan.mp4" type="video/mp4" />
              <track kind="captions" src="/videos/panduan-lelang-id.vtt" srcLang="id" label="Bahasa Indonesia" default />
              Browser ini belum mendukung pemutar video. Gunakan audio narasi di bawah.
            </video>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-emerald-50 px-4 py-3 ring-1 ring-emerald-100">
            <p className="text-[12px] leading-relaxed text-emerald-900">Narasi suara Bahasa Indonesia · Contoh: kegiatan Liqo Akbar dan kebutuhan Tisu Makan &amp; Tisu Halus.</p>
            <a href="/audio/tutorial-pengguna-id.mp3" className="inline-flex shrink-0 items-center gap-1.5 text-[12px] font-extrabold text-emerald-700 hover:text-emerald-900" aria-label="Dengarkan audio narasi saja">
              <BellRing className="h-4 w-4" /> Audio saja
            </a>
          </div>
          <details className="card mt-3 px-4 py-3">
            <summary className="cursor-pointer text-[12px] font-extrabold text-emerald-800">Baca teks narasi video</summary>
            <p className="mt-3 text-[12px] leading-relaxed text-stone-600">{VIDEO_TRANSCRIPT}</p>
          </details>
        </section>

        <section id="langkah" className="mt-9 scroll-mt-24" aria-labelledby="steps-title">
          <div className="mb-4">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-emerald-700">Dari beranda sampai resi</p>
            <h2 id="steps-title" className="mt-1 text-xl font-extrabold tracking-tight text-ink">Ikuti 8 langkah mudah</h2>
            <p className="mt-1 text-[13px] leading-relaxed text-stone-500">Setiap gambar adalah ilustrasi layar agar mudah mengikuti langkah di HP.</p>
          </div>
          <div className="space-y-4">
            {steps.map((step, index) => (
              <article key={step.title} className="card overflow-hidden p-3.5 sm:p-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-sm font-extrabold text-white shadow-sm">
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1 pt-0.5">
                    <h3 className="text-[15px] font-extrabold leading-snug text-ink">{step.title}</h3>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-stone-600">{step.description}</p>
                  </div>
                </div>
                <Image
                  src={STEP_IMAGES[index].src}
                  alt={STEP_IMAGES[index].alt}
                  width={1280}
                  height={720}
                  loading={index < 2 ? "eager" : "lazy"}
                  className="mt-3 aspect-video w-full rounded-2xl border border-emerald-900/10 object-cover"
                />
                <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-[11.5px] leading-relaxed text-amber-900 ring-1 ring-amber-100">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" /> {step.tip}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-8" aria-labelledby="status-title">
          <div className="mb-3">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-emerald-700">Arti warna status</p>
            <h2 id="status-title" className="mt-1 text-lg font-extrabold text-ink">Kapan bantuan bisa ditawarkan?</h2>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {STATUS_GUIDE.map((item) => (
              <div key={item.status} className="card flex items-start gap-3 px-4 py-3.5">
                <span className={`mt-1 h-3 w-3 shrink-0 rounded-full ${item.color}`} aria-hidden="true" />
                <div>
                  <h3 className="text-[13px] font-extrabold text-ink">{item.label}</h3>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-stone-500">{item.description}</p>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-2 rounded-2xl bg-emerald-50 px-4 py-3 text-[12px] leading-relaxed text-emerald-900 ring-1 ring-emerald-100">
            <b>Ingat:</b> janji atau komitmen belum sama dengan barang diterima. Progres hijau bertambah setelah panitia memverifikasi penyerahan.
          </p>
        </section>

        <section className="mt-9" aria-labelledby="other-features-title">
          <div className="mb-3">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-emerald-700">Selain ikut lelang</p>
            <h2 id="other-features-title" className="mt-1 text-xl font-extrabold tracking-tight text-ink">Fitur lain untuk anggota</h2>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {OTHER_FEATURES.map(({ icon: Icon, title, description, href: destination }) => {
              const href = destination === "event" ? eventHref : destination === "recap" ? recapHref : destination;
              return (
                <Link key={title} href={href} className="card group flex items-start gap-3 px-4 py-4 transition hover:-translate-y-0.5 hover:shadow-md">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-extrabold text-ink">{title}</span>
                    <span className="mt-1 block text-[11.5px] leading-relaxed text-stone-500">{description}</span>
                  </span>
                  <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-emerald-700 transition-transform group-hover:translate-x-0.5" />
                </Link>
              );
            })}
          </div>
          {exampleEvent && (
            <div className="mt-4 rounded-[24px] bg-gradient-to-br from-emerald-950 to-emerald-800 p-4 text-white sm:p-5">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-emerald-100">Contoh lelang yang tersedia sekarang</p>
              <h3 className="mt-1 text-lg font-extrabold">{exampleEvent.title}</h3>
              <p className="mt-1 flex items-start gap-1.5 text-[12px] leading-relaxed text-emerald-50/90">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {exampleEvent.location || formatDate(exampleEvent.event_date)}
              </p>
              {exampleItem && <p className="mt-2 text-[12px] font-semibold text-amber-100">Kebutuhan contoh: {exampleItem.name}</p>}
              <Link href={eventHref} className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-300 px-4 py-2.5 text-[12px] font-extrabold text-emerald-950 transition hover:bg-amber-200">
                Lihat kegiatan &amp; kebutuhan <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          )}
        </section>

        <section className="mt-9" aria-labelledby="privacy-title">
          <div className="rounded-[24px] border border-emerald-100 bg-white px-5 py-5 shadow-sm">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-700" />
              <h2 id="privacy-title" className="text-[15px] font-extrabold text-ink">Aman dan sederhana untuk anggota</h2>
            </div>
            <ul className="mt-3 space-y-2 text-[12px] leading-relaxed text-stone-600">
              <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> Tidak perlu login atau membuat akun.</li>
              <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> Nomor WhatsApp hanya untuk tindak lanjut panitia, bukan daftar publik.</li>
              <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> Kode CGT bersifat pribadi; simpan dan jangan bagikan ke orang lain.</li>
              <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> Lelang kebutuhan bukan jual beli dan tidak ada harga yang ditawarkan.</li>
            </ul>
          </div>
        </section>

        <section className="mt-6 grid gap-2 sm:grid-cols-2">
          <Link href="/lelang" className="btn-primary w-full py-3">
            <BookOpenText className="h-4 w-4" /> Mulai lihat Lelang
          </Link>
          <Link href="/lacak" className="btn-secondary w-full py-3">
            <SearchCheck className="h-4 w-4" /> Lacak bantuan
          </Link>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
