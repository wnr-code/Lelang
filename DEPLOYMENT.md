# Panduan Deploy — Lelang Kebaikan Cigatas (Cloudflare Worker)

Target: **Cloudflare Worker** `lelang.appwnr.workers.dev` + domain kustom **`lelang.cgs.my.id`**
+ database **Supabase**. Worker dan domain sudah Anda buat; aplikasi diterbitkan melalui Cloudflare Workers Builds.

---

## 1. Status saat ini

| Komponen | Status |
| --- | --- |
| Aplikasi (Next.js 15, App Router) | ✅ Build produksi sukses |
| Kompatibilitas Cloudflare Worker | ✅ Migrasi selesai, `opennextjs-cloudflare build` + `wrangler deploy --dry-run` lulus |
| Database Supabase (skema + seed) | ✅ Sudah diterapkan ke proyek `supabase-rose-park` (ref `jxpjleqzpzrjbdrxxjgv`) |
| Supabase (database) | ✅ Skema + seed diterapkan; foto hanya menyimpan metadata di tabel `photos` |
| Cloudflare R2 (bucket `liqo`, binding `Lelang`) | ✅ Wajib untuk foto produksi — sudah diatur di `wrangler.jsonc` |
| Ekspor PDF/Excel (pilihan data) | ✅ Selesai & teruji |
| Uji logika bisnis | ✅ `npm test` → 1.519 pemeriksaan lulus |
| Deploy ke Worker + domain | ✅ Cloudflare Workers Builds sudah terhubung ke `main`; verifikasi build production setelah merge (lihat §3) |

> **Alur rilis repo ini:** merge ke `main` memicu Cloudflare Workers Builds untuk environment `production`.
> Periksa check `Workers Builds: lelang` pada commit merge, bukan hanya status build PR; build PR dapat gagal
> sementara build production pada commit merge berhasil. Jangan membuat GitHub Actions workflow deploy terpisah.
> GitHub Releases juga bukan mekanisme rilis aplikasi ini.
>
> Preview di sandbox ini memakai **SQLite** (`node:sqlite`) karena jaringan sandbox tidak bisa
> menjangkau `supabase.co`. Di produksi (Worker), aplikasi otomatis memakai **Supabase** bila
> env `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` diisi. Tidak ada perubahan kode yang diperlukan.

---

## 2. Arsitektur runtime (apa yang berubah untuk Worker)

Cloudflare Worker tidak bisa menjalankan `node:sqlite`, `sharp` (native), atau tulis filesystem.
Aplikasi sudah disesuaikan:

| Kebutuhan | Preview lokal (Node) | Produksi (Cloudflare Worker) |
| --- | --- | --- |
| Database | SQLite (`data/cigatas.db`) | **Supabase** (PostgreSQL) |
| Kompresi foto | **photon** (WASM) | **photon** (WASM) — sama, jalan di workerd |
| Penyimpanan foto | filesystem `data/uploads` | **Cloudflare R2** bucket `liqo` (binding `Lelang`) |
| Sajian foto | `/api/uploads/{name}` | `/api/foto/{key}` (dibaca dari R2 oleh Worker) |

- Lapisan data **dual-mode**: `src/lib/queries.ts` + `src/lib/actions.ts` memilih Supabase bila
  env diisi; bila tidak, memakai SQLite. Modul SQLite di-import *lazy* sehingga tidak dievaluasi di Worker.
- `sharp` hanya dipakai skrip build/test (`generate-icons`, `test-actions`), **tidak** ikut di-bundle.
- `next/image` memakai `unoptimized: true` (foto sudah WebP ≤1600px), sehingga foto dari R2
  berfungsi tanpa binding Cloudflare Images (berbayar).
- Cache OpenNext memakai mode **dummy** (semua halaman `force-dynamic`). R2 dipakai **khusus foto**
  (bucket `liqo`, binding `Lelang`), bukan untuk cache.
- Foto: batas **2 MB** per file, dikompres otomatis ke WebP ≤1600px (photon WASM), lalu disimpan ke
  R2 dengan key `{eventId}/{timestamp}-{acak}.webp`. Tabel `photos` di Supabase hanya menyimpan
  path `/api/foto/...` + caption. Bucket **tidak perlu** domain publik — Worker yang menyajikan.

Adapter: `@opennextjs/cloudflare` + `wrangler`. Konfigurasi: `wrangler.jsonc`, `open-next.config.ts`.

---

## 3. Deploy ke Cloudflare Worker

### Jalur utama — Cloudflare Workers Builds (sudah terhubung)

