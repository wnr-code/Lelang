import Link from "next/link";
import Image from "next/image";
import {
  Sparkles, HandHeart, Package, Users, ShieldCheck, Archive, Recycle, Ban,
  UserRound, ClipboardList, ArrowRight, HelpCircle, CheckCircle2, FileDown, Heart,
  HandCoins,
} from "lucide-react";
import { PublicFooter } from "@/components/ui";
import { PublicHeader } from "@/components/public-header";
import { ContactSheet } from "@/components/contact-sheet";

export const metadata = {
  title: "Tentang",
  description:
    "Cara kerja Lelang Kebaikan Cigatas: lelang barang/tenaga tanpa nominal, Infaq Dana manual yang dicatat terpisah, dan progres yang diverifikasi panitia.",
};

const PURPOSES = [
  { icon: Package, title: "Memenuhi kebutuhan kegiatan", desc: "Panitia memasang daftar kebutuhan acara (beras, kopi, air, tenaga parkir, dll.), lalu warga membantu memenuhinya." },
  { icon: HandHeart, title: "Menyalurkan kesediaan membantu", desc: "Anggota menawarkan bantuan barang atau tenaga. Panitia yang menyetujui, menetapkan PJ, dan mencatat penerimaan." },
  { icon: Users, title: "Gotong royong & patungan", desc: "Satu kebutuhan boleh dipenuhi banyak orang, boleh sebagian sesuai kemampuan, dan penyerahannya boleh bertahap." },
  { icon: HandCoins, title: "Infaq dana yang terpisah", desc: "Warga yang ingin membantu dengan uang memakai transfer manual dan konfirmasi panitia. Nominal hanya untuk pembukuan internal." },
  { icon: ClipboardList, title: "Progres yang jujur", desc: "Terlihat mana yang Dibuka, Dalam proses, Terpenuhi, atau Ditutup. Janji bantuan belum dihitung terpenuhi sampai barang benar-benar diterima." },
  { icon: Recycle, title: "Mengelola sisa barang", desc: "Barang sisa/berlebih dicatat dan diputuskan panitia: disimpan, dipakai kegiatan berikutnya, ditukar, dijual, atau disalurkan." },
  { icon: Archive, title: "Arsip kebaikan", desc: "Kegiatan yang sudah lewat tersimpan rapi sebagai riwayat, terpisah dari dasbor agar tidak tercampur." },
];

const STEPS = [
  "Buka link aplikasi (bisa dari WhatsApp) — tanpa instal, tanpa akun.",
  "Pilih kegiatan, lalu ketuk Ikut Lelang pada kebutuhan yang ingin kamu bantu.",
  "Isi nama panggilan, nomor WhatsApp (wajib, untuk dihubungi panitia), dan jumlah barang atau waktu ketersediaan tenaga. Jangan tulis nominal uang di jalur lelang.",
  "Khusus bantuan tenaga, sebutkan waktu ketersediaanmu (mis. Sabtu, 07.00–12.00 WIB).",
  "Kode lacak (resi) muncul dan otomatis tersimpan di HP-mu — bisa dibuka lagi lewat menu Lacak Bantuan.",
  "Tunggu keputusan panitia, lalu serahkan barang sesuai arahan. Panitia menandai diterima setelah barang/tenaga benar-benar sampai.",
  "Tidak menemukan kebutuhan yang kamu maksud? Usulkan lewat form usulan di halaman kegiatan — panitia meninjau dulu sebelum jadi kebutuhan resmi.",
  "Ingin membantu dengan uang? Buka halaman Infaq Dana, transfer manual ke rekening yang tertera, lalu konfirmasi. Panitia mencatat setelah memeriksa rekening.",
];

const FAQ = [
  { q: "Kenapa namanya \"Lelang\"? Apakah pakai uang?", a: "Lelang kebutuhan tidak memakai uang atau nominal. \"Lelang\" di sini artinya siapa yang bersedia membantu — bukan tawar-menawar harga. Yang ditawarkan barang atau tenaga. Jika ingin membantu dengan uang, gunakan Infaq Dana manual yang dicatat terpisah." },
  { q: "Bagaimana alur Infaq Dana?", a: "Transfer ke rekening BCA yang tertera, lalu konfirmasi melalui WhatsApp. Panitia memeriksa rekening dan mencatat setelah dana masuk. Nama boleh tampil di catatan publik, sedangkan nominal hanya terlihat panitia." },
  { q: "Apakah anggota harus membuat akun?", a: "Tidak. Cukup nama panggilan + nomor WhatsApp (wajib agar panitia bisa menghubungi). Hanya panitia yang punya login aman." },
  { q: "Boleh membantu sebagian, atau bersama orang lain?", a: "Boleh. Satu kebutuhan bisa dipatungi banyak orang dan diserahkan bertahap sesuai kesanggupan. Nama semua donatur tetap terlihat di kartu kebutuhan." },
  { q: "Siapa yang menetapkan PJ (Penanggung Jawab)?", a: "Panitia. Anggota hanya mengusulkan kesediaan; penetapan PJ ada di panitia." },
  { q: "Kapan bantuan saya dihitung terpenuhi?", a: "Setelah panitia menandai diterima fisik. Sebelum itu statusnya masih komitmen (janji), jadi progres hijau belum bertambah. Pantau lewat kode lacak atau kartu kebutuhan." },
  { q: "Kapan batas akhir membantu?", a: "Targetnya seluruh kebutuhan terpenuhi H-2 (dua hari sebelum acara), dan batas akhirnya hari acara itu sendiri. Barang dibutuhkan saat acara berlangsung, jadi semakin awal semakin baik — panitia punya waktu menyiapkan." },
  { q: "Bagaimana mendapat kabar kegiatan terbaru?", a: "Aktifkan notifikasi di menu Pengaturan. Undangan dan informasi baru juga tampil di halaman Informasi." },
];

