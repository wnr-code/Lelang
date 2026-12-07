import fs from "node:fs/promises";
import sharp from "sharp";

const WIDTH = 1280;
const HEIGHT = 720;
const OUT = "public/images/tutorial";

const C = {
  ink: "#17362c",
  green: "#0b6b45",
  deep: "#064b34",
  mint: "#e7f5ec",
  gold: "#e1b655",
  paper: "#f7f8f1",
  white: "#ffffff",
  stone: "#64736b",
  pale: "#eef4ee",
  line: "#dfe9df",
  blue: "#eaf3fb",
  amber: "#fff3d8",
};

const slides = [
  {
    file: "step-01-beranda.webp",
    label: "MULAI DI SINI",
    title: ["Buka aplikasi,", "tanpa akun"],
    body: ["Buka tautan yang dibagikan atau ketik", "lelang.cgs.my.id di browser."],
    note: ["Tidak perlu mengunduh aplikasi", "atau membuat akun."],
    screen: "home",
    icon: "01",
  },
  {
    file: "step-02-menu-lelang.webp",
    label: "LANGKAH 01",
    title: ["Pilih menu", "Lelang"],
    body: ["Dari beranda, ketuk menu Lelang", "atau tombol Jelajahi Kegiatan."],
    note: ["Pilih kegiatan yang bertanda", "Aktif."],
    screen: "list",
    icon: "02",
  },
  {
    file: "step-03-kegiatan.webp",
    label: "LANGKAH 02",
    title: ["Buka kegiatan", "yang ingin dibantu"],
    body: ["Contoh saat ini: Liqo Akbar. Baca", "jadwal, lokasi, dan progresnya," , "lalu ketuk kartu kegiatan."],
    note: ["Contoh kegiatan dapat berubah", "mengikuti daftar yang aktif."],
    screen: "event",
    icon: "03",
  },
  {
    file: "step-04-kebutuhan.webp",
    label: "LANGKAH 03",
    title: ["Temukan kebutuhan", "yang masih terbuka"],
    body: ["Pilih status Dibuka atau Dalam proses.", "Contoh: Tisu Makan & Tisu Halus."],
    note: ["Boleh membantu sebagian atau", "bergotong royong bersama."],
    screen: "item",
    icon: "04",
  },
  {
    file: "step-05-formulir.webp",
    label: "LANGKAH 04",
    title: ["Isi kesediaan", "bantuanmu"],
    body: ["Barang: isi jumlah dan satuan.", "Tenaga: isi hari dan jam tersedia."],
    note: ["Nomor WhatsApp untuk tindak lanjut.", "Pilih juga cara nama ditampilkan."],
    screen: "form",
    icon: "05",
  },
  {
    file: "step-06-kode-lacak.webp",
    label: "LANGKAH 05",
    title: ["Kirim, lalu", "simpan kode"],
    body: ["Tekan Kirim Pengajuan dan simpan", "kode CGT yang muncul."],
    note: ["Panitia meninjau. Komitmen baru", "dihitung setelah diverifikasi."],
    screen: "success",
    icon: "06",
  },
  {
    file: "step-07-pantau.webp",
    label: "LANGKAH 06",
    title: ["Lacak sampai", "bantuan diterima"],
    body: ["Buka Lacak Bantuan, masukkan kode", "untuk melihat status dan keputusan."],
    note: ["Resi tersimpan otomatis di perangkat", "yang sama."],
    screen: "track",
    icon: "07",
  },
  {
    file: "step-08-fitur-lain.webp",
    label: "FITUR ANGGOTA",
    title: ["Masih banyak cara", "ikut kebaikan"],
    body: ["Usulkan kebutuhan, konfirmasi hadir,", "lihat rekap dan agenda, atau atur" , "notifikasi dari Pengaturan."],
    note: ["Ingin membantu dengan dana?", "Buka Infaq Dana dan ikuti petunjuknya."],
    screen: "extras",
    icon: "08",
  },
];

function xml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function text(x, y, value, size = 16, fill = C.ink, weight = 500, extra = "") {
  return `<text x="${x}" y="${y}" font-family="Arial, sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}" ${extra}>${xml(value)}</text>`;
}