Repo **`wnr-code/Lelang`** sudah terhubung ke Cloudflare Workers Builds untuk Worker **`lelang`**.
Merge perubahan ke `main` memicu build dan deployment production; tidak perlu membuat GitHub Actions
workflow deploy atau menjalankan `wrangler deploy` dari sandbox.

1. Selesaikan perubahan pada branch Arena aktif, jalankan validasi, lalu push branch dan merge PR ke `main` saat pengguna meminta rilis.
2. Setelah merge, periksa check **`Workers Builds: lelang` pada commit merge di `main`**. Contoh:

   ```bash
   gh api repos/wnr-code/Lelang/commits/<merge-sha>/check-runs \
     --jq '.check_runs[] | select(.name == "Workers Builds: lelang") | {status, conclusion, details_url}'
   ```

3. Check PR dapat berstatus gagal meskipun build production setelah merge berhasil. Karena itu, jangan menyimpulkan hasil rilis hanya dari check PR; gunakan check pada commit merge.
4. Nyatakan rilis selesai hanya setelah Workers Build di environment `production` berstatus sukses. Jika akses tersedia, lanjutkan dengan `/api/health` dan pastikan `ready: true`.

Cloudflare Workers Builds sudah berhasil pada merge PR **#69**, **#81**, dan **#82**. GitHub Releases bukan mekanisme rilis aplikasi ini.

### Jalur manual — cadangan saja

Gunakan jalur ini hanya jika integrasi Workers Builds memang tidak tersedia/gagal dan ada akses Cloudflare yang sah. Jangan meminta pengguna menempelkan token atau menjalankan perintah ini bila alur Workers Builds dapat dipakai.

```bash
npm install
npx wrangler login
npm run deploy
```

`npm run deploy` = `opennextjs-cloudflare build && opennextjs-cloudflare deploy`.
Nama worker di `wrangler.jsonc` adalah **`lelang`** (`lelang.appwnr.workers.dev`).

---

## 4. Domain kustom `lelang.cgs.my.id`

Anda sudah menetapkan domain kustom ke Worker. Bila belum aktif / perlu dicek:

1. **dash.cloudflare.com** → worker **`lelang`** → **Settings** → **Domains & Routes** →
   pastikan `lelang.cgs.my.id` terdaftar sebagai **Custom Domain**.
2. DNS domain `cgs.my.id` harus berada di Cloudflare (atau CNAME `lelang` diarahkan ke
   `lelang.appwnr.workers.dev` dengan proxy aktif). Custom Domain Worker biasanya membuat
   record DNS otomatis bila zona `cgs.my.id` ada di akun Cloudflare yang sama.
3. Propagasi DNS: beberapa menit hingga maksimal 24 jam. Setelah aktif, situs tersedia di
   **`https://lelang.cgs.my.id`** (HTTPS otomatis).

---

## 5. Environment variables (produksi)

Kelola secret runtime Worker `lelang` lewat **Settings → Variables and Secrets** (bagian *runtime*, bukan "Build variables"). Untuk jalur manual cadangan, gunakan `npx wrangler secret put <NAMA>`. Kredensial deployment ditangani oleh integrasi Cloudflare Workers Builds yang sudah terhubung; jangan menulis token ke `wrangler.jsonc` atau commit secret ke git.

| Variabel | Wajib | Keterangan |
| --- | --- | --- |
| `PANITIA_PASSWORD` | ✅ (Secret) | Kata sandi panitia. Ganti dari default! |
| `SESSION_SECRET` | ✅ (Secret) | String acak panjang untuk tanda tangan cookie sesi |
| `SUPABASE_URL` | sudah di `wrangler.jsonc` | `https://jxpjleqzpzrjbdrxxjgv.supabase.co` (URL publik, bukan rahasia) |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ (Secret) | Supabase → Settings → API → `service_role` (RAHASIA, bypass RLS) |

`wrangler.jsonc` sudah berisi `vars.SUPABASE_URL` dan `keep_vars: true`:
- URL Supabase dijamin ada di runtime setiap deploy.
- `keep_vars` menjaga variabel dashboard tidak terhapus saat `wrangler deploy`
  (tanpa ini, deploy menghapus vars dashboard yang tidak tertulis di file config).
- Secrets tidak pernah dihapus oleh deploy.

Buat secret kuat:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

> Tanpa `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`, aplikasi jatuh ke mode SQLite — yang **tidak**
> berfungsi di Worker. Sejak perbaikan ini, aplikasi menampilkan pesan error yang jelas di
> Workers Logs (bukan error modul misterius).

