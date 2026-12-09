"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { X, ZoomIn, ZoomOut } from "lucide-react";

type TutorialStepIllustrationProps = {
  src: string;
  alt: string;
  title: string;
  stepNumber: number;
  loading?: "eager" | "lazy";
};

export function TutorialStepIllustration({
  src,
  alt,
  title,
  stepNumber,
  loading = "lazy",
}: TutorialStepIllustrationProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isZoomed, setIsZoomed] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLButtonElement | null>(null);
  const wasOpenRef = useRef(false);
  const id = useId();

  useEffect(() => {
    if (!isOpen) {
      // Do not focus the trigger on initial mount; eight instances would scroll the page to the last one.
      if (wasOpenRef.current) returnFocusRef.current?.focus();
      wasOpenRef.current = false;
      returnFocusRef.current = null;
      return;
    }

    wasOpenRef.current = true;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusFrame = window.requestAnimationFrame(() => closeButtonRef.current?.focus());

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setIsOpen(false);
        setIsZoomed(false);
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
  }, [isOpen]);

  function openImage() {
    returnFocusRef.current = triggerRef.current;
    setIsZoomed(false);
    setIsOpen(true);
  }

  function closeImage() {
    setIsOpen(false);
    setIsZoomed(false);
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={openImage}
        aria-haspopup="dialog"
        aria-label={`Perbesar ilustrasi langkah ${stepNumber}: ${title}`}
        className="group relative -mx-3.5 mt-3 block w-[calc(100%+1.75rem)] overflow-hidden rounded-2xl border border-emerald-900/10 bg-emerald-50 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 sm:mx-0 sm:w-full"
      >
        <Image
          src={src}
          alt={alt}
          width={1280}
          height={720}
          sizes="(max-width: 640px) calc(100vw - 2rem), 736px"
          loading={loading}
          className="block aspect-video w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        />
        <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-2 text-[10px] font-extrabold text-emerald-900 shadow-md ring-1 ring-emerald-950/10">
          <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
          Ketuk untuk memperbesar
        </span>
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-2 backdrop-blur-sm sm:p-6"
          onClick={closeImage}
          role="presentation"
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${id}-title`}
            aria-describedby={`${id}-hint`}
            onClick={(event) => event.stopPropagation()}
            className="relative flex h-[calc(100dvh-1rem)] max-h-[1100px] w-full max-w-7xl flex-col overflow-hidden rounded-2xl bg-[#101914] text-white shadow-2xl sm:h-[calc(100dvh-3rem)] sm:rounded-3xl"
          >
            <div className="flex shrink-0 items-center justify-between gap-4 px-4 py-3 sm:px-6 sm:py-4">
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-emerald-300">
                  Langkah {stepNumber} dari 8
                </p>
                <h2 id={`${id}-title`} className="mt-1 truncate text-sm font-extrabold sm:text-base">
                  {title}
                </h2>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={closeImage}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                aria-label="Tutup gambar besar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="relative min-h-0 flex-1 overflow-auto bg-black/30">
              <Image
                src={src}
                alt={alt}
                width={1280}
                height={720}
                sizes={isZoomed ? "200vw" : "100vw"}
                priority
                className={isZoomed
                  ? "block h-auto w-[200%] max-w-none select-none"
                  : "block h-full w-full object-contain"}
              />
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-4">
              <p id={`${id}-hint`} className="max-w-xl text-[10px] leading-relaxed text-white/65 sm:text-xs">
                Kamu bisa memutar HP agar gambar lebih lebar. Ketuk area luar atau tekan Esc untuk menutup.
              </p>
              <button
                type="button"
                onClick={() => setIsZoomed((zoomed) => !zoomed)}
                aria-pressed={isZoomed}
                aria-label={isZoomed ? "Sesuaikan gambar ke layar" : "Perbesar detail gambar"}
                className="inline-flex shrink-0 items-center gap-2 rounded-full bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-emerald-950 transition hover:bg-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                {isZoomed ? <ZoomOut className="h-4 w-4" /> : <ZoomIn className="h-4 w-4" />}
                {isZoomed ? "Sesuaikan layar" : "Perbesar detail"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
