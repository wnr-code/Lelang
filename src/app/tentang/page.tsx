import Link from "next/link";
import Image from "next/image";
import {
  Sparkles, HandHeart, Package, Users, ShieldCheck, Archive, Recycle, Ban,
  UserRound, ClipboardList, ArrowRight, CheckCircle2, FileDown, Heart,
  HandCoins, CalendarClock,
} from "lucide-react";
import { PublicFooter } from "@/components/ui";
import { PublicHeader } from "@/components/public-header";
import { ContactSheet } from "@/components/contact-sheet";
import { HikmahCard, HikamPrinciples } from "@/components/hikmah-card";
import { InfoHint } from "@/components/info-hint";
import { OrganicWaveDivider, ORGANIC_WAVE_COLORS } from "@/components/organic-wave-divider";
import { FloatingLeaves } from "@/components/floating-leaves";
import {
  HIKAM_PRINCIPLES,
  LELANG_KEBAIKAN_BERSAMA,
  LELANG_KEBAIKAN_TAGLINE,
  hikmahForDate,
} from "@/lib/hikam";

export const metadata = {
  title: "Tentang",
  description:
    "Cara berbagi di Lelang Kebaikan Cigatas: bantu dengan barang atau tenaga, atau salurkan infaq melalui transfer yang mudah.",
};

const PURPOSES = [
  { icon: Package, title: "Memenuhi kebutuhan kegiatan", desc: "Panitia memasang daftar kebutuhan acara (beras, kopi, air, tenaga parkir, dan lainnya), lalu warga membantu memenuhinya." },
  { icon: HandHeart, title: "Menyalurkan kesediaan membantu", desc: "Anggota menawarkan bantuan barang atau tenaga. Panitia yang menyetujui, menetapkan PJ, dan mencatat penerimaan." },
  { icon: Users, title: "Gotong royong & patungan", desc: "Satu kebutuhan boleh dipenuhi banyak orang, boleh sebagian sesuai kemampuan, dan penyerahannya boleh bertahap." },
  { icon: HandCoins, title: "Berbagi dalam bentuk dana", desc: "Warga yang ingin membantu dengan uang dapat transfer dan mengirim konfirmasi. Jumlah infaq tidak ditampilkan." },
  { icon: ClipboardList, title: "Progres yang jujur", desc: "Terlihat mana yang Dibuka, Dalam proses, Terpenuhi, atau Ditutup. Janji bantuan belum dihitung terpenuhi sampai barang benar-benar diterima." },
  { icon: Recycle, title: "Mengelola sisa barang", desc: "Barang sisa atau berlebih dicatat dan diputuskan panitia: disimpan, dipakai kegiatan berikutnya, ditukar, dijual, atau disalurkan." },
  { icon: Archive, title: "Arsip kebaikan", desc: "Kegiatan yang ditandai selesai, diarsipkan, atau dibatalkan oleh panitia tersimpan rapi sebagai riwayat, terpisah dari dasbor aktif." }
];

const STEPS = [
  { title: "Buka dari tautan; pasang ke layar utama bila mau", desc: "Buka tautan dari WhatsApp atau browser. Situs dapat digunakan langsung; jika perangkat dan browser mendukung, kamu juga bisa memasangnya ke layar utama sebagai PWA. Pemasangan opsional dan anggota tidak perlu membuat akun." },
  { title: "Pilih kebutuhan yang ingin dibantu", desc: "Pilih kegiatan, lalu ketuk Ikut Lelang pada kebutuhan yang ingin kamu bantu." },
  { title: "Isi nama dan nomor WhatsApp (wajib untuk pengajuan)", desc: "Untuk mengajukan bantuan, isi nama panggilan dan nomor WhatsApp agar panitia bisa menindaklanjuti. Lalu tuliskan jumlah barang atau waktu ketersediaan tenaga. Formulir lelang tidak meminta jumlah uang." },
  { title: "Sebutkan waktu untuk bantuan tenaga", desc: "Khusus bantuan tenaga, sebutkan waktu ketersediaanmu, misalnya Sabtu pukul 07.00–12.00 WIB." },
  { title: "Simpan kode lacak", desc: "Kode lacak atau resi muncul dan otomatis tersimpan di HP-mu. Kode ini bisa dibuka lagi melalui menu Lacak Bantuan." },
  { title: "Tunggu arahan dan serahkan bantuan", desc: "Tunggu keputusan panitia, lalu serahkan barang sesuai arahan. Panitia menandai diterima setelah barang atau tenaga benar-benar sampai." },
  { title: "Usulkan lewat form usulan", desc: "Tidak menemukan kebutuhan yang kamu maksud? Usulkan lewat form usulan di halaman kegiatan. Panitia meninjau lebih dahulu sebelum menjadi kebutuhan resmi." },
  { title: "Berbagi melalui Infaq Dana", desc: "Buka Infaq Dana, transfer ke rekening yang tertera, lalu kirim konfirmasi. Pengurus memastikan dana sudah masuk." },
];

