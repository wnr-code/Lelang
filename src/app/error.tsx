"use client";

// Jaring pengaman: error client apa pun (mis. gagal memuat chunk setelah deploy
// baru) tampil sebagai halaman pemulihan yang ramah, bukan "Application error"
// polos bawaan Next.js. Versi usang → reload otomatis satu kali.

import { useEffect } from "react";
import Link from "next/link";
import { RefreshCw, Home } from "lucide-react";
import { isStaleVersionError } from "@/lib/action-error";

const RELOAD_KEY = "lelang:action-reload-at";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const stale = isStaleVersionError(error);

  useEffect(() => {
    console.error(error);
  }, [error]);

  useEffect(() => {
    if (!stale) return;
    try {
      const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
      if (Date.now() - last > 30_000) {
        sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
        const t = setTimeout(() => window.location.reload(), 1500);
        return () => clearTimeout(t);
      }
    } catch {}
  }, [stale]);

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-6 text-center">
      <div className="card w-full space-y-4 px-6 py-8">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50">
          <RefreshCw className="h-7 w-7 text-emerald-600" />
        </div>
        <h1 className="text-lg font-extrabold text-ink">Halaman perlu dimuat ulang</h1>
        <p className="text-sm leading-relaxed text-stone-500">
          {stale
            ? "Aplikasi baru saja diperbarui. Halaman akan dimuat ulang otomatis — setelah itu silakan ulangi aksi Anda."
            : "Terjadi gangguan saat menampilkan halaman ini. Data Anda tetap aman. Muat ulang untuk melanjutkan."}
        </p>
        <div className="grid gap-2">
          <button onClick={() => window.location.reload()} className="btn-primary py-3 text-sm">
            <RefreshCw className="h-4 w-4" /> Muat Ulang Halaman
          </button>
          <button onClick={reset} className="btn-secondary py-3 text-sm">Coba Lagi Tanpa Reload</button>
          <Link href="/" className="btn-ghost py-2 text-xs">
            <Home className="h-3.5 w-3.5" /> Kembali ke Beranda
          </Link>
        </div>
      </div>
    </div>
  );
}
