# Laporan Transparan — hasil pengerjaan P0 + P1 + P2

Tindak lanjut `docs/AUDIT-LAPORAN.md` (12 temuan A–L). Semua paket dikerjakan.
Tanggal: 5 Desember 2026 · branch `arena/f17867f4-lelang`.

Prinsip yang dipegang: **janji ≠ diterima fisik**, tidak ada nomor WhatsApp anggota
maupun nominal uang di dokumen, tidak mengubah data produksi yang sah, dan tidak
menghapus fitur yang sudah ada.

---

## 1. Yang berubah di dokumen (PDF & Excel)

### Angka yang jujur (P0 — temuan A, B)

| Kolom | Sebelum | Sesudah |
| --- | --- | --- |
| **Ajuan** | pengajuan anggota | tetap pengajuan anggota (tidak dicampur) |
| **Setuju** | disetujui/diterima | tetap |
| **Donatur** *(baru)* | — | jumlah **orang tercatat**, termasuk yang dicatat langsung panitia |
| **Diterima** | `0` walau status Terpenuhi | angka bila ada; label asli + **"(tanpa angka)"** bila tidak ada angka; gabungan `10 Team + 2 tanpa angka` |
| **Serah** *(baru)* | — | `diterima/total catatan` — bukti penyerahan, bukan sekadar jumlah |
| **Kurang** | sisa target | tetap |

Ringkasan dokumen sekarang memakai `summarizeAuction()` — fungsi yang sama dengan
kartu publik — sehingga jumlah donatur unik, kesediaan, terpenuhi/proses/dibuka/ditutup
tidak mungkin berbeda antara layar dan berkas.

Contoh nyata produksi: **Bumbu Dapur** punya 4 donatur tetapi hanya 3 pengajuan
(satu dicatat panitia). Sebelum: laporan menulis 3. Sesudah: Ajuan 3 · Donatur 4,
ditambah catatan penjelasan.

### Waktu selalu WIB (P0 — temuan C)

`formatWIBDate`, `formatWIBDateTime`, `wibDateKey` di `src/lib/event-time.ts`.
Timestamp aplikasi (`YYYY-MM-DD HH:MM:SS` UTC) dibaca sebagai UTC lalu ditampilkan
dalam `Asia/Jakarta`; tanggal saja dibaca sebagai awal hari WIB agar tidak mundur
sehari. Berlaku untuk tanggal terima, waktu audit, waktu pembuatan, dan nama berkas.

- `2026-12-05 13:13:52` → **5 Desember 2026 pukul 20.13 WIB**
- `2026-12-05 17:30:00` → **6 Des 2026** (batas hari)

### Lampiran baru (P1 — temuan D, E; P2 — temuan G)

1. **Rincian Donatur & Penyerahan** — satu baris per catatan kesediaan: kebutuhan,
   nama, jumlah/keterangan, status (Diterima / Menunggu penyerahan), tanggal terima
   WIB, dan tanda PJ. Urut mengikuti urutan kebutuhan panitia.
2. **Kelebihan Barang & Pemanfaatannya** — jumlah, kondisi, keputusan, pemanfaatan, PJ.
3. **Jejak Audit** — *hanya laporan panitia*, tidak pernah di rekap publik.
4. **Catatan Data** — penjelasan agar angka tidak salah ditafsirkan: satuan berbeda
   dengan target, penyerahan tanpa angka, donatur manual, pengajuan ditolak.

Excel mendapat lembar yang sama: `Laporan`, `Donatur`, `Sisa Barang`, `Jejak Audit`,
`Info` (cakupan, legenda, tautan verifikasi, catatan data).

**Dokumentasi foto tidak ikut ke dokumen** (permintaan panitia): gambarnya tidak
dicetak dan daftar tautannya hanya memperpanjang berkas. Foto tetap tersimpan dan
tampil utuh di halaman rekap web `/rekap/[slug]` serta `/arsip/[slug]`.

### Cakupan yang membagi habis (P2 — temuan F)

`ReportScope = all | collected | partial | pending | closed`.