**Diagnosis cepat:** buka `https://lelang.cgs.my.id/api/health` — menampilkan status
ada/tidaknya tiap variabel (tanpa nilainya) + hasil koneksi Supabase. `ready: true` = siap.

Untuk **preview lokal** (`npm run preview`, wrangler dev): salin `.dev.vars.example` → `.dev.vars`
dan isi nilainya. File `.dev.vars` di-ignore git.

---

## 6. Ukuran bundle & paket Cloudflare (PENTING, jujur)

Bundle Worker terukur: **~12,2 MB mentah / ~3,4 MB gzip** (runtime Next.js + photon WASM +
pustaka ekspor PDF/Excel + klien Supabase).

Batas ukuran script Cloudflare Workers (setelah kompresi gzip):
- **Free:** 1 MB
- **Workers Paid:** 10 MB ($5/bln)

Dengan ~3,4 MB gzip, deploy **memerlukan paket Workers Paid**. Bila akun Anda Free, `wrangler
deploy` akan menolak dengan error ukuran script. Solusi: upgrade ke Workers Paid, atau kecilkan
fitur (mis. hapus ekspor PDF/Excel / kompresi foto sisi server) — tidak disarankan karena mengurangi
fungsi yang diminta. Ukuran ini normal untuk aplikasi Next.js + OpenNext dengan fitur lengkap.

---

## 7. Perintah pengembang

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Next dev (SQLite, preview lokal) |
| `npm start` | Next produksi lokal (SQLite) — dipakai preview sandbox |
| `npm test` | 1.400+ pemeriksaan logika bisnis (mode SQLite) |
| `npm run db:reset` | Reset database SQLite ke seed ilustrasi |
| `npm run cf:build` | Build bundle Worker (`.open-next/`) |
| `npm run preview` | Build + wrangler dev (baca `.dev.vars`) |
| `npm run deploy` | Build + deploy ke Cloudflare Worker |
| `npm run cf-typegen` | Generate tipe binding Cloudflare (`cloudflare-env.d.ts`) |

---

## 8. Supabase (sudah siap)

- Ledger Supabase proyek ini mencatat migrasi otomasi ucapan dan jenis kegiatan sebagai sudah
  diterapkan: `supabase/migrations/20261208002927_event_thanks_automation.sql` lalu
  `supabase/migrations/20261208002933_event_type_completion_gate.sql`. Untuk proyek lain yang
  sudah ada, terapkan berurutan hanya bila versi tersebut belum tercatat di ledger.
  Migrasi pertama menambah tanggal akhir, status batal, flag auto-ucapan, dan tabel riwayat;
  migrasi kedua menambah jenis kegiatan. Untuk proyek pembangunan/renovasi, ucapan menunggu
  panitia menandai status selesai dan dijadwalkan setelah tanggal konfirmasi selesai.
- Migrasi fondasi `supabase/migrations/20261128032421_barang_tenaga_status_verifikasi.sql` sudah
  diterapkan ke proyek asli. Untuk proyek baru cukup jalankan `schema.sql` terbaru.
- Migrasi atomik `supabase/migrations/20261206113007_audit_admin_atomic_rate_limit.sql` sudah
  diterapkan ke proyek asli (RPC `consume_rate_limit`, hanya dapat dipanggil `service_role`).
  Untuk proyek lain yang sudah ada, terapkan migrasi ini sebelum deploy kode limiter hanya bila
  versinya belum tercatat di ledger; `schema.sql` terbaru juga menyertakan fungsi tersebut untuk
  pemasangan baru.
- Ledger Supabase proyek ini mencatat migrasi Infaq Dana berikut sebagai sudah diterapkan:
  `20261206004230_infaq_dana_manual.sql`, `20261206023717_rekap_bendahara_multi_acara.sql`,
  `20261206023727_realokasi_infaq.sql`, `20261206023738_kunci_cakupan_dana.sql`,
  `20261206025832_audit_jejak_dan_batas_realokasi.sql`, dan
  `20261206225523_infaq_dana_payment_method.sql`. Ledger mencatat riwayat SQL, bukan jaminan
  bahwa fitur draf atau konfigurasi saat ini sudah live; verifikasi kondisi target sebelum dipakai.
- Skema: `supabase/schema.sql` — tabel inti kegiatan/pemenuhan, buku Infaq Dana,
  realokasi, dan RLS. Akses buku uang hanya lewat service-role di server.
- Seed: `supabase/seed.sql` — 2 kegiatan, 12 item, 11 pengajuan, 9 pemenuhan, 4 sisa, 2 foto.
  **Sudah diterapkan** ke proyek asli. Jangan jalankan ulang seed (ID eksplisit bisa bentrok).
