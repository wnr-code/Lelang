# Rekap Bendahara — Infaq Dana Multi-Acara

Halaman: `/panitia/infaq-dana/rekap`. Akses memakai **login panitia bersama**,
bukan akun pribadi atau halaman "khusus Jono". Tanggung jawab pembukuannya:
**Jono Sujono, Bendahara Cigatas**.

Rekening pencocokan: **BCA 0540911088 a.n. Jono Sujono, Bendahara Cigatas**.
Konfirmasi WhatsApp atau bukti transfer belum dianggap uang masuk. Transfer baru
dicatat setelah Jono mencocokkannya dengan mutasi; uang tunai dicatat setelah
diserahkan dan dihitung. Keduanya menjadi dana masuk setelah dicatat sebagai
`verified`.

## Empat catatan yang tidak boleh tertukar

| Catatan | Arti | Tidak boleh |
| --- | --- | --- |
| `cash_donations` | Uang tunai yang sudah diterima atau transfer yang sudah cocok dengan mutasi | Menjadi penerimaan realokasi atau progres barang |
| `cash_reallocations` | Perpindahan daya guna saldo antara infaq umum dan satu acara | Dianggap donasi baru, pengeluaran, atau jalan acara ke acara |
| `cash_allocations` | Uang disisihkan (`allocated`) atau benar-benar digunakan (`spent`) | Ditambah lagi sebagai penerimaan |
| `fulfillments` | Barang/tenaga yang benar-benar diterima | Membawa atau menggandakan nominal uang |

Pada acara tujuan, realokasi masuk disebut **Penerimaan realokasi**, bukan donasi
baru. `fulfillments.cash_allocation_id` hanya metadata ke alokasi `spent` pada
kegiatan yang sama. Nominal tetap hanya ada di `cash_allocations`.

## Alur pertanggungjawaban Jono

1. **Terima tunai atau transfer.** Tunai dicatat setelah diserahkan kepada
   panitia dan dihitung. Transfer warga dikonfirmasi lewat WhatsApp, tetapi pesan
   konfirmasi belum dihitung sebagai uang masuk.
2. **Verifikasi cara penerimaan.** Untuk transfer, bendahara mencocokkan nominal,
   tanggal, dan pengirim dengan mutasi rekening. Untuk tunai, bendahara
   memastikan uang sudah diterima dan dihitung. Catat cara penerimaan yang benar
   di **Infaq Dana** sebagai penerimaan terverifikasi.
3. **Pilih cakupan yang benar.** Setiap catatan masuk/keluar diarahkan ke satu
   kegiatan atau **Infaq umum Cigatas**. Liqo Akbar bukan satu-satunya acara.
4. **Realokasikan bila infaq umum menunjang acara.** Buat realokasi resmi berisi
   acara tujuan, nominal, tanggal, alasan, **nama pencatat**, dan **nama
   penyetuju**. Realokasi hanya boleh antara infaq umum dan satu acara; acara ke
   acara tidak diizinkan dan saldo sumber tidak boleh menjadi negatif.
   Pengembalian acara ke infaq umum dibatasi pada **bantuan infaq umum yang
   belum terpakai**. Donasi yang sejak awal khusus acara tidak ikut pindah.
5. **Alokasikan atau gunakan.** Saat dana disisihkan, statusnya `allocated`.
   Saat benar-benar dibelanjakan, ubah menjadi `spent` dan isi tanggal penggunaan.
6. **Terima barang secara terpisah.** Barang hasil pembelian dicatat di
   **Barang & Patungan**, lalu dipilih alokasi sumbernya. Nominal tetap hanya di
   `cash_allocations`; progres kebutuhan mengikuti barang yang diterima.
7. **Koreksi tanpa menghapus.** Salah catat memakai **Batalkan** dan alasan.
   Baris `void` tetap terlihat untuk jejak audit tetapi tidak ikut saldo.
   Realokasi tidak diedit atau dihapus: batalkan lalu buat catatan baru.
8. **Baca rekap per cakupan.** Tampilan **Semua kegiatan & infaq umum** hanya
   memuat ringkasan dan tabel per cakupan, tanpa saldo operasional gabungan.
   Saldo operasional baru tampil setelah memilih satu acara atau infaq umum.
   Surplus satu acara tidak boleh menutupi kelebihan alokasi acara lain.
9. **Cetak bila perlu.** Tombol **Cetak / Simpan PDF** memakai dialog browser.
   Hasil cetak A4 landscape memuat rincian uang masuk menurut tunai/transfer,
   realokasi, penggunaan, serta barang yang ditautkan.
