import { CIGATAS_AUDIO_PREFERENCES_KEY } from "@/lib/cigatas-audio";

export type CigatasAudioPreferences = {
  /** Bunyi kanal browser/sistem untuk push ketika halaman tidak terbuka. */
  pushSound: boolean;
  /** Bunyi khas diputar di aplikasi yang sedang terbuka. */
  chime: boolean;
  /** Voice hanya untuk jenis kabar penting dan dimatikan sampai dipilih pengguna. */
  voice: boolean;
  /** Push tetap tampil tanpa bunyi dan audio aplikasi ditahan pada rentang ini. */
  quietHoursEnabled: boolean;
  /** Jam lokal perangkat, format HH:mm. */
  quietHoursStart: string;
  /** Jam lokal perangkat, format HH:mm. */
  quietHoursEnd: string;
};

export const DEFAULT_CIGATAS_AUDIO_PREFERENCES: CigatasAudioPreferences = {
  pushSound: true,
  chime: true,
  voice: false,
  quietHoursEnabled: true,
  quietHoursStart: "22:00",
  quietHoursEnd: "06:00",
};

function normalizeTime(value: unknown, fallback: string): string {
  if (typeof value !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return fallback;
  return value;
}

export function readCigatasAudioPreferences(): CigatasAudioPreferences {
  if (typeof window === "undefined") return { ...DEFAULT_CIGATAS_AUDIO_PREFERENCES };
  try {
    const raw = window.localStorage.getItem(CIGATAS_AUDIO_PREFERENCES_KEY);
    if (!raw) return { ...DEFAULT_CIGATAS_AUDIO_PREFERENCES };
    const value = JSON.parse(raw) as Partial<CigatasAudioPreferences>;
    return {
      pushSound: value.pushSound !== false,
      chime: value.chime !== false,
      voice: value.voice === true,
      quietHoursEnabled: value.quietHoursEnabled !== false,
      quietHoursStart: normalizeTime(value.quietHoursStart, DEFAULT_CIGATAS_AUDIO_PREFERENCES.quietHoursStart),
      quietHoursEnd: normalizeTime(value.quietHoursEnd, DEFAULT_CIGATAS_AUDIO_PREFERENCES.quietHoursEnd),
    };
  } catch {
    return { ...DEFAULT_CIGATAS_AUDIO_PREFERENCES };
  }
}

/** Jam senyap mengikuti jam lokal perangkat dan mendukung rentang lintas tengah malam. */
export function isCigatasQuietTime(
  preferences: CigatasAudioPreferences = readCigatasAudioPreferences(),
  now: Date = new Date(),
): boolean {
  if (!preferences.quietHoursEnabled) return false;
  const start = normalizeTime(preferences.quietHoursStart, DEFAULT_CIGATAS_AUDIO_PREFERENCES.quietHoursStart);
  const end = normalizeTime(preferences.quietHoursEnd, DEFAULT_CIGATAS_AUDIO_PREFERENCES.quietHoursEnd);
  const [startHour, startMinute] = start.split(":").map(Number);
  const [endHour, endMinute] = end.split(":").map(Number);
  const startAt = startHour * 60 + startMinute;
  const endAt = endHour * 60 + endMinute;
  if (startAt === endAt) return false;
  const current = now.getHours() * 60 + now.getMinutes();
  return startAt < endAt
    ? current >= startAt && current < endAt
    : current >= startAt || current < endAt;
}

export function writeCigatasAudioPreferences(value: CigatasAudioPreferences): void {
  if (typeof window === "undefined") return;
  try {
    const preferences: CigatasAudioPreferences = {
      pushSound: Boolean(value.pushSound),
      chime: Boolean(value.chime),
      voice: Boolean(value.voice),
      quietHoursEnabled: Boolean(value.quietHoursEnabled),
      quietHoursStart: normalizeTime(value.quietHoursStart, DEFAULT_CIGATAS_AUDIO_PREFERENCES.quietHoursStart),
      quietHoursEnd: normalizeTime(value.quietHoursEnd, DEFAULT_CIGATAS_AUDIO_PREFERENCES.quietHoursEnd),
    };
    const serialized = JSON.stringify(preferences);
    window.localStorage.setItem(CIGATAS_AUDIO_PREFERENCES_KEY, serialized);
    if ("caches" in window) {
      void window.caches.open("cigatas-meta")
        .then((cache) => cache.put("/__audio-preferences", new Response(serialized)))
        .catch(() => {});
    }
  } catch {
    // Storage is optional; push notification itself must never depend on it.
  }
}