function rounded(x, y, w, h, r = 14, fill = C.white, stroke = "none", sw = 1) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
}

function smallPill(x, y, w, value, fill = C.mint, ink = C.green) {
  return `${rounded(x, y, w, 28, 14, fill)}${text(x + 13, y + 19, value, 12, ink, 700)}`;
}

function homeNav(active = "Lelang") {
  const items = [
    { x: 125, label: "Beranda" },
    { x: 205, label: "Lelang" },
    { x: 294, label: "Riwayat" },
    { x: 386, label: "Pengaturan" },
  ];
  let out = `<line x1="105" y1="572" x2="455" y2="572" stroke="${C.line}"/>`;
  for (const item of items) {
    const color = item.label === active ? C.green : "#9aa79e";
    if (item.label === active) out += `<circle cx="${item.x + 15}" cy="590" r="15" fill="${C.mint}"/>`;
    out += text(item.x, 594, item.label === "Pengaturan" ? "⚙" : item.label === "Riwayat" ? "▤" : item.label === "Lelang" ? "◆" : "⌂", 15, color, 700);
    out += text(item.x - 4, 622, item.label, 10, color, item.label === active ? 700 : 500);
  }
  return out;
}

function phoneHeader(title = "CIGATAS") {
  return `${text(112, 188, title, 16, C.deep, 800)}${text(413, 188, "●", 15, C.green, 700)}<line x1="108" y1="202" x2="452" y2="202" stroke="${C.line}"/>`;
}

function inputRow(y, label, value, width = 330) {
  return `${text(116, y, label, 10, C.stone, 700)}${rounded(112, y + 7, width, 34, 8, C.white, C.line)}${text(123, y + 29, value, 12, "#8a9690", 500)}`;
}

