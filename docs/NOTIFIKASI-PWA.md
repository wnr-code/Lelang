# Notifikasi Lelang ke Layar HP & Onboarding PWA

Panduan singkat: bagaimana kabar lelang sampai ke layar Android, siapa menerima
apa, dan bagaimana aplikasi terpasang (PWA) menyiapkan perangkat anggota.

## 1. Prinsip

- **Web Push standar (VAPID)**, bukan Firebase Cloud Messaging. Tidak ada
  dependensi baru, tidak ada APK, tidak ada biaya layanan pihak ketiga.
- **Satu dispatcher** (`src/lib/notify.ts`) yang menentukan sasaran. Komponen
  dan server action tidak memilih penerima sendiri.
- **Peran perangkat ditentukan server** dari sesi panitia saat berlangganan
  (`/api/push/subscribe`). Klaim `role` dari browser diabaikan.
- **Privasi**: nomor WhatsApp dan nominal uang tidak pernah masuk ke judul/isi
  notifikasi maupun riwayat pengiriman.
- **Best-effort**: gagal kirim tidak menggagalkan aksi anggota/panitia.

## 2. Matriks sasaran

| Aktivitas            | Panitia | Anggota | Pemicu di kode |
| -------------------- | :-----: | :-----: | -------------- |
| Anggota ikut lelang  |   ya    |   ya    | `submitHelpAction` |
| Pengajuan item baru  |   ya    |  tidak  | `submitProposalAction` |
| Item disetujui       |   ya    |   ya    | `decideProposalAction` (usulan) & `decideSubmissionAction` (kesediaan) |
| Item terpenuhi       |   ya    |   ya    | `toggleReceivedAction`, `decideSubmissionAction("done")`, `setFulfillmentQtyAction` |

Sumber tunggal matriks: `src/lib/notify-types.ts` (`ACTIVITY_AUDIENCE`).
Tabel di halaman **Panitia → Notifikasi** membaca sumber yang sama, jadi tidak
mungkin berbeda dengan perilaku server.

Catatan "item terpenuhi": kabar hanya dikirim bila status kebutuhan benar-benar
`fulfilled` menurut rumus yang dipakai halaman publik (`getItemsWithStatus`),
bukan setiap kali satu penyerahan dicentang.

## 3. Bentuk kabar

Contoh yang tampil di layar Android:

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
- `timestamp` (epoch ms) ikut dikirim agar Android menampilkan waktu aktivitas,
  bukan waktu paket tiba.
- Nama panjang dipotong dengan elipsis supaya judul tidak terpotong berantakan.
- `tag` unik per aktivitas (`lelang-<id>`, `usulan-<id>`, `penuhi-<itemId>`)
  mencegah kabar ganda; riwayat `notify_log` menjadi penandanya.

## 4. Onboarding PWA

`src/components/pwa-onboarding.tsx`, dipasang di `src/app/layout.tsx`.

1. **Perkenalan** — ilustrasi papan lelang hidup (`AuctionIllustration`): palu
   mengetuk (komponen `AnimatedGavel` yang sudah ada), kartu kebutuhan melayang
   dengan bar progres terisi, label LIVE berdenyut.
2. **Contoh kabar** — dua notifikasi tiruan persis seperti yang akan diterima.
3. **Gerbang notifikasi (wajib)** — isi nama, tekan *Izinkan Notifikasi*.
   Aplikasi baru terbuka setelah izin diberikan dan langganan tersimpan.
4. **Selesai** — konfirmasi dan tombol masuk aplikasi.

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

## 5. Yang berubah di perangkat & skema

- `push_subscriptions.role` — `'anggota' | 'panitia'`, bawaan `'anggota'`.
  Langganan lama otomatis dianggap anggota (tidak bocor ke kabar internal).
- `notify_log` — riwayat pengiriman: jenis, tag, judul, isi, jumlah sasaran per
  peran, jumlah terkirim/gagal. Hanya `service_role` yang boleh mengakses.
- SQLite preview: `SCHEMA_VERSION` 9 (`src/lib/db.ts`).
- Supabase: `supabase/migrations/20261205_notif_aktivitas.sql` (sudah diterapkan).

## 6. Service worker

`public/sw.js`:

- Kabar `type: "activity"` **tidak** menampilkan tombol Hadir/Tidak; tombolnya
  "Lihat Lelang" dan membuka URL aktivitas. Tombol RSVP tetap untuk pengingat
  acara.
- `pushsubscriptionchange` kini mengubah kunci VAPID base64url menjadi
  `Uint8Array` sebelum `pushManager.subscribe` (sebelumnya string mentah
  ditolak browser, sehingga perpanjangan langganan gagal diam-diam).

## 7. Cara memeriksa

```bash
npm test          # termasuk blok "Notifikasi aktivitas" (matriks, format WIB, struktur)
npm run build
```

Pratinjau alur onboarding tanpa memasang aplikasi: buka **`/?onboarding=1`**.

Di aplikasi terpasang: buka **Pengaturan → Notifikasi** untuk menyalakan/mematikan
dan mengirim notifikasi uji. Di **Panitia → Notifikasi** tersedia sakelar
perangkat panitia, jumlah perangkat per peran, tabel sasaran, dan riwayat kabar
terkirim.

> Catatan uji: `/api/push/test` dibatasi 5 kali per jam per perangkat.
