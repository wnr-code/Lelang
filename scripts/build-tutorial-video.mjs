import fs from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";

const ffmpeg = process.env.FFMPEG_PATH || "ffmpeg";
const audioPath = path.resolve("public/audio/tutorial-pengguna-id.mp3");
const outputDir = path.resolve("public/videos");
const videoPath = path.join(outputDir, "panduan-lelang-kebaikan.mp4");
const vttPath = path.join(outputDir, "panduan-lelang-id.vtt");
const concatPath = path.join(outputDir, "tutorial-slides.ffconcat");
const imageDir = path.resolve("public/images/tutorial");

const segments = [
  "Assalamu’alaikum. Selamat datang di Lelang Kebaikan Cigatas. Anggota bisa ikut tanpa membuat akun. Buka tautan aplikasi dari WhatsApp atau ketik alamatnya di browser.",
  "Dari beranda, tekan menu Lelang di navigasi bawah atau tombol Jelajahi Kegiatan.",
  "Pilih kegiatan yang aktif. Contoh saat ini, Liqo Akbar. Baca tanggal, lokasi, dan progresnya, lalu ketuk kartu kegiatan.",
  "Pada daftar kebutuhan, cari status Dibuka atau Dalam proses. Misalnya Tisu Makan dan Tisu Halus. Tekan Ikut Lelang.",
  "Untuk barang, isi nama panggilan, pilih cara nama ditampilkan, lalu tulis jumlah dan satuannya. Kamu boleh membantu sebagian atau patungan. Untuk bantuan tenaga, tulis hari dan jam ketersediaan; jumlah orang bersifat opsional.",
  "Isi nomor WhatsApp agar panitia dapat menghubungi, lalu tekan Kirim Pengajuan. Simpan kode CGT yang muncul; resi juga otomatis tersimpan di perangkat.",
  "Buka Lacak Bantuan untuk memantau status. Kesediaan menunggu keputusan panitia dan baru dihitung diterima setelah diverifikasi. Jika kebutuhan belum tersedia, tekan Usulkan Item Baru dan tunggu tinjauan panitia.",
  "Di halaman kegiatan kamu juga bisa konfirmasi hadir, membagikan tautan, dan melihat rekap. Buka Informasi untuk agenda dan Pengaturan untuk notifikasi. Untuk berbagi dana, pilih Infaq Dana, transfer sesuai petunjuk, lalu konfirmasi melalui WhatsApp. Semoga kebaikan ini bermanfaat. Wassalamu’alaikum.",
];

const slideFiles = [
  "step-01-beranda.webp",
  "step-02-menu-lelang.webp",
  "step-03-kegiatan.webp",
  "step-04-kebutuhan.webp",
  "step-05-formulir.webp",
  "step-06-kode-lacak.webp",
  "step-07-pantau.webp",
  "step-08-fitur-lain.webp",
];

function run(args) {
  const result = spawnSync(ffmpeg, args, { encoding: "utf8" });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`ffmpeg gagal (${result.status}):\n${result.stderr || result.stdout}`);
  }
  return result.stderr || result.stdout || "";
}

function secondsFromFfmpegInfo() {
  const output = run(["-hide_banner", "-i", audioPath, "-f", "null", "-"]);
  const match = output.match(/Duration:\s*(\d+):(\d+):([\d.]+)/);
  if (!match) throw new Error("Durasi audio tidak ditemukan dari ffmpeg.");
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
}

function stamp(value) {
  const milliseconds = Math.max(0, Math.round(value * 1000));
  const hours = Math.floor(milliseconds / 3_600_000);
  const minutes = Math.floor((milliseconds % 3_600_000) / 60_000);
  const seconds = Math.floor((milliseconds % 60_000) / 1000);
  const millis = milliseconds % 1000;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(millis).padStart(3, "0")}`;
}

function escapeConcatPath(value) {
  return value.replaceAll("'", "'\\''");
}

await fs.mkdir(outputDir, { recursive: true });
await fs.access(audioPath);
for (const file of slideFiles) await fs.access(path.join(imageDir, file));

const totalSeconds = secondsFromFfmpegInfo();
const totalWeight = segments.reduce((sum, segment) => sum + segment.length, 0);
let cursor = 0;
const durations = segments.map((segment, index) => {
  const duration = index === segments.length - 1
    ? totalSeconds - cursor
    : totalSeconds * segment.length / totalWeight;
  cursor += duration;
  return duration;
});

let concat = "ffconcat version 1.0\n";
let vtt = "WEBVTT\n\n";
cursor = 0;
for (const [index, file] of slideFiles.entries()) {
  const fullPath = path.join(imageDir, file);
  concat += `file '${escapeConcatPath(fullPath)}'\n`;
  concat += `duration ${durations[index].toFixed(3)}\n`;
  const start = cursor;
  const end = cursor + durations[index];
  const caption = segments[index].replaceAll("&", "dan");
  vtt += `${index + 1}\n${stamp(start)} --> ${stamp(end)} line:88%\n${caption}\n\n`;
  cursor = end;
}
// Concat demuxer needs the final still repeated for its declared duration.
concat += `file '${escapeConcatPath(path.join(imageDir, slideFiles.at(-1)))}'\n`;
await fs.writeFile(concatPath, concat, "utf8");
await fs.writeFile(vttPath, `${vtt.trimEnd()}\n`, "utf8");

run([
  "-y",
  "-hide_banner",
  "-loglevel", "error",
  "-safe", "0",
  "-f", "concat",
  "-i", concatPath,
  "-i", audioPath,
  "-map", "0:v:0",
  "-map", "1:a:0",
  "-vf", "fps=25,format=yuv420p",
  "-c:v", "libx264",
  "-preset", "veryfast",
  "-tune", "stillimage",
  "-crf", "27",
  "-c:a", "aac",
  "-b:a", "96k",
  "-ar", "44100",
  "-shortest",
  "-movflags", "+faststart",
  videoPath,
]);

await fs.unlink(concatPath);
console.log(`Built ${videoPath} (${totalSeconds.toFixed(1)} sec)`);
console.log(`Wrote ${vttPath}`);
