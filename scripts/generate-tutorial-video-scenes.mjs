import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve("public");
const OUT = path.join(os.tmpdir(), "lelang-tutorial-video-scenes");
const DATA = JSON.parse(await fs.readFile(path.resolve("src/lib/tutorial-video-scenes.json"), "utf8"));
const CONTACT_SOURCE = await fs.readFile(path.resolve("src/lib/contacts.ts"), "utf8");
const WIDTH = 1280;
const HEIGHT = 720;
const C = {
  ink: "#18382e",
  deep: "#073f2e",
  green: "#0b704b",
  mint: "#e4f3e9",
  gold: "#e6b94e",
  cream: "#f7f5ec",
  stone: "#64756d",
  line: "#e0e9e1",
  white: "#ffffff",
  blue: "#edf5fb",
  amber: "#fff4dc",
};

function esc(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

function t(x, y, value, size = 16, fill = C.ink, weight = 500, anchor = "start") {
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="Arial, sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(value)}</text>`;
}

function box(x, y, w, h, r = 14, fill = C.white, stroke = "none", sw = 1) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
}

function line(x1, y1, x2, y2, color = C.line, width = 1) {
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${width}"/>`;
}

function pill(x, y, w, label, fill = C.mint, color = C.green) {
  return `${box(x, y, w, 27, 14, fill)}${t(x + w / 2, y + 18, label, 11, color, 800, "middle")}`;
}

function input(y, label, placeholder, width = 354) {
  return `${t(454, y, label, 11, C.stone, 700)}${box(452, y + 8, width, 36, 9, C.white, C.line)}${t(466, y + 32, placeholder, 12, "#9aa69f", 500)}`;
}

function button(x, y, w, label, fill = C.green, color = C.white) {
  return `${box(x, y, w, 38, 19, fill)}${t(x + w / 2, y + 25, label, 12, color, 800, "middle")}`;
}

function appNav(active = "Lelang") {
  const items = [
    { x: 478, label: "Beranda", glyph: "⌂" },
    { x: 567, label: "Lelang", glyph: "◆" },
    { x: 662, label: "Riwayat", glyph: "▤" },
    { x: 755, label: "Pengaturan", glyph: "⚙" },
  ];
  let out = `<rect x="436" y="610" width="408" height="60" rx="0" fill="#fbfcfa"/>${line(436, 610, 844, 610)}`;
  for (const item of items) {
    const color = item.label === active ? C.green : "#9aa69f";
    out += t(item.x, 636, item.glyph, 19, color, 700, "middle");
    out += t(item.x, 657, item.label, 9, color, item.label === active ? 800 : 500, "middle");
  }
  return out;
}

function appHeader(pageTitle) {
  return `${box(436, 52, 408, 95, 0, C.white)}
    ${box(454, 67, 31, 31, 10, C.green)}
    <path d="M461 84l9-11 5 5-10 10zM467 88l-5 6M475 77l5-5" fill="none" stroke="${C.gold}" stroke-width="2.5" stroke-linecap="round"/>
    ${t(493, 80, "LELANG KEBAIKAN", 13, C.deep, 800)}
    ${t(493, 96, "CIGATAS", 9, C.stone, 700)}
    ${box(800, 69, 28, 28, 14, C.mint)}
    <path d="M809 84v-3a5 5 0 0 1 10 0v3l2 3h-14z" fill="none" stroke="${C.green}" stroke-width="1.7" stroke-linejoin="round"/>
    ${line(436, 108, 844, 108)}
    ${t(454, 135, pageTitle, 16, C.ink, 800)}`;
}

function itemCard(y, name, status, color = C.blue, statusColor = "#2a678d", subtitle = "Lihat keterangan di halaman kegiatan") {
  return `${box(452, y, 376, 78, 14, C.white, C.line)}${t(468, y + 28, name, 14, C.ink, 800)}${t(468, y + 51, subtitle, 10, C.stone, 500)}${pill(748, y + 12, status === "Dalam proses" ? 72 : 56, status, color, statusColor)}`;
}