| Cakupan | Isi |
| --- | --- |
| Semua Kebutuhan | seluruh kebutuhan |
| Sudah Terpenuhi | status `fulfilled` |
| Sebagian Diterima | sudah ada penerimaan, target belum tercapai |
| Masih Dibutuhkan | `open` + `process` |
| Ditutup Panitia | `closed` |

`collected + pending + closed = all`; `partial` adalah irisan, bukan kategori tambahan.
Sebelumnya "Belum Terkumpul" mencampur barang yang sudah diterima sebagian dan
kebutuhan yang ditutup panitia.

### Kerapian & keamanan berkas (P2 — temuan I, J, K, L)

- **Satuan**: `unitConflict()` menandai satuan tersimpan yang berbeda dengan target
  tertulis (mis. Tenda `Persegi` vs target `250 Mter`). Data **tidak diubah** —
  hanya diberi catatan di dokumen dan peringatan di halaman panitia.
- **Unduhan**: `fetch` + blob (`src/lib/client-download.ts`), bukan
  `window.location.href`. Ada spinner, pesan galat di tempat, dan nama berkas
  diambil dari `Content-Disposition`.
- **Nama berkas**: `laporan-<slug>-<cakupan>-<tanggal WIB>.pdf` /
  `rekap-<slug>-<cakupan>-<tanggal WIB>.pdf` — arsip lama tidak tertimpa.
- **Tautan verifikasi**: footer setiap halaman memuat
  `Data per <waktu WIB> · Verifikasi: https://lelang.cgs.my.id/rekap/<slug>`.
- **Aksara non-Latin**: font standar PDF hanya mengenal WinAnsi. Nama donatur
  beraksara Sunda/Arab/emoji dulu bisa menggagalkan seluruh unduhan; sekarang
  disaring (`pdfText`) dan diberi tanda `(aksara non-Latin)` bila tak ada yang
  bisa dicetak — berkas tetap jadi.
- **Judul kolom** dihitung agar muat satu baris (tidak ada lagi "Donatu / r").

---

## 2. Yang berubah di layar

### `/panitia/laporan`

- Ringkasan 4 kartu: Terpenuhi, Dalam proses, Donatur, Kesediaan.
- Tabel memakai kolom **Diterima** yang jujur + **Serah**, sama dengan dokumen.
- Catatan berwarna di bawah tabel: donatur manual, penyerahan tanpa angka,
  satuan berbeda (dengan saran memperbaiki di menu Barang).
- **Panel Jejak Audit** baru: saringan Semua/Pengajuan/Donatur/Usulan beserta
  jumlahnya, waktu WIB, pelaku (Panitia/Anggota/Sistem), kebutuhan + nama orang,
  dan catatan lengkap. Read-only, ada "Lihat N lagi", dan bagian terpisah untuk
  catatan yang datanya sudah dihapus.

### `/rekap/[slug]` dan `/arsip/[slug]`

- Pilihan cakupan lengkap dengan penjelasan singkat di bawahnya.
- Unduhan memakai helper yang sama (spinner, pesan galat, nama berkas bertanggal).
- Baris kebutuhan menulis `diterima <label> (tanpa angka)` bila memang tanpa angka.

---

## 3. Jejak audit (P1 — temuan H)

- `src/lib/audit.ts`: `getAuditTrail(eventId)` dan `getDetachedAudit()` membaca
  `status_logs` yang sudah ada sejak awal — **tanpa mengubah skema log**.
  Kegiatan, nama orang, dan nama kebutuhan di-resolve lewat JOIN.
- Supabase memakai view baca-saja `public.audit_trail`
  (`security_invoker = true`, hanya `service_role`).
- Catatan penghapusan pengajuan ditolak kini menyebut **nama, kebutuhan, dan jumlah**:
  `Dihapus permanen (ditolak): "MANG AEP" pada "Team Parkir" — 10 Team.`
  Format yang sama dipakai SQLite (`describePurge`) dan RPC
  `panitia_purge_rejected`.
- Catatan yang datanya sudah dihapus tetap ditampilkan, tetapi untuk dokumen satu
  kegiatan hanya yang menyebut kebutuhan kegiatan itu (`detachedForEvent`) —
  laporan satu acara tidak memuat catatan acara lain.
