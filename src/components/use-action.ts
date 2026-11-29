"use client";

import { useState, useTransition } from "react";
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
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState("");
  const router = useRouter();

  function run(fn: () => Promise<Res>, onOk?: () => void, key = "default") {
    if (busyKey === key) return; // cegah ketuk ganda pada tombol yang sama
    setError("");
    setBusyKey(key);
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
        setBusyKey(null);
      }
    });
  }

  const isBusy = (key = "default") => busyKey === key;
  return { pending, error, run, setError, isBusy, busyKey };
}