function contentFor(visual) {
  switch (visual) {
    case "open-app":
      return `${t(454, 177, "Tautan dibagikan melalui WhatsApp", 12, C.stone, 700)}
        ${box(452, 193, 376, 102, 16, "#e9f5e8")}
        ${t(470, 220, "Lelang Kebaikan Cigatas", 14, C.ink, 800)}
        ${t(470, 243, "lelang.cgs.my.id", 15, C.green, 800)}
        ${t(470, 268, "Buka halaman publik di browser HP", 11, C.stone, 500)}
        ${button(452, 310, 376, "Buka di browser")}
        ${box(452, 372, 376, 102, 16, C.cream)}
        ${t(470, 402, "Tidak perlu login", 14, C.ink, 800)}
        ${t(470, 427, "Pasang ke layar utama bila tersedia", 11, C.stone, 500)}
        ${t(470, 449, "Opsional · bisa langsung dari website", 10, C.stone, 500)}`;
    case "home":
      return `${t(454, 178, "Kegiatan Mendatang", 13, C.stone, 700)}
        ${box(452, 191, 376, 151, 18, C.white, C.line)}
        ${pill(468, 207, 62, "Aktif")}
        ${t(468, 259, "Liqo Akbar", 21, C.ink, 800)}
        ${t(468, 282, "Buka untuk melihat kebutuhan", 11, C.stone, 500)}
        ${button(468, 295, 178, "Lihat kegiatan")}
        ${t(454, 372, "Informasi Kegiatan", 13, C.stone, 700)}
        ${box(452, 385, 376, 112, 18, C.mint)}
        ${t(470, 418, "Pengumuman & agenda", 15, C.ink, 800)}
        ${t(470, 443, "Periksa jadwal dan keterangan terbaru", 11, C.stone, 500)}
        ${t(470, 473, "Informasi", 11, C.green, 800)}`;
    case "auction-categories":
      return `${t(454, 178, "Pilih kategori kebutuhan", 13, C.stone, 700)}
        ${pill(452, 192, 89, "Sembako", C.mint, C.green)}
        ${pill(548, 192, 80, "Barang", C.blue, "#2a678d")}
        ${pill(635, 192, 86, "Tenaga", C.amber, "#96650a")}
        ${itemCard(236, "Beras & kebutuhan dapur", "Dibuka", C.blue, "#2a678d", "Sembako · baca target terkini")}
        ${itemCard(323, "Perlengkapan kegiatan", "Dalam proses", C.amber, "#96650a", "Barang · bantuan sebagian boleh")}
        ${itemCard(410, "Bantuan tenaga", "Dibuka", C.blue, "#2a678d", "Tenaga · cek jadwal pada kegiatan")}
        ${t(454, 514, "Filter status dan kategori tersedia", 10, C.stone, 600)}`;
    case "event-and-needs":
      return `${pill(452, 168, 82, "Kegiatan", C.mint, C.green)}
        ${t(452, 226, "Liqo Akbar", 22, C.ink, 800)}
        ${t(452, 251, "Periksa jadwal, lokasi, dan keterangan", 11, C.stone, 500)}
        ${line(452, 267, 828, 267)}
        ${t(452, 294, "Kebutuhan kegiatan", 13, C.stone, 700)}
        ${itemCard(307, "Tisu Makan & Tisu Halus", "Dibuka", C.blue, "#2a678d", "Periksa target dan satuan terbaru")}
        ${itemCard(394, "Kebutuhan lain", "Dalam proses", C.amber, "#96650a", "Baca catatan panitia")}
        ${button(452, 486, 376, "Ikut Lelang")}`;
    case "help-form":
      return `${t(454, 178, "Pilih bentuk bantuan", 13, C.stone, 700)}
        ${pill(452, 188, 92, "Barang", C.mint, C.green)}
        ${pill(551, 188, 92, "Tenaga", C.amber, "#96650a")}
        ${input(232, "Nama panggilan", "Isi nama yang biasa digunakan")}
        ${input(287, "Jumlah atau waktu tersedia", "Jumlah barang / hari dan jam")}
        ${input(342, "Satuan atau jenis pekerjaan", "Pilih satuan / jelaskan bantuan")}
        ${input(397, "Nomor WhatsApp", "Untuk tindak lanjut panitia")}
        ${t(454, 470, "Catatan tambahan (opsional)", 10, C.stone, 700)}
        ${box(452, 478, 376, 40, 9, C.white, C.line)}
        ${t(466, 503, "Cara atau waktu penyerahan", 11, "#9aa69f", 500)}
        ${button(452, 531, 376, "Kirim Pengajuan")}`;
    case "privacy-and-submit":
      return `${t(454, 178, "Nama pada catatan publik", 13, C.stone, 700)}
        ${box(452, 190, 376, 190, 16, "#f1f8f2", "#dcecdf")}
        <circle cx="474" cy="224" r="8" fill="${C.green}"/><circle cx="474" cy="224" r="3" fill="white"/>
        ${t(493, 229, "Nama panggilan", 14, C.ink, 700)}
        <circle cx="474" cy="278" r="8" fill="white" stroke="#a9b7ae" stroke-width="2"/>
        ${t(493, 283, "Hamba Allah", 14, C.ink, 700)}
        <circle cx="474" cy="332" r="8" fill="white" stroke="#a9b7ae" stroke-width="2"/>
        ${t(493, 337, "Tanpa nama", 14, C.ink, 700)}
        ${t(454, 410, "Nomor WhatsApp hanya untuk panitia", 11, C.stone, 700)}
        ${box(452, 426, 376, 48, 12, C.mint)}
        ${t(470, 456, "Periksa isian sebelum mengirim", 12, C.green, 700)}
        ${button(452, 496, 376, "Kirim Pengajuan")}
        ${t(640, 554, "Tunggu konfirmasi berhasil", 10, C.stone, 500, "middle")}`;
    case "receipt-code":
      return `<circle cx="640" cy="224" r="30" fill="${C.mint}"/>
        <path d="M627 224l9 9 18-21" fill="none" stroke="${C.green}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
        ${t(640, 279, "Pengajuan berhasil", 19, C.ink, 800, "middle")}
        ${t(640, 302, "Simpan kode pelacakan pribadi", 11, C.stone, 500, "middle")}
        ${box(466, 326, 348, 77, 16, C.white, C.line, 1.5)}
        ${t(640, 375, "CGT · ••••••", 24, C.green, 800, "middle")}
        ${button(466, 425, 166, "Salin kode", C.mint, C.green)}
        ${button(646, 425, 168, "Lacak bantuan")}
        ${t(640, 493, "Resi tersimpan di perangkat ini", 10, C.stone, 500, "middle")}`;
    case "track-status":
      return `${t(454, 178, "Lacak Bantuan Saya", 15, C.ink, 800)}
        ${box(452, 193, 376, 46, 11, C.white, C.line)}
        ${t(470, 222, "Masukkan kode CGT", 12, "#9aa69f", 500)}
        ${button(452, 251, 376, "Periksa status")}
        ${t(454, 332, "Riwayat pengajuan", 13, C.stone, 700)}
        <line x1="476" y1="355" x2="476" y2="485" stroke="#dce8de" stroke-width="4"/>
        <circle cx="476" cy="365" r="9" fill="${C.green}"/><circle cx="476" cy="423" r="9" fill="${C.gold}"/><circle cx="476" cy="481" r="9" fill="white" stroke="#cbd9ce" stroke-width="3"/>
        ${t(501, 370, "Pengajuan dikirim", 12, C.ink, 700)}
        ${t(501, 428, "Tinjauan panitia", 12, C.ink, 700)}
        ${t(501, 486, "Penerimaan diverifikasi", 12, C.ink, 700)}`;
    case "proposal":
      return `${t(454, 178, "Usulkan kebutuhan baru", 14, C.ink, 800)}
        ${input(195, "Nama kebutuhan", "Tulis barang atau bantuan yang dicari")}
        ${input(250, "Kategori", "Pilih kategori")}
        ${input(305, "Target atau satuan", "Isi bila diminta")}
        ${t(454, 370, "Keterangan untuk panitia", 11, C.stone, 700)}
        ${box(452, 379, 376, 72, 11, C.white, C.line)}
        ${t(466, 408, "Jelaskan kebutuhan secara singkat", 11, "#9aa69f", 500)}
        ${t(466, 430, "Usulan menunggu peninjauan", 10, C.stone, 500)}
        ${button(452, 468, 376, "Kirim usulan")}`;
    case "information-and-archive":
      return `${t(454, 178, "Informasi & Agenda", 15, C.ink, 800)}
        ${box(452, 193, 376, 112, 16, C.mint)}
        ${t(470, 226, "Pengumuman kegiatan", 13, C.green, 800)}
        ${t(470, 251, "Jadwal dan informasi terbaru", 11, C.stone, 500)}
        ${t(454, 337, "Riwayat kegiatan", 15, C.ink, 800)}
        ${box(452, 353, 178, 122, 15, C.white, C.line)}
        ${box(644, 353, 184, 122, 15, C.white, C.line)}
        ${t(541, 402, "Arsip", 14, C.green, 800, "middle")}
        ${t(541, 430, "Dokumentasi", 10, C.stone, 500, "middle")}
        ${t(736, 402, "Rekap publik", 14, C.green, 800, "middle")}
        ${t(736, 430, "Lihat penerimaan", 10, C.stone, 500, "middle")}`;
    case "notifications":
      return `${t(454, 178, "Notifikasi", 15, C.ink, 800)}
        ${box(452, 194, 376, 125, 18, C.white, C.line)}
        ${box(472, 214, 40, 40, 13, C.mint)}
        ${t(492, 241, "●", 18, C.green, 700, "middle")}
        ${t(528, 230, "Kabar kegiatan", 14, C.ink, 800)}
        ${t(528, 253, "Pembaruan dari Lelang Kebaikan", 10, C.stone, 500)}
        ${t(528, 276, "Atur izin di browser dan HP", 10, C.stone, 500)}
        ${box(452, 341, 376, 130, 18, C.amber)}
        ${t(472, 373, "Izinkan pemberitahuan?", 15, C.ink, 800)}
        ${t(472, 399, "Pilih sesuai keinginanmu", 11, C.stone, 500)}
        ${button(472, 418, 140, "Izinkan")}
        ${button(626, 418, 182, "Nanti", C.white, C.green)}`;
    case "infaq-dana":
      return `${t(454, 178, "Jalur terpisah dari barang dan tenaga", 11, C.stone, 500)}
        ${box(452, 196, 376, 130, 16, C.amber, "#eddcae")}
        ${t(470, 229, "Rekening resmi", 11, "#91610b", 800)}
        ${box(470, 241, 340, 36, 9, "#f6edda")}
        ${t(640, 265, "Lihat di halaman resmi", 12, C.stone, 700, "middle")}
        ${t(470, 304, "Pastikan rincian terbaru sebelum transfer", 10, C.stone, 500)}
        ${button(452, 346, 376, "Konfirmasi via WhatsApp")}
        ${box(452, 401, 376, 83, 15, C.mint)}
        ${t(470, 431, "Bendahara memeriksa transaksi", 12, C.green, 800)}
        ${t(470, 457, "Konfirmasi saja belum berarti diterima", 10, C.stone, 500)}`;
    default:
      return `${t(454, 190, "Lelang Kebaikan Cigatas", 16, C.ink, 800)}${t(454, 222, "Berbagi sesuai kemampuan", 12, C.stone, 500)}`;
  }
}

