import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const ffmpeg = process.env.FFMPEG_PATH || "ffmpeg";
const audioPath = path.resolve("public/audio/tutorial-pengguna-id.mp3");
const videoPath = path.resolve("public/videos/panduan-lelang-kebaikan.mp4");
const sceneDir = path.join(os.tmpdir(), "lelang-tutorial-video-scenes");
const contentPath = path.resolve("src/lib/tutorial-video-scenes.json");
const timelinePath = path.resolve("src/lib/tutorial-video-timeline.json");
const content = JSON.parse(await fs.readFile(contentPath, "utf8"));
const scenes = content.scenes;

function run(args, { capture = false } = {}) {
  const result = spawnSync(ffmpeg, args, {
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`ffmpeg gagal (${result.status}):\n${result.stderr || result.stdout}`);
  }
  return capture ? `${result.stdout || ""}\n${result.stderr || ""}` : result.stderr || result.stdout || "";
}

function durationOf(filePath) {
  const output = run(["-hide_banner", "-i", filePath, "-f", "null", "-"], { capture: true });
  const match = output.match(/Duration:\s*(\d+):(\d+):([\d.]+)/);
  if (!match) throw new Error(`Durasi media tidak ditemukan: ${filePath}`);
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
}

function findSpeechPauses(filePath, totalSeconds) {
  const output = run([
    "-hide_banner",
    "-i", filePath,
    "-af", "silencedetect=noise=-35dB:d=0.18",
    "-f", "null", "-",
  ], { capture: true });
  const pauses = [];
  let start = null;
  for (const line of output.split(/\r?\n/)) {
    const startMatch = line.match(/silence_start:\s*([\d.]+)/);
    if (startMatch) start = Number(startMatch[1]);
    const endMatch = line.match(/silence_end:\s*([\d.]+)\s*\|\s*silence_duration:\s*([\d.]+)/);
    if (endMatch && start !== null) {
      const end = Number(endMatch[1]);
      const duration = Number(endMatch[2]);
      const midpoint = (start + end) / 2;
      if (duration >= 0.18 && midpoint > 1 && midpoint < totalSeconds - 1) {
        pauses.push({ start, end, midpoint, duration });
      }
      start = null;
    }
  }
  return pauses;
}

function buildSceneTimeline(totalSeconds, pauses) {
  const totalWeight = scenes.reduce((sum, scene) => sum + scene.narration.length, 0);
  const boundaries = [0];
  let cumulativeWeight = 0;
  for (let index = 0; index < scenes.length - 1; index++) {
    cumulativeWeight += scenes[index].narration.length;
    const expected = totalSeconds * cumulativeWeight / totalWeight;
    const previous = boundaries.at(-1);
    const remainingScenes = scenes.length - index - 1;
    const latestAllowed = totalSeconds - remainingScenes * 5;
    const nearest = pauses
      .filter((pause) => pause.midpoint > previous + 5 && pause.midpoint < latestAllowed)
      .sort((a, b) => Math.abs(a.midpoint - expected) - Math.abs(b.midpoint - expected))[0];
    const withinWindow = nearest && Math.abs(nearest.midpoint - expected) <= 4.5;
    const seconds = withinWindow ? nearest.midpoint : expected;
    boundaries.push(seconds);
    console.log(
      `Adegan ${String(index + 1).padStart(2, "0")} → ${String(index + 2).padStart(2, "0")}: ` +
      `${seconds.toFixed(2)} dtk (${withinWindow ? `jeda suara, selisih ${Math.abs(nearest.midpoint - expected).toFixed(2)} dtk` : "proporsi narasi"})`,
    );
  }
  boundaries.push(totalSeconds);

  const ranges = scenes.map((scene, index) => {
    const startSeconds = boundaries[index];
    const endSeconds = boundaries[index + 1];
    const durationSeconds = endSeconds - startSeconds;
    if (!Number.isFinite(durationSeconds) || durationSeconds < 5) {
      throw new Error(`Durasi adegan ${index + 1} tidak valid (${durationSeconds.toFixed(2)} dtk).`);
    }
    return {
      index,
      title: scene.title,
      startSeconds: Number(startSeconds.toFixed(3)),
      endSeconds: Number(endSeconds.toFixed(3)),
      durationSeconds: Number(durationSeconds.toFixed(3)),
    };
  });
  return {
    durationSeconds: Number(totalSeconds.toFixed(3)),
    alignment: "Batas adegan diselaraskan ke jeda narasi terdekat; proporsi panjang naskah sebagai cadangan.",
    scenes: ranges,
  };
}

