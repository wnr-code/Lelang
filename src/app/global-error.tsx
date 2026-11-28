"use client";

// Jaring pengaman terakhir: error di root layout sekalipun tetap tampil sebagai
// halaman pemulihan ramah (bukan "Application error" polos). Wajib membawa
// <html>/<body> sendiri karena menggantikan root layout.

import { useEffect } from "react";
import "./globals.css";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="id">
      <body>
        <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 text-center">
          <div className="card w-full space-y-4 px-6 py-8">
            <h1 className="text-lg font-extrabold text-ink">Halaman perlu dimuat ulang</h1>
            <p className="text-sm leading-relaxed text-stone-500">
              Terjadi gangguan saat menampilkan aplikasi. Data Anda tetap aman. Muat ulang untuk melanjutkan.
            </p>
            <div className="grid gap-2">
              <button onClick={() => window.location.reload()} className="btn-primary py-3 text-sm">Muat Ulang Halaman</button>
              <button onClick={reset} className="btn-secondary py-3 text-sm">Coba Lagi</button>
            </div>
          </div>
        </div>
      </body>
    </html>
  );
}
