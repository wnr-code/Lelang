# Audit Alur Laporan & Unduhan — Lelang Kebaikan Cigatas

Diperiksa: 5 Desember 2026 · sumber: kode `src/lib/export.ts`, `src/app/api/export`, `src/app/api/rekap/export`,
`src/app/panitia/laporan`, `src/components/panitia-export.tsx`, `recap-download.tsx`, `event-recap.tsx`,
`src/lib/item-status.ts` + **PDF rekap produksi** (`/api/rekap/export?slug=liqo-akbar`) dan **database produksi** (read-only).

---

## 1. Alur yang berjalan sekarang

```
PANITIA                                   PUBLIK (tanpa login)
/panitia/laporan                          /rekap/[slug]
  └ ExportPanel (pilih cakupan)             └ RecapDownload (pilih cakupan)
      └ GET /api/export                         └ GET /api/rekap/export
          • wajib login panitia                     • tanpa login
          • format: PDF atau Excel                  • PDF saja
          • event by id                             • event by slug, draft DITOLAK
                                                    • rate limit 20 unduhan / jam / IP
                    ↘                             ↙
                     buildExportData(eventId, scope)
                       • getItemsWithStatus  → computeItemsWithStatus (satu rumus)
                       • scope: all | collected (status=fulfilled) | pending (status≠fulfilled)
                       • 11 kolom: No, Barang/Tenaga, Satuan, Target, Ajuan, Setuju,
                         Diterima, Kurang, Status, Tgl Terima, PJ
                       • ringkasan seluruh kegiatan + logo + legenda "PJ = Penanggung Jawab"
                       • footer: "Dibuat: <waktu>" + nomor halaman
```

### Yang sudah benar dan patut dipertahankan

| Hal | Status |
| --- | --- |
| Pemisahan jalur admin & publik | ✅ publik hanya PDF, kegiatan draft ditolak |
| Nomor WhatsApp anggota | ✅ tidak pernah ikut ke PDF/Excel |
| Nominal uang | ✅ tidak ada, dan dinyatakan di footer |
| Sumber angka | ✅ layar & PDF memakai `computeItemsWithStatus` yang sama |
| Teks panjang | ✅ dibungkus (`wrapLines`), tidak dipotong "…" |
| Identitas dokumen | ✅ logo, judul kegiatan, cakupan, legenda PJ, nomor halaman |
| Cache | ✅ `Cache-Control: no-store` (tidak menyimpan data lama) |
| Batas unduhan publik | ✅ 20/jam/IP, dinaikkan hanya setelah PDF berhasil |

---

## 2. Temuan — diurut dari yang paling menyesatkan

### A. Angka laporan bertentangan dengan halaman publik 🔴

**Bukti produksi.** Bumbu Dapur + Minyak Goreng:

| Sumber | Angka |
| --- | --- |
| PDF rekap | `Ajuan 3 · Setuju 3` |
| Kartu publik | `4 orang berkomitmen` |
| Database | 4 catatan donatur, **1 di antaranya dicatat manual panitia** (`submission_id NULL`), 3 pengajuan anggota |

**Sebab.** Kolom `Ajuan` = jumlah baris `submissions`, `Setuju` = pengajuan approved/done.
Donatur yang dicatat langsung oleh panitia (tanpa pengajuan anggota) tidak masuk hitungan itu,
padahal kartu publik menghitungnya dari `fulfillments`.

**Akibat.** Laporan terlihat lebih sedikit daripada kenyataan di lapangan → mudah dipertanyakan.

**Rekomendasi.** Tambah kolom **Donatur** (`donor_count`) dan **Penyerahan** (`delivery_count`),
dan samakan sumber hitungan komitmen dengan kartu publik. Beri catatan kaki:
"Ajuan = pengajuan anggota; donatur yang dicatat panitia dihitung di kolom Donatur."

---

### B. "Diterima 0" padahal statusnya Terpenuhi 🔴