- Foto: **Cloudflare R2** bucket `liqo` dengan binding **`Lelang`** (lihat `wrangler.jsonc`).
  Pastikan binding ini ada di Worker `lelang` (Settings → Bindings → R2 bucket). Supabase Storage
  bucket `photos` lama tidak dipakai lagi untuk upload baru (foto lama tetap tampil bila URL-nya tersimpan).
- Bila perlu proyek baru: jalankan `schema.sql` lalu `seed.sql` di SQL Editor Supabase, lalu isi env §5.

---

## 9. Ringkasan

- **Rilis produksi:** Cloudflare Workers Builds terhubung ke `main`; merge PR memicu deployment.
  Verifikasi check `Workers Builds: lelang` pada commit merge, bukan hanya check PR. Lihat §3.
- **Status aplikasi:** build Worker dan tes lokal telah lulus; Supabase/R2 harus tetap memiliki
  secret/binding runtime yang terpasang. Perhatikan §5–§6 untuk variabel dan batas paket Worker.
## 10. Fase 3 — Kategori, jam acara, countdown & notifikasi Android

**Kategori kebutuhan (tab).** `items.category` ∈ `sembako | barang | tenaga | lainnya`.
Halaman `/kegiatan/[slug]` menampilkan tab **Sembako · Barang · Bantuan Tenaga · Lainnya**
(bukan daftar panjang). Panitia memilih kategori saat menambah/mengedit item; `kind`
(barang/tenaga) mengikuti kategori. Contoh tenaga: Juru Parkir, Tenaga Masak, Bongkar &
Angkut, Kebersihan, Penerima Tamu, Dokumentasi.

**Jam acara & countdown.** `events.event_time` (format `HH:MM`, WIB). Halaman acara &
beranda menampilkan hitung waktu berjalan (hari/jam/menit/detik) menuju acara. Contoh:
Liko Akbar 23 Des 2026 mulai **19:00** → pengingat otomatis **15:00** (4 jam sebelumnya).

**Notifikasi push Android (Hadir / Tidak).**
- Service worker `public/sw.js` menampilkan notifikasi sistem dengan aksi **✅ Hadir / 🙏 Tidak**.
- Anggota mengaktifkan lewat kartu "Pengingat Acara" di halaman acara / `/notifikasi`
  (izin notifikasi + langganan Web Push). Tombol **Coba Notifikasi** mengirim uji.
- Enkripsi payload RFC 8291 (aes128gcm) + VAPID RFC 8292 memakai WebCrypto & fetch
  (`src/lib/webpush.ts`) — jalan di Node maupun Cloudflare Worker, tanpa node:crypto.
- Kunci VAPID disimpan di `app_settings` (dibuat sekali otomatis). Bisa dioverride lewat
  env `VAPID_PUBLIC_KEY` + `VAPID_PRIVATE_KEY` (JWK JSON) + `VAPID_SUBJECT`.
- RSVP tersimpan di `event_rsvps`; panitia melihat rekap Hadir/Tidak di `/panitia/notifikasi`.

**Penjadwal pengingat (produksi).** `pg_cron` + `pg_net` di Supabase memanggil
`POST https://lelang.appwnr.workers.dev/api/cron/reminders` tiap **15 menit** dengan header
`x-cron-key` = `app_settings.cron_secret`. Route memvalidasi kunci (atau cookie panitia),
lalu mengirim pengingat untuk acara yang masuk jendela `[mulai − 4 jam, mulai)`.
Idempoten lewat tabel `push_reminders` (tidak kirim ganda). Route yang sama juga
memproses ucapan terima kasih pada pukul **00.00 WIB sehari setelah tanggal akhir**;
status per acara dan per langganan tersimpan di `event_thank_jobs` dan
`event_thank_deliveries`, dengan retry 15 menit saat pengiriman gagal. Acara arsip/batal
serta acara yang ucapan otomatisnya dinonaktifkan tidak menerima ucapan push. Khusus
Pembangunan/Renovasi, tanggal akhir hanya perkiraan: ucapan menunggu admin menandai
kegiatan selesai, lalu dijadwalkan tengah malam WIB sehari setelah konfirmasi.
Panitia juga bisa memicu pemeriksaan manual lewat tombol **Kirim Pengingat Sekarang** di
`/panitia/notifikasi`.