function screen(screenName) {
  if (screenName === "home") {
    return `${phoneHeader()}
      ${rounded(108, 216, 344, 129, 18, C.deep)}
      ${text(127, 246, "LELANG KEBAIKAN", 10, C.gold, 800, 'letter-spacing="1.4"')}
      ${text(127, 274, "Berbagi barang & tenaga", 17, C.white, 800)}
      ${text(127, 297, "Dari kita, untuk kita.", 12, "#d5efe0", 500)}
      ${rounded(126, 310, 170, 27, 14, C.gold)}
      ${text(139, 329, "Jelajahi Kegiatan  →", 11, C.deep, 800)}
      ${text(112, 371, "Kegiatan mendatang", 13, C.ink, 800)}
      ${rounded(108, 382, 344, 83, 15, C.white, C.line)}
      ${smallPill(122, 393, 48, "Aktif")}
      ${text(122, 432, "Liqo Akbar", 15, C.ink, 800)}
      ${text(122, 451, "Lihat kebutuhan yang tersedia", 10, C.stone, 500)}
      ${homeNav("Beranda")}`;
  }
  if (screenName === "list") {
    return `${phoneHeader("LELANG KEBAIKAN")}
      ${text(112, 229, "Kebaikan yang sedang", 15, C.ink, 800)}
      ${text(112, 249, "berjalan", 15, C.ink, 800)}
      ${text(112, 272, "Ketuk kegiatan untuk melihat kebutuhan.", 10, C.stone, 500)}
      ${rounded(108, 289, 344, 222, 18, C.white, C.line)}
      ${smallPill(123, 304, 48, "Aktif")}
      ${text(123, 355, "Liqo Akbar", 19, C.ink, 800)}
      ${text(123, 379, "Rabu, 23 Desember 2026", 11, C.stone, 600)}
      ${text(123, 399, "Masjid Cutnyakdhien, Cisaray", 10, C.stone, 500)}
      ${text(123, 437, "Progres pemenuhan", 10, C.stone, 600)}
      ${text(396, 437, "3 / 21", 11, C.green, 800)}
      ${rounded(123, 446, 300, 8, 4, C.pale)}
      ${rounded(123, 446, 43, 8, 4, C.green)}
      ${rounded(123, 465, 166, 32, 16, C.green)}
      ${text(140, 486, "Lihat kebutuhan  →", 11, C.white, 800)}
      ${homeNav("Lelang")}`;
  }
  if (screenName === "event") {
    return `${phoneHeader("DETAIL KEGIATAN")}
      ${smallPill(112, 216, 93, "Kegiatan Aktif")}
      ${text(112, 274, "Liqo Akbar", 22, C.ink, 800)}
      ${text(112, 298, "Rabu, 23 Desember · 19.30 WIB", 10, C.stone, 600)}
      ${text(112, 317, "Masjid Cutnyakdhien, Cisaray", 10, C.stone, 500)}
      ${rounded(108, 338, 344, 85, 15, C.mint)}
      ${text(124, 363, "Progres pemenuhan", 11, C.green, 700)}
      ${text(124, 393, "3 dari 21 kebutuhan", 17, C.ink, 800)}
      ${rounded(124, 402, 300, 7, 4, C.white)}
      ${rounded(124, 402, 43, 7, 4, C.green)}
      ${text(112, 458, "Lelang kebutuhan", 14, C.ink, 800)}
      ${text(112, 479, "Pilih barang atau tenaga yang kamu", 10, C.stone, 500)}
      ${text(112, 495, "ingin bantu.", 10, C.stone, 500)}
      ${rounded(112, 512, 206, 34, 17, C.green)}
      ${text(131, 534, "Lihat semua kebutuhan", 11, C.white, 800)}
      ${homeNav("Lelang")}`;
  }
  if (screenName === "item") {
    return `${phoneHeader("KEBUTUHAN LIQO AKBAR")}
      ${text(112, 227, "Pilih status", 10, C.stone, 600)}
      ${smallPill(112, 238, 76, "Semua", C.deep, C.white)}
      ${smallPill(195, 238, 76, "Dibuka", C.blue, "#27608a")}
      ${smallPill(278, 238, 126, "Dalam proses", C.amber, "#90620c")}
      ${rounded(108, 282, 344, 213, 18, C.white, C.line)}
      ${smallPill(123, 296, 62, "Dibuka", C.blue, "#27608a")}
      ${text(123, 352, "Tisu Makan &", 17, C.ink, 800)}
      ${text(123, 374, "Tisu Halus", 17, C.ink, 800)}
      ${text(123, 399, "Target: 1000", 11, C.stone, 600)}
      ${text(123, 426, "Belum ada yang berkomitmen", 10, C.stone, 500)}
      ${rounded(123, 448, 298, 34, 17, C.green)}
      ${text(205, 470, "Ikut Lelang", 12, C.white, 800)}
      ${text(112, 523, "Pilih kebutuhan yang masih dibuka", 10, C.stone, 600)}
      ${homeNav("Lelang")}`;
  }
  if (screenName === "form") {
    return `${phoneHeader("IKUT LELANG")}
      ${text(112, 223, "Tisu Makan & Tisu Halus", 14, C.ink, 800)}
      ${text(112, 244, "Nama panggilan", 10, C.stone, 700)}
      ${rounded(112, 251, 336, 33, 8, C.white, C.line)}
      ${text(124, 273, "Nama kamu", 11, "#89958e", 500)}
      ${text(112, 302, "Nama pada catatan publik", 10, C.stone, 700)}
      ${rounded(112, 311, 336, 45, 8, C.mint)}
      ${text(124, 330, "◉  Nama panggilan saya", 10, C.ink, 700)}
      ${text(124, 347, "○  Hamba Allah     ○  Tanpa nama", 9, C.stone, 500)}
      ${text(112, 378, "Jumlah barang", 10, C.stone, 700)}
      ${rounded(112, 386, 202, 33, 8, C.white, C.line)}
      ${text(124, 408, "mis. 5", 11, "#89958e", 500)}
      ${text(323, 378, "Satuan", 10, C.stone, 700)}
      ${rounded(319, 386, 129, 33, 8, C.white, C.line)}
      ${text(331, 408, "Pcs  ▾", 11, C.ink, 600)}
      ${text(112, 439, "Nomor WhatsApp", 10, C.stone, 700)}
      ${rounded(112, 447, 336, 33, 8, C.white, C.line)}
      ${text(124, 469, "08xx xxxx xxxx", 11, "#89958e", 500)}
      ${rounded(112, 494, 195, 34, 17, C.green)}
      ${text(139, 516, "Kirim Pengajuan", 11, C.white, 800)}
      ${text(112, 549, "Panitia akan meninjau kesediaanmu.", 9, C.stone, 500)}
      ${homeNav("Lelang")}`;
  }
  if (screenName === "success") {
    return `${phoneHeader("PENGAJUAN TERKIRIM")}
      <circle cx="280" cy="260" r="37" fill="${C.mint}"/>
      <path d="M262 260l13 13 25-28" fill="none" stroke="${C.green}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
      ${text(166, 321, "Pengajuan terkirim!", 17, C.deep, 800)}
      ${text(148, 347, "Simpan kode untuk melihat statusnya.", 10, C.stone, 500)}
      ${rounded(128, 369, 305, 60, 14, C.white, C.line, 1.5)}
      ${text(174, 408, "CGT-ABC123", 22, C.green, 800, 'letter-spacing="2"')}
      ${rounded(128, 447, 138, 34, 17, C.mint)}
      ${text(151, 469, "Salin kode", 11, C.green, 800)}
      ${rounded(275, 447, 158, 34, 17, C.green)}
      ${text(291, 469, "Lacak bantuan", 10, C.white, 800)}
      ${text(145, 518, "Resi tersimpan otomatis di perangkat.", 9, C.stone, 500)}
      ${text(168, 542, "Panitia akan meninjau pengajuanmu.", 9, C.stone, 500)}
      ${homeNav("Lelang")}`;
  }
  if (screenName === "track") {
    return `${phoneHeader("LACAK PENGAJUAN")}
      ${text(112, 224, "Kode lacak", 10, C.stone, 700)}
      ${rounded(112, 232, 336, 43, 10, C.white, C.line)}
      ${text(127, 260, "CGT-ABC123", 15, C.green, 800, 'letter-spacing="1.5"')}
      ${smallPill(112, 290, 146, "Menunggu konfirmasi", C.amber, "#90620c")}
      ${text(112, 342, "Riwayat status", 13, C.ink, 800)}
      <line x1="128" y1="360" x2="128" y2="483" stroke="${C.line}" stroke-width="3"/>
      <circle cx="128" cy="369" r="8" fill="${C.green}"/>
      <circle cx="128" cy="414" r="8" fill="${C.gold}"/>
      <circle cx="128" cy="459" r="8" fill="${C.white}" stroke="${C.line}" stroke-width="3"/>
      ${text(149, 374, "Pengajuan terkirim", 11, C.ink, 700)}
      ${text(149, 419, "Menunggu panitia", 11, C.ink, 700)}
      ${text(149, 464, "Bantuan diterima", 11, C.stone, 500)}
      ${text(112, 516, "Status akan berubah setelah ditinjau.", 9, C.stone, 500)}
      ${homeNav("Riwayat")}`;
  }
  return `${phoneHeader("MENU ANGGOTA")}
    ${text(112, 228, "Kebaikan punya banyak cara", 14, C.ink, 800)}
    ${text(112, 248, "Pilih sesuai kebutuhanmu", 10, C.stone, 500)}
    ${rounded(108, 266, 163, 92, 14, C.mint)}
    ${text(124, 300, "✦", 20, C.green, 800)}
    ${text(124, 328, "Usulkan item", 11, C.ink, 700)}
    ${rounded(282, 266, 170, 92, 14, C.blue)}
    ${text(298, 300, "✓", 20, C.green, 800)}
    ${text(298, 328, "Konfirmasi hadir", 10, C.ink, 700)}
    ${rounded(108, 370, 163, 92, 14, C.amber)}
    ${text(124, 404, "▤", 20, "#90620c", 800)}
    ${text(124, 432, "Rekap kegiatan", 11, C.ink, 700)}
    ${rounded(282, 370, 170, 92, 14, "#f2ebfa")}
    ${text(298, 404, "◉", 20, "#74539c", 800)}
    ${text(298, 432, "Info & agenda", 11, C.ink, 700)}
    ${rounded(108, 474, 163, 70, 14, C.white, C.line)}
    ${text(124, 503, "Infaq Dana", 11, C.ink, 700)}
    ${text(124, 525, "Transfer & konfirmasi", 9, C.stone, 500)}
    ${rounded(282, 474, 170, 70, 14, C.white, C.line)}
    ${text(298, 503, "Pengaturan", 11, C.ink, 700)}
    ${text(298, 525, "Data & notifikasi", 9, C.stone, 500)}
    ${homeNav("Pengaturan")}`;
}

