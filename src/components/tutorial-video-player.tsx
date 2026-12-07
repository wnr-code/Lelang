"use client";

import Image from "next/image";
import { ArrowLeft, ArrowRight, CirclePlay, Play } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

type TutorialScene = {
  title: string;
  image: string;
  startSeconds: number;
};

export function TutorialVideoPlayer({ scenes }: { scenes: TutorialScene[] }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const sliderRef = useRef<HTMLDivElement>(null);
  const [visibleIndex, setVisibleIndex] = useState(0);
  const [playingIndex, setPlayingIndex] = useState(0);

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

  const goToCard = useCallback((index: number) => {
    const slider = sliderRef.current;
    const card = slider?.querySelector<HTMLElement>(`[data-scene-card="${index}"]`);
    card?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  }, []);

  const playScene = useCallback((scene: TutorialScene, index: number) => {
    const video = videoRef.current;
    if (!video) return;
    setPlayingIndex(index);
    const seekAndPlay = () => {
      video.currentTime = scene.startSeconds;
      void video.play().catch(() => {});
    };
    if (video.readyState >= HTMLMediaElement.HAVE_METADATA) {
      seekAndPlay();
    } else {
      video.addEventListener("loadedmetadata", seekAndPlay, { once: true });
      video.load();
    }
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
    setPlayingIndex(index);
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
          className="aspect-video w-full bg-stone-950"
          aria-label="Video tutorial Lelang Kebaikan Cigatas berdurasi sekitar delapan menit dengan 16 ilustrasi vektor animasi dan narasi Bahasa Indonesia"
        >
          <source src="/videos/panduan-lelang-kebaikan.mp4" type="video/mp4" />
          Browser ini belum mendukung pemutar video. Gunakan audio narasi di bawah.
        </video>
      </div>

      <section className="mt-4 rounded-[22px] bg-white p-3.5 shadow-[0_6px_20px_rgba(7,91,53,0.06)] ring-1 ring-emerald-900/10 sm:p-4" aria-labelledby="tutorial-scenes-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-emerald-700">Ilustrasi video · geser manual</p>
            <h3 id="tutorial-scenes-title" className="mt-1 text-[15px] font-extrabold text-ink">Lihat 16 adegan panduan</h3>
            <p className="mt-1 text-[11px] leading-relaxed text-stone-500">Geser gambar ke samping, atau pilih adegan untuk memutar bagian itu.</p>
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
            const isPlaying = playingIndex === index;
            return (
              <article
                key={`${scene.title}-${index}`}
                data-scene-card={index}
                className={`w-[88%] shrink-0 snap-center overflow-hidden rounded-2xl border bg-white transition sm:w-[78%] ${
                  isPlaying ? "border-emerald-500 ring-2 ring-emerald-200" : "border-emerald-900/10"
                }`}
              >
                <button
                  type="button"
                  onClick={() => playScene(scene, index)}
                  className="group block w-full text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-emerald-500"
                  aria-label={`Putar video dari adegan ${index + 1}: ${scene.title}`}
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
                      {isPlaying ? <CirclePlay className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
                      Putar adegan ini
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3 px-3.5 py-3">
                    <div className="min-w-0">
                      <p className="text-[9px] font-extrabold uppercase tracking-[0.13em] text-emerald-700">
                        {isPlaying ? "Sedang diputar" : "Adegan panduan"}
                      </p>
                      <h4 className="mt-1 truncate text-[13px] font-extrabold text-ink">{scene.title}</h4>
                    </div>
                    <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1.5 text-[9px] font-extrabold text-emerald-800 ring-1 ring-emerald-100">
                      Ilustrasi
                    </span>
                  </div>
                </button>
              </article>
            );
          })}
        </div>
        <p className="mt-1 text-center text-[10px] font-semibold text-stone-400 sm:hidden" aria-hidden="true">
          Geser kartu untuk melihat adegan {selectedScene ? `berikutnya setelah “${selectedScene.title}”` : "lainnya"}
        </p>
      </section>
    </div>
  );
}
