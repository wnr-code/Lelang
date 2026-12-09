"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, BellOff, BellRing, CalendarDays, ChevronRight, HandCoins, Info, Loader2, Megaphone, Play, Send } from "lucide-react";
import { SettingsDisclosure } from "@/components/settings-disclosure";
import { REMINDER_HOURS } from "@/lib/event-time";
import { NICKNAME_KEY } from "@/lib/member-prefs";
import { CIGATAS_CHIME_URL, CIGATAS_VOICE_CLIPS } from "@/lib/cigatas-audio";
import {
  DEFAULT_CIGATAS_AUDIO_PREFERENCES,
  readCigatasAudioPreferences,
  writeCigatasAudioPreferences,
  type CigatasAudioPreferences,
} from "@/lib/cigatas-audio-preferences";
import { readPushStatus, enablePush, disablePush, sendTestPush, type PushStatus } from "@/lib/push-client";

/** Pengaturan satu sakelar untuk seluruh kabar di perangkat anggota ini. */
export function NotificationSettings() {
  const [status, setStatus] = useState<PushStatus>("loading");
  const [busy, setBusy] = useState(false);
  const [endpoint, setEndpoint] = useState("");
  const [msg, setMsg] = useState("");
  const [audioPreferences, setAudioPreferences] = useState<CigatasAudioPreferences>(DEFAULT_CIGATAS_AUDIO_PREFERENCES);
  const [previewing, setPreviewing] = useState<"chime" | "voice" | null>(null);
  const [audioMsg, setAudioMsg] = useState("");
  const audioPreviewRef = useRef<HTMLAudioElement | null>(null);

  const nickname = () => {
    try { return localStorage.getItem(NICKNAME_KEY) || ""; } catch { return ""; }
  };

  const refresh = useCallback(async () => {
    const r = await readPushStatus();
    setStatus(r.status);
    setEndpoint(r.endpoint);
  }, []);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => { setAudioPreferences(readCigatasAudioPreferences()); }, []);
  useEffect(() => () => { audioPreviewRef.current?.pause(); }, []);

  const on = status === "on";
  const disabled = busy || status === "loading" || status === "unsupported";
  const statusLabel = status === "loading"
    ? "Memeriksa perangkat…"
    : on
      ? "Aktif di perangkat ini"
      : status === "unsupported"
        ? "Tidak didukung browser ini"
        : status === "denied"
          ? "Izin diblokir browser"
          : "Nonaktif";

  async function toggle() {
    if (disabled) return;
    setBusy(true);
    setMsg("");
    if (on) {
      await disablePush();
      setStatus("off");
      setEndpoint("");
      setMsg("Semua notifikasi dimatikan di perangkat ini.");
    } else {
      const r = await enablePush(nickname());
      if (r.ok) {
        setStatus("on");
        setEndpoint(r.endpoint || "");
        setMsg(`Alhamdulillah, notifikasi aktif. Termasuk kabar lelang, ucapan Infaq Dana yang ditampilkan publik, dan pengingat acara ${REMINDER_HOURS} jam sebelum mulai.`);
      } else {
        setStatus(r.denied ? "denied" : "off");
        setMsg(r.error || "Gagal mengaktifkan notifikasi.");
      }
    }
    setBusy(false);
  }

  async function test() {
    setBusy(true);
    setMsg("");
    const r = await sendTestPush(endpoint);
    setMsg(r.ok ? "Notifikasi uji terkirim — cek notifikasi browser atau perangkat ini." : `Gagal: ${r.error || "coba lagi"}`);
    setBusy(false);
  }

  function updateAudioPreference<Key extends keyof CigatasAudioPreferences>(key: Key, value: CigatasAudioPreferences[Key]) {
    const next = { ...audioPreferences, [key]: value };
    setAudioPreferences(next);
    writeCigatasAudioPreferences(next);
  }

  async function previewAudio(kind: "chime" | "voice") {
    audioPreviewRef.current?.pause();
    const audio = new Audio(kind === "chime" ? CIGATAS_CHIME_URL : CIGATAS_VOICE_CLIPS.greeting.src);
    audio.preload = "auto";
    audioPreviewRef.current = audio;
    setPreviewing(kind);
    setAudioMsg("");
    const ended = new Promise<void>((resolve, reject) => {
      audio.addEventListener("ended", () => resolve(), { once: true });
      audio.addEventListener("error", () => reject(new Error("Audio tidak dapat dimuat.")), { once: true });
    });
    try {
      await Promise.all([audio.play(), ended]);
    } catch {
      setAudioMsg("Audio belum dapat diputar. Periksa volume dan pengaturan browser.");
    } finally {
      if (audioPreviewRef.current === audio) audioPreviewRef.current = null;
      setPreviewing(null);
    }
  }

  return (
    <SettingsDisclosure
      icon={Bell}
      title="Notifikasi"
      description="Aktifkan Web Push di browser atau PWA sesuai dukungan perangkat ini."
    >
      <div>
        <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-stone-400">Meliputi</p>
        <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Jenis notifikasi">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1.5 text-[10px] font-bold text-emerald-800">
            <BellRing className="h-3 w-3" /> Kabar lelang
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1.5 text-[10px] font-bold text-emerald-800">
            <CalendarDays className="h-3 w-3" /> Pengingat acara
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1.5 text-[10px] font-bold text-emerald-800">
            <Megaphone className="h-3 w-3" /> Info panitia
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1.5 text-[10px] font-bold text-emerald-800">
            <HandCoins className="h-3 w-3" /> Infaq Dana publik
          </span>
          <span className="rounded-full bg-emerald-50 px-2.5 py-1.5 text-[10px] font-bold text-emerald-800">
            Pengajian rutin
          </span>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-stone-400">
          Pengingat acara dijadwalkan {REMINDER_HOURS} jam sebelum mulai. Notifikasi memerlukan izin dan dukungan browser/perangkat.
        </p>

        <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-emerald-100 bg-gradient-to-r from-emerald-50/80 to-white px-3.5 py-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${on ? "bg-emerald-600 text-white" : "bg-stone-100 text-stone-500"}`}>
              {on ? <BellRing className="h-5 w-5" /> : <BellOff className="h-5 w-5" />}
            </span>
            <div className="min-w-0">
              <p className="text-[13px] font-extrabold text-ink">Semua notifikasi</p>
              <p className={`mt-0.5 text-[11px] font-semibold ${on ? "text-emerald-700" : "text-stone-500"}`}>
                {statusLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label="Aktifkan atau nonaktifkan semua notifikasi"
            aria-busy={busy}
            onClick={toggle}
            disabled={disabled}
            className={`relative h-7 w-[52px] shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${on ? "bg-emerald-600" : "bg-stone-300"}`}
          >
            <span className={`absolute top-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-white shadow transition-all ${on ? "left-[26px]" : "left-0.5"}`}>
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />}
            </span>
          </button>
        </div>

        <section aria-labelledby="cigatas-audio-title" className="mt-4 space-y-3 rounded-2xl border border-emerald-100 bg-stone-50/70 p-3.5">
          <div>
            <p id="cigatas-audio-title" className="text-[12px] font-extrabold text-ink">Identitas Audio Cigatas</p>
            <p className="mt-1 text-[10px] leading-relaxed text-stone-500">
              Web Push dapat digunakan di browser web atau PWA sesuai dukungan perangkat dan browser. Langkah aktivasi, termasuk apakah PWA perlu dipasang, berbeda menurut platform. Notifikasi tetap dapat masuk saat halaman tertutup jika izin, koneksi, dan sistem perangkat mengizinkan. Bunyi push mengikuti kanal browser/perangkat; chime dan voice khusus diputar saat aplikasi terbuka. Jam tenang lokal 22.00–06.00 aktif sebagai bawaan; hanya push yang ditandai mendesak oleh server melewatinya.
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2.5 ring-1 ring-stone-100">
              <div>
                <p className="text-[11px] font-extrabold text-ink">Bunyi push perangkat</p>
                <p className="text-[10px] leading-relaxed text-stone-500">Ikuti kanal browser/perangkat; senyapkan bila platform mendukung</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={audioPreferences.pushSound}
                aria-label="Aktifkan bunyi push dari kanal browser atau perangkat"
                onClick={() => updateAudioPreference("pushSound", !audioPreferences.pushSound)}
                className={`relative h-7 w-[52px] shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 ${audioPreferences.pushSound ? "bg-emerald-600" : "bg-stone-300"}`}
              >
                <span className={`absolute top-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-white shadow transition-all ${audioPreferences.pushSound ? "left-[26px]" : "left-0.5"}`} />
              </button>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2.5 ring-1 ring-stone-100">
              <div>
                <p className="text-[11px] font-extrabold text-ink">Cigatas Kindness Chime</p>
                <p className="text-[10px] leading-relaxed text-stone-500">Bunyi khas tiga nada saat aplikasi terbuka</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={audioPreferences.chime}
                aria-label="Aktifkan bunyi khas Cigatas di dalam aplikasi"
                onClick={() => updateAudioPreference("chime", !audioPreferences.chime)}
                className={`relative h-7 w-[52px] shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 ${audioPreferences.chime ? "bg-emerald-600" : "bg-stone-300"}`}
              >
                <span className={`absolute top-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-white shadow transition-all ${audioPreferences.chime ? "left-[26px]" : "left-0.5"}`} />
              </button>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2.5 ring-1 ring-stone-100">
              <div>
                <p className="text-[11px] font-extrabold text-ink">Voice kabar penting</p>
                <p className="text-[10px] leading-relaxed text-stone-500">Opsional; tidak diputar untuk setiap partisipasi</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={audioPreferences.voice}
                aria-label="Aktifkan voice untuk kabar penting di dalam aplikasi"
                onClick={() => updateAudioPreference("voice", !audioPreferences.voice)}
                className={`relative h-7 w-[52px] shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 ${audioPreferences.voice ? "bg-emerald-600" : "bg-stone-300"}`}
              >
                <span className={`absolute top-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-white shadow transition-all ${audioPreferences.voice ? "left-[26px]" : "left-0.5"}`} />
              </button>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2.5 ring-1 ring-stone-100">
              <div>
                <p className="text-[11px] font-extrabold text-ink">Jam tenang</p>
                <p className="text-[10px] leading-relaxed text-stone-500">Push tetap tampil; perangkat diminta membisukan bunyinya. Hanya kabar mendesak yang ditandai server dapat melewati jam ini.</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={audioPreferences.quietHoursEnabled}
                aria-label="Aktifkan jam tenang"
                onClick={() => updateAudioPreference("quietHoursEnabled", !audioPreferences.quietHoursEnabled)}
                className={`relative h-7 w-[52px] shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 ${audioPreferences.quietHoursEnabled ? "bg-emerald-600" : "bg-stone-300"}`}
              >
                <span className={`absolute top-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-white shadow transition-all ${audioPreferences.quietHoursEnabled ? "left-[26px]" : "left-0.5"}`} />
              </button>
            </div>
            {audioPreferences.quietHoursEnabled && (
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-white p-3 ring-1 ring-stone-100">
                <label className="space-y-1 text-[10px] font-bold text-stone-500">
                  <span className="block">Mulai (waktu perangkat)</span>
                  <input
                    type="time"
                    step={300}
                    aria-label="Mulai jam tenang"
                    value={audioPreferences.quietHoursStart}
                    onChange={(event) => updateAudioPreference("quietHoursStart", event.target.value)}
                    className="min-h-10 w-full rounded-lg border border-stone-200 bg-white px-2.5 text-xs font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                  />
                </label>
                <label className="space-y-1 text-[10px] font-bold text-stone-500">
                  <span className="block">Selesai</span>
                  <input
                    type="time"
                    step={300}
                    aria-label="Selesai jam tenang"
                    value={audioPreferences.quietHoursEnd}
                    onChange={(event) => updateAudioPreference("quietHoursEnd", event.target.value)}
                    className="min-h-10 w-full rounded-lg border border-stone-200 bg-white px-2.5 text-xs font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                  />
                </label>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void previewAudio("chime")}
              disabled={previewing !== null}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-[10px] font-extrabold text-emerald-800 ring-1 ring-emerald-100 hover:bg-emerald-100 disabled:opacity-60"
            >
              {previewing === "chime" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BellRing className="h-3.5 w-3.5" />}
              {previewing === "chime" ? "Memutar chime" : "Coba chime"}
            </button>
            <button
              type="button"
              onClick={() => void previewAudio("voice")}
              disabled={previewing !== null}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2 text-[10px] font-extrabold text-emerald-800 ring-1 ring-emerald-100 hover:bg-emerald-50 disabled:opacity-60"
            >
              {previewing === "voice" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5 fill-current" />}
              {previewing === "voice" ? "Memutar voice" : "Coba sapaan voice"}
            </button>
          </div>
          {audioMsg && <p role="status" className="text-[10px] leading-relaxed text-rose-700">{audioMsg}</p>}
        </section>

        {status === "unsupported" && (
          <div role="status" className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11px] font-semibold leading-relaxed text-amber-800">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <p>Browser ini belum mendukung Web Push. Gunakan browser modern yang mendukung notifikasi, lalu izinkan situs ini.</p>
          </div>
        )}
        {status === "denied" && (
          <div role="status" className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[11px] font-semibold leading-relaxed text-rose-700">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <p>Izin notifikasi diblokir. Izinkan dari Setelan situs browser, lalu muat ulang halaman.</p>
          </div>
        )}

        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {on && (
            <button
              type="button"
              onClick={test}
              disabled={busy}
              className="btn-secondary min-h-11 w-full rounded-xl px-4 py-2.5 text-[12px]"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Coba notifikasi
            </button>
          )}
          <Link
            href="/notifikasi"
            className={`inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-[12px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 ${on ? "bg-stone-50 text-stone-600 ring-1 ring-stone-200 hover:bg-stone-100" : "btn-secondary"}`}
          >
            Lihat semua notifikasi <ChevronRight className="h-4 w-4" />
          </Link>
        </div>
        {on && <p className="mt-1 text-[10px] leading-relaxed text-stone-400">Uji notifikasi dibatasi 10 kali per jam dari alamat IP/jaringan yang sama.</p>}

        {msg && (
          <p
            role="status"
            aria-live="polite"
            className={`mt-3 rounded-xl border px-3 py-2.5 text-[11px] font-semibold leading-relaxed ${msg.startsWith("Gagal") ? "border-rose-200 bg-rose-50 text-rose-700" : "border-emerald-100 bg-emerald-50 text-emerald-800"}`}
          >
            {msg}
          </p>
        )}
      </div>
    </SettingsDisclosure>
  );
}
