import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve("public");
const OUT = path.join(os.tmpdir(), "lelang-tutorial-video-scenes");
const ART_OUT = path.join(ROOT, "images/tutorial");
const DATA = JSON.parse(await fs.readFile(path.resolve("src/lib/tutorial-video-scenes.json"), "utf8"));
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
  line: "#dce8df",
  white: "#ffffff",
  blue: "#edf5fb",
  amber: "#fff4dc",
  pale: "#f0f7f1",
  light: "#e7efe8",
};

const SCENE_META = {
  "opening-community": { summary: "Berbagi barang, tenaga, waktu, pikiran, dan doa.", kicker: "GOTONG ROYONG SESUAI KEMAMPUAN" },
  "open-app": { summary: "Buka alamat resmi melalui browser HP.", kicker: "TANPA AKUN · TANPA LOGIN" },
  home: { summary: "Periksa kegiatan aktif, pengumuman, dan agenda.", kicker: "MULAI DARI BERANDA" },
  "auction-categories": { summary: "Temukan kebutuhan sembako, barang, atau tenaga.", kicker: "PILIH KATEGORI BANTUAN" },
  "event-and-needs": { summary: "Baca jadwal terbaru dan pilih kebutuhan yang sesuai.", kicker: "PERIKSA SEBELUM MEMILIH" },
  "help-form": { summary: "Isi jumlah barang atau waktu yang tersedia.", kicker: "KESANGGUPAN SESUAI KEMAMPUAN" },
  "privacy-and-submit": { summary: "Atur tampilan nama dan jaga nomor tetap pribadi.", kicker: "PRIVASI DI TANGANMU" },
  "receipt-code": { summary: "Simpan kode CGT untuk pelacakan pribadi.", kicker: "SIMPAN RESI DENGAN AMAN" },
  "track-status": { summary: "Pantau tinjauan sampai penerimaan diverifikasi.", kicker: "KOMITMEN BUKAN PENERIMAAN" },
  handover: { summary: "Atur waktu, lokasi, dan cara penyerahan.", kicker: "SESUAIKAN DENGAN KESEPAKATAN" },
  proposal: { summary: "Usulan ditinjau sebelum menjadi kebutuhan resmi.", kicker: "USULKAN, LALU TUNGGU TINJAUAN" },
  "information-and-archive": { summary: "Cari pengumuman, agenda, dokumentasi, dan rekap.", kicker: "INFORMASI PUBLIK" },
  notifications: { summary: "Atur izin browser dan perangkat sesuai pilihanmu.", kicker: "PEMBARUAN DI HP" },
  "infaq-dana": { summary: "Ikuti petunjuk resmi; infaq tetap sukarela.", kicker: "JALUR TERPISAH · SUKARELA" },
  contacts: { summary: "Pilih narahubung resmi berdasarkan wilayah.", kicker: "KONTAK TERBARU DI HALAMAN RESMI" },
  "closing-community": { summary: "Satu kepedulian, banyak kebaikan.", kicker: "HAYU BABARENGAN DINA KAHADÉAN" },
};

