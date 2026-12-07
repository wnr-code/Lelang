"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Play, Volume2, X } from "lucide-react";
import {
  CIGATAS_CHIME_URL,
  CIGATAS_VOICE_CLIPS,
  isCigatasVoiceId,
  type CigatasVoiceId,
} from "@/lib/cigatas-audio";
import { isCigatasQuietTime, readCigatasAudioPreferences } from "@/lib/cigatas-audio-preferences";

type AudioRequest = {
  id: number;
  chime: boolean;
  voiceId: CigatasVoiceId | null;
  urgent: boolean;
  autoPlay: boolean;
};

function audioRequest(value: { chime?: unknown; voiceId?: unknown; urgent?: unknown }): Omit<AudioRequest, "id"> | null {
  const preferences = readCigatasAudioPreferences();
  const urgent = value.urgent === true;
  if (isCigatasQuietTime(preferences) && !urgent) return null;
  const chime = value.chime === true && preferences.chime;
  const voiceId = preferences.voice && isCigatasVoiceId(value.voiceId) ? value.voiceId : null;
  if (!chime && !voiceId) return null;
  return { chime, voiceId, urgent, autoPlay: document.visibilityState === "visible" };
}

export function NotificationAudioBridge() {
  const [pending, setPending] = useState<AudioRequest | null>(null);
  const [playing, setPlaying] = useState(false);
  const [playError, setPlayError] = useState(false);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const serialRef = useRef(0);
  const autoPlayAttemptedRef = useRef<number | null>(null);

  const stopAudio = useCallback(() => {
    const audio = activeAudioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
      activeAudioRef.current = null;
    }
    setPlaying(false);
  }, []);

  const playRequest = useCallback(async (request: AudioRequest) => {
    stopAudio();
    setPlayError(false);
    setPlaying(true);
    const clip = request.voiceId ? CIGATAS_VOICE_CLIPS[request.voiceId] : null;
    const src = clip
      ? request.chime ? clip.sequenceSrc : clip.src
      : CIGATAS_CHIME_URL;
    const audio = new Audio(src);
    audio.preload = "auto";
    activeAudioRef.current = audio;

    const ended = new Promise<void>((resolve, reject) => {
      audio.addEventListener("ended", () => resolve(), { once: true });
      audio.addEventListener("error", () => reject(new Error("Audio tidak dapat diputar.")), { once: true });
    });
    try {
      await Promise.all([audio.play(), ended]);
      setPending((current) => current?.id === request.id ? null : current);
    } catch {
      setPlayError(true);
    } finally {
      if (activeAudioRef.current === audio) activeAudioRef.current = null;
      setPlaying(false);
    }
  }, [stopAudio]);

  useEffect(() => {
    function offer(value: { chime?: unknown; voiceId?: unknown; urgent?: unknown }) {
      const request = audioRequest(value);
      if (!request) return;
      serialRef.current += 1;
      setPlayError(false);
      setPending({ ...request, id: serialRef.current });
    }

    function onMessage(event: MessageEvent) {
      if (event.data?.type !== "cigatas:push") return;
      offer(event.data);
    }

    function readClickAudioFromUrl() {
      const url = new URL(window.location.href);
      const chime = url.searchParams.get("cigatasAudio") === "1";
      const voiceId = url.searchParams.get("cigatasVoice");
      const urgent = url.searchParams.get("cigatasUrgent") === "1";
      if (!chime && !voiceId && !urgent) return;
      offer({ chime, voiceId, urgent });
      url.searchParams.delete("cigatasAudio");
      url.searchParams.delete("cigatasVoice");
      url.searchParams.delete("cigatasUrgent");
      window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    }

    navigator.serviceWorker?.addEventListener("message", onMessage);
    readClickAudioFromUrl();
    window.addEventListener("popstate", readClickAudioFromUrl);
    return () => {
      navigator.serviceWorker?.removeEventListener("message", onMessage);
      window.removeEventListener("popstate", readClickAudioFromUrl);
    };
  }, []);

  useEffect(() => {
    if (!pending?.autoPlay || autoPlayAttemptedRef.current === pending.id) return;
    autoPlayAttemptedRef.current = pending.id;
    setPending((current) => current?.id === pending.id ? { ...current, autoPlay: false } : current);
    void playRequest(pending);
  }, [pending, playRequest]);

  useEffect(() => () => {
    const audio = activeAudioRef.current;
    if (audio) audio.pause();
  }, []);

  if (!pending) return null;

  const voiceLabel = pending.voiceId ? CIGATAS_VOICE_CLIPS[pending.voiceId].label : null;
  return (
    <aside
      role="status"
      aria-live="polite"
      className="fixed inset-x-3 bottom-24 z-[90] mx-auto flex max-w-xl items-center gap-3 rounded-2xl border border-emerald-200 bg-white/95 p-3.5 text-ink shadow-[0_12px_32px_rgba(7,91,53,0.18)] backdrop-blur sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-[min(28rem,calc(100vw-3rem))]"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
        {playing ? <Loader2 className="h-5 w-5 animate-spin" /> : <Volume2 className="h-5 w-5" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[12px] font-extrabold">Ada kabar kebaikan dari Cigatas</p>
        <p className="mt-0.5 text-[10px] leading-relaxed text-stone-500">
          {playError
            ? `${voiceLabel ? `${voiceLabel} · ` : ""}Pemutaran otomatis diblokir. Ketuk Putar.`
            : voiceLabel
              ? `${voiceLabel} · bunyi khas, lalu voice`
              : "Cigatas Kindness Chime"}
        </p>
      </div>
      <button
        type="button"
        onClick={() => void playRequest({ ...pending, autoPlay: false })}
        disabled={playing}
        className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-emerald-700 px-3 py-2 text-[10px] font-extrabold text-white transition hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-60"
        aria-label={voiceLabel ? `Putar chime dan voice: ${voiceLabel}` : "Putar Cigatas Kindness Chime"}
      >
        {playing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4 fill-current" />}
        {playing ? "Memutar" : "Putar"}
      </button>
      <button
        type="button"
        onClick={() => {
          stopAudio();
          setPending(null);
          setPlayError(false);
        }}
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-stone-500 transition hover:bg-stone-100 hover:text-stone-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        aria-label="Tutup pemberitahuan suara"
      >
        <X className="h-4 w-4" />
      </button>
    </aside>
  );
}
