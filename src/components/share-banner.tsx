"use client";

import { useState } from "react";
import { Share2, Check, Loader2 } from "lucide-react";
import { absoluteShareUrl, SITE_URL } from "@/lib/site";

/**
 * Tombol "Bagikan" untuk media sosial. Berusaha membagikan gambar yang dipilih + tautan
 * lewat share sheet bawaan perangkat (WhatsApp, Instagram, dll). Bila browser tidak
 * mendukung berbagi file, jatuh ke berbagi tautan, lalu ke salin tautan.
 */
export function ShareBanner({
  url = "/",
  title = "Lelang Kebaikan Bersama Cigatas",
  text = "Satu Kepedulian, Banyak Kebaikan. Yuk ikut lelang kebaikan! #UlahTinggalAngger",
  image = "/images/banner-lelang-kebaikan.png",
  imageFilename = "lelang-kebaikan-cigatas.png",
  label = "Bagikan",
  className = "",
}: {
  url?: string;
  title?: string;
  text?: string;
  image?: string;
  imageFilename?: string;
  label?: string;
  className?: string;
}) {
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [note, setNote] = useState("");

  async function share() {
    if (state === "busy") return;
    setState("busy");
    setNote("");
    const origin = typeof window !== "undefined" ? window.location.origin : SITE_URL;
    const fullUrl = absoluteShareUrl(url, origin);
    const data = { title, text, url: fullUrl };
    try {
      // Coba sertakan gambar banner sebagai file.
      let file: File | null = null;
      try {
        const res = await fetch(image);
        if (res.ok) {
          const blob = await res.blob();
          file = new File([blob], imageFilename, { type: blob.type || "image/png" });
        }
      } catch {}
      const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
      if (file && nav.canShare && nav.canShare({ files: [file] })) {
        await navigator.share({ ...data, files: [file] });
      } else if (navigator.share) {
        await navigator.share(data);
      } else {
        await navigator.clipboard.writeText(`${text}\n${fullUrl}`);
        setNote("Tautan disalin — tempel di media sosial.");
      }
      setState("done");
      setTimeout(() => { setState("idle"); setNote(""); }, 2600);
    } catch (e) {
      // Batal oleh pengguna bukan kesalahan; selain itu coba salin tautan.
      if (e instanceof DOMException && e.name === "AbortError") {
        setState("idle");
        return;
      }
      try {
        await navigator.clipboard.writeText(`${text}\n${fullUrl}`);
        setNote("Tautan disalin — tempel di media sosial.");
        setState("done");
        setTimeout(() => { setState("idle"); setNote(""); }, 2600);
      } catch {
        setState("idle");
        setNote("Gagal membagikan. Coba lagi.");
      }
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        onClick={share}
        disabled={state === "busy"}
        aria-label={label}
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-[13px] font-extrabold text-white shadow-sm transition hover:bg-emerald-800 active:scale-[0.98] disabled:opacity-70 ${className}`}
      >
        {state === "busy" ? <Loader2 className="h-4 w-4 animate-spin" /> : state === "done" ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}
        {state === "done" ? "Terbagikan" : label}
      </button>
      {note && <span className="text-[11px] font-semibold text-emerald-700">{note}</span>}
    </span>
  );
}
