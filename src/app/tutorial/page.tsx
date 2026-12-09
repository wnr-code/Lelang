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
import { TutorialVideoPlayer } from "@/components/tutorial-video-player";
import { TutorialStepIllustration } from "@/components/tutorial-step-illustration";
import { ShareBanner } from "@/components/share-banner";
import { getActiveEvents, getItemsWithStatus } from "@/lib/queries";
import { isProjectEvent } from "@/lib/event-type";
import type { ItemStatus } from "@/lib/types";
import VIDEO_CONTENT from "@/lib/tutorial-video-scenes.json";
import VIDEO_TIMELINE from "@/lib/tutorial-video-timeline.json";

export const dynamic = "force-dynamic";
const tutorialDescription =
  "Panduan publik Lelang Kebaikan Cigatas: temukan acara atau proyek, pilih kategori kebutuhan, kirim bantuan, dan lacak statusnya.";

export const metadata = {
  title: "Tutorial Anggota",
  description: tutorialDescription,
  openGraph: {
    title: "Panduan Anggota Lelang Kebaikan Cigatas",
    description: tutorialDescription,
    url: "https://lelang.cgs.my.id/tutorial",
    images: [{
      url: "/images/tutorial-share.jpg",
      width: 1376,
      height: 768,
      alt: "Ilustrasi tutorial Lelang Kebaikan Cigatas: warga berbagi melalui ponsel",
    }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Panduan Anggota Lelang Kebaikan Cigatas",
    description: tutorialDescription,
    images: ["/images/tutorial-share.jpg"],
  },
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

const VIDEO_SCENES = VIDEO_CONTENT.scenes.map((scene, index) => ({
  title: scene.title,
  image: `/images/tutorial/video-scene-${String(index + 1).padStart(2, "0")}.webp`,
  startSeconds: VIDEO_TIMELINE.scenes[index]?.startSeconds ?? 0,
}));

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
    description: "Khusus acara dan pengajian, pilih Hadir atau Tidak. Proyek pembangunan tidak memakai RSVP atau hitung mundur acara.",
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
    description: "Baca pengumuman dan agenda acara; proyek pembangunan tampil di kelompok terpisah dari pengajian rutin.",
  },
  {
    icon: SearchCheck,
    href: "/pengaturan",
    title: "Data diri & notifikasi",
    description: "Simpan nama dan nomor WhatsApp di HP ini agar formulir lebih cepat. Pengingat 4 jam sebelum mulai hanya untuk acara, bukan proyek pembangunan.",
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

export default async function TutorialPage() {
  const events = await getActiveEvents();
  const exampleEvent = events.find((event) => !isProjectEvent(event.event_type)) ?? events[0] ?? null;
  const exampleIsProject = exampleEvent ? isProjectEvent(exampleEvent.event_type) : false;
  const exampleItems = exampleEvent ? await getItemsWithStatus(exampleEvent.id, "public") : [];
  const exampleItem = exampleItems.find((item) => item.status === "open")
    ?? exampleItems.find((item) => item.status === "process")
    ?? null;

  const steps = [
    {
      title: "Buka beranda",
      description: "Buka tautan dari WhatsApp atau ketik lelang.cgs.my.id di browser HP. Situs dapat digunakan langsung; jika perangkat dan browser mendukung, kamu boleh memasangnya ke layar utama sebagai PWA. Pemasangan opsional dan anggota tidak perlu membuat akun.",
      tip: "Kalau formulir pernah dipakai di HP ini, nama dan nomor mungkin sudah terisi otomatis.",
    },
    {
      title: "Pilih menu Lelang",
      description: "Ketuk Lelang Kebaikan untuk melihat acara/pengajian dan proyek pembangunan pada kelompok terpisah. Progres serta kategori kebutuhan ditampilkan di dalam konteks masing-masing.",
      tip: "Kalau belum ada acara atau proyek aktif, buka Informasi untuk melihat agenda berikutnya.",
    },
    {
      title: "Buka acara atau proyek yang ingin dibantu",
      description: exampleEvent
        ? exampleIsProject
          ? `Contoh proyek aktif sekarang: ${exampleEvent.title}. Periksa periode rencana ${formatDate(exampleEvent.event_date)}${exampleEvent.end_date && exampleEvent.end_date !== exampleEvent.event_date ? ` – ${formatDate(exampleEvent.end_date)}` : ""}, lalu buka kartunya untuk melihat kategori kebutuhan proyek.`
          : `Contoh acara aktif sekarang: ${exampleEvent.title}. Periksa tanggal${exampleEvent.location ? ` dan lokasi ${exampleEvent.location}` : ""}, lalu ketuk kartunya untuk melihat kebutuhan.`
        : "Pilih acara untuk melihat jadwal, atau proyek untuk melihat periode rencana dan kategori kebutuhannya.",
      tip: exampleIsProject ? "Proyek tidak memakai hitung mundur atau konfirmasi kehadiran acara." : "Video menampilkan kegiatan yang aktif saat perekaman; daftar kegiatan dapat berubah."
    },
    {
      title: "Pilih kebutuhan yang tersedia",
      description: exampleItem
        ? `Cari status Dibuka atau Dalam proses. Contoh kebutuhan yang terlihat sekarang: ${exampleItem.name}. ${exampleIsProject ? "Kategori material/perlengkapan, konsumsi pekerja, dan tenaga/keahlian adalah bagian dari proyek yang sama." : "Kebutuhan Dalam proses masih dapat menerima bantuan sebagian."}`
        : exampleIsProject
          ? "Pilih status Dibuka atau Dalam proses. Di proyek, gunakan kategori Material & Perlengkapan, Konsumsi Pekerja, atau Tenaga & Keahlian."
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
      description: exampleIsProject
        ? "Kamu juga dapat mengusulkan kebutuhan proyek, membagikan tautan, membaca rekap proyek, mengikuti agenda acara, dan mengatur notifikasi. Konfirmasi kehadiran hanya tersedia untuk acara/pengajian."
        : "Kamu juga dapat mengusulkan kebutuhan, konfirmasi kehadiran acara, membagikan tautan, membaca rekap, mengikuti agenda, dan mengatur notifikasi.",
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
                src="/images/tutorial/video-scene-01.webp"
                alt="Ilustrasi vektor Lelang Kebaikan Cigatas: berbagi barang, tenaga, pikiran, dan doa"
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

        <section className="mt-4 flex flex-col gap-3 rounded-[22px] border border-emerald-100 bg-white p-3.5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:gap-5 sm:p-4" aria-label="Bagikan panduan tutorial">
          <div className="flex min-w-0 items-center gap-3">
            <Image
              src="/images/tutorial-share.jpg"
              alt="Gambar tutorial Lelang Kebaikan Cigatas"
              width={1376}
              height={768}
              className="h-16 w-28 shrink-0 rounded-xl object-cover"
            />
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-ink">Bagikan panduan ini</h2>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-stone-500">
                Kirim tautan dan gambar tutorial ke WhatsApp atau media sosial.
              </p>
            </div>
          </div>
          <ShareBanner
            url="https://lelang.cgs.my.id/tutorial"
            title="Panduan Anggota Lelang Kebaikan Cigatas"
            text="Yuk pelajari cara ikut Lelang Kebaikan Cigatas—dari memilih kebutuhan, mengirim bantuan, sampai melacaknya. #UlahTinggalAngger"
            image="/images/tutorial-share.jpg"
            imageFilename="panduan-lelang-kebaikan-cigatas.jpg"
            label="Bagikan ke WA / media sosial"
            className="shrink-0 rounded-xl px-3.5 py-2.5 text-xs"
          />
        </section>

        <section id="video" className="mt-7 scroll-mt-24" aria-labelledby="video-title">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-emerald-700">Video panduan bersuara</p>
              <h2 id="video-title" className="mt-1 text-xl font-extrabold tracking-tight text-ink">Tonton cara ikut lelang</h2>
            </div>
            <span className="chip bg-emerald-100 text-emerald-800">± 8 menit · ilustrasi animasi 16 adegan</span>
          </div>
          <TutorialVideoPlayer scenes={VIDEO_SCENES} />
        </section>

        <section id="langkah" className="mt-9 scroll-mt-24" aria-labelledby="steps-title">
          <div className="mb-4">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-emerald-700">Dari beranda sampai resi</p>
            <h2 id="steps-title" className="mt-1 text-xl font-extrabold tracking-tight text-ink">Ikuti 8 langkah mudah</h2>
            <p className="mt-1 text-[13px] leading-relaxed text-stone-500">Setiap gambar adalah ilustrasi layar. Ketuk gambar untuk melihatnya lebih besar di HP.</p>
          </div>
          <div className="mb-4 rounded-[22px] border border-emerald-100 bg-white p-3.5 shadow-sm sm:p-4">
            <div className="mb-3">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-emerald-700">Ilustrasi video · 8 langkah</p>
              <h3 className="mt-1 text-[15px] font-extrabold text-ink">Tonton urutan panduan anggota</h3>
              <p className="mt-1 text-[11.5px] leading-relaxed text-stone-500">Video ini merangkum alur dari membuka beranda hingga melacak bantuan.</p>
            </div>
            <div className="overflow-hidden rounded-2xl bg-stone-950 shadow-sm ring-1 ring-emerald-900/10">
              <video
                controls
                playsInline
                preload="metadata"
                poster="/images/tutorial/step-01-beranda.webp"
                className="aspect-video w-full bg-stone-950"
                aria-label="Video ilustrasi panduan Lelang Kebaikan dalam delapan langkah"
              >
                <source src="/videos/8-panduan-lelang-kebaikan.mp4" type="video/mp4" />
                Browser ini belum mendukung pemutar video. Coba buka halaman ini di browser lain.
              </video>
            </div>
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
                <TutorialStepIllustration
                  src={STEP_IMAGES[index].src}
                  alt={STEP_IMAGES[index].alt}
                  title={step.title}
                  stepNumber={index + 1}
                  loading={index < 2 ? "eager" : "lazy"}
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
              <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> Anggota tidak perlu akun atau login. Formulir pengajuan bantuan meminta nama panggilan dan nomor WhatsApp.</li>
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
