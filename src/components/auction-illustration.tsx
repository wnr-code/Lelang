"use client";

import { AnimatedGavel } from "@/components/animated-gavel";

/**
 * Ilustrasi "papan lelang hidup" untuk onboarding PWA.
 *
 * Semuanya CSS + komponen yang sudah ada (palu beranimasi), tanpa gambar baru
 * dan tanpa pustaka animasi: ringan untuk HP kelas menengah, dan otomatis
 * berhenti bila perangkat memilih "kurangi animasi" (aturan di globals.css).
 */
export function AuctionIllustration({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`relative mx-auto w-full overflow-hidden rounded-[24px] bg-gradient-to-b from-emerald-800 via-emerald-700 to-emerald-900 ${
        compact ? "h-40" : "h-56"
      }`}
      aria-hidden
    >
      {/* Cahaya lembut di belakang palu */}
      <span className="animate-bid-halo absolute left-1/2 top-6 h-24 w-24 -translate-x-1/2 rounded-full bg-gold/40 blur-xl" />
      <span className="absolute -right-8 -top-10 h-32 w-32 rounded-full bg-emerald-400/20 blur-2xl" />
      <span className="absolute -bottom-12 -left-10 h-32 w-32 rounded-full bg-gold/10 blur-2xl" />

      {/* Palu mengetuk di tengah */}
      <div className="absolute left-1/2 top-3 -translate-x-1/2">
        <AnimatedGavel size={compact ? 62 : 84} />
      </div>

      {/* Papan kebutuhan: dua kartu melayan dengan progres terisi */}
      <div className={`absolute inset-x-4 ${compact ? "bottom-3" : "bottom-4"} space-y-2`}>
        <BidCard emoji="🧻" name="Tisu Makan & Tisu Halus" qty="12 dari 20 Dus" delay="0s" />
        {!compact && <BidCard emoji="💧" name="Air Mineral" qty="8 dari 10 Dus" delay="0.6s" />}
      </div>

      {/* Label LIVE kecil di pojok, menandai papan yang bergerak */}
      <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white ring-1 ring-white/25">
        <span className="animate-live-pulse h-1.5 w-1.5 rounded-full bg-gold" /> Live
      </span>
    </div>
  );
}

function BidCard({ emoji, name, qty, delay }: { emoji: string; name: string; qty: string; delay: string }) {
  return (
    <div
      className="animate-bid-float rounded-2xl bg-white/95 px-3 py-2 shadow-lg ring-1 ring-black/5"
      style={{ animationDelay: delay }}
    >
      <div className="flex items-center gap-2">
        <span className="text-base leading-none">{emoji}</span>
        <p className="min-w-0 flex-1 truncate text-[12px] font-extrabold text-ink">{name}</p>
        <span className="shrink-0 text-[10px] font-bold text-emerald-700">{qty}</span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-stone-200">
        <div className="animate-bid-fill h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-700" style={{ animationDelay: delay }} />
      </div>
    </div>
  );
}

/**
 * Contoh notifikasi Android — bentuk & isinya sama dengan yang benar-benar
 * dikirim dispatcher, supaya anggota tahu apa yang akan muncul di layar HP.
 */
export function NotificationPreview({
  title = "🎯 Aep Saepuloh Ikut Lelang Tisu Makan & Tisu Halus!",
  body = "19:20:02 · Sabtu, 5 Desember 2026",
  delay = "0s",
}: {
  title?: string;
  body?: string;
  delay?: string;
}) {
  return (
    <div className="animate-notif-in rounded-2xl bg-stone-900/95 px-3.5 py-3 text-white shadow-xl ring-1 ring-white/10" style={{ animationDelay: delay }}>
      <div className="flex items-center gap-1.5 text-[10px] font-bold text-stone-400">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon-192.png" alt="" className="h-3.5 w-3.5 rounded" />
        <span>Cigatas</span>
        <span aria-hidden>·</span>
        <span>sekarang</span>
      </div>
      <p className="mt-1 text-[13px] font-extrabold leading-snug">{title}</p>
      <p className="mt-0.5 text-[11.5px] font-semibold leading-snug text-stone-300">{body}</p>
    </div>
  );
}
