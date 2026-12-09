"use client";

import Image from "next/image";
import { ArrowLeft, ArrowRight, CirclePlay, Play, X, ZoomIn } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { playTutorialVideoAt } from "@/lib/tutorial-video-playback";

type TutorialScene = {
  title: string;
  image: string;
  startSeconds: number;
};

export function TutorialVideoPlayer({ scenes }: { scenes: TutorialScene[] }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const sliderRef = useRef<HTMLDivElement>(null);
  const seekRequestRef = useRef(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const [visibleIndex, setVisibleIndex] = useState(0);
  const [activeSceneIndex, setActiveSceneIndex] = useState<number | null>(null);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const lightboxOpen = lightboxIndex !== null;
  const lightboxScene = lightboxIndex === null ? null : scenes[lightboxIndex];

  useEffect(() => {
    const slider = sliderRef.current;
    if (!slider || typeof IntersectionObserver === "undefined") return;

    const cards = [...slider.querySelectorAll<HTMLElement>("[data-scene-card]")];
    const observer = new IntersectionObserver(
      (entries) => {
        const mostVisible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (mostVisible) {
          setVisibleIndex(Number((mostVisible.target as HTMLElement).dataset.sceneCard));
        }
      },
      { root: slider, threshold: [0.45, 0.6, 0.75] },
    );
    cards.forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, [scenes.length]);

  useEffect(() => {
    if (!lightboxOpen) {
      const focusTarget = returnFocusRef.current;
      if (focusTarget === videoRef.current) {
        focusTarget?.focus({ preventScroll: true });
        focusTarget?.scrollIntoView({ behavior: "auto", block: "start" });
      } else {
        focusTarget?.focus();
      }
      returnFocusRef.current = null;
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusFrame = window.requestAnimationFrame(() => closeButtonRef.current?.focus());

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setLightboxIndex(null);
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setLightboxIndex((current) => current === null ? null : Math.max(0, current - 1));
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        setLightboxIndex((current) => current === null ? null : Math.min(scenes.length - 1, current + 1));
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [lightboxOpen, scenes.length]);

  const goToCard = useCallback((index: number) => {
    const slider = sliderRef.current;
    const card = slider?.querySelector<HTMLElement>(`[data-scene-card="${index}"]`);
    if (!slider || !card) return;
    const sliderRect = slider.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const centeredOffset = cardRect.left - sliderRect.left - (slider.clientWidth - card.clientWidth) / 2;
    slider.scrollTo({ left: slider.scrollLeft + centeredOffset, behavior: "smooth" });
  }, []);

  const openLightbox = useCallback((index: number, trigger: HTMLElement) => {
    returnFocusRef.current = trigger;
    setLightboxIndex(index);
  }, []);

  const closeLightbox = useCallback(() => {
    setLightboxIndex(null);
  }, []);

  const playScene = useCallback((scene: TutorialScene, index: number) => {
    const video = videoRef.current;
    if (!video) return;
    const requestId = ++seekRequestRef.current;
    setActiveSceneIndex(index);
    setPlaybackError(null);
    playTutorialVideoAt(video, scene.startSeconds, () => requestId === seekRequestRef.current, (error) => {
      setActiveSceneIndex(null);
      const errorName = error instanceof Error ? error.name : "";
      setPlaybackError(errorName === "NotAllowedError"
        ? "Browser menahan pemutaran otomatis. Tekan Putar pada kontrol video."
        : errorName.startsWith("TutorialSeek") || errorName === "InvalidStateError"
          ? "Video belum berhasil melompat ke adegan pilihan. Periksa koneksi lalu coba lagi."
          : "Video belum dapat diputar. Periksa koneksi lalu coba lagi.");
    });
    video.focus({ preventScroll: true });
    video.scrollIntoView({ behavior: "auto", block: "start" });
  }, []);

  const syncPlayingScene = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    let index = 0;
    for (let i = scenes.length - 1; i >= 0; i--) {
      if (video.currentTime >= scenes[i].startSeconds) {
        index = i;
        break;
      }
    }
    setActiveSceneIndex(index);
  }, [scenes]);

  const selectedScene = scenes[visibleIndex];

  return (
    <div>
      <div className="overflow-hidden rounded-[24px] bg-stone-950 shadow-[0_12px_32px_rgba(7,91,53,0.16)] ring-1 ring-emerald-900/10">
        <video
          ref={videoRef}
          controls
          playsInline
          preload="metadata"
          poster="/images/tutorial/video-scene-01.webp"
          onTimeUpdate={syncPlayingScene}
          onSeeking={syncPlayingScene}
          onSeeked={syncPlayingScene}
          onPlay={() => setPlaybackError(null)}
          onError={() => {
            setActiveSceneIndex(null);
            setPlaybackError("Video gagal dimuat. Periksa koneksi internet lalu coba lagi.");
          }}
          className="aspect-video w-full scroll-mt-24 bg-stone-950"
          aria-label="Video tutorial Lelang Kebaikan Cigatas berdurasi sekitar delapan menit dengan 16 ilustrasi vektor animasi dan narasi Bahasa Indonesia"
        >
          <source src="/api/videos/panduan-lelang-kebaikan.mp4" type="video/mp4" />
          Browser ini belum mendukung pemutar video. Coba buka halaman ini di browser lain.
        </video>
      </div>
      {playbackError && (
        <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-xs leading-relaxed text-rose-800 ring-1 ring-rose-200" role="alert">
          {playbackError}
        </p>
      )}

      <section className="mt-4 rounded-[22px] bg-white p-3.5 shadow-[0_6px_20px_rgba(7,91,53,0.06)] ring-1 ring-emerald-900/10 sm:p-4" aria-labelledby="tutorial-scenes-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-emerald-700">Ilustrasi video · geser manual</p>
            <h3 id="tutorial-scenes-title" className="mt-1 text-[15px] font-extrabold text-ink">Lihat 16 adegan panduan</h3>
            <p className="mt-1 text-[11px] leading-relaxed text-stone-500">Geser gambar ke samping atau ketuk ilustrasi untuk memperbesar. Pilih Putar untuk melompat ke adegan.</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => goToCard(Math.max(0, visibleIndex - 1))}
              disabled={visibleIndex === 0}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-emerald-50 text-emerald-800 ring-1 ring-emerald-100 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Ilustrasi sebelumnya"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[55px] text-center text-[11px] font-extrabold tabular-nums text-emerald-900" aria-live="polite">
              {String(visibleIndex + 1).padStart(2, "0")} / {String(scenes.length).padStart(2, "0")}
            </span>
            <button
              type="button"
              onClick={() => goToCard(Math.min(scenes.length - 1, visibleIndex + 1))}
              disabled={visibleIndex === scenes.length - 1}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-emerald-50 text-emerald-800 ring-1 ring-emerald-100 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Ilustrasi berikutnya"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div
          ref={sliderRef}
          className="mt-3 flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain scroll-smooth pb-2 [scrollbar-color:#9bc9a7_transparent] [scrollbar-width:thin]"
          role="region"
          aria-label="Galeri ilustrasi 16 adegan. Geser secara horizontal."
          tabIndex={0}
        >
          {scenes.map((scene, index) => {
            const isActive = activeSceneIndex === index;
            return (
              <article
                key={`${scene.title}-${index}`}
                data-scene-card={index}
                className={`w-[88%] shrink-0 snap-center overflow-hidden rounded-2xl border bg-white transition sm:w-[78%] ${
                  isActive ? "border-emerald-500 ring-2 ring-emerald-200" : "border-emerald-900/10"
                }`}
              >
                <button
                  type="button"
                  onClick={(event) => openLightbox(index, event.currentTarget)}
                  className="group block w-full text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-emerald-500"
                  aria-label={`Perbesar ilustrasi adegan ${index + 1}: ${scene.title}`}
                >
                  <div className="relative aspect-video overflow-hidden bg-emerald-50">
                    <Image
                      src={scene.image}
                      alt={`Ilustrasi vektor adegan ${index + 1}: ${scene.title}`}
                      width={1280}
                      height={720}
                      loading={index < 3 ? "eager" : "lazy"}
                      sizes="(max-width: 640px) 88vw, 600px"
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.015]"
                    />
                    <span className="absolute left-3 top-3 rounded-full bg-emerald-950/85 px-2.5 py-1 text-[10px] font-extrabold text-white shadow-sm">
                      {String(index + 1).padStart(2, "0")} / {String(scenes.length).padStart(2, "0")}
                    </span>
                    <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-2 text-[10px] font-extrabold text-emerald-900 shadow-md">
                      <ZoomIn className="h-4 w-4" /> Perbesar
                    </span>
                  </div>
                </button>
                <div className="flex items-center justify-between gap-3 px-3.5 py-3">
                  <div className="min-w-0">
                    <p className="text-[9px] font-extrabold uppercase tracking-[0.13em] text-emerald-700">
                      {isActive ? "Posisi video" : "Adegan panduan"}
                    </p>
                    <h4 className="mt-1 truncate text-[13px] font-extrabold text-ink">{scene.title}</h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => playScene(scene, index)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-700 px-3 py-2 text-[10px] font-extrabold text-white transition hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
                    aria-label={`Putar video dari adegan ${index + 1}: ${scene.title}`}
                  >
                    {isActive ? <CirclePlay className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
                    Putar
                  </button>
                </div>
              </article>
            );
          })}
        </div>
        <p className="mt-1 text-center text-[10px] font-semibold text-stone-400 sm:hidden" aria-hidden="true">
          Geser kartu untuk melihat adegan {selectedScene ? `berikutnya setelah “${selectedScene.title}”` : "lainnya"}
        </p>
      </section>

      {lightboxScene && lightboxIndex !== null && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-3 backdrop-blur-sm sm:p-6"
          onClick={closeLightbox}
          role="presentation"
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="tutorial-illustration-title"
            aria-describedby="tutorial-illustration-hint"
            onClick={(event) => event.stopPropagation()}
            className="relative flex h-[calc(100dvh-1.5rem)] max-h-[920px] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-[#101914] text-white shadow-2xl sm:h-[calc(100dvh-3rem)] sm:rounded-3xl"
          >
            <div className="flex shrink-0 items-center justify-between gap-4 px-4 py-3 sm:px-6 sm:py-4">
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-emerald-300">
                  Adegan {String(lightboxIndex + 1).padStart(2, "0")} / {String(scenes.length).padStart(2, "0")}
                </p>
                <h2 id="tutorial-illustration-title" className="mt-1 truncate text-sm font-extrabold sm:text-base">{lightboxScene.title}</h2>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={closeLightbox}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                aria-label="Tutup ilustrasi besar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="relative min-h-[220px] flex-1 bg-black/30">
              <Image
                src={lightboxScene.image}
                alt={`Ilustrasi vektor adegan ${lightboxIndex + 1}: ${lightboxScene.title}`}
                fill
                priority
                sizes="100vw"
                className="object-contain"
              />
              <button
                type="button"
                onClick={() => setLightboxIndex(Math.max(0, lightboxIndex - 1))}
                disabled={lightboxIndex === 0}
                className="absolute left-2 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/65 text-white ring-1 ring-white/30 transition hover:bg-black/85 disabled:invisible sm:left-4 sm:h-12 sm:w-12"
                aria-label="Ilustrasi besar sebelumnya"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setLightboxIndex(Math.min(scenes.length - 1, lightboxIndex + 1))}
                disabled={lightboxIndex === scenes.length - 1}
                className="absolute right-2 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/65 text-white ring-1 ring-white/30 transition hover:bg-black/85 disabled:invisible sm:right-4 sm:h-12 sm:w-12"
                aria-label="Ilustrasi besar berikutnya"
              >
                <ArrowRight className="h-5 w-5" />
              </button>
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-4">
              <p id="tutorial-illustration-hint" className="text-[10px] leading-relaxed text-white/65 sm:text-xs">Tekan Esc atau ketuk area luar untuk menutup. Gunakan tombol panah untuk berpindah adegan.</p>
              <button
                type="button"
                onClick={() => {
                  if (videoRef.current) returnFocusRef.current = videoRef.current;
                  playScene(lightboxScene, lightboxIndex);
                  closeLightbox();
                }}
                className="inline-flex items-center gap-2 rounded-full bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-emerald-950 transition hover:bg-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <Play className="h-4 w-4 fill-current" /> Putar adegan ini
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
