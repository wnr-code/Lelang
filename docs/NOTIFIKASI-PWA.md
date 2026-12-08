# Notifikasi Web & PWA Cigatas

Panduan singkat: bagaimana Web Push bekerja di browser web maupun PWA terpasang,
siapa menerima kabar, dan bagaimana anggota mengaktifkan notifikasi di setiap perangkat.

## 1. Prinsip

- **Web Push standar (VAPID)**, bukan Firebase Cloud Messaging. Tidak ada
  dependensi baru, tidak ada APK, tidak ada biaya layanan pihak ketiga.
- **Aktivitas lelang** memakai satu dispatcher (`src/lib/notify.ts`) yang
  menentukan sasaran. Pengingat acara, informasi panitia, dan kabar Infaq Dana
  publik dikirim lewat alur broadcast di `src/lib/push.ts`.
- **Peran perangkat ditentukan server** dari sesi panitia saat berlangganan
  (`/api/push/subscribe`). Klaim `role` dari browser diabaikan.
- **Privasi**: nomor WhatsApp dan nominal uang tidak pernah masuk ke judul/isi
  notifikasi maupun riwayat pengiriman.
- **Best-effort**: gagal kirim tidak menggagalkan aksi anggota/panitia.

### Browser web dan PWA

- Keduanya memakai Web Push standar dan service worker root `/sw.js`; instalasi PWA
  tidak diwajibkan pada browser yang mendukung Push API.
- Langganan dibuat per browser/perangkat. Aktifkan melalui **Pengaturan → Notifikasi**
  pada tiap browser atau PWA yang ingin menerima kabar.
- Push tetap dapat menampilkan notifikasi ketika halaman/tab tidak terbuka selama
  izin browser, koneksi, dan kebijakan sistem perangkat mengizinkan.
- Pada iPhone/iPad, dukungan Web Push bergantung pada versi iOS/iPadOS dan aplikasi
  web yang sudah ditambahkan ke Layar Utama; tab browser biasa tidak selalu dapat
  menerima push.

## 2. Matriks sasaran

| Aktivitas            | Panitia | Anggota | Pemicu di kode |
| -------------------- | :-----: | :-----: | -------------- |
| Anggota ikut lelang  |   ya    |   ya    | `submitHelpAction` |
| Pengajuan item baru  |   ya    |  tidak  | `submitProposalAction` |
| Item disetujui       |   ya    |   ya    | `decideProposalAction` (usulan) & `decideSubmissionAction` (kesediaan) |
| Item terpenuhi       |   ya    |   ya    | `toggleReceivedAction`, `decideSubmissionAction("done")`, `setFulfillmentQtyAction` |

Sumber tunggal matriks aktivitas: `src/lib/notify-types.ts` (`ACTIVITY_AUDIENCE`).
Tabel di halaman **Panitia → Notifikasi** membaca sumber yang sama, jadi tidak
mungkin berbeda dengan perilaku server.

### Broadcast lain

| Kabar | Sasaran | Pemicu |
| ----- | ------- | ------ |
| Pengingat acara | Semua perangkat yang berlangganan | 4 jam sebelum acara |
| Informasi panitia | Semua perangkat yang berlangganan | Informasi baru diterbitkan |
| Ucapan Infaq Dana publik | Semua perangkat yang berlangganan | Panitia mencatat penerimaan tunai/transfer terverifikasi dengan izin tampil publik |

Push Infaq Dana hanya dikirim bila catatan dapat tampil di halaman publik
(`show_public = true`; kegiatan draft dikecualikan). Isi notifikasi generik dan
tidak memuat nama donor, jumlah, atau detail internal. Catatan privat tidak
memicu notifikasi. Implementasi: `sendInfaqDonationPush` di `src/lib/push.ts`.

Catatan "item terpenuhi": kabar hanya dikirim bila status kebutuhan benar-benar
`fulfilled` menurut rumus yang dipakai halaman publik (`getItemsWithStatus`),
bukan setiap kali satu penyerahan dicentang.

## 3. Bentuk kabar

Contoh isi notifikasi di browser web maupun PWA:

```
🎯 Aep Saepuloh Ikut Lelang Tisu Makan & Tisu Halus!
19:20:02 · Sabtu, 5 Desember 2026
```

```
📦 Pengajuan Item Baru dari Zainal Arifin
Air Mineral 10 Dus · 19:18
```

- Waktu selalu **WIB** (`Asia/Jakarta`), memakai titik dua dan detik:
  `formatWIBClock` / `formatWIBDayDate` / `formatWIBStamp` di `src/lib/event-time.ts`.
- `timestamp` (epoch ms) ikut dikirim agar sistem yang mendukungnya menampilkan
  waktu aktivitas, bukan waktu paket tiba.
- Nama panjang dipotong dengan elipsis supaya judul tidak terpotong berantakan.
- `tag` unik per aktivitas (`lelang-<id>`, `usulan-<id>`, `penuhi-<itemId>`)
  mencegah kabar ganda; riwayat `notify_log` menjadi penandanya.

## 4. Sambutan aplikasi (onboarding PWA)

`src/components/pwa-onboarding.tsx`, dipasang di `src/app/layout.tsx`.
Semua teks ditujukan untuk **pengguna umum**: tidak ada istilah internal
(panitia, admin, dispatcher) di layar sambutan.

1. **Sambutan** — logo brand, tagline "Satu Kepedulian, Banyak Kebaikan",
   penjelasan singkat wadah gotong royong, dan tiga nilai utama.
   Ajakan: *Lihat Cara Ikut Lelang*. Catatan: gratis, tanpa akun.
2. **Tutorial tiga langkah** — Pilih kebutuhan → Tekan "Ikut Lelang" →
   Serahkan & pantau. Masing-masing bernomor, berikon, satu kalimat penjelasan.
3. **Kabar kebaikan + aktivasi** — tiga contoh notifikasi (aktivitas lelang,
   kebutuhan terpenuhi, dan ucapan Infaq Dana publik), kolom nama panggilan,
   lalu tombol *Aktifkan Notifikasi*. Selama izin belum diberikan,
   aplikasi menampilkan langkah ini.
4. **Siap berbagi** — konfirmasi dan ajakan *Mulai Ikut Lelang*.

### Ilustrasi

`src/components/auction-illustration.tsx` menampilkan **miniatur layar aplikasi
yang sebenarnya**, bukan gambar hiasan: kepala aplikasi dengan palu brand, papan
"Kebutuhan sedang dibuka" berlabel LIVE, kartu kebutuhan dengan badge status
("Dalam proses", "Terpenuhi"), bar progres ganda (komitmen emas + diterima
hijau) dan tombol "Ikut Lelang" yang berdenyut, lalu kabar notifikasi meluncur
masuk di bagian bawah.

Cara mengubahnya: cukup sunting daftar `MiniItemCard` (nama, target, status,
persentase). Tidak perlu membuat gambar baru — semua CSS + komponen yang sudah
ada, dan otomatis berhenti pada `prefers-reduced-motion: reduce`.

Perilaku penting:

- Gerbang hanya muncul di **mode terpasang** (`display-mode: standalone` atau
  `navigator.standalone`). Di tab browser yang tampil hanya ajakan pasang.
- Bila dulu sudah aktif lalu izin dicabut, aplikasi menampilkan **langkah
  aktivasi saja**, bukan perkenalan ulang.
- Bila browser tidak mendukung push atau izin diblokir permanen, ditampilkan
  cara memperbaikinya dan pilihan **Nanti saja** (berlaku satu sesi) supaya
  anggota tidak terkunci di luar aplikasi.
- Semua animasi memakai CSS dan otomatis berhenti pada
  `prefers-reduced-motion: reduce`.

Ajakan pasang menangkap `beforeinstallprompt` (`src/lib/pwa-client.ts`);
iOS diberi petunjuk *Bagikan → Tambahkan ke Layar Utama* karena tidak punya
dialog pasang otomatis.

## 5. Ikon aplikasi (branding)

Ikon dibuat dari **palu lelang resmi** (`public/images/gavel.webp`) — gambar yang
sama dengan loader, banner Lelang Live, dan menu utama — di atas latar gradasi
brand dengan lingkaran krem dan cincin emas.

