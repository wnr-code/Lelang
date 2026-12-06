"use client";

import { useState } from "react";
import Link from "next/link";
import { Settings2, Package, CalendarDays, Link2, Trash2 } from "lucide-react";
import { BottomSheet } from "@/components/bottom-sheet";
import { EventDangerZone } from "@/components/event-danger-zone";
import type { EventRow } from "@/lib/types";

/**
 * Aksi cepat kegiatan terdekat dari dashboard: buka sheet Android berisi
 * kelola item, kelola kegiatan, link publik, dan hapus dengan pengaman nama.
 * Dashboard tetap ringkas — hanya satu tombol pemicu.
 */
export function DashboardEventActions({ event }: { event: EventRow }) {
  const [open, setOpen] = useState(false);
  const [danger, setDanger] = useState(false);

  function close() {
    setOpen(false);
    setDanger(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="mt-2 inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-[12px] font-bold text-white transition hover:bg-white/25"
      >
        <Settings2 className="h-3.5 w-3.5" /> Kelola Kegiatan
      </button>
      <BottomSheet open={open} onClose={close} title={event.title}>
        <div className="space-y-3">
          <p className="text-xs leading-relaxed text-stone-500">
            Aksi cepat untuk kegiatan ini. Hapus permanen tersedia dengan pengaman ketik nama kegiatan.
          </p>
          <div className="space-y-2">
            <Link href={`/panitia/kebutuhan?event=${event.id}`} className="btn-secondary w-full py-2 text-xs">
              <Package className="h-3.5 w-3.5" /> Kelola Item / Kebutuhan
            </Link>
            <Link href="/panitia/kegiatan" className="btn-ghost w-full py-2 text-xs">
              <CalendarDays className="h-3.5 w-3.5" /> Kelola Kegiatan (edit, status, link)
            </Link>
            {event.status !== "draft" && (
              <a href={`/kegiatan/${event.slug}`} target="_blank" rel="noopener noreferrer" className="btn-ghost w-full py-2 text-xs">
                <Link2 className="h-3.5 w-3.5" /> Link Publik
              </a>
            )}
          </div>
          {!danger ? (
            <button type="button" onClick={() => setDanger(true)} className="btn-danger w-full py-2 text-xs">
              <Trash2 className="h-3.5 w-3.5" /> Hapus Kegiatan
            </button>
          ) : (
            <EventDangerZone event={event} onClose={close} />
          )}
        </div>
      </BottomSheet>
    </>
  );
}
