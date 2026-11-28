"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2, Archive } from "lucide-react";
import { deleteEventAction, setEventStatusAction } from "@/lib/actions";
import type { EventRow } from "@/lib/types";
import { reportActionError } from "@/lib/action-error";

/**
 * Pengaman hapus kegiatan: wajib ketik nama kegiatan dulu.
 * Menyediakan alternatif "Arsipkan Saja" agar data tidak hilang permanen.
 * Dipakai di kartu Kelola Kegiatan dan sheet aksi cepat dashboard.
 */
export function EventDangerZone({ event, onClose }: { event: EventRow; onClose?: () => void }) {
  const [typed, setTyped] = useState("");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const router = useRouter();
  const match = typed.trim() === event.title.trim();

  function run(fn: () => Promise<{ ok: boolean; error?: string }>) {
    setError("");
    startTransition(async () => {
      try {
        const res = await fn();
        if (!res.ok) setError(res.error || "Terjadi kesalahan.");
        else {
          onClose?.();
          router.refresh();
        }
      } catch (e) {
        setError(reportActionError(e));
      }
    });
  }

  return (
    <div className="rounded-xl bg-rose-50 px-4 py-3 ring-1 ring-rose-200">
      <p className="text-xs font-extrabold text-rose-700">Hapus permanen kegiatan ini?</p>
      <p className="mt-1 text-[12px] leading-relaxed text-rose-600">
        Semua item, pengajuan, penerimaan, sisa barang, foto, usulan, dan riwayat ikut terhapus. Tidak bisa dibatalkan.
        Jika hanya ingin menyembunyikan dari publik, pilih <b>Arsipkan Saja</b>.
      </p>
      <label className="label mt-3" htmlFor={`hapus-${event.id}`}>
        Ketik nama kegiatan: <span className="normal-case tracking-normal text-rose-700">{event.title}</span>
      </label>
      <input
        id={`hapus-${event.id}`}
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        className="input py-2 text-xs"
        placeholder={event.title}
        autoComplete="off"
      />
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!match || pending}
          onClick={() => run(() => deleteEventAction(event.id))}
          className="btn-danger px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Trash2 className="h-3.5 w-3.5" /> Hapus Permanen
        </button>
        {event.status !== "archived" && (
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => setEventStatusAction(event.id, "archived"))}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            <Archive className="h-3.5 w-3.5" /> Arsipkan Saja
          </button>
        )}
        <button type="button" onClick={onClose} className="btn-ghost px-3 py-1.5 text-xs">
          Batal
        </button>
      </div>
      {error && <p className="mt-2 text-[12px] font-semibold text-rose-600">{error}</p>}
    </div>
  );
}
