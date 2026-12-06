// Ruh aplikasi: Lelang Kebaikan Bersama — Bersama dalam Kebaikan.
//
// Terinspirasi pengingat Ilmu Hikam tentang ikhlas dan tidak merasa berjasa.
// Ini bukan kutipan kitab dan tidak diberi atribusi palsu; redaksinya adalah
// pengingat Cigatas untuk belajar memberi, menerima, dan saling menguatkan.
//
// Nama konsep ini berbeda dari metrik "Kebaikan Bersama" di beranda. Metrik
// tetap berupa angka agregat, bukan peringkat orang atau perlombaan kebaikan.

export const LELANG_KEBAIKAN_BERSAMA = "Lelang Kebaikan Bersama";
export const LELANG_KEBAIKAN_TAGLINE = "Bersama dalam Kebaikan.";

export interface HikamPrinciple {
  name: "Ikhlas" | "Tawadhu" | "Ta’awun" | "Syukur" | "Amanah";
  meaning: string;
  practice: string;
}

export const HIKAM_PRINCIPLES: HikamPrinciple[] = [
  {
    name: "Ikhlas",
    meaning: "Berbuat baik tanpa mengharapkan balasan.",
    practice: "Tidak ada peringkat donatur atau gelar orang paling dermawan.",
  },
  {
    name: "Tawadhu",
    meaning: "Tidak merasa lebih, tidak pula merasa memiliki jasa.",
    practice: "Nama boleh tampil untuk transparansi, atau diganti Hamba Allah, atau tidak ditampilkan.",
  },
  {
    name: "Ta’awun",
    meaning: "Saling menolong dan menguatkan dalam kebaikan.",
    practice: "Satu kebutuhan boleh dipatungi banyak orang dan dibantu bertahap sesuai kemampuan.",
  },
  {
    name: "Syukur",
    meaning: "Kemampuan dan kesempatan memberi adalah karunia.",
    practice: "Penerima dan pemberi sama-sama belajar; tidak ada pihak yang direndahkan.",
  },
  {
    name: "Amanah",
    meaning: "Menjaga kepercayaan dengan jujur dan dapat dipertanggungjawabkan.",
    practice: "Dana dicocokkan dengan rekening, penggunaan dipisah dari penerimaan, koreksi memakai alasan.",
  },
];

export interface HikmahMessage {
  title: string;
  body: string;
  reminder: string;
}

export const HIKMAH_MESSAGES: HikmahMessage[] = [
  {
    title: "Jangan Mengingat Jasamu",
    body: "Ingatlah siapa yang memberimu kesempatan untuk berbuat baik. Berbuat baiklah, jangan merasa berjasa. Sebab setiap kemampuan adalah titipan, dan setiap kesempatan adalah karunia Allah.",
    reminder: "Nama adalah amanah, bukan panggung pengakuan.",
  },
  {
    title: "Berbuat Baik Tanpa Merasa Berjasa",
    body: "Membantu tanpa mengharapkan balasan. Memberi tanpa harus diketahui. Karena kebaikan bukan untuk dibanggakan, melainkan untuk diikhlaskan.",
    reminder: "Yang memilih tidak menampilkan nama tetap tercatat sebagai kebaikan.",
  },
  {
    title: "Satu Kepedulian, Banyak Kebaikan",
    body: "Kita tidak sedang menghitung siapa yang paling banyak memberi. Kita sedang belajar menjadi hamba yang saling menguatkan dalam kebaikan.",
    reminder: "Angka rekap dipakai untuk amanah, bukan untuk saling membanggakan.",
  },
  {
    title: "Memberi dan Menerima Sama-sama Belajar",
    body: "Yang memberi belajar ikhlas dan tidak merasa berjasa. Yang menerima belajar menerima dengan lapang dan tidak merasa kecil. Semua saling menguatkan.",
    reminder: "Tidak ada kebaikan yang berdiri sendiri; ia lahir dari kepedulian bersama.",
  },
];

/**
 * Pesan berganti setiap hari (WIB) dan tetap sama sepanjang hari, sehingga
 * server dan browser tidak berbeda. Tidak memakai acak supaya stabil.
 */
export function hikmahForDate(date: Date = new Date()): HikmahMessage {
  const key = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return HIKMAH_MESSAGES[hash % HIKMAH_MESSAGES.length];
}
