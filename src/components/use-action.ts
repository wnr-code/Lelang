"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { reportActionError } from "@/lib/action-error";

type Res = { ok: boolean; error?: string; message?: string };

/**
 * Menjalankan server action dengan umpan balik per-tombol.
 *
 * Sebelumnya satu `pending` dipakai bersama seluruh kartu, sehingga menekan satu
 * tombol mematikan semua tombol lain sampai selesai — terasa "macet". Sekarang
 * hanya tombol yang ditekan yang sibuk (lihat `isBusy(key)`), tombol lain tetap
 * bisa dipakai, dan tombol yang sibuk menampilkan spinner.
 */
export function useAction() {
  const [pending, startTransition] = useTransition();
  // Kumpulan key yang sedang sibuk, bukan satu key. Dulu aksi kedua menimpa key
  // aksi pertama, lalu selesainya aksi pertama menghapus spinner aksi kedua —
  // tombol terlihat "diam" padahal masih memproses (dan bisa ditekan lagi).
  const [busyKeys, setBusyKeys] = useState<ReadonlySet<string>>(() => new Set());
  const busyRef = useRef<Set<string>>(new Set());
  const [error, setError] = useState("");
  const router = useRouter();

  function run(fn: () => Promise<Res>, onOk?: () => void, key = "default") {
    // ref diperiksa lebih dulu: ketuk ganda dalam satu frame belum sempat re-render.
    if (busyRef.current.has(key)) return;
    busyRef.current.add(key);
    setError("");
    setBusyKeys(new Set(busyRef.current));
    startTransition(async () => {
      try {
        const res = await fn();
        if (!res.ok) setError(res.error || "Terjadi kesalahan.");
        else {
          onOk?.();
          router.refresh();
        }
      } catch (e) {
        setError(reportActionError(e));
      } finally {
        busyRef.current.delete(key);
        setBusyKeys(new Set(busyRef.current));
      }
    });
  }

  const isBusy = (key = "default") => busyKeys.has(key);
  return { pending, error, run, setError, isBusy, busyKey: busyKeys.values().next().value ?? null };
}