**Sebab.** `received_label` hanya dibentuk dari **angka** (`received_qty`). Untuk kebutuhan
"secukupnya" yang penyerahannya hanya berlabel (mis. `Dana bumbu dapur`, `Team Randegan`)
dan angkanya belum diisi, `received_qty = 0` → PDF menulis **0**, sementara `Status = Terpenuhi`
karena `received_count > 0`.

**Bukti.** Team Parkir sempat `qty NULL` + label "Team Randegan" (sekarang panitia sudah mengisi 10 → "10 Team").
Kasus yang sama akan muncul lagi pada Bumbu Dapur / Buah-buahan / Menu Jamuan VIP saat ditandai diterima tanpa angka.

**Inkonsistensi tambahan.** Tabel di layar panitia menulis `—` untuk kasus ini, PDF menulis `0`.

**Rekomendasi.** Kolom Diterima menampilkan **label asli** bila angka kosong (mis. "Team Randegan"),
ditambah jumlah catatan diterima (mis. "1 penyerahan"), dan tanda **"tanpa angka"** — bukan "0".
Samakan dengan tampilan layar.

---

### C. Jam cetak bukan WIB, tanggal terima bisa mundur sehari 🔴

**Sebab.** `generatedAt` memakai `toLocaleString("id-ID", …)` **tanpa `timeZone`**.
Server (Cloudflare Workers) berjalan di UTC.

**Bukti.** Waktu yang sama menghasilkan:

```
kode sekarang : 5 Desember 2026 pukul 13.13
seharusnya    : 5 Desember 2026 pukul 20.13 WIB   (selisih 7 jam)
```

`Tgl Terima` memakai `received_at.slice(0, 10)` = tanggal UTC. Penerimaan pukul **00.30 WIB 6 Des**
(= 17.30 UTC 5 Des) tercetak sebagai **5 Des 2026**.

**Rekomendasi.** Pakai `timeZone: "Asia/Jakarta"` + label **WIB** (helper sudah ada di `event-time.ts`),
untuk waktu cetak maupun tanggal penerimaan.

---

### D. Tidak ada nama donatur di laporan 🟠

PDF & Excel hanya punya kolom **PJ**. Tidak ada daftar donatur, jumlah per donatur, atau status
diterima per donatur — padahal itu inti akuntabilitas patungan. Saat ini nama donatur hanya bisa
dilihat satu per satu di kartu publik lewat "Lihat semua".

**Rekomendasi.** Lampiran "Rincian Donatur per Kebutuhan": nama, jumlah/keterangan, status
(diterima / menunggu), tanggal terima, tanda PJ. Untuk publik: nama + jumlah saja (tanpa WA).
Di Excel jadikan sheet terpisah **"Donatur"**.

### E. Penyerahan bertahap hanya terlihat satu tanggal 🟠

`received_at` yang dipakai adalah **tanggal terakhir** (MAX). Riwayat penyerahan bertahap tidak terlihat.

**Rekomendasi.** Lampiran/sheet **"Penyerahan"**: satu baris per catatan (tanggal, jumlah, status, PJ).

### F. Cakupan "Sudah Terkumpul" menyembunyian penerimaan sebagian 🟠

`collected` = hanya status `fulfilled`. Kebutuhan yang **sudah menerima sebagian** (status `process`)
hilang dari cakupan itu, walau barangnya sudah ada di panitia. Sebaliknya `pending` mencampur
"Ditutup panitia" dengan "masih butuh bantuan".

**Rekomendasi.** Tambah cakupan **"Ada Penerimaan"** (`received_count > 0`) dan **"Sebagian"**,
serta pisahkan **"Ditutup"**.

### G. PDF publik tidak sama dengan halaman rekap publik 🟠

Halaman `/rekap/[slug]` punya bagian **Kelebihan Barang & Pemanfaatannya** dan **Dokumentasi Kegiatan**;
PDF tidak memuat keduanya. Jadi PDF bukan snapshot lengkap dari rekap yang dilihat anggota.