if (scenes.length !== 16) throw new Error(`Panduan harus berisi 16 adegan; ditemukan ${scenes.length}.`);
await fs.access(audioPath);
for (let index = 0; index < scenes.length; index++) {
  await fs.access(path.join(sceneDir, `scene-${String(index + 1).padStart(2, "0")}.webp`));
  await fs.access(path.resolve(`public/images/tutorial/video-scene-${String(index + 1).padStart(2, "0")}.webp`));
}

const totalSeconds = durationOf(audioPath);
if (totalSeconds < 7 * 60 || totalSeconds > 9 * 60) {
  throw new Error(`Durasi suara ${totalSeconds.toFixed(1)} detik di luar sasaran 7–9 menit.`);
}
const pauses = findSpeechPauses(audioPath, totalSeconds);
const timeline = buildSceneTimeline(totalSeconds, pauses);

const inputArgs = [];
const baseFilters = [];
for (const { index, durationSeconds } of timeline.scenes) {
  const imagePath = path.join(sceneDir, `scene-${String(index + 1).padStart(2, "0")}.webp`);
  inputArgs.push("-loop", "1", "-framerate", "25", "-t", durationSeconds.toFixed(3), "-i", imagePath);
  baseFilters.push(
    `[${index}:v]scale=1408:792:flags=lanczos,` +
      `zoompan=z='min(zoom+0.00007,1.075)':` +
      `x='(iw-iw/zoom)/2+3*sin(on/190)':y='(ih-ih/zoom)/2+3*cos(on/230)':` +
      `d=1:s=1280x720:fps=25,trim=duration=${durationSeconds.toFixed(3)},` +
      `settb=1/25,setpts=PTS-STARTPTS,fps=25,format=yuv420p[scene${index}]`,
  );
}

const audioInputIndex = scenes.length;
inputArgs.push("-i", audioPath);
const filterGraph = [
  ...baseFilters,
  `${timeline.scenes.map(({ index }) => `[scene${index}]`).join("")}concat=n=${scenes.length}:v=1:a=0[outv]`,
].join(";");

await fs.mkdir(path.dirname(videoPath), { recursive: true });
run([
  "-y",
  "-hide_banner",
  "-loglevel", "error",
  "-filter_complex_threads", "2",
  ...inputArgs,
  "-filter_complex", filterGraph,
  "-map", "[outv]",
  "-map", `${audioInputIndex}:a:0`,
  "-t", totalSeconds.toFixed(3),
  "-c:v", "libx264",
  "-preset", "veryfast",
  "-crf", "23",
  "-threads", "2",
  "-c:a", "aac",
  "-b:a", "96k",
  "-ar", "44100",
  "-ac", "1",
  "-shortest",
  "-movflags", "+faststart",
  "-metadata", "title=LELANG KEBAIKAN CIGATAS — Ilustrasi Animasi 16 Adegan",
  "-metadata", "comment=Ilustrasi vektor animasi, durasi penuh narasi, tanpa foto orang dan tanpa subtitle",
  videoPath,
]);

const actualVideoSeconds = durationOf(videoPath);
if (Math.abs(actualVideoSeconds - totalSeconds) > 1.5) {
  throw new Error(`Durasi video ${actualVideoSeconds.toFixed(2)} dtk tidak cocok dengan suara ${totalSeconds.toFixed(2)} dtk.`);
}
await fs.writeFile(timelinePath, `${JSON.stringify(timeline, null, 2)}\n`);
console.log(
  `Built ${videoPath} (${(actualVideoSeconds / 60).toFixed(2)} menit, ` +
  `16 ilustrasi animasi, suara diselaraskan ke jeda narasi, tanpa foto dan subtitle)`,
);
console.log(`Wrote ${timelinePath}`);
