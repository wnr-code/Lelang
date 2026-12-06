# Lelang Kebaikan Bersama — Bersama dalam Kebaikan

**Lelang Kebaikan Bersama** adalah konsep gerakan belajar memberi. Terinspirasi
pengingat Ilmu Hikam, aplikasi menjadi media belajar memberi, menerima, ikhlas,
gotong royong, dan tidak merasa memiliki jasa. Redaksi hikmah di aplikasi adalah
pengingat Cigatas, bukan kutipan kitab dan bukan atribusi kepada ulama tertentu.

## Lima prinsip

| Prinsip | Makna | Wujud di aplikasi |
| --- | --- | --- |
| **Ikhlas** | Berbuat baik tanpa mengharapkan balasan | Tidak ada urutan donatur berdasarkan jumlah pemberian |
| **Tawadhu** | Tidak merasa lebih dan tidak merasa memiliki jasa | Nama boleh tampil, menjadi Hamba Allah, atau tidak ditampilkan |
| **Ta’awun** | Saling menolong dan menguatkan | Patungan dan penyerahan bertahap sesuai kemampuan |
| **Syukur** | Kemampuan dan kesempatan memberi adalah karunia | Pemberi dan penerima sama-sama belajar; tidak ada yang direndahkan |
| **Amanah** | Jujur dan dapat dipertanggungjawabkan | Mutasi dicocokkan, uang dan barang dipisah, koreksi memakai alasan |

## Pengingat yang berganti

`src/lib/hikam.ts` menyimpan beberapa pesan. Pesan dipilih berdasarkan tanggal
WIB sehingga berganti setiap hari tetapi stabil sepanjang hari. Tidak ada
pengacakan yang membuat server dan browser berbeda.

Contoh ruh yang dipakai:

> Berbuat baiklah tanpa merasa berjasa. Membantu tanpa mengharapkan balasan.
> Memberi tanpa harus diketahui. Karena kebaikan bukan untuk dibanggakan,
> melainkan untuk diikhlaskan.

## Nama konsep vs metrik

**Lelang Kebaikan Bersama** adalah nama konsep gerakan. Angka **Kebaikan
Bersama** di beranda tetap merupakan metrik agregat bantuan yang sudah diterima.
Keduanya tidak boleh dicampur: metrik bukan saldo uang, bukan nama acara, dan
bukan peringkat orang paling dermawan.

## Konsekuensi desain

- Tidak ada papan peringkat donatur atau gelar orang paling dermawan.
- Nama dipakai untuk transparansi dan pertanggungjawaban, bukan pengakuan.
- Pilihan tanpa nama tidak mengurangi hitungan kebaikan.
- Tidak ada nominal uang pada lelang barang/tenaga.
- Infaq Dana tetap jalur manual terpisah; rekapnya menjaga amanah, bukan
  memamerkan jumlah pemberian.
- Setiap acara memakai prinsip yang sama tanpa mencampurkan kebutuhan,
  kontribusi, pemenuhan, dan dananya.