function officialContacts() {
  const regionRole = [
    "Majelis Pusat Qurrotul Ain",
    "Ketua Korwil Cigatas",
    "Bendahara Korwil Cigatas",
    "Sekretaris Korwil Cigatas",
    "Penghubung Ciamis",
    "Penghubung Ciamis",
    "Penghubung Garut",
    "Penghubung Garut",
    "Penghubung Tasikmalaya · Cineam",
  ];
  const pattern = /(?:role:\s*"([^"]+)"\s*,\s*)?name:\s*"([^"]+)"\s*,\s*wa:\s*"([^"]+)"/g;
  const contacts = [...CONTACT_SOURCE.matchAll(pattern)].map((match, index) => ({
    name: match[2],
    phone: match[3],
    role: match[1] || regionRole[index] || "Narahubung Cigatas",
  }));
  if (!contacts.length) throw new Error("Narahubung tidak ditemukan dari sumber kontak resmi.");
  return contacts;
}

function contactSheetSvg() {
  const contacts = officialContacts();
  const rowsPerColumn = Math.ceil(contacts.length / 2);
  const rows = contacts.map((contact, index) => {
    const column = Math.floor(index / rowsPerColumn);
    const row = index % rowsPerColumn;
    const x = column === 0 ? 54 : 653;
    const y = 154 + row * 89;
    return `${box(x, y, 573, 78, 16, C.white, "#dfe9df")}
      ${box(x + 15, y + 16, 43, 43, 14, C.mint)}
      ${t(x + 36, y + 44, "●", 13, C.green, 800, "middle")}
      ${t(x + 73, y + 27, contact.name, 17, C.ink, 800)}
      ${t(x + 73, y + 46, contact.role, 10, C.stone, 600)}
      ${t(x + 73, y + 67, contact.phone, 15, C.green, 800)}
      ${box(x + 509, y + 17, 42, 42, 21, "#25d366")}
      ${t(x + 530, y + 43, "WA", 12, C.white, 800, "middle")}`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
    <defs><linearGradient id="contactBg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#e8f3e8"/><stop offset=".55" stop-color="#f7f5ec"/><stop offset="1" stop-color="#e9efe6"/></linearGradient></defs>
    <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#contactBg)"/>
    <rect width="${WIDTH}" height="126" fill="${C.deep}"/>
    <circle cx="84" cy="61" r="28" fill="#ffffff" fill-opacity=".12"/>
    <path d="M73 62l12-13 8 8-13 13zM80 70l-6 8M92 56l8-8" fill="none" stroke="${C.gold}" stroke-width="3" stroke-linecap="round"/>
    ${t(130, 57, "INFORMASI & NARAHUBUNG", 12, "#d9eee1", 800)}
    ${t(130, 87, "Korwil Cigatas · Majelis Pusat Qurrotul Ain", 21, C.white, 800)}
    ${rows}
    ${t(640, 625, "Nomor resmi · ketuk tombol WhatsApp pada halaman Narahubung", 13, C.stone, 700, "middle")}
  </svg>`;
}

function mobileStageSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
    <defs>
      <linearGradient id="stageBg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#e6f2e7"/><stop offset=".54" stop-color="#f8f6ed"/><stop offset="1" stop-color="#e6eee6"/></linearGradient>
      <radialGradient id="stageGlow"><stop stop-color="#ffffff" stop-opacity=".9"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="1280" height="720" fill="url(#stageBg)"/>
    <circle cx="160" cy="130" r="250" fill="url(#stageGlow)"/>
    <circle cx="1160" cy="585" r="265" fill="#d7eadb" opacity=".48"/>
    <path d="M0 626 C152 574 247 704 400 655 L400 720 L0 720Z" fill="#d9eade" opacity=".72"/>
    ${box(82, 77, 52, 52, 18, C.green)}
    <path d="M95 106l15-18 8 8-16 17zM101 113l-7 8M116 96l9-9" fill="none" stroke="${C.gold}" stroke-width="3.2" stroke-linecap="round"/>
    ${t(151, 99, "LELANG KEBAIKAN CIGATAS", 17, C.deep, 800)}
    ${t(151, 122, "KORWIL CIGATAS", 10, C.stone, 700)}
    ${t(82, 298, "Satu Kepedulian,", 25, C.deep, 800)}
    ${t(82, 333, "Banyak Kebaikan", 25, C.green, 800)}
    ${box(82, 359, 8, 82, 4, C.gold)}
    ${t(106, 391, "Hayu Babarengan", 17, C.ink, 700)}
    ${t(106, 417, "dina Kahadéan", 17, C.ink, 700)}
    ${t(82, 592, "lelang.cgs.my.id", 16, C.green, 800)}
    ${t(82, 618, "Bersama dalam kebaikan · tanpa paksaan", 11, C.stone, 600)}
    ${box(418, 10, 444, 700, 50, "#123c2e", "#0c3025", 2)}
    ${box(436, 20, 408, 680, 34, C.white)}
    ${box(578, 12, 124, 8, 4, "#0a2f24")}
  </svg>`;
}

function mobileContactStageSvg() {
  const rows = officialContacts().map((contact, index) => {
    const x = 32;
    const y = 116 + index * 60;
    return `${box(x, y, 580, 54, 13, C.white, "#dfe9df")}
      ${t(x + 14, y + 22, contact.name, 15, C.ink, 800)}
      ${t(x + 14, y + 43, contact.role, 9, C.stone, 600)}
      ${t(x + 232, y + 33, contact.phone, 14, C.green, 800)}
      ${box(x + 465, y + 10, 101, 34, 17, "#25d366")}
      ${t(x + 515, y + 32, "WhatsApp", 10, C.white, 800, "middle")}`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
    <defs>
      <linearGradient id="contactStageBg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#e6f2e7"/><stop offset=".54" stop-color="#f8f6ed"/><stop offset="1" stop-color="#e6eee6"/></linearGradient>
      <radialGradient id="contactStageGlow"><stop stop-color="#ffffff" stop-opacity=".9"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#contactStageBg)"/>
    <circle cx="135" cy="90" r="270" fill="url(#contactStageGlow)"/>
    <circle cx="1190" cy="585" r="250" fill="#d7eadb" opacity=".48"/>
    ${box(32, 23, 580, 82, 18, C.deep)}
    ${t(52, 56, "NARAHUBUNG CIGATAS", 22, C.white, 800)}
    ${t(52, 82, "lelang.cgs.my.id · nomor resmi WhatsApp", 12, "#d9eee1", 600)}
    ${rows}
    ${t(32, 692, "Satu Kepedulian, Banyak Kebaikan · Hayu Babarengan dina Kahadéan", 11, C.stone, 700)}
    ${box(690, 10, 444, 700, 50, "#123c2e", "#0c3025", 2)}
    ${box(708, 20, 408, 680, 34, C.white)}
    ${box(850, 12, 124, 8, 4, "#0a2f24")}
  </svg>`;
}

function mobileScreenMaskSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="408" height="680" viewBox="0 0 408 680">
    <rect width="408" height="680" fill="#000000"/>
    <rect width="408" height="680" rx="30" fill="#ffffff"/>
  </svg>`;
}

function screenSvg(scene) {
  const titleByVisual = {
    "open-app": "Buka Aplikasi",
    home: "Beranda",
    "auction-categories": "Lelang",
    "event-and-needs": "Detail Kegiatan",
    "help-form": "Ikut Lelang",
    "privacy-and-submit": "Privasi Nama",
    "receipt-code": "Pengajuan Terkirim",
    "track-status": "Lacak Bantuan",
    proposal: "Usulkan Item",
    "information-and-archive": "Informasi & Riwayat",
    notifications: "Notifikasi",
    "infaq-dana": "Infaq Dana",
    contacts: "Narahubung",
  };
  const pageTitle = titleByVisual[scene.visual] || "Lelang Kebaikan";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#e1efe3"/><stop offset="0.54" stop-color="#f8f5eb"/><stop offset="1" stop-color="#e9eee4"/></linearGradient>
      <radialGradient id="glow"><stop stop-color="#ffffff" stop-opacity=".85"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#bg)"/>
    <circle cx="150" cy="128" r="245" fill="url(#glow)"/>
    <circle cx="1125" cy="575" r="250" fill="#dcebdc" opacity=".48"/>
    <path d="M0 610 C170 570 250 690 430 650 L430 720 L0 720Z" fill="#d9eade" opacity=".75"/>
    <circle cx="192" cy="366" r="116" fill="#d7eadb" opacity=".42"/>
    ${t(82, 100, "LELANG KEBAIKAN CIGATAS", 18, C.deep, 800)}
    ${t(82, 131, "Satu Kepedulian, Banyak Kebaikan", 12, C.stone, 600)}
    <circle cx="92" cy="193" r="5" fill="${C.gold}"/><circle cx="129" cy="193" r="5" fill="${C.green}"/><circle cx="166" cy="193" r="5" fill="#90bd96"/>
    <rect x="421" y="22" width="438" height="676" rx="52" fill="#123c2e"/>
    <rect x="434" y="35" width="412" height="650" rx="38" fill="#ffffff"/>
    <rect x="573" y="42" width="134" height="15" rx="8" fill="#123c2e"/>
    ${appHeader(pageTitle)}
    ${contentFor(scene.visual)}
    ${appNav(scene.visual === "home" || scene.visual === "open-app" ? "Beranda" : scene.visual === "track-status" ? "Riwayat" : "Lelang")}
    <rect x="584" y="675" width="112" height="4" rx="2" fill="#cdd8d0"/>
  </svg>`;
}

function titleSvg(title, subtitle, dark = false) {
  const main = dark ? "#ffffff" : C.deep;
  const sub = dark ? "#f3f4e9" : "#ffffff";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
    <defs><linearGradient id="shade" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#062b23" stop-opacity=".76"/><stop offset=".66" stop-color="#062b23" stop-opacity=".22"/><stop offset="1" stop-color="#062b23" stop-opacity=".08"/></linearGradient></defs>
    <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#shade)"/>
    <circle cx="134" cy="128" r="42" fill="#ffffff" fill-opacity=".13"/>
    <path d="M118 129l18-18 10 10-18 18zM127 139l-9 12M145 119l11-12" fill="none" stroke="${C.gold}" stroke-width="5" stroke-linecap="round"/>
    ${t(194, 110, "KORWIL CIGATAS", 13, sub, 800)}
    ${t(194, 137, "Majelis Pusat QurrotulAin", 11, sub, 600)}
    ${t(84, 332, title, 44, main, 800)}
    ${t(84, 380, subtitle, 18, sub, 500)}
    ${box(84, 424, 8, 74, 4, C.gold)}
    ${t(112, 456, "Hayu Babarengan dina Kahadéan", 17, sub, 700)}
    ${t(112, 484, "Satu Kepedulian, Banyak Kebaikan", 14, sub, 500)}
  </svg>`;
}

async function makeScene(scene, index) {
  const sceneNumber = String(index + 1).padStart(2, "0");
  let svg;
  let base;
  if (scene.visual === "opening-community" || scene.visual === "closing-community") {
    const imagePath = path.join(ROOT, "images/hero-gotong-royong.webp");
    base = await sharp(imagePath).resize(WIDTH, HEIGHT, { fit: "cover", position: scene.visual === "closing-community" ? "attention" : "centre" }).modulate({ brightness: 0.79, saturation: 0.92 }).toBuffer();
    svg = scene.visual === "opening-community"
      ? titleSvg("LELANG KEBAIKAN CIGATAS", "Panduan Lengkap Mengikuti Lelang Kebaikan Bersama", true)
      : `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
          <defs><linearGradient id="shade" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#062b23" stop-opacity=".74"/><stop offset=".68" stop-color="#062b23" stop-opacity=".2"/><stop offset="1" stop-color="#062b23" stop-opacity=".04"/></linearGradient></defs>
          <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#shade)"/>
          ${t(82, 350, "LELANG KEBAIKAN CIGATAS", 42, C.white, 800)}
          ${t(82, 400, "lelang.cgs.my.id", 24, C.gold, 800)}
          ${t(82, 454, "Satu Kepedulian, Banyak Kebaikan", 17, C.white, 700)}
          ${t(82, 492, "Hayu Babarengan dina Kahadéan", 15, C.white, 600)}
        </svg>`;
  } else if (scene.visual === "handover") {
    base = await sharp(path.join(ROOT, "images/arsip-1.webp")).resize(WIDTH, HEIGHT, { fit: "cover", position: "attention" }).modulate({ brightness: 0.97, saturation: 1.03 }).toBuffer();
    svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="720" viewBox="0 0 1280 720"><rect width="1280" height="720" fill="#0b3728" fill-opacity=".1"/><rect x="48" y="48" width="1184" height="624" rx="26" fill="none" stroke="#ffffff" stroke-opacity=".65" stroke-width="2"/></svg>`;
  } else if (scene.visual === "contacts") {
    svg = contactSheetSvg();
  } else {
    svg = screenSvg(scene);
  }

  const outPath = path.join(OUT, `scene-${sceneNumber}.webp`);
  const image = base
    ? sharp({ create: { width: WIDTH, height: HEIGHT, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: base }, { input: Buffer.from(svg) }])
    : sharp(Buffer.from(svg));
  await image.webp({ quality: 86, effort: 5 }).toFile(outPath);
  console.log(`Generated ${outPath}`);
}

await fs.mkdir(OUT, { recursive: true });
for (const [index, scene] of DATA.scenes.entries()) await makeScene(scene, index);
await sharp(Buffer.from(mobileStageSvg())).png().toFile(path.join(OUT, "mobile-stage.png"));
await sharp(Buffer.from(mobileContactStageSvg())).png().toFile(path.join(OUT, "mobile-contact-stage.png"));
await sharp(Buffer.from(mobileScreenMaskSvg())).png().toFile(path.join(OUT, "mobile-screen-mask.png"));
console.log(`Generated mobile screen stage and rounded mask in ${OUT}`);
