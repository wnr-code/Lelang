"use client";

import { useEffect } from "react";
import { watchInstallPrompt } from "@/lib/pwa-client";

/**
 * Daftarkan service worker sekali di seluruh halaman (agar push tetap aktif
 * saat app ditutup) dan tangkap ajakan pasang PWA dari browser.
 */
export function SwRegister() {
  useEffect(() => {
    const stopWatching = watchInstallPrompt();
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return stopWatching;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    return stopWatching;
  }, []);
  return null;
}
