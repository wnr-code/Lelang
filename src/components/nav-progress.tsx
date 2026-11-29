"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

/**
 * Bilah progres tipis di atas layar saat pindah halaman.
 *
 * Alasan: semua halaman force-dynamic dan mengambil data dari Supabase, jadi
 * ketukan menu bisa menunggu 1–3 detik tanpa tanda apa pun — terasa "macet".
 * Bilah ini muncul seketika saat tautan internal diketuk, lalu hilang begitu
 * alamat benar-benar berganti (termasuk perubahan query seperti ?event=2).
 */
export function NavProgress() {
  const pathname = usePathname();
  const [active, setActive] = useState(false);
  const fromRef = useRef("");

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      const a = el?.closest?.("a");
      if (!a) return;
      const href = a.getAttribute("href") || "";
      if (!href || a.target === "_blank" || a.hasAttribute("download")) return;
      if (href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:") || href.startsWith("javascript:")) return;
      let url: URL;
      try {
        url = new URL(a.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      // Tujuan sama persis (termasuk query) → tidak ada navigasi, jangan tampilkan.
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      fromRef.current = window.location.href;
      setActive(true);
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  // Sembunyikan bila alamat sudah berganti; batas 8 detik agar tidak menggantung.
  useEffect(() => {
    if (!active) return;
    const started = Date.now();
    const id = window.setInterval(() => {
      if (window.location.href !== fromRef.current || Date.now() - started > 8000) {
        setActive(false);
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [active]);

  // Kembali/maju lewat tombol browser juga mengakhiri indikator.
  useEffect(() => setActive(false), [pathname]);

  if (!active) return null;
  return <div className="nav-progress" role="progressbar" aria-label="Memuat halaman" />;
}