function makeSvg(slide, index) {
  const title = slide.title.map((line, lineIndex) => text(578, 257 + lineIndex * 58, line, 45, C.ink, 800)).join("");
  const bodyY = 330 + (slide.title.length - 1) * 53;
  const body = slide.body.map((line, lineIndex) => text(580, bodyY + lineIndex * 34, line, 20, C.stone, 500)).join("");
  const noteY = Math.max(500, bodyY + slide.body.length * 34 + 28);
  const note = `${rounded(572, noteY, 610, 94, 20, C.white, C.line)}<circle cx="603" cy="${noteY + 31}" r="14" fill="${C.mint}"/>${text(598, noteY + 36, "i", 16, C.green, 800)}${text(629, noteY + 33, "INGAT", 11, C.green, 800, 'letter-spacing="1.2"')}${slide.note.map((line, lineIndex) => text(629, noteY + 56 + lineIndex * 19, line, 14, C.ink, 600)).join("")}`;
  const progressWidth = 1160 * ((index + 1) / slides.length);
  return `<?xml version="1.0" encoding="UTF-8"?>
  <svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
    <rect width="${WIDTH}" height="${HEIGHT}" fill="${C.paper}"/>
    <circle cx="1147" cy="109" r="152" fill="#edf5e9"/>
    <circle cx="1030" cy="621" r="212" fill="#f2f4e9"/>
    <path d="M0 615 C170 570 290 700 488 645 L488 720 L0 720Z" fill="#edf5e9"/>
    <circle cx="85" cy="70" r="22" fill="${C.deep}"/>
    <path d="M74 70l16-13 7 7-16 14zM82 76l-7 8M91 64l9-9" fill="none" stroke="${C.gold}" stroke-width="4" stroke-linecap="round"/>
    ${text(119, 67, "LELANG KEBAIKAN CIGATAS", 14, C.deep, 800, 'letter-spacing="1.5"')}
    ${text(119, 86, "PANDUAN ANGGOTA · TANPA LOGIN", 10, C.stone, 700, 'letter-spacing="1.2"')}
    ${rounded(1060, 52, 158, 38, 19, C.white, C.line)}
    ${text(1081, 77, `${slide.icon} / 08`, 14, C.green, 800, 'letter-spacing="1.4"')}

    <rect x="66" y="112" width="426" height="552" rx="44" fill="#143b2e"/>
    <rect x="82" y="128" width="394" height="520" rx="34" fill="${C.white}"/>
    <rect x="214" y="137" width="130" height="17" rx="8.5" fill="#143b2e"/>
    ${screen(slide.screen)}

    ${smallPill(574, 183, slide.label.length * 8 + 32, slide.label, C.mint, C.green)}
    ${title}
    ${body}
    ${note}
    ${text(578, 641, "LELANG KEBAIKAN · BERBAGI SESUAI KEMAMPUAN", 11, C.stone, 700, 'letter-spacing="1.2"')}
    <rect x="60" y="688" width="1160" height="8" rx="4" fill="#dce7dc"/>
    <rect x="60" y="688" width="${progressWidth}" height="8" rx="4" fill="${C.green}"/>
  </svg>`;
}

await fs.mkdir(OUT, { recursive: true });
for (const [index, slide] of slides.entries()) {
  const svg = Buffer.from(makeSvg(slide, index));
  await sharp(svg)
    .webp({ quality: 84, effort: 5 })
    .toFile(`${OUT}/${slide.file}`);
  console.log(`Generated ${OUT}/${slide.file}`);
}
