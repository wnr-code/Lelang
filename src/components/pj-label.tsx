"use client";

import { useState } from "react";
import { UserCheck } from "lucide-react";

/**
 * Label penanggung jawab: ditulis singkat "PJ", dengan keterangan kecil
 * "(Penanggung Jawab)" yang tersembunyi dan muncul saat diketuk.
 *
 * Dulu label panjang "Koordinator: NAMA" memakan satu baris penuh di layar HP.
 * Sekarang cukup "PJ: NAMA"; yang belum tahu singkatannya bisa mengetuk "PJ".
 * Di desktop, keterangan juga muncul saat kursor diarahkan (title).
 */
export function PjLabel({
  name,
  prefix,
  icon = true,
  className = "",
  iconClassName = "h-3.5 w-3.5",
}: {
  /** Nama penanggung jawab. Bila kosong, hanya label "PJ" yang tampil. */
  name?: string | null;
  /** Teks sebelum "PJ", mis. "Butuh" → "Butuh PJ". */
  prefix?: string;
  icon?: boolean;
  className?: string;
  iconClassName?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <span className={`inline-flex flex-wrap items-center gap-x-1 gap-y-0.5 ${className}`}>
      {icon && <UserCheck className={`shrink-0 ${iconClassName}`} aria-hidden="true" />}
      {prefix && <span>{prefix}</span>}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Penanggung Jawab"
        aria-expanded={open}
        aria-label="PJ — Penanggung Jawab. Ketuk untuk melihat keterangan."
        className="press -my-1 cursor-help rounded px-0.5 py-1 font-extrabold underline decoration-dotted decoration-from-font underline-offset-2 hover:bg-emerald-50"
      >
        PJ
      </button>
      {name ? <span className="min-w-0">: {name}</span> : null}
      {open && (
        <span className="animate-fade-in text-[10px] font-semibold normal-case tracking-normal text-stone-400">
          (Penanggung Jawab)
        </span>
      )}
    </span>
  );
}

/**
 * Versi tanpa tombol untuk dokumen cetak (PDF/XLSX) dan tempat yang tidak bisa
 * memuat interaksi: singkatan tetap "PJ", keterangannya lewat judul/legenda.
 */
export const PJ_SHORT = "PJ";
export const PJ_LONG = "Penanggung Jawab";
export const PJ_LEGEND = "PJ = Penanggung Jawab";