const FAQ = [
  { q: "Kenapa namanya “Lelang”? Apakah pakai uang?", a: "Lelang kebutuhan tidak menggunakan uang. “Lelang” di sini artinya siapa yang bersedia membantu, bukan tawar-menawar harga. Yang ditawarkan barang atau tenaga. Jika ingin berbagi dalam bentuk uang, gunakan Infaq Dana melalui transfer." },
  { q: "Bagaimana alur Infaq Dana?", a: "Transfer ke rekening BCA atau Mandiri yang tertera, pilih tujuan infaq umum atau kegiatan, lalu kirim konfirmasi melalui WhatsApp. Setelah dana diterima, pengurus dapat menampilkan nama Anda di halaman terima kasih. Jumlah infaq tidak ditampilkan." },
  { q: "Apakah anggota harus membuat akun?", a: "Tidak. Anggota bisa membuka situs tanpa akun atau login. Untuk mengajukan bantuan, formulir meminta nama panggilan dan nomor WhatsApp agar panitia bisa menindaklanjuti. Panitia masuk melalui login panitia." },
  { q: "Boleh membantu sebagian atau bersama orang lain?", a: "Boleh. Satu kebutuhan bisa dipatungi banyak orang dan diserahkan bertahap sesuai kesanggupan. Nama donatur tampil sesuai izin: pakai nama, Hamba Allah, atau tanpa nama. Tidak ada peringkat donatur." },
  { q: "Siapa yang menetapkan PJ?", a: "Panitia. PJ berarti Penanggung Jawab. Anggota hanya menyampaikan kesediaan; penetapan PJ dilakukan panitia." },
  { q: "Kapan bantuan saya dihitung terpenuhi?", a: "Setelah panitia menandai diterima secara nyata. Sebelum itu statusnya masih komitmen atau janji, jadi progres hijau belum bertambah. Pantau melalui kode lacak atau kartu kebutuhan." },
  { q: "Kapan batas akhir membantu?", a: "Target pemenuhan H-2 (dua hari sebelum acara) berlaku sampai pukul 23.59 WIB. Bantuan masih bisa dipenuhi sampai acara dimulai, dan penyerahan paling lambat saat itu. Semakin awal semakin baik." },
  { q: "Bagaimana mendapat kabar kegiatan terbaru?", a: "Aktifkan notifikasi di menu Pengaturan. Undangan dan informasi baru juga tampil di halaman Informasi." },
];

