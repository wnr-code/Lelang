"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, ChevronDown, Archive, AlertTriangle } from "lucide-react";
import { SubmissionStatusChip } from "@/components/ui";
import { SubmissionCard } from "@/components/panitia-submissions";
import type { SubmissionRow } from "@/lib/types";

type SubWithMeta = SubmissionRow & {
  item_name: string;
  event_title: string;
  event_slug: string;
  item_kind?: string;
  received_at?: string | null;
};

/**
 * Kartu sederhana di dasbor aktif: pengajuan arsip TIDAK dicampur ke daftar,
 * cukup satu pintu ringkas ke bagian Arsip. Tetap menyebut jumlah yang masih
 * menunggu supaya tidak ada yang terlewat tanpa sepengetahuan panitia.
 */
export function ArchiveNoticeCard({ total, waiting }: { total: number; waiting: number }) {
  if (total <= 0) return null;
  return (
    <Link
      href="/panitia/pengajuan?arsip=1"
      className="press card mt-4 flex items-center gap-3 px-4 py-3 ring-1 ring-stone-200 transition hover:bg-stone-50"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-stone-800 text-white">
        <Archive className="h-5 w-5" strokeWidth={2} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-extrabold text-ink">Arsip kegiatan</span>
        <span className="block text-[11.5px] leading-snug text-stone-500">
          {total} pengajuan dari kegiatan yang sudah lewat disimpan di bagian Arsip.
        </span>
        {waiting > 0 && (
          <span className="mt-1 inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
            <AlertTriangle className="h-3 w-3 shrink-0" /> {waiting} masih menunggu tindakan
          </span>
        )}
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-stone-400" />
    </Link>
  );
}

/** Label besar penanda bagian Arsip, supaya jelas sedang tidak di dasbor aktif. */
export function ArchiveBanner({ total, waiting }: { total: number; waiting: number }) {
  return (
    <div className="mb-4 overflow-hidden rounded-[22px] bg-stone-800 px-4 py-4 text-white">
      <p className="flex items-center gap-2 text-[26px] font-black leading-none tracking-tight">
        <span aria-hidden="true">🚫</span> ARSIP
      </p>
      <p className="mt-2 text-[12px] leading-relaxed text-stone-300">
        Kegiatan sudah lewat atau diarsipkan. {total} pengajuan dipisah ke sini supaya dasbor aktif tidak campur aduk.
      </p>
      {waiting > 0 && (
        <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-2.5 py-1 text-[11.5px] font-extrabold text-stone-900">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> {waiting} masih menunggu — buka detail untuk menindak
        </p>
      )}
      <Link
        href="/panitia/pengajuan"
        className="press mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-[11.5px] font-bold text-white ring-1 ring-white/20 transition hover:bg-white/20"
      >
        Kembali ke dasbor aktif <ChevronRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}

/**
 * Kartu arsip yang SIMPLE: satu baris nama + kebutuhan + status.
 * Detail dan tombol aksi tetap tersedia lewat tombol buka, jadi tidak ada
 * fungsi yang hilang — hanya tidak menumpuk di layar.
 */
export function ArchivedSubmissionCard({ sub }: { sub: SubWithMeta }) {
  const [open, setOpen] = useState(false);
  const unit = sub.unit && !sub.qty_label.includes(sub.unit) ? ` ${sub.unit}` : "";
  return (
    <div className="rounded-2xl bg-white px-3.5 py-2.5 ring-1 ring-stone-200">
      <div className="flex items-center gap-2.5">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-bold leading-tight text-ink">{sub.nickname}</p>
          <p className="mt-0.5 truncate text-[11.5px] leading-snug text-stone-500">
            {sub.item_name}
            <span className="font-semibold text-stone-400"> · {sub.qty_label || "Secukupnya"}{unit}</span>
          </p>
        </div>
        <SubmissionStatusChip status={sub.status} />
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label={open ? `Tutup detail ${sub.nickname}` : `Buka detail ${sub.nickname}`}
          className="press flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-stone-400 ring-1 ring-stone-200 transition hover:bg-stone-50"
        >
          <ChevronDown className={`h-4 w-4 transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
        </button>
      </div>
      {open && (
        <div className="mt-2.5 border-t border-stone-100 pt-2.5">
          <SubmissionCard sub={sub} />
        </div>
      )}
    </div>
  );
}
