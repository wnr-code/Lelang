"use client";

import { useState, type ReactNode } from "react";
import { ChevronRight, CircleHelp, Info } from "lucide-react";
import { BottomSheet } from "./bottom-sheet";

/**
 * Tombol info untuk membuka penjelasan tambahan tanpa memenuhi halaman.
 *
 * Judul dan istilah tetap terlihat, sedangkan penjelasan panjang dibuka dari
 * bawah saat dibutuhkan. Simbol info dipakai untuk tombol kecil; baris penuh
 * memakai ikon bantuan agar tidak terasa seperti peringatan.
 *
 * Varian:
 * - `icon`  : simbol info saja, cocok di samping judul;
 * - `chip`  : simbol info + label pendek;
 * - `row`   : baris penuh yang dapat diketuk (FAQ / penjelasan).
 */
export function InfoHint({
  title,
  children,
  label = "Info",
  variant = "icon",
  tone = "emerald",
  className = "",
}: {
  title: string;
  children: ReactNode;
  label?: string;
  variant?: "icon" | "chip" | "row";
  tone?: "emerald" | "stone" | "white";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const color = {
    emerald: "text-emerald-700 hover:bg-emerald-50",
    stone: "text-stone-500 hover:bg-stone-100",
    white: "text-white hover:bg-white/15",
  }[tone];

  const trigger =
    variant === "row" ? (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Informasi: ${title}`}
        className={`press flex w-full items-center gap-3 rounded-2xl bg-white px-4 py-3.5 text-left ring-1 ring-stone-200 transition hover:bg-emerald-50/50 ${className}`}
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
          <CircleHelp className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1 text-[13px] font-extrabold leading-snug text-ink">{label}</span>
        <ChevronRight className="h-4 w-4 shrink-0 text-stone-400" />
      </button>
    ) : (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Informasi: ${title}`}
        title={title}
        className={`press inline-flex shrink-0 items-center justify-center gap-1 rounded-full align-middle transition active:scale-[0.96] ${
          variant === "chip"
            ? `px-2.5 py-1 text-[11px] font-extrabold ring-1 ${
                tone === "white"
                  ? "bg-white/10 text-white ring-white/25"
                  : tone === "stone"
                    ? "bg-stone-50 text-stone-600 ring-stone-200"
                    : "bg-emerald-50 text-emerald-800 ring-emerald-200"
              }`
            : `h-7 w-7 ${color}`
        } ${className}`}
      >
        <Info className={variant === "chip" ? "h-3.5 w-3.5" : "h-[18px] w-[18px]"} />
        {variant === "chip" && <span>{label}</span>}
      </button>
    );

  return (
    <>
      {trigger}
      <BottomSheet open={open} onClose={() => setOpen(false)} title={title}>
        <div className="space-y-3 text-[13px] leading-relaxed text-stone-600">{children}</div>
        <button type="button" onClick={() => setOpen(false)} className="btn-secondary mt-5 w-full py-2.5 text-xs">
          Mengerti
        </button>
      </BottomSheet>
    </>
  );
}