> Catatan: cron berjalan di sisi Supabase, jadi tidak perlu mengubah build command
> Workers Builds maupun menambah `scheduled` handler atau cron baru di Worker. Ledger proyek ini
> sudah mencatat migrasi `supabase/migrations/20261208002927_event_thanks_automation.sql` dan
> `supabase/migrations/20261208002933_event_type_completion_gate.sql`; pada proyek lain, terapkan
> hanya jika versinya belum tercatat. Selama route `/api/cron/reminders` sudah ter-deploy,
> pengingat dan ucapan yang jatuh tempo diproses otomatis.
>
> **Riwayat ledger ≠ konfigurasi aktif:** SQL ledger dalam
> `supabase/migrations/20261128042731_cron_pengingat_push.sql` mencatat URL
> `https://lelang.cgs.my.id/api/cron/reminders`. Pemeriksaan baca-saja saat rekonsiliasi
> menemukan job aktif `lelang-reminders` berjalan tiap 15 menit dengan URL
> `https://lelang.appwnr.workers.dev/api/cron/reminders`. Berkas migrasi adalah riwayat SQL,
> bukan snapshot konfigurasi cron saat ini; rekonsiliasi lokal ini tidak mengubah job tersebut.
>
> **Penting:** URL cron yang aktif memakai domain `*.workers.dev` (bukan domain kustom
> `lelang.cgs.my.id`) karena domain kustom dilindungi Cloudflare Bot Fight Mode /
> challenge yang menolak permintaan server-ke-server (`403 Just a moment...`).
> Domain `workers.dev` tidak kena challenge, sehingga panggilan pg_net sampai ke Worker.

**Ukuran teks.** Dasar font dinaikkan 16→17px dan literal teks kecil +1px agar lebih
terbaca di HP Android. Judul "Lelang Kebaikan" memakai grafis ketuk palu
(`public/images/gavel.webp`).

## 11. Fase 4 — Model akses, usulan item, riwayat status & UI/UX

**Model akses (wajib).** Tidak ada akun/login/registrasi anggota. Hanya **admin** yang
login (`/panitia/login`). Anggota mengakses lewat tautan publik tanpa password.

**Dua jenis pengajuan (tabel & status terpisah):**
- **A. Pengajuan infaq** pada item yang sudah dibuat admin → tabel `submissions`
  (status: pending → approved/needs_confirmation/rejected → done). Otomatis tercatat
  sebagai kesediaan; **tidak** otomatis dianggap barang diterima. Ada kode lacak `CGT-xxxxxx`
  dan tombol **Konfirmasi via WhatsApp**. Penerimaan fisik diverifikasi admin di
  `fulfillments.received` / `received_at` (menu Kelola Barang).
- **B. Usulan item baru** dari anggota → tabel `item_proposals`
  (status: pending = *Menunggu persetujuan* → approved/rejected). Kode `CGU-xxxxxx`.
  Admin menyetujui/menolak/mengubah di `/panitia/usulan`. Hanya setelah **approved**
  item dibuat resmi (`items`) dan terbuka untuk kontribusi anggota lain.

**Pemisahan data:** `item_proposals` (usulan) ≠ `submissions` (pengajuan infaq) ≠
`fulfillments` (komitmen kontribusi) ≠ `fulfillments.received` (penerimaan barang).

**Riwayat status.** Tabel `status_logs` mencatat setiap perubahan status pengajuan &
usulan (waktu, pelaku anggota/panitia/sistem, catatan). Ditampilkan di halaman lacak.

**Proteksi spam publik (tanpa akun).** `src/lib/spam.ts`: honeypot (`company`),
jebakan waktu (`_ts`, tolak <1,2 detik atau >3 jam), dan rate limit `rate_limits`
(maks. 20 pengajuan/jam per nomor WA/IP). Kuota dikonsumsi atomik agar request serentak
tidak melewati batas. RPC Supabase sudah tersedia di proyek asli lewat migrasi
`20261206113007_audit_admin_atomic_rate_limit.sql`.

**WhatsApp panitia.** Disetel di `/panitia/pengaturan` (tabel `app_settings`, kunci
`panitia_wa`), dinormalisasi ke `62xxx`. Dipakai tombol konfirmasi pengajuan/usulan.

**UI/UX.**
- Beranda: daftar kegiatan **berjalan otomatis dari pinggir** (carousel marquee,
  `EventCarousel`), bukan list ke bawah. **Acara terdekat dipin otomatis** di banner hero.
- Footer: grafis **daun beranting beranimasi tumbuh** (`FooterLeaves`, SVG + CSS:
  batang digambar, daun mekar & bergoyang), warna palet Cigatas.
- `overflow-x: hidden` global agar tidak ada konten melebar ke pinggir.