10. **Unduh Excel.** Tombol **Unduh Excel** mengikuti cakupan yang sedang dipilih.
    Berkas memiliki lembar Ringkasan, Donasi, Realokasi, Penggunaan, Barang
    Terkait, dan Info. Ringkasan memisahkan jumlah serta nominal tunai dan
    transfer. Pada cakupan semua, saldo tetap disajikan terpisah per acara dan
    infaq umum; rincian internal hanya boleh dibagikan kepada pihak berwenang.

## Rumus saldo

Untuk setiap cakupan (satu acara atau infaq umum):

- **Dana masuk** = jumlah `cash_donations` berstatus `verified`.
- **Penerimaan realokasi** = jumlah `cash_reallocations` berstatus `posted` yang
  menuju cakupan tersebut.
- **Realokasi keluar** = jumlah `cash_reallocations` berstatus `posted` yang
  meninggalkan cakupan tersebut.
- **Dana tersedia** = dana masuk + penerimaan realokasi − realokasi keluar.
- **Dialokasikan** = jumlah `cash_allocations` berstatus `allocated`.
- **Sudah digunakan** = jumlah `cash_allocations` berstatus `spent`.
- **Belum dialokasikan** = dana tersedia − dialokasikan − sudah digunakan.
- **Saldo kas setelah penggunaan** = dana tersedia − sudah digunakan; masih
  mencakup dana yang sedang dialokasikan.
- **Perlu diperiksa** bila dana tersedia negatif atau dialokasikan + digunakan
  melebihi dana tersedia.

`void` tidak masuk perhitungan. Penerimaan barang tidak pernah ditambahkan ke
rumus uang. Secara keseluruhan realokasi bukan penerimaan baru; ia hanya
memindahkan daya guna saldo. Peringatan kelebihan alokasi selalu dihitung per
cakupan, bukan dari saldo gabungan.

## Penguncian cakupan dan koreksi

- Cakupan donasi dan alokasi tidak diubah dengan `event_id` manual. Kesalahan
  cakupan dibatalkan dengan alasan lalu dibuat catatan baru yang benar.
- Infaq umum yang membantu acara wajib melalui **realokasi resmi**, bukan
  mengubah donasi atau alokasi menjadi acara.
- Donasi yang sejak awal ditujukan untuk acara tertentu tidak boleh dipindahkan
  tanpa persetujuan donatur. Aplikasi tidak menyediakan perpindahan langsung;
  koreksi harus meninggalkan jejak dan mencatat persetujuan donatur secara
  internal. Realokasi acara ke acara tetap dilarang.
- Alokasi yang sudah menautkan penerimaan barang tidak dapat dipindah acara,
  dikembalikan dari `spent`, atau dibatalkan sebelum tautannya dilepas. Gunakan
  **Lepas dana** di Barang & Patungan; alasan pelepasan ikut tercatat.
- Catatan donasi, alokasi, dan realokasi tidak dihapus. Gunakan `void` beserta
  alasan agar riwayat tetap dapat diperiksa. Saat donasi/alokasi diaktifkan
  kembali, alasan pembatalan sebelumnya tetap tampil sebagai riwayat.
- Kegiatan yang sudah mempunyai catatan uang tidak dihapus. Arsipkan kegiatan.
- `cash_donations` dan `cash_allocations` dipisah dari `submissions` sehingga
  tidak mengubah hitungan lelang barang/tenaga.

## Nama dan privasi

Pemberi dapat memilih **Tampilkan nama**, **Tampilkan sebagai Hamba Allah**, atau
**Tidak menampilkan nama kepada publik**. Pilihan tanpa nama tetap dihitung
sebagai kebaikan. Rekap panitia memuat nama pemberi (termasuk nama rekening bila
transfer), referensi, dan catatan internal; halaman dan dokumen publik tidak
memuatnya. Realokasi, alokasi, dan nominal infaq tidak ditampilkan kepada publik.

## Berkas dan status penerapan

- Skema SQLite: `src/lib/db.ts` (versi 16; data lama diasumsikan transfer karena sebelumnya belum ada pilihan tunai).
- Migrasi Supabase:
  `20261206004230_infaq_dana_manual.sql`,
  `20261206023717_rekap_bendahara_multi_acara.sql`,
  `20261206023727_realokasi_infaq.sql`,
  `20261206023738_kunci_cakupan_dana.sql`,
  `20261206025832_audit_jejak_dan_batas_realokasi.sql`, dan
  `20261206225523_infaq_dana_payment_method.sql`.
- Ledger Supabase proyek yang diperiksa mencatat versi-versi di atas sebagai sudah diterapkan.
  Ledger adalah riwayat SQL, bukan snapshot kondisi runtime atau bukti fitur sudah live; deployment
  kode dan verifikasi konfigurasi tetap dilakukan terpisah.