- **Privasi**: catatan sunting donatur menyebut nomor WhatsApp lama/baru. Di layar
  panitia itu wajar, tetapi di dokumen nilainya disamarkan (`redactSensitive`)
  menjadi `[nomor disamarkan]` / `[nominal disamarkan]` sehingga janji
  "tanpa nomor WhatsApp & nominal uang" pada footer benar-benar ditepati.
- Bila view belum siap, bagian audit kosong — halaman & unduhan tetap jalan.

---

## 4. Berkas

| Berkas | Peran |
| --- | --- |
| `src/lib/export.ts` | isi laporan: baris, lampiran, catatan, PDF & Excel (tanpa tautan foto) |
| `src/lib/item-status.ts` | `receivedDisplay`, `ReportScope`, `filterForReportScope` |
| `src/lib/event-time.ts` | `parseAppTimestamp`, `formatWIBDate/DateTime`, `wibDateKey` |
| `src/lib/audit.ts` | `getAuditTrail`, `getDetachedAudit`, `detachedForEvent` |
| `src/lib/client-download.ts` | unduhan fetch + blob, nama berkas dari server |
| `src/lib/site.ts` | `SITE_URL`, `publicRecapUrl` |
| `src/lib/qty.ts` | `unitConflict` |
| `src/lib/submission-flow.ts` | `describePurge` |
| `src/components/audit-trail.tsx` | panel Jejak Audit |
| `src/components/panitia-export.tsx` | panel unduh panitia |
| `src/components/recap-download.tsx` | unduh rekap publik |
| `supabase/migrations/20261205134913_laporan_transparan.sql` | view audit + RPC hapus rinci |
| `scripts/pdf-text.mjs` | pembaca teks PDF untuk pengujian |

Migrasi **sudah diterapkan** ke proyek Supabase produksi. RPC diuji dengan blok
`DO … raise exception 'UJI_LULUS_ROLLBACK'` sehingga tidak ada data produksi yang
berubah (25 pengajuan & 61 log tetap utuh).

---

## 5. Pengujian

- `npm test`: **1157 pemeriksaan lulus** (sebelumnya 1001). Tambahan menguji
  tampilan "tanpa angka", pembagian cakupan, konversi WIB, sensor kontak,
  catatan hapus, lampiran, dan **isi teks PDF yang benar-benar tercetak**
  (bukan sekadar berkas valid).
- `npx tsc --noEmit`: bersih.
- Smoke HTTP preview: **55 OK / 0 gagal** — semua cakupan PDF publik & panitia,
  Excel, guard login, nama berkas bertanggal, panel audit di layar, dan
  anti-regresi 13 halaman lain.
- Tata letak PDF diperiksa secara geometris: **0 teks di luar margin** dan
  **0 tumpang tindih** pada semua halaman.

---

## 6. Sudah live di produksi

PR **#63** (`04fe45b`) dan **#64** (`af84850`) sudah merged; Workers Builds **success**.
PDF produksi `https://lelang.cgs.my.id/api/rekap/export?slug=liqo-akbar&scope=all`
kini memuat:

- Ringkasan `2 terpenuhi · 14 dalam proses · 4 dibuka (dari 20 item) · 19 donatur · 21 kesediaan`.
- **Bumbu Dapur**: `Ajuan 3 · Setuju 3 · Donatur 4` — donatur yang dicatat panitia ikut terhitung.
- **Diterima** menulis `Belum ada` (bukan `0`) untuk yang belum ada penyerahan.
- **Team Parkir** tanggal terima `29 Nov 2026` (sebelumnya `28 Nov` karena dibaca UTC).
- Lampiran **22 catatan penyerahan dari 21 kesediaan (19 donatur)** + penjelasan penyerahan bertahap.
- Lampiran Kelebihan Barang dan Catatan Data (tanpa tautan foto, sesuai permintaan).
- Catatan satuan hanya menandai konflik nyata (Tenda `Persegi` vs `250 Mter`), bukan `5 Tabung 3 Kg`.
- Footer: `Data per <waktu WIB> · Verifikasi: https://lelang.cgs.my.id/rekap/liqo-akbar`.
- Jejak audit **tidak** muncul di dokumen publik.
