# Infaq Dana Manual — Terpisah dari Lelang

Tanggal: 6 Desember 2026. Halaman publik: `/infaq-dana`. Halaman panitia:
`/panitia/infaq-dana`.

## Tujuan

Warga dapat membantu dengan uang tanpa mengubah arti **Lelang Kebaikan** sebagai
papan komitmen barang/tenaga tanpa nominal. Tidak ada pembayaran otomatis,
payment gateway, kode bayar, target rupiah, atau nominal pada kartu lelang.

## Dua jalur yang tidak boleh dicampur

| Jalur | Isi | Pencatatan | Progres |
| --- | --- | --- |
| Lelang kebutuhan | Barang / tenaga | `submissions` → `fulfillments` | Progres item, jumlah donatur, laporan pemenuhan |
| Infaq Dana | Uang via transfer manual | `cash_donations` | Tidak mengubah progres atau statistik lelang |

Karena itu `cash_donations` tidak memiliki foreign key ke `submissions` maupun
`fulfillments` dan tidak dibaca oleh `computeItemsWithStatus`, `tallyPublicImpact`,
maupun ekspor laporan barang/tenaga.

## Alur manual

1. Pengguna membuka **Infaq Dana** dari beranda, halaman kegiatan, atau Tentang.
2. Pengguna menyalin rekening **BCA 0540911088 a.n. Jono Sujono**.
3. Pengguna transfer sendiri melalui kanal bank, lalu konfirmasi ke WhatsApp
   **+62 853-2019-9545**. Website tidak memproses uang.
4. Panitia memeriksa mutasi rekening. Pesan WhatsApp saja belum dianggap dana
   diterima.
5. Setelah cocok, panitia mencatat: tanggal, nama pengirim (internal), nominal,
   kegiatan opsional, bank/referensi, peruntukan, nama publik, dan catatan
   internal. Status awalnya `verified`.
6. Catatan publik hanya memuat `public_name`, tanggal, kegiatan, dan peruntukan
   yang memang diisi untuk publik. Nama kosong menjadi **Hamba Allah**; bila
   `show_public` mati, catatan tidak tampil.
7. Salah catat memakai **Batalkan** (`status='void'`), bukan hapus. Catatan tetap
   ada untuk jejak pembukuan dan dapat dipulihkan.

## Jika uang dipakai membeli barang

Catat penggunaannya pada catatan internal Infaq Dana, lalu catat barang yang
benar-benar diterima di **Barang & Patungan**. Jangan memasukkan nominal ke
pengajuan barang/tenaga dan jangan menghitung uang serta barang sebagai dua
penerimaan. Dengan demikian penerimaan barang tetap terlihat, sementara sumber
dananya terdokumentasi di buku Infaq Dana.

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

- Skema SQLite: `src/lib/db.ts` (versi 10)
- Migrasi Supabase: `supabase/migrations/20261206_infaq_dana_manual.sql`
- Konstanta & validasi: `src/lib/infaq-dana.ts`
- Kueri aman: `src/lib/queries.ts`
- Aksi manual: `src/lib/actions.ts`
- UI publik: `src/app/infaq-dana/page.tsx`
- UI panitia: `src/app/panitia/infaq-dana/page.tsx`