```bash
npm run icons
```

Berkas yang dihasilkan:

| Berkas | Kegunaan |
| --- | --- |
| `icon-192.png`, `icon-512.png` | Ikon standar (sudut membulat) |
| `icon-maskable-512.png` | Ikon maskable Android, palu di zona aman 80% |
| `apple-touch-icon.png` | iOS, persegi penuh tanpa transparansi |
| `badge-96.png` | Siluet putih untuk badge notifikasi Android |

`public/manifest.webmanifest` memakai `short_name` "Lelang Kebaikan",
`theme_color` `#078A48`, dan pintasan **Ikut Lelang** serta **Lacak Bantuan Saya**
(menu tekan-lama ikon di Android).

## 6. Yang berubah di perangkat & skema

- `push_subscriptions.role` — `'anggota' | 'panitia'`, bawaan `'anggota'`.
  Langganan lama otomatis dianggap anggota (tidak bocor ke kabar internal).
- `notify_log` — riwayat pengiriman: jenis, tag, judul, isi, jumlah sasaran per
  peran, jumlah terkirim/gagal. Hanya `service_role` yang boleh mengakses.
- SQLite preview: `SCHEMA_VERSION` 9 (`src/lib/db.ts`).
- Supabase: `supabase/migrations/20261205154352_notif_aktivitas.sql` (sudah diterapkan).

## 7. Service worker

`public/sw.js`:

- Kabar `type: "activity"` **tidak** menampilkan tombol Hadir/Tidak; tombolnya
  "Lihat Lelang" dan membuka URL aktivitas. Tombol RSVP tetap untuk pengingat
  acara.
- Push Infaq Dana bertipe `info` tanpa `eventId`, jadi tombolnya "Buka" dan
  mengarah ke `/infaq-dana` (bukan tombol RSVP).
- `pushsubscriptionchange` kini mengubah kunci VAPID base64url menjadi
  `Uint8Array` sebelum `pushManager.subscribe` (sebelumnya string mentah
  ditolak browser, sehingga perpanjangan langganan gagal diam-diam).

## 8. Cara memeriksa

```bash
npm test          # termasuk blok "Notifikasi aktivitas" (matriks, format WIB, struktur)
npm run build
```

Pratinjau alur onboarding tanpa memasang aplikasi: buka **`/?onboarding=1`**.

Di browser web atau PWA: buka **Pengaturan → Notifikasi** untuk menyalakan/mematikan
push dan mengirim notifikasi uji. Di **Panitia → Notifikasi** tersedia sakelar
perangkat panitia, jumlah perangkat per peran, tabel sasaran, dan riwayat kabar
terkirim. Gunakan notifikasi uji pada setiap browser/PWA yang akan menerima kabar.

> Catatan uji: `/api/push/test` dibatasi 10 kali per jam per alamat IP; pesan batas menjelaskan bahwa ini adalah uji notifikasi, bukan unduhan.

## 9. Identitas audio Cigatas

Lihat [`IDENTITAS-AUDIO-CIGATAS.md`](./IDENTITAS-AUDIO-CIGATAS.md) untuk aset, skrip voice, aturan pemakaian, dan prosedur build. Service worker tetap menampilkan Web Push saat tidak ada halaman terbuka; bunyi di keadaan itu dikendalikan kanal browser/sistem dan tidak dapat dipaksa menjadi file chime kustom oleh PWA. Jam tenang lokal default pukul 22.00–06.00 menandai push biasa senyap dan menahan chime/voice aplikasi tanpa menyembunyikan notifikasi; browser/sistem tetap mengendalikan kanal, dan hanya payload server `urgent` yang melewati jam tenang. Saat menerbitkan informasi, panitia dapat memilih **Pemberitahuan mendesak** hanya bila perlu; pengiriman ulang mendesak juga tersedia lewat `/api/push/announce?id=N&urgent=1` oleh panitia/cron yang terautentikasi. Izin notifikasi, jaringan, Jangan Ganggu, dan pembatasan baterai perangkat tetap berlaku.
