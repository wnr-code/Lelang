import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const ffmpeg = process.env.FFMPEG_PATH || "ffmpeg";
const audioPath = path.resolve("public/audio/tutorial-pengguna-id.mp3");
const videoPath = path.resolve("public/videos/panduan-lelang-kebaikan.mp4");
const sceneDir = path.join(os.tmpdir(), "lelang-tutorial-video-scenes");
const contentPath = path.resolve("src/lib/tutorial-video-scenes.json");
const mobileVideoPath = path.resolve("scripts/video-assets/tutorial-mobile-screen.webm");
const mobileMetadataPath = path.resolve("scripts/video-assets/tutorial-mobile-screen.json");
const content = JSON.parse(await fs.readFile(contentPath, "utf8"));
const scenes = content.scenes;
const liveMobileScenes = new Set([1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13]);
const contactScenes = new Set([14, 15]);

function run(args) {
  const result = spawnSync(ffmpeg, args, { encoding: "utf8" });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`ffmpeg gagal (${result.status}):\n${result.stderr || result.stdout}`);
  }
  return result.stderr || result.stdout || "";
}

function durationOf(filePath) {
  const output = run(["-hide_banner", "-i", filePath, "-f", "null", "-"]);
  const match = output.match(/Duration:\s*(\d+):(\d+):([\d.]+)/);
  if (!match) throw new Error(`Durasi media tidak ditemukan: ${filePath}`);
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
}

function timeExpression(ranges) {
  if (!ranges.length) return "0";
  return ranges.map(({ start, end }) => `between(t,${start.toFixed(3)},${end.toFixed(3)})`).join("+");
}

if (scenes.length !== 16) throw new Error(`Panduan harus berisi 16 adegan; ditemukan ${scenes.length}.`);
await fs.access(audioPath);
for (let i = 0; i < scenes.length; i++) {
  await fs.access(path.join(sceneDir, `scene-${String(i + 1).padStart(2, "0")}.webp`));
}
const stagePath = path.join(sceneDir, "mobile-stage.png");
const contactStagePath = path.join(sceneDir, "mobile-contact-stage.png");
const maskPath = path.join(sceneDir, "mobile-screen-mask.png");
await Promise.all([fs.access(stagePath), fs.access(contactStagePath), fs.access(maskPath)]);
await Promise.all([fs.access(mobileVideoPath), fs.access(mobileMetadataPath)]);

const mobileMetadata = JSON.parse(await fs.readFile(mobileMetadataPath, "utf8"));
if (mobileMetadata.readOnly !== true) throw new Error("Rekaman layar harus berasal dari sesi baca-saja.");
const totalSeconds = durationOf(audioPath);
if (totalSeconds < 7 * 60 || totalSeconds > 9 * 60) {
  throw new Error(`Durasi suara ${totalSeconds.toFixed(1)} detik di luar sasaran 7–9 menit.`);
}
if (Math.abs(Number(mobileMetadata.intendedDurationSeconds) - totalSeconds) > 1) {
  throw new Error("Rekaman layar belum memakai durasi penuh narasi; jalankan ulang dengan TUTORIAL_TIME_SCALE=1.");
}
const preRollSeconds = Number(mobileMetadata.preRollSeconds);
if (!Number.isFinite(preRollSeconds) || preRollSeconds < 0) {
  throw new Error("Metadata pra-mulai rekaman tidak valid.");
}
const recordedSeconds = durationOf(mobileVideoPath);
if (recordedSeconds < totalSeconds + preRollSeconds - 3) {
  throw new Error(`Rekaman layar terlalu pendek (${recordedSeconds.toFixed(1)} dtk) untuk narasi ${totalSeconds.toFixed(1)} dtk.`);
}

const totalWeight = scenes.reduce((sum, scene) => sum + scene.narration.length, 0);
const sceneRanges = [];
const inputArgs = [];
const baseFilters = [];
let cursor = 0;
for (let i = 0; i < scenes.length; i++) {
  const duration = i === scenes.length - 1
    ? totalSeconds - cursor
    : totalSeconds * scenes[i].narration.length / totalWeight;
  const start = cursor;
  cursor += duration;
  sceneRanges.push({ index: i, start, end: cursor, duration });

  const imagePath = contactScenes.has(i)
    ? contactStagePath
    : liveMobileScenes.has(i)
      ? stagePath
      : path.join(sceneDir, `scene-${String(i + 1).padStart(2, "0")}.webp`);
  inputArgs.push("-loop", "1", "-framerate", "25", "-t", duration.toFixed(3), "-i", imagePath);
  baseFilters.push(
    `[${i}:v]trim=duration=${duration.toFixed(3)},setpts=PTS-STARTPTS,fps=25,scale=1280:720:flags=lanczos,format=yuv420p[bg${i}]`,
  );
}

const audioInputIndex = scenes.length;
const mobileInputIndex = audioInputIndex + 1;
const maskInputIndex = mobileInputIndex + 1;
inputArgs.push("-i", audioPath, "-ss", preRollSeconds.toFixed(3), "-i", mobileVideoPath);
inputArgs.push("-loop", "1", "-framerate", "25", "-i", maskPath);

const mainRanges = sceneRanges.filter(({ index }) => liveMobileScenes.has(index));
const contactRanges = sceneRanges.filter(({ index }) => contactScenes.has(index));
const filterGraph = [
  ...baseFilters,
  `${sceneRanges.map(({ index }) => `[bg${index}]`).join("")}concat=n=${scenes.length}:v=1:a=0[base]`,
  `[${mobileInputIndex}:v]setpts=PTS-STARTPTS,fps=25,scale=408:680:flags=lanczos,format=rgb24[screenrgb]`,
  `[${maskInputIndex}:v]format=gray,scale=408:680,trim=duration=${totalSeconds.toFixed(3)},setpts=PTS-STARTPTS[screenmask]`,
  "[screenrgb][screenmask]alphamerge,split=2[mainScreen][contactScreen]",
  `[base][mainScreen]overlay=x=436:y=20:enable='${timeExpression(mainRanges)}':eof_action=repeat[main]`,
  `[main][contactScreen]overlay=x=708:y=20:enable='${timeExpression(contactRanges)}':eof_action=repeat[outv]`,
].join(";");

run([
  "-y",
  "-hide_banner",
  "-loglevel", "error",
  ...inputArgs,
  "-filter_complex", filterGraph,
  "-map", "[outv]",
  "-map", `${audioInputIndex}:a:0`,
  "-t", totalSeconds.toFixed(3),
  "-c:v", "libx264",
  "-preset", "veryfast",
  "-crf", "25",
  "-c:a", "aac",
  "-b:a", "96k",
  "-ar", "44100",
  "-ac", "1",
  "-shortest",
  "-movflags", "+faststart",
  "-metadata", "title=LELANG KEBAIKAN CIGATAS — Panduan Lengkap",
  videoPath,
]);

console.log(`Built ${videoPath} (${(totalSeconds / 60).toFixed(1)} min, 16 scenes, live mobile screen, no subtitles)`);