export default function TentangPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4">
        {/* Hero */}
        <section className="pt-8 pb-6 text-center">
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
            Apa itu Lelang Kebaikan Cigatas?
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-stone-500">
            Papan gotong royong digital komunitas Cigatas. Lelang barang/tenaga tanpa akun dan tanpa
            nominal; tersedia <b>Infaq Dana manual</b> yang dicatat terpisah.
          </p>
          <p className="mt-3 text-sm font-extrabold text-emerald-800">Korwil Cigatas</p>
          <p className="text-xs italic text-emerald-700">Bersama dalam Kebaikan</p>
          <p className="mt-2 text-xs font-bold uppercase tracking-widest text-stone-400">
            Satu Kepedulian, Banyak Kebaikan
          </p>
        </section>

        {/* Arti "Lelang" di aplikasi ini — bukan tawar-menawar uang */}
        <section className="mb-8">
          <div className="card px-5 py-4">
            <p className="flex items-center gap-2 text-sm font-extrabold text-ink">
              <HandHeart className="h-4 w-4 text-emerald-600" /> Kenapa disebut &quot;Lelang Kebaikan&quot;?
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-stone-500">
              Panitia memasang kebutuhan kegiatan, lalu anggota &quot;menawar&quot; dengan kesediaan membantu —
              bukan dengan uang. Ketuk <b>Ikut Lelang</b> pada kebutuhan yang ingin dibantu, tulis jumlah
              barang atau waktu tenaga, dan panitia yang menetapkan siapa penanggung jawabnya. Tidak ada harga,
              tidak ada tawar-menawar, dan tidak ada nominal uang pada jalur ini.
            </p>
            <Link href="/infaq-dana" className="btn-secondary mt-3 w-full py-2.5 text-xs">
              <HandCoins className="h-4 w-4" /> Buka Infaq Dana
            </Link>
          </div>
        </section>

        {/* Peruntukan */}
        <section className="mb-8">
          <h2 className="mb-3 text-xs font-extrabold uppercase tracking-widest text-stone-400">Peruntukan</h2>
          <div className="space-y-3">
            {PURPOSES.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="card flex items-start gap-3 px-5 py-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-extrabold text-ink">{title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-stone-500">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Cara pakai */}
        <section className="mb-8">
          <h2 className="mb-3 text-xs font-extrabold uppercase tracking-widest text-stone-400">Cara Pakai (Anggota)</h2>
          <ol className="card space-y-3 px-5 py-5">
            {STEPS.map((s, i) => (
              <li key={i} className="flex items-start gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-extrabold text-white">
                  {i + 1}
                </span>
                <span className="text-xs leading-relaxed text-stone-600">{s}</span>
              </li>
            ))}
          </ol>
        </section>

        {/* Cara membaca progres: janji vs diterima fisik */}
        <section className="mb-8">
          <h2 className="mb-3 text-xs font-extrabold uppercase tracking-widest text-stone-400">Cara Membaca Progres</h2>
          <div className="card space-y-3 px-5 py-4">
            <div className="flex items-start gap-2.5">
              <span className="mt-1 h-2.5 w-8 shrink-0 rounded-full bg-amber-300" />
              <p className="text-xs leading-relaxed text-stone-600">
                <b className="text-amber-700">Emas = komitmen.</b> Sudah ada yang berjanji membantu dan disetujui
                panitia, tapi barangnya belum sampai.
              </p>
            </div>
            <div className="flex items-start gap-2.5">
              <span className="mt-1 h-2.5 w-8 shrink-0 rounded-full bg-gradient-to-r from-emerald-700 to-emerald-500" />
              <p className="text-xs leading-relaxed text-stone-600">
                <b className="text-emerald-700">Hijau = diterima fisik.</b> Barang/tenaga sudah benar-benar
                diterima dan dicatat panitia. Hanya inilah yang dihitung sebagai terpenuhi.
              </p>
            </div>
            <p className="rounded-xl bg-emerald-50 px-3 py-2 text-[11.5px] leading-relaxed text-emerald-800">
              Angka &quot;Progres pemenuhan&quot; di kartu kegiatan dan di banner <b>Lelang Live</b> selalu sama,
              karena keduanya membaca data diterima fisik yang sama. Untuk kebutuhan bertarget
              &quot;Secukupnya&quot; (tanpa angka), satu penyerahan yang diterima sudah dihitung terpenuhi.
              Angka <b>Kebaikan Bersama</b> di beranda memakai perhitungan yang sama, dijumlah untuk semua
              kegiatan yang sudah dipublikasikan — satu orang yang membantu beberapa kebutuhan tetap
              dihitung satu orang.
            </p>
          </div>
        </section>

        {/* Dua peran */}
        <section className="mb-8">
          <h2 className="mb-3 text-xs font-extrabold uppercase tracking-widest text-stone-400">Dua Peran</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="card px-5 py-4">
              <p className="flex items-center gap-2 text-sm font-extrabold text-ink">
                <UserRound className="h-4 w-4 text-emerald-600" /> Anggota
              </p>
              <ul className="mt-2 space-y-1.5 text-xs text-stone-500">
                <li className="flex gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" /> Tanpa akun, cukup nama panggilan</li>
                <li className="flex gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" /> Melihat kebutuhan & ikut lelang (boleh patungan)</li>
                <li className="flex gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" /> Mengusulkan kebutuhan baru untuk ditinjau panitia</li>
                <li className="flex gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" /> Melacak status dengan kode resi yang tersimpan otomatis</li>
              </ul>
            </div>
            <div className="card px-5 py-4">
              <p className="flex items-center gap-2 text-sm font-extrabold text-ink">
                <ShieldCheck className="h-4 w-4 text-emerald-600" /> Panitia
              </p>
              <ul className="mt-2 space-y-1.5 text-xs text-stone-500">
                <li className="flex gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" /> Login aman, kelola kegiatan</li>
                <li className="flex gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" /> Setujui/tolak & tetapkan PJ (Penanggung Jawab)</li>
                <li className="flex gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" /> Tandai diterima fisik & catat jumlah nyata</li>
                <li className="flex gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" /> Kelola kebutuhan, barang, Infaq Dana, informasi, & laporan</li>
              </ul>
            </div>
          </div>
        </section>

        {/* Batasan */}
        <section className="mb-8">
          <h2 className="mb-3 text-xs font-extrabold uppercase tracking-widest text-stone-400">Yang Perlu Diingat</h2>
          <div className="card space-y-2.5 px-5 py-4">
            {[
              "Bukan marketplace / jual beli. Ini papan gotong royong, bukan tawar-menawar harga.",
              "Lelang kebutuhan tidak memakai nominal uang. Infaq Dana adalah jalur manual terpisah: nominal hanya untuk pembukuan panitia, publik melihat nama tanpa nominal.",
              "Anggota tidak menetapkan PJ sendiri; itu tugas panitia.",
              "Janji bantuan belum dihitung terpenuhi sampai panitia menandai diterima fisik.",
              "Target terpenuhi H-2 (dua hari sebelum acara); batas akhirnya hari acara.",
              "Tidak perlu instal aplikasi — cukup buka link di browser HP.",
            ].map((t) => (
              <p key={t} className="flex items-start gap-2 text-xs leading-relaxed text-stone-600">
                <Ban className="h-3.5 w-3.5 shrink-0 text-rose-400" /> {t}
              </p>
            ))}
          </div>
        </section>

        {/* Laporan & data */}
        <section className="mb-8 grid gap-3 sm:grid-cols-2">
          <div className="card px-5 py-4">
            <p className="flex items-center gap-2 text-sm font-extrabold text-ink">
              <FileDown className="h-4 w-4 text-emerald-600" /> Laporan
            </p>
            <p className="mt-1 text-xs leading-relaxed text-stone-500">
              Siapa pun bisa membuka <b>Rekap Pemenuhan</b> dan mengunduh PDF-nya tanpa login. Panitia
              juga mendapat laporan <b>Sudah / Belum Terkumpul</b> dalam PDF atau Excel beserta data kontak.
            </p>
          </div>
          <div className="card px-5 py-4">
            <p className="flex items-center gap-2 text-sm font-extrabold text-ink">
              <ClipboardList className="h-4 w-4 text-emerald-600" /> Data & Privasi
            </p>
            <p className="mt-1 text-xs leading-relaxed text-stone-500">
              Anggota cukup nama panggilan + nomor WA (wajib, untuk follow up panitia, hanya terlihat oleh panitia). Data tersimpan terpusat dan aman.
            </p>
          </div>
        </section>

        {/* Informasi & Narahubung — tombol saja, isi muncul dari bawah */}
        <ContactSheet />

        {/* FAQ */}
        <section className="mb-8">
          <h2 className="mb-3 text-xs font-extrabold uppercase tracking-widest text-stone-400">Pertanyaan Umum</h2>
          <div className="space-y-3">
            {FAQ.map(({ q, a }) => (
              <div key={q} className="card px-5 py-4">
                <p className="flex items-start gap-2 text-sm font-extrabold text-ink">
                  <HelpCircle className="h-4 w-4 shrink-0 text-emerald-600" /> {q}
                </p>
                <p className="mt-1 pl-6 text-xs leading-relaxed text-stone-500">{a}</p>
              </div>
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
