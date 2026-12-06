"use client";

import { useState } from "react";
import { Users, Crown, CheckCircle2, Clock3, ChevronRight, Target } from "lucide-react";
import { BottomSheet } from "./bottom-sheet";
import { PjLabel } from "./pj-label";
import type { ItemDonor } from "@/lib/types";

/**
 * Daftar donatur/patungan pada kartu lelang publik.
 *
 * Kartu grid 2 kolom di HP hanya selebar ±150 px, jadi menempelkan banyak nama
 * membuat kartu sangat tinggi dan tidak seragam. Kartu cukup menampilkan SATU
 * nama: penanggung jawab (PJ) kebutuhan itu, utuh beserta jumlah/keterangan
 * komitmennya. Semua donatur lain lewat tombol "Lihat semua" yang membuka
 * bottom sheet — pola yang sama dengan chip Catatan dan tombol bantu.
 *
 * PJ dipilih eksplisit dari data (is_pic), bukan sekadar urutan pertama, jadi
 * tetap benar walau urutan donors berubah. Bila belum ada PJ, yang tampil
 * kontributor pertama supaya kartu tidak kosong.
 * Tidak ada nomor WhatsApp di sini: data publik hanya nama + komitmen.
 */
const INLINE_LIMIT = 1;

export function DonorList({
  itemName,
  donors,
  donorCount,
  hiddenCount = 0,
  targetLabel = "",
  limit = INLINE_LIMIT,
  className = "",
}: {
  itemName: string;
  donors: ItemDonor[];
  /** Jumlah ORANG unik (bisa lebih kecil dari jumlah catatan kesediaan). */
  donorCount: number;
  /** Orang yang memilih tidak menampilkan nama; tetap dihitung. */
  hiddenCount?: number;
  targetLabel?: string;
  /** Berapa nama yang tampil langsung di kartu. Bawaan 1: PJ saja. */
  limit?: number;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  if (!donors || donors.length === 0) return null;

  // PJ lebih dulu: kartu hanya menampilkan satu nama, dan itu harus PJ-nya.
  const utama = donors.find((d) => d.is_pic) ?? donors[0];
  const urut = [utama, ...donors.filter((d) => d !== utama)];
  const shown = urut.slice(0, Math.max(1, limit));
  const hidden = donors.length - shown.length;
  const receivedCount = donors.filter((d) => d.received).length;
  const title = donorCount > 1 ? `Patungan · ${donorCount} orang` : "Donatur";

  return (
    <div className={`rounded-xl bg-emerald-50/60 px-2.5 py-2 ring-1 ring-emerald-100 ${className}`}>
      <p className="flex items-start gap-1 text-[10px] font-extrabold uppercase leading-tight tracking-wide text-emerald-700">
        <Users className="mt-0.5 h-3 w-3 shrink-0" />
        <span className="min-w-0">{title}</span>
      </p>

      <ul className="mt-1 space-y-1">
        {shown.map((d, i) => (
          <li key={`${d.name}-${i}`} className="flex items-start gap-1 text-[11px] leading-tight">
            {d.received ? (
              <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" aria-label="Sudah diterima panitia" />
            ) : (
              <Clock3 className="mt-0.5 h-3 w-3 shrink-0 text-amber-500" aria-label="Menunggu penyerahan" />
            )}
            <span className="min-w-0 flex-1">
              <span className="break-words font-bold text-ink">{d.name}</span>
              {d.is_pic && <Crown className="ml-0.5 inline h-3 w-3 text-gold" aria-label="PJ (Penanggung Jawab)" />}
              {d.qty_label && (
                <span className="block whitespace-pre-line break-words text-[10px] font-semibold leading-snug text-stone-400">
                  {d.qty_label}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>

      {hidden > 0 && (
        <>
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-label={`Lihat semua ${donors.length} donatur untuk ${itemName}`}
            className="press mt-1.5 inline-flex w-full items-center justify-center gap-0.5 whitespace-nowrap rounded-full bg-white px-2 py-1 text-[10px] font-extrabold text-emerald-700 ring-1 ring-emerald-200 transition hover:bg-emerald-50 active:scale-[0.97]"
          >
            Lihat semua ({donors.length})
            <ChevronRight className="h-3 w-3 shrink-0 opacity-60" />
          </button>

          <BottomSheet open={open} onClose={() => setOpen(false)} title={itemName}>
            <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px] font-extrabold text-emerald-700">
              <Users className="h-3.5 w-3.5 shrink-0" /> {title}
              {hiddenCount > 0 ? (
                <span className="font-semibold text-stone-400">· ada yang tampil tanpa nama</span>
              ) : donors.length !== donorCount ? (
                <span className="font-semibold text-stone-400">· {donors.length} catatan kesediaan</span>
              ) : null}
            </p>
            {targetLabel && (
              <p className="mt-1 flex items-start gap-1.5 text-[12px] font-semibold text-stone-500">
                <Target className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span className="min-w-0">Target: {targetLabel}</span>
              </p>
            )}
            <p className="mt-1 text-[11.5px] font-semibold text-stone-400">
              {receivedCount} dari {donors.length} kesediaan sudah diterima panitia.
            </p>

            <ul className="mt-3 space-y-2">
              {donors.map((d, i) => (
                <li key={`${d.name}-${i}`} className="rounded-2xl bg-emerald-50/60 px-3 py-2.5 ring-1 ring-emerald-100">
                  <p className="break-words text-[14px] font-extrabold leading-snug text-ink">
                    {d.name}
                    {d.is_pic && <Crown className="ml-1 inline h-3.5 w-3.5 text-gold" aria-label="PJ (Penanggung Jawab)" />}
                  </p>
                  {d.qty_label && (
                    <p className="mt-0.5 whitespace-pre-line break-words text-[12.5px] font-semibold leading-relaxed text-stone-500">
                      {d.qty_label}
                    </p>
                  )}
                  <div className="mt-1.5 flex flex-wrap items-center gap-1">
                    <span
                      className={`chip px-2 py-0.5 text-[10px] ${
                        d.received ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {d.received ? <CheckCircle2 className="h-3 w-3 shrink-0" /> : <Clock3 className="h-3 w-3 shrink-0" />}
                      {d.received ? "Diterima panitia" : "Menunggu penyerahan"}
                    </span>
                    {d.is_pic && (
                      <span className="chip bg-amber-100 px-2 py-0.5 text-[10px] text-amber-800">
                        <Crown className="h-3 w-3 shrink-0 text-gold" />
                        <PjLabel icon={false} />
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>

            <p className="mt-3 text-[11.5px] leading-relaxed text-stone-400">
              Nama ditampilkan sesuai izin pemberi; yang memilih tanpa nama tetap dihitung sebagai kebaikan.
              Tidak ada peringkat donatur. Nomor WhatsApp hanya dipegang panitia.
            </p>
            <button type="button" onClick={() => setOpen(false)} className="btn-secondary mt-4 w-full py-2.5 text-xs">
              Tutup
            </button>
          </BottomSheet>
        </>
      )}
    </div>
  );
}