function esc(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function t(x, y, value, size = 16, fill = C.ink, weight = 600, anchor = "start", extra = "") {
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="Arial, sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}" ${extra}>${esc(value)}</text>`;
}

function box(x, y, w, h, r = 16, fill = C.white, stroke = "none", sw = 1) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
}

function circle(x, y, r, fill, opacity = 1, stroke = "none", sw = 1) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" fill-opacity="${opacity}" stroke="${stroke}" stroke-width="${sw}"/>`;
}

function rule(x1, y1, x2, y2, color = C.line, width = 2, dash = "") {
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" ${dash ? `stroke-dasharray="${dash}"` : ""}/>`;
}

function pill(x, y, w, label, fill = C.mint, color = C.green, h = 28) {
  return `${box(x, y, w, h, h / 2, fill)}${t(x + w / 2, y + h / 2 + 4, label, 11, color, 800, "middle")}`;
}

function icon(kind, x, y, size = 48, color = C.green) {
  const scale = size / 64;
  const head = `<g transform="translate(${x} ${y}) scale(${scale})" fill="none" stroke="${color}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round">`;
  const shapes = {
    heart: '<path d="M32 54S8 40 8 23C8 12 22 8 32 21 42 8 56 12 56 23 56 40 32 54 32 54Z"/>',
    box: '<path d="m8 21 24-13 24 13v28L32 61 8 49V21Z"/><path d="m8 21 24 13 24-13M32 34v27M21 14l24 14"/>',
    bag: '<path d="M13 22h38l-4 35H17l-4-35Z"/><path d="M23 22v-5a9 9 0 0 1 18 0v5M23 34c5 8 13 8 18 0"/>',
    phone: '<rect x="16" y="5" width="32" height="54" rx="7"/><path d="M23 13h18M28 51h8"/>',
    web: '<circle cx="32" cy="32" r="25"/><path d="M7 32h50M32 7c8 8 12 16 12 25S40 49 32 57M32 7c-8 8-12 16-12 25s4 17 12 25M13 18h38M13 46h38"/>',
    calendar: '<rect x="8" y="13" width="48" height="43" rx="6"/><path d="M8 25h48M20 7v12M44 7v12M19 35h7M32 35h7M19 45h7M32 45h7"/>',
    clock: '<circle cx="32" cy="32" r="25"/><path d="M32 17v16l12 8"/>',
    pin: '<path d="M52 27c0 15-20 31-20 31S12 42 12 27a20 20 0 1 1 40 0Z"/><circle cx="32" cy="27" r="6"/>',
    shield: '<path d="M32 7 53 15v16c0 14-9 22-21 27C20 53 11 45 11 31V15L32 7Z"/><path d="m22 32 7 7 14-16"/>',
    check: '<circle cx="32" cy="32" r="25"/><path d="m19 32 9 9 18-20"/>',
    copy: '<rect x="21" y="19" width="32" height="38" rx="4"/><path d="M43 19v-7H13v36h8"/>',
    bell: '<path d="M14 43h36l-5-7V25a13 13 0 0 0-26 0v11l-5 7Z"/><path d="M25 51a8 8 0 0 0 14 0"/>',
    chart: '<path d="M9 55h48M16 49V33h9v16M29 49V20h9v29M42 49V10h9v39"/><path d="m14 25 13-9 11 5 14-12"/>',
    folder: '<path d="M7 18h20l6 7h24v29H7V18Z"/><path d="M7 25h50"/>',
    plus: '<circle cx="32" cy="32" r="25"/><path d="M32 18v28M18 32h28"/>',
    coin: '<circle cx="32" cy="32" r="25"/><path d="M39 20c-3-3-7-4-11-3-8 1-9 12 0 14l8 2c9 2 8 13 0 15-5 2-11 0-15-3M32 12v40"/>',
    link: '<path d="M25 39 20 44a11 11 0 0 1-16-16l12-12a11 11 0 0 1 16 0M39 25l5-5a11 11 0 0 1 16 16L48 48a11 11 0 0 1-16 0M23 41l18-18"/>',
    sparkle: '<path d="m32 5 6 20 21 7-21 7-6 20-7-20-20-7 20-7 7-20Z"/>',
    lock: '<rect x="12" y="27" width="40" height="30" rx="5"/><path d="M21 27v-8a11 11 0 0 1 22 0v8M32 38v8"/>',
    clipboard: '<rect x="13" y="12" width="38" height="46" rx="5"/><path d="M24 12V8h16v4M22 27h20M22 37h20M22 47h13"/>',
    arrow: '<path d="M8 32h43M38 17l15 15-15 15"/>',
    utensils: '<path d="M17 7v18M10 7v10a7 7 0 0 0 14 0V7M17 25v33M43 7v51M43 7c10 8 10 22 0 29"/>',
    archive: '<path d="M8 12h48v13H8zM13 25h38v32H13zM24 35h16M24 43h16"/>',
    message: '<path d="M10 12h44v34H30L17 56v-10h-7V12Z"/><path d="M19 24h26M19 33h20"/>',
    globe: '<circle cx="32" cy="32" r="25"/><path d="M8 32h48M32 7c8 8 12 16 12 25S40 49 32 57M32 7c-8 8-12 16-12 25s4 17 12 25"/>',
  };
  const shape = shapes[kind];
  if (!shape) throw new Error(`Ikon ilustrasi tidak dikenal: ${kind}`);
  return `${head}${shape}</g>`;
}

function brandMark(x, y, size = 54) {
  return `${box(x, y, size, size, 17, C.green)}
    <path d="M${x + size * 0.28} ${y + size * 0.57}l${size * 0.22} -${size * 0.25} ${size * 0.12} ${size * 0.12} -${size * 0.25} ${size * 0.27}z
    M${x + size * 0.38} ${y + size * 0.65}l-${size * 0.1} ${size * 0.12}M${x + size * 0.62} ${y + size * 0.42}l${size * 0.12} -${size * 0.12}"
      fill="none" stroke="${C.gold}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function statusRow(y, title, subtitle, status, statusFill, statusColor, active = false) {
  return `${box(26, y, 504, 68, 16, active ? "#f6fbf6" : C.white, active ? "#c3e3cb" : C.line, active ? 2 : 1)}
    ${circle(56, y + 34, 18, active ? C.mint : C.blue)}
    ${icon(active ? "check" : "box", 40, y + 18, 32, active ? C.green : "#4681a1")}
    ${t(84, y + 29, title, 15, C.ink, 800)}
    ${t(84, y + 49, subtitle, 10, C.stone, 600)}
    ${pill(405, y + 20, 106, status, statusFill, statusColor, 27)}`;
}

function artFor(visual) {
  switch (visual) {
    case "opening-community":
      return `${t(28, 42, "SATU KEBAIKAN · BANYAK CARA", 12, C.stone, 800)}
        ${circle(280, 191, 94, C.mint)}${circle(280, 191, 71, C.white, 1, "#cfe6d5", 2)}
        ${icon("heart", 247, 158, 66, C.green)}
        ${rule(212, 188, 122, 123, "#94caa4", 4)}${rule(348, 188, 438, 123, "#94caa4", 4)}${rule(280, 267, 280, 326, "#94caa4", 4)}
        ${circle(121, 120, 31, C.blue)}${icon("box", 99, 98, 44, "#36749a")}
        ${circle(439, 120, 31, C.amber)}${icon("clock", 417, 98, 44, "#9b741e")}
        ${circle(280, 353, 31, C.cream)}${icon("sparkle", 258, 331, 44, C.green)}
        ${pill(44, 386, 128, "BARANG", C.blue, "#36749a")}
        ${pill(216, 386, 128, "TENAGA", C.amber, "#9b741e")}
        ${pill(388, 386, 128, "PIKIRAN & DOA", C.mint, C.green)}`;
    case "open-app":
      return `${t(28, 42, "BUKA LANGSUNG DARI HP", 12, C.stone, 800)}
        ${box(48, 76, 464, 250, 25, C.white, "#cddfd1", 2)}
        ${box(48, 76, 464, 48, 25, "#e8f1e9")}
        ${circle(74, 100, 6, "#d98b7f")}${circle(94, 100, 6, C.gold)}${circle(114, 100, 6, "#79b88b")}
        ${box(145, 88, 330, 24, 12, C.white, C.line)}
        ${icon("lock", 155, 92, 16, C.green)}
        ${t(180, 105, "lelang.cgs.my.id", 12, C.green, 800)}
        ${circle(280, 217, 58, C.mint)}${icon("globe", 240, 177, 80, C.green)}
        ${t(280, 305, "Website publik", 15, C.ink, 800, "middle")}
        ${box(69, 351, 422, 52, 18, C.deep)}${icon("arrow", 86, 360, 34, C.white)}
        ${t(297, 384, "Buka di browser · tanpa login", 14, C.white, 800, "middle")}
        ${pill(69, 411, 422, "Tambahkan ke layar utama / Instal · opsional", C.white, C.green, 25)}`;
    case "home":
      return `${t(28, 42, "BERANDA · INFORMASI · AGENDA", 12, C.stone, 800)}
        ${box(30, 68, 500, 168, 22, C.deep)}
        ${pill(52, 87, 88, "KEGIATAN", "#e1f2e5", C.green)}
        ${t(52, 145, "Lihat kegiatan aktif", 24, C.white, 800)}
        ${icon("calendar", 443, 91, 56, "#d8efdd")}
        ${t(52, 178, "Buka kartu untuk jadwal, lokasi, dan detail", 11, "#d8efdd", 600)}
        ${box(30, 259, 500, 123, 20, C.white, C.line, 1.5)}
        ${circle(72, 302, 21, C.mint)}${icon("bell", 50, 280, 44, C.green)}
        ${t(109, 299, "PENGUMUMAN", 10, C.green, 800)}
        ${t(109, 326, "Informasi & agenda terbaru", 17, C.ink, 800)}
        ${t(109, 351, "Jadwal dapat berubah · cek kembali", 11, C.stone, 600)}
        ${pill(30, 397, 155, "PERIKSA INFO TERKINI", C.mint, C.green)}`;
    case "auction-categories":
      return `${t(28, 42, "PILIH BENTUK BANTUAN", 12, C.stone, 800)}
        ${box(24, 77, 158, 296, 21, C.white, C.line, 1.5)}
        ${circle(103, 153, 48, C.mint)}${icon("bag", 71, 121, 64, C.green)}
        ${t(103, 232, "SEMBAKO", 13, C.green, 800, "middle")}
        ${t(103, 261, "Beras · minyak", 11, C.stone, 600, "middle")}
        ${t(103, 281, "gula · kopi · teh", 11, C.stone, 600, "middle")}
        ${pill(43, 319, 120, "KEBUTUHAN", C.mint, C.green, 26)}
        ${box(201, 77, 158, 296, 21, C.white, C.line, 1.5)}
        ${circle(280, 153, 48, C.blue)}${icon("box", 248, 121, 64, "#36749a")}
        ${t(280, 232, "BARANG", 13, "#36749a", 800, "middle")}
        ${t(280, 261, "Perlengkapan", 11, C.stone, 600, "middle")}
        ${t(280, 281, "tikar · kebersihan", 11, C.stone, 600, "middle")}
        ${pill(220, 319, 120, "KEGIATAN", C.blue, "#36749a", 26)}
        ${box(378, 77, 158, 296, 21, C.white, C.line, 1.5)}
        ${circle(457, 153, 48, C.amber)}${icon("utensils", 425, 121, 64, "#9b741e")}
        ${t(457, 232, "TENAGA", 13, "#9b741e", 800, "middle")}
        ${t(457, 261, "Masak · parkir", 11, C.stone, 600, "middle")}
        ${t(457, 281, "angkut · bersih", 11, C.stone, 600, "middle")}
        ${pill(397, 319, 120, "SESUAI WAKTU", C.amber, "#9b741e", 26)}`;
    case "event-and-needs":
      return `${t(28, 42, "DETAIL KEGIATAN", 12, C.stone, 800)}
        ${box(28, 68, 504, 111, 21, C.deep)}
        ${circle(82, 123, 31, "#ffffff", 0.14)}${icon("calendar", 58, 99, 48, "#e5f3e7")}
        ${t(128, 112, "KEGIATAN AKTIF", 10, "#cdebd5", 800)}
        ${t(128, 142, "Cek jadwal & lokasi terbaru", 18, C.white, 800)}
        ${icon("pin", 448, 100, 42, C.gold)}
        ${t(28, 216, "KEBUTUHAN YANG TERSEDIA", 11, C.stone, 800)}
        ${statusRow(230, "Kebutuhan dibuka", "Target dan satuan terlihat di halaman", "DIBUKA", C.blue, "#36749a", true)}
        ${statusRow(309, "Bantuan sebagian", "Dalam proses · baca catatan terbaru", "PROSES", C.amber, "#9b741e")}
        ${pill(28, 389, 206, "PILIH SESUAI KEMAMPUAN", C.mint, C.green)}`;
    case "help-form":
      return `${t(28, 42, "FORMULIR KESANGGUPAN", 12, C.stone, 800)}
        ${box(27, 63, 506, 336, 23, C.white, C.line, 1.5)}
        ${pill(48, 80, 110, "BARANG", C.mint, C.green)}${pill(168, 80, 110, "TENAGA", C.amber, "#9b741e")}
        ${t(48, 144, "Nama panggilan", 12, C.stone, 700)}${box(48, 154, 464, 36, 10, C.pale, C.line)}
        ${t(48, 222, "Jumlah barang / waktu tersedia", 12, C.stone, 700)}${box(48, 232, 464, 36, 10, C.pale, C.line)}
        ${t(48, 300, "Nomor WhatsApp untuk panitia", 12, C.stone, 700)}${box(48, 310, 464, 36, 10, C.pale, C.line)}
        ${icon("clipboard", 443, 82, 45, C.green)}
        ${box(48, 356, 464, 30, 15, C.green)}${t(280, 376, "Periksa sebelum mengirim", 12, C.white, 800, "middle")}
        ${t(280, 416, "Bantuan sebagian / patungan diperbolehkan", 10, C.stone, 600, "middle")}`;
    case "privacy-and-submit":
      return `${t(28, 42, "PILIH CARA NAMA DITAMPILKAN", 12, C.stone, 800)}
        ${box(28, 72, 334, 317, 22, C.white, C.line, 1.5)}
        ${pill(50, 90, 156, "CATATAN PUBLIK", C.mint, C.green)}
        ${circle(65, 159, 9, C.white, 1, C.green, 3)}${circle(65, 159, 4, C.green)}${t(89, 164, "Nama panggilan", 14, C.ink, 700)}
        ${circle(65, 214, 9, C.white, 1, "#a9b7ae", 2)}${t(89, 219, "Hamba Allah", 14, C.ink, 700)}
        ${circle(65, 269, 9, C.white, 1, "#a9b7ae", 2)}${t(89, 274, "Tanpa nama", 14, C.ink, 700)}
        ${rule(50, 302, 336, 302)}${icon("lock", 52, 322, 30, C.green)}${t(93, 343, "Nomor WA hanya untuk panitia", 11, C.stone, 700)}
        ${circle(445, 179, 72, C.mint)}${icon("shield", 397, 131, 96, C.green)}
        ${t(445, 282, "PRIVASI", 12, C.green, 800, "middle")}
        ${box(378, 313, 132, 49, 20, C.deep)}${t(444, 344, "KIRIM", 14, C.white, 800, "middle")}
        ${t(444, 387, "Tunggu tanda berhasil", 10, C.stone, 600, "middle")}`;
    case "receipt-code":
      return `${t(28, 42, "PENGAJUAN BERHASIL", 12, C.stone, 800)}
        ${circle(280, 117, 45, C.mint)}${icon("check", 247, 84, 66, C.green)}
        ${t(280, 190, "Simpan kode pelacakan", 20, C.ink, 800, "middle")}
        ${t(280, 215, "Kode pribadi · jangan dibagikan", 11, C.stone, 600, "middle")}
        ${box(64, 245, 432, 97, 20, C.white, "#cfe2d3", 2)}
        ${pill(83, 261, 89, "KODE CGT", C.mint, C.green)}
        ${t(280, 322, "CGT · ••••••", 29, C.deep, 800, "middle", 'letter-spacing="2"')}
        ${box(69, 359, 194, 43, 18, C.blue)}${icon("copy", 87, 366, 30, "#36749a")}${t(173, 386, "Salin / catat", 12, "#36749a", 800, "middle")}
        ${box(297, 359, 194, 43, 18, C.green)}${icon("arrow", 315, 365, 30, C.white)}${t(414, 386, "Lacak bantuan", 12, C.white, 800, "middle")}`;
    case "track-status":
      return `${t(28, 42, "LACAK BANTUAN SAYA", 12, C.stone, 800)}
        ${box(38, 66, 484, 56, 17, C.white, C.line, 1.5)}${icon("clipboard", 53, 75, 38, C.green)}
        ${t(109, 102, "Masukkan kode CGT pribadi", 12, C.stone, 700)}
        ${box(363, 77, 139, 34, 17, C.mint)}${t(432, 99, "PERIKSA", 10, C.green, 800, "middle")}
        ${pill(38, 133, 108, "DIBUKA", C.blue, "#36749a", 24)}
        ${pill(158, 133, 108, "PROSES", C.amber, "#9b741e", 24)}
        ${pill(278, 133, 108, "TERPENUHI", C.mint, C.green, 24)}
        ${pill(398, 133, 108, "DITUTUP", C.cream, C.stone, 24)}
        ${rule(103, 185, 103, 343, "#b8d8c0", 5)}
        ${circle(103, 198, 15, C.green)}${icon("check", 92, 187, 22, C.white)}
        ${circle(103, 266, 15, C.gold)}${circle(103, 334, 15, C.white, 1, "#b8c8bc", 3)}
        ${t(139, 194, "Pengajuan dikirim", 14, C.ink, 800)}${t(139, 214, "Menunggu tinjauan / disetujui", 10, C.stone, 600)}
        ${t(139, 262, "Diverifikasi panitia", 14, C.ink, 800)}${t(139, 282, "Komitmen ≠ bantuan diterima", 10, C.stone, 600)}
        ${t(139, 330, "Penerimaan dicatat", 14, C.ink, 800)}${t(139, 350, "Koordinasikan penyerahan", 10, C.stone, 600)}
        ${pill(38, 378, 484, "PERIKSA CATATAN TERBARU DI HALAMAN LACAK", C.mint, C.green, 25)}`;
    case "handover":
      return `${t(28, 42, "WAKTU · LOKASI · KESEPAKATAN", 12, C.stone, 800)}
        ${circle(130, 177, 72, C.mint)}${icon("box", 82, 129, 96, C.green)}
        ${circle(427, 177, 72, C.blue)}${icon("pin", 379, 129, 96, "#36749a")}
        ${rule(218, 177, 338, 177, C.gold, 6, "11 12")}${icon("arrow", 259, 151, 46, C.gold)}
        ${t(130, 276, "BARANG / BANTUAN", 12, C.green, 800, "middle")}
        ${t(427, 276, "LOKASI PENYERAHAN", 12, "#36749a", 800, "middle")}
        ${box(42, 320, 476, 78, 19, C.white, C.line, 1.5)}${icon("calendar", 61, 337, 45, C.green)}
        ${t(123, 351, "Datang sesuai jadwal", 15, C.ink, 800)}${t(123, 375, "Jika rencana berubah, hubungi panitia", 11, C.stone, 600)}`;
    case "proposal":
      return `${t(28, 42, "USULAN KEBUTUHAN BARU", 12, C.stone, 800)}
        ${box(30, 67, 358, 326, 22, C.white, C.line, 1.5)}
        ${pill(51, 84, 116, "FORM USULAN", C.mint, C.green)}
        ${icon("plus", 321, 79, 44, C.green)}
        ${t(51, 158, "Nama kebutuhan", 11, C.stone, 700)}${box(51, 168, 313, 38, 10, C.pale, C.line)}
        ${t(51, 237, "Kategori / satuan", 11, C.stone, 700)}${box(51, 247, 313, 38, 10, C.pale, C.line)}
        ${t(51, 316, "Keterangan untuk panitia", 11, C.stone, 700)}${box(51, 326, 313, 45, 10, C.pale, C.line)}
        ${box(412, 102, 118, 212, 20, C.amber)}${circle(471, 157, 31, C.white)}${icon("clipboard", 449, 135, 44, "#9b741e")}
        ${t(471, 218, "DITINJAU", 12, "#9b741e", 800, "middle")}${t(471, 243, "oleh panitia", 10, C.stone, 600, "middle")}
        ${rule(395, 201, 412, 201, C.gold, 4)}
        ${pill(411, 336, 120, "BELUM RESMI", C.amber, "#9b741e", 26)}`;
    case "information-and-archive":
      return `${t(28, 42, "PENGUMUMAN · RIWAYAT · REKAP", 12, C.stone, 800)}
        ${box(26, 72, 246, 282, 22, C.white, C.line, 1.5)}
        ${circle(149, 131, 43, C.mint)}${icon("bell", 119, 101, 60, C.green)}
        ${t(149, 210, "INFORMASI & AGENDA", 12, C.green, 800, "middle")}
        ${rule(52, 231, 246, 231)}${t(52, 260, "Jadwal kegiatan", 12, C.ink, 700)}
        ${t(52, 285, "Pengumuman terbaru", 11, C.stone, 600)}${pill(52, 311, 142, "BUKA INFORMASI", C.mint, C.green, 26)}
        ${box(288, 72, 246, 282, 22, C.white, C.line, 1.5)}
        ${circle(411, 131, 43, C.blue)}${icon("archive", 381, 101, 60, "#36749a")}
        ${t(411, 210, "RIWAYAT & ARSIP", 12, "#36749a", 800, "middle")}
        ${rule(314, 231, 508, 231)}${icon("chart", 322, 247, 49, "#36749a")}
        ${t(387, 271, "Dokumentasi", 11, C.ink, 700)}${t(387, 293, "Rekap publik", 11, C.stone, 600)}
        ${pill(314, 311, 168, "TANPA LOGIN", C.blue, "#36749a", 26)}`;
    case "notifications":
      return `${t(28, 42, "ATUR PEMBERITAHUAN DI HP", 12, C.stone, 800)}
        ${box(70, 70, 252, 328, 29, "#163d2f")}${box(82, 82, 228, 304, 21, C.white)}
        ${box(148, 89, 96, 7, 4, "#163d2f")}
        ${t(104, 134, "PENGATURAN", 11, C.stone, 800)}
        ${box(99, 153, 194, 82, 16, C.pale)}${circle(128, 192, 20, C.mint)}${icon("bell", 114, 178, 28, C.green)}
        ${t(158, 187, "Kabar kegiatan", 11, C.ink, 800)}${t(158, 207, "Notifikasi browser", 9, C.stone, 600)}
        ${box(258, 170, 25, 14, 7, C.green)}${circle(275, 177, 5, C.white)}
        ${box(99, 247, 194, 80, 16, C.white, C.line)}${t(114, 275, "Izin perangkat", 11, C.ink, 800)}${t(114, 296, "Pilih sesuai keinginan", 9, C.stone, 600)}
        ${box(258, 267, 25, 14, 7, "#c7d1ca")}${circle(266, 274, 5, C.white)}
        ${box(345, 113, 170, 118, 18, C.white, C.line, 1.5)}${circle(374, 143, 15, C.mint)}${icon("bell", 363, 132, 22, C.green)}
        ${t(397, 144, "PEMBARUAN", 9, C.green, 800)}${t(365, 176, "Info kegiatan", 12, C.ink, 800)}${t(365, 198, "Cek izin bila tak muncul", 9, C.stone, 600)}
        ${rule(322, 201, 345, 177, C.gold, 3)}${pill(345, 261, 170, "IZINKAN HANYA JIKA MAU", C.amber, "#9b741e", 28)}`;
    case "infaq-dana":
      return `${t(28, 42, "BUKA HALAMAN RESMI TERLEBIH DAHULU", 12, C.stone, 800)}
        ${box(32, 71, 494, 120, 22, C.amber, "#ead9ae", 1.5)}
        ${circle(92, 131, 36, C.white)}${icon("coin", 65, 104, 54, "#9b741e")}
        ${t(145, 117, "INFAQ DANA", 18, C.ink, 800)}${t(145, 142, "Jalur bantuan terpisah", 11, C.stone, 600)}
        ${pill(145, 154, 105, "SUKARELA", "#f9edce", "#8f650f", 25)}
        ${box(32, 213, 494, 113, 18, C.white, C.line, 1.5)}
        ${circle(70, 269, 21, C.mint)}${t(70, 275, "1", 13, C.green, 800, "middle")}
        ${t(108, 262, "Baca rekening pada halaman resmi", 14, C.ink, 800)}${t(108, 285, "Pastikan rincian terbaru sebelum transfer", 10, C.stone, 600)}
        ${rule(70, 291, 70, 331, "#b8d8c0", 3)}
        ${box(32, 342, 494, 56, 16, C.green)}${icon("message", 48, 351, 38, C.white)}${t(291, 377, "Konfirmasi via WhatsApp · tunggu pemeriksaan", 11, C.white, 800, "middle")}`;
    case "contacts":
      return `${t(28, 42, "PENGURUS · MAJELIS · KONTAK WILAYAH", 12, C.stone, 800)}
        ${box(28, 68, 504, 65, 18, C.deep)}${brandMark(43, 77, 47)}
        ${t(105, 93, "KORWIL CIGATAS · MAJELIS PUSAT", 11, C.white, 800)}
        ${t(105, 115, "Ketua Julian · Bendahara Jono Sujono", 10, "#d7ecdc", 700)}
        ${t(105, 129, "Sekretaris Zainal Arifin", 9, "#d7ecdc", 600)}
        ${box(28, 146, 504, 53, 14, C.white, C.line, 1.5)}${circle(59, 172, 17, C.mint)}${t(59, 176, "MP", 9, C.green, 800, "middle")}
        ${t(88, 177, "Majelis Pusat · H. Aris Risnandi", 12, C.ink, 800)}${pill(416, 157, 98, "WHATSAPP", "#e2f6e8", C.green, 30)}
        ${box(28, 207, 504, 53, 14, C.white, C.line, 1.5)}${circle(59, 233, 17, C.blue)}${t(59, 237, "CI", 9, "#36749a", 800, "middle")}
        ${t(88, 238, "Ciamis · Asep Hidayat / Aep Saepuloh", 11, C.ink, 800)}${pill(416, 218, 98, "WHATSAPP", "#e2f6e8", C.green, 30)}
        ${box(28, 268, 504, 53, 14, C.white, C.line, 1.5)}${circle(59, 294, 17, C.amber)}${t(59, 298, "GA", 9, "#9b741e", 800, "middle")}
        ${t(88, 299, "Garut · Dedi / Adi · Enur / Pian", 11, C.ink, 800)}${pill(416, 279, 98, "WHATSAPP", "#e2f6e8", C.green, 30)}
        ${box(28, 329, 504, 53, 14, C.white, C.line, 1.5)}${circle(59, 355, 17, C.cream)}${t(59, 359, "TS", 9, C.green, 800, "middle")}
        ${t(88, 360, "Tasikmalaya · Cineam · Ade Nurman", 11, C.ink, 800)}${pill(416, 340, 98, "WHATSAPP", "#e2f6e8", C.green, 30)}
        ${t(280, 407, "Pilih wilayah pada menu Narahubung · cek nomor terbaru", 9, C.stone, 700, "middle")}`;
    case "closing-community":
      return `${circle(280, 200, 145, C.mint)}${circle(280, 200, 113, C.white, 1, "#d4e8d8", 3)}
        ${icon("heart", 232, 152, 96, C.green)}
        ${circle(128, 115, 31, C.blue)}${icon("box", 107, 94, 42, "#36749a")}
        ${circle(433, 117, 31, C.amber)}${icon("clock", 412, 96, 42, "#9b741e")}
        ${circle(139, 300, 25, C.cream)}${icon("sparkle", 122, 283, 34, C.green)}
        ${circle(422, 305, 25, C.blue)}${icon("calendar", 405, 288, 34, "#36749a")}
        ${t(280, 378, "Satu Kepedulian, Banyak Kebaikan", 17, C.deep, 800, "middle")}
        ${pill(159, 394, 242, "HAYU BABARENGAN DINA KAHADÉAN", C.green, C.white, 28)}`;
    default:
      throw new Error(`Ilustrasi vektor belum disiapkan untuk adegan: ${visual}`);
  }
}

function wrap(value, maxChars) {
  const words = String(value).split(/\s+/);
  const lines = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > maxChars && current) {
      lines.push(current);
      current = word;
    } else current = next;
  }
  if (current) lines.push(current);
  return lines;
}

function sceneSvg(scene, index) {
  const number = String(index + 1).padStart(2, "0");
  const meta = SCENE_META[scene.visual];
  if (!meta) throw new Error(`Ringkasan adegan belum tersedia: ${scene.visual}`);
  const titleLines = wrap(scene.title, 22);
  const title = titleLines.map((value, lineIndex) => t(80, 280 + lineIndex * 52, value, 39, C.deep, 800)).join("");
  const summaryLines = wrap(meta.summary, 37);
  const summaryY = Math.max(436, 280 + titleLines.length * 52 + 22);
  const summary = summaryLines.map((value, lineIndex) => t(83, summaryY + lineIndex * 23, value, 15, C.stone, 600)).join("");
  const footerY = 667;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f7faf5"/><stop offset=".58" stop-color="#f8f5ec"/><stop offset="1" stop-color="#e7f1e8"/></linearGradient>
      <radialGradient id="softGlow"><stop stop-color="#ffffff" stop-opacity=".95"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
      <filter id="cardShadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="13" stdDeviation="17" flood-color="#0a5636" flood-opacity=".12"/></filter>
    </defs>
    <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#bg)"/>
    <circle cx="102" cy="518" r="250" fill="url(#softGlow)"/>
    <circle cx="1212" cy="92" r="224" fill="#d8eadb" fill-opacity=".42"/>
    <circle cx="24" cy="75" r="7" fill="${C.gold}"/><circle cx="50" cy="75" r="7" fill="${C.green}"/><circle cx="76" cy="75" r="7" fill="#93c69d"/>
    ${brandMark(82, 55, 55)}
    ${t(150, 80, "LELANG KEBAIKAN", 15, C.deep, 800)}
    ${t(150, 102, "CIGATAS · KORWIL", 10, C.stone, 700, "start", 'letter-spacing="1.4"')}
    ${pill(1073, 68, 129, `ADEGAN ${number} / 16`, C.white, C.green, 33)}
    ${t(83, 204, meta.kicker, 11, C.green, 800, "start", 'letter-spacing="1.25"')}
    ${title}
    ${summary}
    ${box(80, 570, 472, 48, 17, C.white, "#e2ebe3", 1)}
    ${icon("heart", 95, 580, 27, C.green)}
    ${t(133, 600, "Sukarela · sesuai kemampuan · tanpa paksaan", 11, C.deep, 700)}
    <g filter="url(#cardShadow)">${box(607, 143, 608, 489, 31, C.white, "#dbe8dd", 1.5)}</g>
    ${box(625, 160, 572, 455, 25, C.pale)}
    ${circle(1128, 197, 75, "#ffffff", 0.48)}
    <g transform="translate(645 170)">${artFor(scene.visual)}</g>
    ${rule(81, 647, 1198, 647, "#dce8dd", 1)}
    ${t(82, footerY, "HAYU BABARENGAN DINA KAHADÉAN", 10, C.green, 800, "start", 'letter-spacing="1.3"')}
    ${t(1198, footerY, "ILUSTRASI VEKTOR · TANPA FOTO ORANG", 9, C.stone, 700, "end", 'letter-spacing="1"')}
  </svg>`;
}

if (DATA.scenes.length !== 16) {
  throw new Error(`Panduan harus berisi 16 adegan; ditemukan ${DATA.scenes.length}.`);
}
await fs.mkdir(OUT, { recursive: true });
await fs.mkdir(ART_OUT, { recursive: true });

for (const [index, scene] of DATA.scenes.entries()) {
  const number = String(index + 1).padStart(2, "0");
  const svg = sceneSvg(scene, index);
  const image = await sharp(Buffer.from(svg)).webp({ quality: 88, effort: 6 }).toBuffer();
  const scenePath = path.join(OUT, `scene-${number}.webp`);
  const publicPath = path.join(ART_OUT, `video-scene-${number}.webp`);
  await Promise.all([fs.writeFile(scenePath, image), fs.writeFile(publicPath, image)]);
  console.log(`Generated ${publicPath}`);
}

console.log(`Generated 16 illustrated scenes in ${OUT} and ${ART_OUT}`);
