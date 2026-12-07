export const CIGATAS_AUDIO_PREFERENCES_KEY = "cigatas.audio.preferences.v1";
export const CIGATAS_CHIME_URL = "/audio/cigatas/signature-chime.mp3";

export const CIGATAS_VOICE_CLIPS = {
  greeting: {
    src: "/audio/cigatas/voice-greeting.mp3",
    sequenceSrc: "/audio/cigatas/sequence-greeting.mp3",
    label: "Sapaan Cigatas",
  },
  participation: {
    src: "/audio/cigatas/voice-participation.mp3",
    sequenceSrc: "/audio/cigatas/sequence-participation.mp3",
    label: "Partisipasi kebaikan",
  },
  fulfilled: {
    src: "/audio/cigatas/voice-fulfilled.mp3",
    sequenceSrc: "/audio/cigatas/sequence-fulfilled.mp3",
    label: "Kebutuhan terpenuhi",
  },
  proposal: {
    src: "/audio/cigatas/voice-proposal.mp3",
    sequenceSrc: "/audio/cigatas/sequence-proposal.mp3",
    label: "Usulan kebutuhan",
  },
  information: {
    src: "/audio/cigatas/voice-information.mp3",
    sequenceSrc: "/audio/cigatas/sequence-information.mp3",
    label: "Informasi kegiatan",
  },
  reminder: {
    src: "/audio/cigatas/voice-reminder.mp3",
    sequenceSrc: "/audio/cigatas/sequence-reminder.mp3",
    label: "Pengingat kegiatan",
  },
  "important-announcement": {
    src: "/audio/cigatas/voice-important-announcement.mp3",
    sequenceSrc: "/audio/cigatas/sequence-important-announcement.mp3",
    label: "Pemberitahuan panitia",
  },
  thanks: {
    src: "/audio/cigatas/voice-thanks.mp3",
    sequenceSrc: "/audio/cigatas/sequence-thanks.mp3",
    label: "Ucapan terima kasih",
  },
  "video-outro": {
    src: "/audio/cigatas/voice-video-outro.mp3",
    sequenceSrc: "/audio/cigatas/sequence-video-outro.mp3",
    label: "Penutup identitas video",
  },
} as const;

export type CigatasVoiceId = keyof typeof CIGATAS_VOICE_CLIPS;

export function isCigatasVoiceId(value: unknown): value is CigatasVoiceId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(CIGATAS_VOICE_CLIPS, value);
}
