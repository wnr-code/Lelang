"use client";

import { useState } from "react";
import { Trash2, AlertTriangle, Loader2, ShieldAlert } from "lucide-react";
import { BottomSheet } from "./bottom-sheet";
import { useAction } from "./use-action";
import { purgeRejectedSubmissionsAction } from "@/lib/actions";

/**
 * Tombol sampah: hapus permanen semua pengajuan DITOLAK pada layar yang sedang
 * dibuka panitia (aktif / arsip, dan satu kegiatan bila sedang difilter).
 *
 * Aksi destruktif, jadi:
 * - hanya muncul bila memang ada yang ditolak;
 * - isi konfirmasi muncul dari bawah dan menyebut jumlah + cakupan persis;
 * - tombol hapus baru aktif setelah panitia mencentang pernyataan paham;
 * - yang masih tercatat diterima fisik dilewati server, tidak ikut terhapus.
 */
export function PurgeRejectedButton({
  count,
  scope,
  eventId,
  eventTitle = "",
}: {
  count: number;
  scope: "aktif" | "arsip";
  eventId?: number;
  eventTitle?: string;
}) {
  const [open, setOpen] = useState(false);
  const [paham, setPaham] = useState(false);
  const { run, error, isBusy, setError } = useAction();
  const busy = isBusy("purge");

  if (!count || count <= 0) return null;

  const cakupan = eventTitle
    ? `kegiatan “${eventTitle}”`
    : scope === "arsip"
      ? "semua kegiatan arsip"
      : "semua kegiatan aktif";

  function close() {
    setOpen(false);
    setPaham(false);
    setError("");
  }

  function hapus() {
    if (!paham || busy) return;
    run(
      () => purgeRejectedSubmissionsAction(scope, eventId),
      () => close(),
      "purge"
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Hapus ${count} pengajuan ditolak pada ${cakupan}`}
        title={`Hapus ${count} pengajuan ditolak`}
        className="press inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-rose-50 px-3 py-2 text-[12px] font-extrabold text-rose-600 ring-1 ring-rose-200 transition hover:bg-rose-100 active:scale-[0.97]"
      >
        <Trash2 className="h-4 w-4 shrink-0" />
        Hapus {count} ditolak
      </button>

      <BottomSheet open={open} onClose={close} title="Hapus pengajuan ditolak?">
        <div className="rounded-2xl bg-rose-50 px-4 py-3.5 ring-1 ring-rose-200">
          <p className="flex items-center gap-1.5 text-[12px] font-extrabold uppercase tracking-wide text-rose-700">
            <AlertTriangle className="h-4 w-4 shrink-0" /> Tidak bisa dibatalkan
          </p>
          <p className="mt-1.5 text-[14px] leading-relaxed text-ink">
            <b>{count} pengajuan berstatus Ditolak</b> pada {cakupan} akan dihapus permanen dari database,
            beserta kode lacaknya.
          </p>
        </div>

        <ul className="mt-3 space-y-1.5 text-[12.5px] leading-relaxed text-stone-500">
          <li className="flex items-start gap-1.5">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
            Pengajuan <b>menunggu, perlu konfirmasi, disetujui, dan diterima</b> tidak ikut terhapus.
          </li>
          <li className="flex items-start gap-1.5">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
            Bila ada yang masih tercatat <b>diterima fisik</b>, data itu dilewati — barangnya nyata ada.
          </li>
          <li className="flex items-start gap-1.5">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
            Jumlah terkumpul pada kartu kebutuhan tidak berubah, karena yang ditolak memang belum dihitung.
          </li>
          <li className="flex items-start gap-1.5">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-stone-400" />
            Jejak audit penghapusan tetap disimpan panitia.
          </li>
        </ul>

        <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-2xl bg-stone-50 px-3.5 py-3 ring-1 ring-stone-200">
          <input
            type="checkbox"
            checked={paham}
            onChange={(e) => setPaham(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-rose-600"
          />
          <span className="text-[12.5px] font-semibold leading-relaxed text-ink">
            Saya paham data yang dihapus tidak bisa dikembalikan.
          </span>
        </label>

        {error && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600">{error}</p>}

        <div className="mt-4 flex gap-2">
          <button type="button" onClick={close} className="btn-secondary flex-1 py-2.5 text-xs">
            Batal
          </button>
          <button
            type="button"
            onClick={hapus}
            disabled={!paham || busy}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-rose-600 px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50 active:scale-[0.97]"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
            {busy ? "Menghapus..." : `Hapus ${count} data`}
          </button>
        </div>
      </BottomSheet>
    </>
  );
}