export default function TentangPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4">
        {/* Hero ringkas */}
        <section className="hero-grad relative overflow-hidden rounded-b-[28px] pt-8 text-center">
          <FloatingLeaves
            variant="sprig"
            tone="green"
            className="left-0 top-4 h-16 w-16 sm:left-3 sm:top-5 sm:h-24 sm:w-24"
          />
          <Image
            src="/images/logo-cigatas.webp"
            alt="Logo Lelang Kebaikan Cigatas"
            width={1420}
            height={945}
            className="mx-auto h-32 w-auto"
            priority
          />
          <span className="chip mt-4 bg-emerald-100 text-emerald-800">
            <Sparkles className="h-3 w-3" /> Tentang Aplikasi
          </span>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            Lelang Kebaikan Cigatas
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-stone-500">
            Papan gotong royong digital Korwil Cigatas untuk berbagi barang, tenaga, dan infaq.
          </p>
          <p className="mt-3 text-sm font-extrabold text-emerald-800">Korwil Cigatas</p>
          <p className="text-xs italic text-emerald-700">{LELANG_KEBAIKAN_TAGLINE}</p>
          <p className="mt-1 text-[11px] font-bold text-emerald-700">{LELANG_KEBAIKAN_BERSAMA}</p>
          <p className="mt-2 pb-6 text-xs font-bold uppercase tracking-widest text-stone-400">
            Satu Kepedulian, Banyak Kebaikan
          </p>
          <OrganicWaveDivider
            variant="dune"
            size="md"
            color={ORGANIC_WAVE_COLORS.page}
            accent="rgba(255,255,255,0.5)"
          />
        </section>

        {/* Arti “Lelang” — penjelasan dibuka lewat ikon info */}
        <section className="mb-6">
          <div className="card px-4 py-4">
            <div className="flex items-center gap-2">
              <HandHeart className="h-4 w-4 shrink-0 text-emerald-600" />
              <p className="min-w-0 flex-1 text-sm font-extrabold text-ink">Kenapa disebut “Lelang Kebaikan”?</p>
              <InfoHint title="Arti Lelang Kebaikan">
                <p>
                  Panitia memasang kebutuhan kegiatan, lalu anggota “menawar” dengan kesediaan
                  membantu, bukan dengan uang. Ketuk <b>Ikut Lelang</b> pada kebutuhan yang ingin
                  dibantu, lalu tulis jumlah barang atau waktu tenaga. Panitia yang menetapkan
                  penanggung jawabnya.
                </p>
                <p>
                  Tidak ada harga, tawar-menawar, atau pembayaran uang pada lelang kebutuhan.
                  Untuk berbagi dalam bentuk uang, gunakan Infaq Dana melalui transfer.
                </p>
              </InfoHint>
            </div>
            <Link href="/infaq-dana" className="btn-secondary mt-3 w-full py-2.5 text-xs">
              <HandCoins className="h-4 w-4" /> Buka Infaq Dana
            </Link>
          </div>
        </section>

        {/* Ruh aplikasi — Ilmu Hikam sebagai pengingat */}
        <section id="hikam" className="mb-8 scroll-mt-24">
          <div className="mb-3 flex items-start justify-between gap-2">
            <div>
              <span className="chip bg-emerald-100 text-emerald-800">
                <Sparkles className="h-3 w-3" /> Ruh Aplikasi
              </span>
              <h2 className="mt-2 text-xl font-extrabold tracking-tight text-ink">{LELANG_KEBAIKAN_BERSAMA}</h2>
              <p className="mt-0.5 text-sm font-bold italic text-emerald-700">{LELANG_KEBAIKAN_TAGLINE}</p>
            </div>
            <InfoHint title="Tentang pengingat Cigatas" label="Penjelasan" variant="chip">
              <p>
                Terinspirasi pengingat Ilmu Hikam, aplikasi ini menjadi media belajar memberi,
                menerima, ikhlas, gotong royong, dan tidak merasa memiliki jasa. Kebaikan bukan
                prestasi. Nama boleh ada untuk transparansi dan pertanggungjawaban, bukan untuk
                mencari pengakuan.
              </p>
              <p>
                Redaksi hikmahnya adalah <b>pengingat Cigatas</b>, terinspirasi Ilmu Hikam —
                <b> bukan kutipan kitab</b> dan bukan <b>atribusi kepada ulama tertentu</b>.
              </p>
              <p>
                <b>{LELANG_KEBAIKAN_BERSAMA}</b> adalah nama konsep gerakan belajar memberi.
                Angka <b>Kebaikan Bersama</b> di beranda tetap angka gabungan bantuan yang sudah
                diterima — <b>bukan nama acara</b>, bukan catatan uang, dan <b>bukan peringkat</b>
                orang paling dermawan.
              </p>
            </InfoHint>
          </div>

          <HikmahCard message={hikmahForDate()} showConcept={false} />
          <div className="mt-3">
            <HikamPrinciples />
          </div>

          <div className="mt-3">
            <InfoHint
              variant="row"
              label="Bagaimana lima prinsip ini diterapkan?"
              title="Penerapan Lima Prinsip"
            >
              <ul className="space-y-2">
                {[
                  "Pilih tampilkan nama, tampil sebagai Hamba Allah, atau tidak menampilkan nama kepada publik.",
                  "Yang tanpa nama tetap dihitung sebagai kebaikan; tidak ada urutan donatur berdasarkan jumlah pemberian.",
                  "Pesan hikmah bergantian sebagai pengingat, bukan slogan untuk membanggakan diri.",
                  "Rekap menjaga amanah: uang masuk, pemindahan dana resmi, penggunaan, dan penerimaan barang tidak dicampur.",
                ].map((text) => (
                  <li key={text} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{text}</span>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-stone-400">
                {HIKAM_PRINCIPLES.length} prinsip ini dipakai bersama untuk setiap acara maupun
                infaq umum, tanpa mencampurkan catatan dan tanggung jawabnya.
              </p>
            </InfoHint>
          </div>
        </section>

        {/* Peruntukan */}
        <section className="mb-8">
          <h2 className="mb-3 text-xs font-extrabold uppercase tracking-widest text-stone-400">Peruntukan</h2>
          <div className="space-y-2.5">
            {PURPOSES.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="card flex items-center gap-3 px-4 py-3.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                  <Icon className="h-5 w-5" />
                </span>
                <p className="min-w-0 flex-1 text-[13px] font-extrabold text-ink">{title}</p>
                <InfoHint title={title}>{desc}</InfoHint>
              </div>
            ))}
          </div>
        </section>

        {/* Cara pakai */}
        <section className="mb-8">
          <h2 className="mb-3 text-xs font-extrabold uppercase tracking-widest text-stone-400">Cara Pakai untuk Anggota</h2>
          <ol className="space-y-2">
            {STEPS.map((step, i) => (
              <li key={step.title} className="card flex items-center gap-3 px-4 py-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-extrabold text-white">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1 text-[12.5px] font-bold leading-snug text-stone-700">{step.title}</span>
                <InfoHint title={step.title}>{step.desc}</InfoHint>
              </li>
            ))}
          </ol>
        </section>

        {/* Cara membaca progres */}
        <section className="mb-8">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-xs font-extrabold uppercase tracking-widest text-stone-400">Cara Membaca Progres</h2>
            <InfoHint title="Penjelasan Progres" label="Cara membaca" variant="chip">
              <p>
                Angka <b>Progres pemenuhan</b> di kartu kegiatan dan banner <b>Lelang Live</b>
                selalu sama karena membaca penerimaan yang sama.
              </p>
              <p>
                Untuk kebutuhan <b>Secukupnya</b> tanpa angka, satu penyerahan yang diterima
                sudah dihitung terpenuhi. Angka <b>Kebaikan Bersama</b> di beranda dijumlah untuk
                semua kegiatan yang sudah dipublikasikan; satu orang yang membantu beberapa
                kebutuhan tetap dihitung satu orang.
              </p>
            </InfoHint>
          </div>
          <div className="card space-y-3 px-5 py-4">
            <div className="flex items-center gap-2.5">
              <span className="h-2.5 w-8 shrink-0 rounded-full bg-amber-300" />
              <p className="text-xs font-bold text-amber-700">Emas = komitmen, belum tentu diterima</p>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="h-2.5 w-8 shrink-0 rounded-full bg-gradient-to-r from-emerald-700 to-emerald-500" />
              <p className="text-xs font-bold text-emerald-700">Hijau = diterima fisik</p>
            </div>
            <p className="flex items-start gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-[11.5px] font-bold leading-relaxed text-emerald-800">
              <CalendarClock className="mt-0.5 h-4 w-4 shrink-0" />
              Target pemenuhan H-2 (dua hari sebelum acara) berlaku sampai 23.59 WIB. Batas akhir penyerahan adalah saat acara dimulai.
            </p>
          </div>
        </section>

        {/* Dua peran */}
        <section className="mb-8">
          <h2 className="mb-3 text-xs font-extrabold uppercase tracking-widest text-stone-400">Dua Peran</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="card px-4 py-4">
              <div className="flex items-center gap-2">
                <UserRound className="h-4 w-4 shrink-0 text-emerald-600" />
                <p className="min-w-0 flex-1 text-sm font-extrabold text-ink">Anggota</p>
                <InfoHint title="Peran Anggota">
                  <ul className="space-y-2">
                    {[
                      "Tidak perlu akun. Saat mengajukan bantuan, isi nama panggilan dan nomor WhatsApp.",
                      "Melihat kebutuhan dan ikut lelang, boleh patungan.",
                      "Mengusulkan kebutuhan baru untuk ditinjau panitia.",
                      "Melacak status dengan kode resi yang tersimpan otomatis.",
                    ].map((text) => (
                      <li key={text} className="flex gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" /> {text}
                      </li>
                    ))}
                  </ul>
                </InfoHint>
              </div>
              <p className="mt-1.5 text-xs text-stone-500">Berbagi sesuai kemampuan, tanpa akun.</p>
            </div>
            <div className="card px-4 py-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                <p className="min-w-0 flex-1 text-sm font-extrabold text-ink">Panitia</p>
                <InfoHint title="Peran Panitia">
                  <ul className="space-y-2">
                    {[
                      "Masuk dengan kata sandi panitia untuk mengelola kegiatan.",
                      "Menyetujui atau menolak bantuan dan menetapkan PJ.",
                      "Menandai penerimaan nyata dan mencatat jumlah sebenarnya.",
                      "Mengelola kebutuhan, barang, Infaq Dana, informasi, dan laporan.",
                    ].map((text) => (
                      <li key={text} className="flex gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" /> {text}
                      </li>
                    ))}
                  </ul>
                </InfoHint>
              </div>
              <p className="mt-1.5 text-xs text-stone-500">Menjaga persetujuan, penerimaan, dan laporan.</p>
            </div>
          </div>
        </section>

        {/* Batasan */}
        <section className="mb-8">
          <h2 className="mb-3 text-xs font-extrabold uppercase tracking-widest text-stone-400">Yang Perlu Diingat</h2>
          <InfoHint variant="row" label="Enam hal penting sebelum membantu" title="Yang Perlu Diingat">
            <div className="space-y-2.5">
              {[
                "Bukan marketplace atau jual beli. Ini papan gotong royong, bukan tawar-menawar harga.",
                "Lelang kebutuhan untuk bantuan barang dan tenaga. Jika ingin berbagi dalam bentuk uang, gunakan Infaq Dana melalui transfer. Jumlah infaq tidak ditampilkan.",
                "Anggota tidak menetapkan PJ sendiri; itu tugas panitia.",
                "Janji bantuan belum dihitung terpenuhi sampai panitia menandai penerimaan secara nyata.",
                "Target pemenuhan H-2 berlaku sampai pukul 23.59 WIB; batas akhir penyerahan adalah saat acara dimulai.",
                "Situs bisa dibuka langsung dari tautan atau browser. Jika perangkat dan browser mendukung, pemasangan sebagai PWA ke layar utama tersedia sebagai pilihan.",
              ].map((text) => (
                <p key={text} className="flex items-start gap-2">
                  <Ban className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" /> {text}
                </p>
              ))}
            </div>
          </InfoHint>
        </section>

        {/* Laporan & data */}
        <section className="mb-8 grid gap-3 sm:grid-cols-2">
          <div className="card px-4 py-4">
            <div className="flex items-center gap-2">
              <FileDown className="h-4 w-4 shrink-0 text-emerald-600" />
              <p className="min-w-0 flex-1 text-sm font-extrabold text-ink">Laporan</p>
              <InfoHint title="Laporan dan Rekap">
                <p>
                  Siapa pun bisa membuka <b>Rekap Pemenuhan</b> dan mengunduh PDF-nya tanpa login.
                  Panitia juga mendapat laporan <b>Sudah / Belum Terkumpul</b> dalam PDF atau
                  Excel beserta data kontak.
                </p>
              </InfoHint>
            </div>
            <p className="mt-1.5 text-xs text-stone-500">Rekap publik dapat dibuka dan diunduh tanpa login.</p>
          </div>
          <div className="card px-4 py-4">
            <div className="flex items-center gap-2">
              <ClipboardList className="h-4 w-4 shrink-0 text-emerald-600" />
              <p className="min-w-0 flex-1 text-sm font-extrabold text-ink">Data &amp; Privasi</p>
              <InfoHint title="Data dan Privasi">
                <p>
                  Anggota tidak perlu membuat akun. Untuk mengajukan bantuan, formulir meminta nama
                  panggilan dan nomor WhatsApp. Nomor itu dipakai panitia untuk tindak lanjut dan
                  tidak ditampilkan di halaman publik. Data pengajuan dicatat di sistem untuk
                  diproses dan dilacak.
                </p>
              </InfoHint>
            </div>
            <p className="mt-1.5 text-xs text-stone-500">Nomor WhatsApp hanya terlihat oleh panitia.</p>
          </div>
        </section>

        {/* Informasi & Narahubung — tombol saja, isi muncul dari bawah */}
        <ContactSheet />

        {/* FAQ — jawaban ringkas dibuka lewat tombol pertanyaan */}
        <section className="mb-8">
          <h2 className="mb-3 text-xs font-extrabold uppercase tracking-widest text-stone-400">Pertanyaan Umum</h2>
          <div className="space-y-2">
            {FAQ.map(({ q, a }) => (
              <InfoHint key={q} variant="row" label={q} title={q}>
                <p>{a}</p>
              </InfoHint>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="mb-4 grid gap-2 sm:grid-cols-3">
          <Link href="/" className="btn-primary w-full">
            <Heart className="h-4 w-4" /> Lihat Kegiatan
          </Link>
          <Link href="/lacak" className="btn-secondary w-full">
            Lacak Bantuan <ArrowRight className="h-4 w-4" />
          </Link>
          <Link href="/panitia" className="btn-ghost w-full">
            <ShieldCheck className="h-4 w-4" /> Panitia
          </Link>
        </section>
      </main>
      <PublicFooter contact={false} />
    </div>
  );
}