**Rekomendasi.** Masukkan bagian sisa barang (nama, jumlah, kondisi, keputusan, pemanfaatan, PJ)
ke PDF; dokumentasi cukup daftar keterangan + tautan.

### H. Jejak audit tidak terlihat panitia, dan penghapusan kehilangan identitas 🟠

`status_logs` hanya dipakai di halaman publik `/lacak/[code]`. Panitia **tidak punya layar** untuk
melihat jejak audit — padahal sunting donatur (#58) dan hapus ditolak (#62) sudah tercatat.

**Bukti produksi.** Log penghapusan yang baru dipakai panitia:

```
id 72 · submission 34 · rejected · "Dihapus permanen dari daftar ditolak oleh panitia." · 13:13:52 UTC
```

Tidak ada nama, item, atau jumlah → setelah dihapus, tidak bisa ditelusuri **siapa** yang dihapus.
Kolom `Ajuan` pada laporan ikut berubah (Kopi 2 → 1) tanpa penjelasan di dokumen.

**Rekomendasi.**
1. Perkaya catatan hapus: nama donatur, nama kebutuhan, jumlah.
2. Panel **"Jejak Audit"** di Laporan + sheet Excel **"Audit"** (waktu WIB, aktor, aksi, rincian).
3. Laporan menampilkan jumlah **ditolak** terpisah, dengan catatan bahwa penghapusan permanen mengubah angka historis.

### I. Satuan bisa menyesatkan 🟡

**Bukti produksi.**

| Kebutuhan | Satuan tersimpan | Target tertulis | Yang tercetak |
| --- | --- | --- | --- |
| Tenda / Panggung | `Persegi` | `250 Mter` | "Kurang **250 Persegi**" |
| Menu Jamuan VIP | `20 Org` | `Spesial` | "Satuan: **20 Org**" |

**Rekomendasi.** Validasi satuan saat tambah/edit kebutuhan (pilihan baku + peringatan bila
`target_label` menyebut satuan berbeda), dan cetak `Kurang` dengan satuan yang konsisten.

### J. Unduhan panitia bisa melempar ke halaman JSON 🟡

`ExportPanel` memakai `window.location.href = /api/export…`. Bila sesi habis (401) atau gagal (500),
browser menampilkan `{"error":"…"}` dan panitia kehilangan halaman. Tidak ada indikator sibuk.
Unduhan publik (`RecapDownload`) sudah benar: `fetch` + blob + pesan kesalahan.

**Rekomendasi.** Samakan pola dengan unduhan publik: fetch + blob + spinner + pesan kesalahan di tempat.

### K. Nama file tanpa tanggal 🟡

`laporan-liqo-akbar-all.pdf` selalu sama → versi lama tertimpa, sulit diarsipkan.

**Rekomendasi.** `laporan-liqo-akbar-semua-2026-12-05.pdf` (tanggal WIB, cakupan bahasa Indonesia).

### L. Tidak ada tautan verifikasi 🟡

Penerima PDF tidak bisa mencocokkan dengan data terbaru.

**Rekomendasi.** Footer memuat **URL rekap publik** + "Data per <tanggal jam WIB>".

---

## 3. Usulan paket perbaikan

| Paket | Isi | Alasan |
| --- | --- | --- |
| **P0 — angka & waktu** | A, B, C | Menyangkut kebenaran angka yang dibaca orang. Wajib dulu. |
| **P1 — akuntabilitas** | D, E, H | Laporan bisa menjawab "siapa memberi apa, kapan, dan siapa yang mengubah". |
| **P2 — kelengkapan & kerapian** | F, G, I, J, K, L | Laporan lebih lengkap, mudah diarsipkan, dan tidak membingungkan. |

**Batasan yang tetap dijaga:** tanpa nomor WhatsApp anggota di dokumen publik, tanpa nominal uang,
janji ≠ diterima fisik, tidak mengubah data produksi, dan tidak menghapus fitur yang sudah ada.