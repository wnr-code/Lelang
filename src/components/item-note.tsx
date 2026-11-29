"use client";

import { useState } from "react";
import { StickyNote, ChevronRight, Target } from "lucide-react";
import { BottomSheet } from "./bottom-sheet";

/**
 * Catatan kebutuhan yang bisa diketuk.
 *
 * Panitia menulis catatan di Kelola Kebutuhan (mis. ukuran, merek, jadwal,
 * "secukupnya sampai acara beres"), tapi kartu lelang publik tidak pernah
 * menampilkannya — jadi anggota tidak tahu maksud kebutuhan itu.
 *
 * Kartu dibuat ringkas & seragam, jadi catatan tidak dijejalkan inline:
 * cukup chip "Catatan" yang membuka bottom sheet berisi teks UTUH (tanpa
 * dipotong), sesuai pola sheet yang sudah dipakai tombol bantu & narahubung.
 * Bila catatan kosong, tidak ada chip sama sekali — bukan tombol kosong.
 */
export function ItemNote({
  name,
  targetLabel = "",
  note,
  className = "",
  compact = false,
}: {
  name: string;
  targetLabel?: string;
  note?: string | null;
  className?: string;
  /** Ukuran chip lebih kecil untuk kartu grid 2 kolom. */
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const text = String(note ?? "").trim();
  if (!text) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Lihat catatan untuk ${name}`}
        className={`press inline-flex items-center gap-1 rounded-full bg-amber-50 font-extrabold text-amber-800 ring-1 ring-amber-200 transition hover:bg-amber-100 active:scale-[0.97] ${
          compact ? "px-2 py-1 text-[10px]" : "px-2.5 py-1 text-[11px]"
        } ${className}`}
      >
        <StickyNote className={compact ? "h-3 w-3 shrink-0" : "h-3.5 w-3.5 shrink-0"} />
        Catatan
        <ChevronRight className={compact ? "h-3 w-3 shrink-0 opacity-60" : "h-3.5 w-3.5 shrink-0 opacity-60"} />
      </button>

      <BottomSheet open={open} onClose={() => setOpen(false)} title={name}>
        {targetLabel && (
          <p className="flex items-center gap-1.5 text-[12px] font-bold text-stone-500">
            <Target className="h-3.5 w-3.5 shrink-0 text-emerald-600" /> Target: {targetLabel}
          </p>
        )}
        <div className="mt-3 rounded-2xl bg-amber-50 px-4 py-3.5 ring-1 ring-amber-200">
          <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-amber-700">
            <StickyNote className="h-3.5 w-3.5" /> Catatan panitia
          </p>
          <p className="mt-1.5 whitespace-pre-line text-[14px] leading-relaxed text-ink">{text}</p>
        </div>
        <p className="mt-3 text-[11.5px] leading-relaxed text-stone-400">
          Catatan ini ditulis panitia untuk menjelaskan kebutuhan. Bila masih ragu, tanyakan ke panitia
          sebelum menawarkan bantuan.
        </p>
        <button type="button" onClick={() => setOpen(false)} className="btn-secondary mt-4 w-full py-2.5 text-xs">
          Tutup
        </button>
      </BottomSheet>
    </>
  );
}

/**
 * Versi teks biasa untuk dokumen/rekap yang tidak butuh interaksi.
 * Catatan tetap utuh, hanya ditata sebagai kutipan kecil.
 */
export function ItemNoteText({ note, className = "" }: { note?: string | null; className?: string }) {
  const text = String(note ?? "").trim();
  if (!text) return null;
  return (
    <p className={`mt-1.5 flex items-start gap-1.5 text-[11.5px] leading-relaxed text-stone-500 ${className}`}>
      <StickyNote className="mt-0.5 h-3 w-3 shrink-0 text-amber-500" />
      <span className="min-w-0 whitespace-pre-line">{text}</span>
    </p>
  );
}
