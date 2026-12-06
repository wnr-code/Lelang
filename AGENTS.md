# Instruksi kerja untuk agen — Lelang Kebaikan Cigatas

## Arti permintaan rilis pengguna

- Jika pengguna mengatakan **deploy**, **push/pus**, **produksi**, atau **rilis**, artinya tuntaskan rilis sampai perubahan terpasang di **produksi** dan verifikasi hasilnya. Jangan berhenti setelah mengubah kode, commit, push branch, atau merge PR.
- Jangan meminta pengguna menjalankan perintah deploy sendiri atau mengirim nilai token/secret.
- Untuk proyek ini, pengguna sudah mengonfirmasi kredensial Cloudflare tersimpan di GitHub dan jalur produksi yang telah terbukti adalah integrasi **Cloudflare Workers Builds** yang sudah terhubung ke repo. **Jangan membuat GitHub Actions workflow deploy baru** kecuali diminta secara eksplisit.

## Prosedur produksi yang benar

1. Kerjakan pada branch Arena aktif; jalankan tes/build yang relevan.
2. Push branch aktif dan gunakan PR ke `main`; merge bila permintaan pengguna berarti rilis.
3. Setelah merge, periksa check **`Workers Builds: lelang` pada commit merge di `main`**. Jangan menyimpulkan deploy gagal hanya dari check PR: preview/check PR dapat gagal sementara build production pada commit merge berhasil.
4. Nyatakan deploy selesai hanya setelah Workers Build production pada commit merge berstatus sukses. Periksa `/api/health` bila akses jaringan tersedia; jangan mengarang hasil verifikasi.
5. GitHub Releases bukan mekanisme rilis aplikasi ini. Produksi diterbitkan oleh Cloudflare Workers Builds.

Riwayat telah mengonfirmasi pola tersebut: merge PR #69 memicu Workers Build production yang sukses. Build merge PR #81 dan #82 juga sukses.
