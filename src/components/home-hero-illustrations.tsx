"use client";

import Image from "next/image";
import { Pause, Play } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

const HOME_HERO_ILLUSTRATIONS = [
  { src: "/images/hero-mosque.webp", label: "Masjid dan bulan sabit" },
  { src: "/images/hero-illustration-ikhwan.webp", label: "Kajian Ikhwan Majelis Qurrotul'ain" },
  { src: "/images/hero-illustration-akhwat.webp", label: "Pengajian Akhwat Korwil Cigatas" },
  { src: "/images/hero-illustration-lelang-majelis.webp", label: "Lelang kebaikan saat kajian" },
  { src: "/images/hero-illustration-panitia-majelis.webp", label: "Persiapan panitia acara Majelis" },
] as const;

const ROTATION_INTERVAL_MS = 7000;
const FADE_DURATION_MS = 900;

/**
 * Latar ilustrasi Beranda. Ilustrasi masjid lama tetap menjadi slide pertama,
 * lalu empat ilustrasi bertema Majelis Qurrotul'ain dan acara Cigatas berganti pelan.
 * Tombol titik dan jeda dapat dipakai manual; rotasi otomatis berhenti saat hover
 * atau reduced motion aktif.
 */
export function HomeHeroIllustrations() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [previousIndex, setPreviousIndex] = useState<number | null>(null);
  const [fadeInIndex, setFadeInIndex] = useState<number | null>(null);
  const [manuallyPaused, setManuallyPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const paused = manuallyPaused || hovered || prefersReducedMotion;

  const showSlide = useCallback((nextIndex: number) => {
    if (nextIndex === activeIndex) return;
    setPreviousIndex(activeIndex);
    setActiveIndex(nextIndex);
    setFadeInIndex(nextIndex);
    window.requestAnimationFrame(() => {
      setFadeInIndex((current) => current === nextIndex ? null : current);
    });
  }, [activeIndex]);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => setPrefersReducedMotion(query.matches);
    updatePreference();
    query.addEventListener("change", updatePreference);
    return () => query.removeEventListener("change", updatePreference);
  }, []);

  useEffect(() => {
    if (previousIndex === null) return;
    const timer = window.setTimeout(() => setPreviousIndex(null), FADE_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [activeIndex, previousIndex]);

  useEffect(() => {
    if (paused) return;

    const nextIndex = (activeIndex + 1) % HOME_HERO_ILLUSTRATIONS.length;
    // Muat satu gambar ke depan saja agar rotasi tidak mengunduh seluruh galeri.
    const preload = new window.Image();
    preload.decoding = "async";
    preload.src = HOME_HERO_ILLUSTRATIONS[nextIndex].src;

    const timer = window.setTimeout(() => showSlide(nextIndex), ROTATION_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [activeIndex, paused, showSlide]);

  const visibleIndices = previousIndex === null || previousIndex === activeIndex
    ? [activeIndex]
    : [previousIndex, activeIndex];

  return (
    <>
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
        {visibleIndices.map((index) => (
          <Image
            key={HOME_HERO_ILLUSTRATIONS[index].src}
            src={HOME_HERO_ILLUSTRATIONS[index].src}
            alt=""
            fill
            unoptimized
            priority={index === 0}
            sizes="(min-width: 768px) 768px, 100vw"
            className="select-none object-cover object-[72%_center]"
            style={{
              opacity: index === activeIndex && fadeInIndex !== index ? 1 : 0,
              transition: prefersReducedMotion ? "none" : `opacity ${FADE_DURATION_MS}ms ease-in-out`,
            }}
          />
        ))}
        <div className="absolute inset-0 bg-gradient-to-r from-emerald-50/95 via-emerald-50/70 to-emerald-50/10 sm:via-emerald-50/45" />
      </div>

      <div
        role="group"
        aria-label="Pilih ilustrasi Beranda"
        className="absolute right-3 top-3 z-20 flex items-center gap-0.5 rounded-full border border-white/75 bg-white/80 p-1 shadow-[0_4px_14px_rgba(7,91,53,0.12)] backdrop-blur-sm"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        {HOME_HERO_ILLUSTRATIONS.map((illustration, index) => (
          <button
            key={illustration.src}
            type="button"
            aria-label={`Tampilkan ilustrasi ${index + 1}: ${illustration.label}`}
            aria-pressed={index === activeIndex}
            onClick={() => showSlide(index)}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-1"
          >
            <span
              aria-hidden="true"
              className={`block h-1.5 rounded-full transition-[width,background-color] duration-300 ${
                index === activeIndex ? "w-3.5 bg-emerald-700" : "w-1.5 bg-emerald-300"
              }`}
            />
          </button>
        ))}
        <span className="mx-0.5 h-4 w-px bg-emerald-800/15" aria-hidden="true" />
        <button
          type="button"
          aria-label={manuallyPaused ? "Lanjutkan pergantian ilustrasi" : "Jeda pergantian ilustrasi"}
          aria-pressed={manuallyPaused}
          onClick={() => setManuallyPaused((value) => !value)}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-emerald-800 outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-1"
        >
          {manuallyPaused ? <Play aria-hidden="true" className="h-3.5 w-3.5" fill="currentColor" /> : <Pause aria-hidden="true" className="h-3.5 w-3.5" fill="currentColor" />}
        </button>
      </div>
    </>
  );
}
