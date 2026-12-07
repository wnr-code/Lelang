import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const masters = path.join(root, "assets/audio/cigatas/masters");
const distribution = path.join(root, "public/audio/cigatas");
const ffmpeg = process.env.FFMPEG_PATH || "ffmpeg";
const sampleRate = 44_100;

fs.mkdirSync(masters, { recursive: true });
fs.mkdirSync(distribution, { recursive: true });

function writeSignatureChime() {
  const durationSeconds = 1.65;
  const frameCount = Math.round(sampleRate * durationSeconds);
  const samples = new Float32Array(frameCount);
  const notes = [
    { frequency: 523.25, start: 0.035, duration: 0.34, decay: 0.22, gain: 0.25 },
    { frequency: 659.25, start: 0.365, duration: 0.39, decay: 0.27, gain: 0.22 },
    { frequency: 783.99, start: 0.735, duration: 0.78, decay: 0.43, gain: 0.21 },
  ];

  for (let frame = 0; frame < frameCount; frame++) {
    const time = frame / sampleRate;
    let value = 0;

    // A very soft wooden tick opens the chime; the three bell tones rise gently.
    for (const note of notes) {
      const elapsed = time - note.start;
      if (elapsed < 0 || elapsed > note.duration) continue;
      const attack = Math.min(1, elapsed / 0.012);
      const release = Math.min(1, (note.duration - elapsed) / 0.055);
      const envelope = attack * Math.max(0, release) * Math.exp(-elapsed / note.decay);
      const bell =
        Math.sin(2 * Math.PI * note.frequency * elapsed) +
        0.24 * Math.sin(2 * Math.PI * note.frequency * 2.76 * elapsed) +
        0.07 * Math.sin(2 * Math.PI * note.frequency * 4.08 * elapsed);
      const wood = 0.035 * Math.sin(2 * Math.PI * 315 * elapsed) * Math.exp(-elapsed / 0.027);
      value += note.gain * envelope * bell + wood;
    }

    // A quiet warm bed supports the notes without turning the chime into music.
    const padFadeIn = Math.min(1, time / 0.16);
    const padFadeOut = Math.min(1, Math.max(0, (durationSeconds - time) / 0.12));
    const padEnvelope = padFadeIn * padFadeOut * Math.exp(-Math.max(0, time - 0.15) / 1.55);
    value += 0.012 * padEnvelope * Math.sin(2 * Math.PI * 261.63 * time);
    samples[frame] = value;
  }

  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  const scale = peak > 0.27 ? 0.27 / peak : 1;
  const pcm = Buffer.alloc(frameCount * 2);
  for (let i = 0; i < frameCount; i++) {
    const sample = Math.max(-1, Math.min(1, samples[i] * scale));
    pcm.writeInt16LE(Math.round(sample * 32_767), i * 2);
  }

  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);

  const output = path.join(masters, "signature-chime.wav");
  fs.writeFileSync(output, Buffer.concat([header, pcm]));
  console.log(`Created ${path.relative(root, output)} (${durationSeconds.toFixed(2)}s)`);
}

function encodeMp3(input, output, { tempo = 1, gainDb = -3 } = {}) {
  if (!fs.existsSync(input)) throw new Error(`Missing audio master: ${path.relative(root, input)}`);
  const filters = [];
  if (tempo !== 1) filters.push(`atempo=${tempo}`);
  filters.push(`volume=${gainDb}dB`);
  const args = [
    "-nostdin", "-hide_banner", "-loglevel", "error", "-y",
    "-i", input,
    "-af", filters.join(","),
    "-ar", String(sampleRate),
    "-ac", "1",
    "-c:a", "libmp3lame",
    "-b:a", "96k",
    output,
  ];
  const result = spawnSync(ffmpeg, args, { stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`FFmpeg failed for ${path.basename(input)} (exit ${result.status})`);
}

writeSignatureChime();
encodeMp3(
  path.join(masters, "signature-chime.wav"),
  path.join(distribution, "signature-chime.mp3"),
  { gainDb: -3 },
);

// WAV masters are retained unchanged. A small, transparent tempo adjustment
// keeps the distribution clips within the requested short-message targets.
const voiceRenders = [
  ["voice-greeting", 1],
  ["voice-participation", 1],
  ["voice-fulfilled", 1.08],
  ["voice-proposal", 1],
  ["voice-information", 1],
  ["voice-reminder", 1.17],
  ["voice-important-announcement", 1.27],
  ["voice-thanks", 1],
  ["voice-video-outro", 1.32],
];

for (const [name, tempo] of voiceRenders) {
  encodeMp3(
    path.join(masters, `${name}.wav`),
    path.join(distribution, `${name}.mp3`),
    { tempo, gainDb: -3 },
  );
  console.log(`Encoded ${name}.mp3${tempo === 1 ? "" : ` at ${tempo}x`}`);
}

function concatenateChimeAndVoice(voiceName) {
  const output = path.join(distribution, `sequence-${voiceName.replace(/^voice-/, "")}.mp3`);
  const args = [
    "-nostdin", "-hide_banner", "-loglevel", "error", "-y",
    "-i", path.join(distribution, "signature-chime.mp3"),
    "-i", path.join(distribution, `${voiceName}.mp3`),
    "-filter_complex", "[0:a][1:a]concat=n=2:v=0:a=1[a]",
    "-map", "[a]",
    "-ar", String(sampleRate),
    "-ac", "1",
    "-c:a", "libmp3lame",
    "-b:a", "96k",
    output,
  ];
  const result = spawnSync(ffmpeg, args, { stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`FFmpeg could not create ${path.basename(output)}`);
  console.log(`Encoded ${path.basename(output)} (chime + voice)`);
}

for (const [name] of voiceRenders) concatenateChimeAndVoice(name);
