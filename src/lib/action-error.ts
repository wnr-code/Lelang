// Kegagalan pemanggilan server action (jaringan putus, deploy baru saat halaman
// masih terbuka, Worker sibuk) TIDAK boleh membuat halaman crash dengan
// "Application error: a client-side exception has occurred".
// Helper ini mengubah exception menjadi pesan ramah, dan memuat ulang halaman
// satu kali bila penyebabnya versi aplikasi yang usang setelah deploy.

const RELOAD_KEY = "lelang:action-reload-at";

/** Error khas halaman usang: action ID/chunk lama tidak dikenal server baru. */
export function isStaleVersionError(e: unknown): boolean {
  const msg = e instanceof Error ? `${e.name} ${e.message}` : String(e);
  return /Failed to find Server Action|older or newer deployment|ChunkLoadError|Loading chunk|Importing a module script failed|dynamically imported module/i.test(msg);
}

/** Klasifikasi exception transport menjadi pesan yang bisa dipahami warga/panitia. */
export function actionErrorMessage(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (isStaleVersionError(e)) {
    return "Aplikasi baru diperbarui. Muat ulang halaman ini, lalu ulangi.";
  }
  if (/Failed to fetch|NetworkError|Load failed|fetch failed|network|timeout|aborted|ERR_/i.test(msg)) {
    return "Koneksi internet bermasalah. Periksa sinyal, lalu coba lagi.";
  }
  if (/payload|entity|too large|413|body exceeded/i.test(msg)) {
    return "File terlalu besar untuk dikirim. Coba foto yang lebih kecil.";
  }
  return "Gagal terhubung ke server. Coba lagi beberapa saat.";
}

/**
 * Dipakai di catch semua pemanggilan server action.
 * Mengembalikan pesan untuk ditampilkan; bila error versi usang, jadwalkan
 * reload otomatis satu kali (jeda 30 dtk agar tidak loop reload).
 */
export function reportActionError(e: unknown): string {
  console.error("action", e);
  if (typeof window !== "undefined" && isStaleVersionError(e)) {
    try {
      const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
      if (Date.now() - last > 30_000) {
        sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
        setTimeout(() => window.location.reload(), 1500);
        return "Aplikasi baru diperbarui. Halaman dimuat ulang otomatis — silakan ulangi setelahnya.";
      }
    } catch {}
    return "Versi halaman sudah usang. Tutup lalu buka kembali halaman ini, kemudian ulangi.";
  }
  return actionErrorMessage(e);
}
