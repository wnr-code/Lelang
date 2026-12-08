# Infaq Dana Manual — Terpisah dari Lelang

Tanggal: 6 Desember 2026. Halaman publik: `/infaq-dana`. Halaman panitia:
`/panitia/infaq-dana`; rekap bendahara: `/panitia/infaq-dana/rekap`.

## Tujuan

Warga dapat membantu dengan uang tanpa mengubah arti **Lelang Kebaikan** sebagai
papan komitmen barang/tenaga tanpa nominal. Tidak ada pembayaran otomatis,
payment gateway, kode bayar, target rupiah, atau nominal pada kartu lelang.

## Dua jalur yang tidak boleh dicampur

| Jalur | Isi | Pencatatan | Progres |
| --- | --- | --- |
| Lelang kebutuhan | Barang / tenaga | `submissions` → `fulfillments` | Progres item, jumlah donatur, laporan pemenuhan |
| Infaq Dana | Uang tunai langsung atau transfer bank manual | `cash_donations` | Tidak mengubah progres atau statistik lelang |

Karena itu `cash_donations` tidak memiliki foreign key ke `submissions` maupun
`fulfillments` dan tidak dibaca oleh `computeItemsWithStatus`, `tallyPublicImpact`,
maupun ekspor laporan barang/tenaga.

## Alur manual

1. Pengguna membuka **Infaq Dana** dari beranda, halaman kegiatan, atau Tentang.
2. Untuk transfer, pengguna menyalin rekening **BCA 0540911088 a.n. Jono Sujono, Bendahara Cigatas**.
3. Untuk transfer, pengguna transfer sendiri melalui kanal bank lalu konfirmasi
   ke WhatsApp **+62 853-2019-9545**. Penerimaan tunai dicatat saat uang
   diserahkan langsung kepada panitia. Website tidak memproses uang.
4. Panitia memeriksa mutasi untuk transfer, atau memastikan uang tunai sudah
   diterima dan dihitung. Pesan WhatsApp saja belum dianggap dana diterima.
5. Panitia mencatat cara penerimaan, tanggal, nama pemberi (internal), nominal,
   kegiatan opsional, peruntukan, nama publik, dan catatan internal. Bank dan
   referensi diisi khusus untuk transfer. Status awalnya `verified`. Catatan
   lama otomatis memakai cara `transfer` karena sebelumnya belum ada pilihan tunai.
6. Catatan publik hanya memuat `public_name`, tanggal, kegiatan, dan peruntukan
   yang memang diisi untuk publik. Nama kosong menjadi **Hamba Allah**; bila
   `show_public` mati, catatan tidak tampil.
7. Jika catatan boleh tampil publik, perangkat PWA yang berlangganan menerima
   push generik menuju `/infaq-dana`. Push tidak memuat nama maupun jumlah;
   catatan privat dan kegiatan draft tidak memicu push. Pengguna harus mengaktifkan
   izin notifikasi di perangkatnya.
8. Salah catat memakai **Batalkan** (`status='void'`), bukan hapus. Catatan tetap
   ada untuk jejak pembukuan dan dapat dipulihkan. Alasan pembatalan sebelumnya
   tidak dihapus ketika catatan diaktifkan kembali.

## Permintaan laporan transparansi

Pengunjung halaman publik dapat meminta ringkasan penerimaan Infaq Dana serta
informasi penggunaan dan alokasinya kepada pengurus melalui WhatsApp:

- **Bendahara — Jono Sujono:** +62 853-2019-9545
- **Admin:** 0821-2752-6055

Halaman publik tidak menampilkan nominal atau catatan internal; permintaan
laporan/penjelasan diarahkan langsung kepada Bendahara atau Admin.

## Jika uang dipakai membeli barang

Catat penggunaannya di **Rekap Bendahara** (`cash_allocations`), lalu catat barang
yang benar-benar diterima di **Barang & Patungan**. Pada formulir penerimaan,
pilih alokasi yang sudah berstatus `spent` pada kegiatan yang sama. Tautan ini
hanya metadata; nominal tidak disalin ke `fulfillments`. Bila salah menautkan,
gunakan **Lepas dana** beserta alasan sebelum status alokasi diubah/dibatalkan.

Empat catatan tetap berjalan sendiri:

1. `cash_donations` = uang tunai yang sudah diterima/dihitung atau transfer yang sudah cocok dengan rekening.
2. `cash_reallocations` = perpindahan daya guna saldo infaq umum dan acara;
   bukan donasi baru dan bukan pengeluaran. Pada acara tujuan disebut
   **Penerimaan realokasi** dan wajib mencatat pencatat serta penyetuju.
3. `cash_allocations` = uang disisihkan/digunakan; bukan penerimaan baru.
4. `fulfillments` = barang/tenaga yang benar-benar diterima.

Jangan memasukkan nominal ke pengajuan barang/tenaga dan jangan menghitung uang
serta barang sebagai dua penerimaan. Cakupan donasi/alokasi tidak dipindah
manual dengan mengubah `event_id`: batalkan dengan alasan lalu buat catatan baru;
infaq umum ke acara wajib melalui realokasi resmi. Rincian alur, koreksi, dan
saldo per acara ada di [Rekap Bendahara](REKAP-BENDAHARA.md).

## Privasi & keamanan

- Kolom `donor_name`, `amount`, `reference`, dan `note` hanya dibaca halaman
  panitia setelah login.
- Kueri publik tidak memilih kolom-kolom tersebut dan selalu menyaring
  `status='verified'` serta `show_public=true`.
- Di Supabase, RLS aktif tanpa policy anon; aplikasi memakai service role di
  server. `anon` dan `authenticated` dicabut hak aksesnya.
- Catatan pada kegiatan draft tidak dipublikasikan sebelum kegiatannya tayang.
- Nominal disimpan sebagai bilangan bulat rupiah (tanpa sen) dan tidak pernah
  dikirim ke halaman publik.

## Berkas terkait

- Skema SQLite: `src/lib/db.ts` (versi 15)
- Migrasi Supabase: `supabase/migrations/20261206004230_infaq_dana_manual.sql`,
  `supabase/migrations/20261206023717_rekap_bendahara_multi_acara.sql`,
  `supabase/migrations/20261206023727_realokasi_infaq.sql`,
  `supabase/migrations/20261206023738_kunci_cakupan_dana.sql`,
  `supabase/migrations/20261206025832_audit_jejak_dan_batas_realokasi.sql`, dan
  `supabase/migrations/20261206225523_infaq_dana_payment_method.sql`.
- Konstanta & validasi: `src/lib/infaq-dana.ts`
- Kueri aman: `src/lib/queries.ts`
- Aksi manual: `src/lib/actions.ts`
- UI publik: `src/app/infaq-dana/page.tsx`
- UI panitia: `src/app/panitia/infaq-dana/page.tsx`
- Rekap & penggunaan: `src/app/panitia/infaq-dana/rekap/page.tsx`
- Filosofi: [Hikam Lelang Kebaikan](HIKAM-LELANG-KEBAIKAN.md)