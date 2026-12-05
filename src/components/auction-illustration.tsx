"use client";

import Image from "next/image";
import { Gavel, HandHeart, PackageCheck, Bell } from "lucide-react";

/**
 * Ilustrasi onboarding: miniatur layar aplikasi Lelang Kebaikan.
 *
 * Sengaja meniru UI asli (papan kebutuhan, bar progres ganda emas/hijau, badge
 * status, tombol "Ikut Lelang") supaya calon pengguna langsung mengenali
 * tampilan yang akan mereka pakai — bukan gambar hiasan yang tidak berkaitan.
 *
 * Semua animasi CSS ringan dan otomatis berhenti bila perangkat memilih
 * "kurangi animasi" (aturan global di globals.css).
 */
export function AuctionIllustration({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`relative mx-auto w-full overflow-hidden rounded-[24px] bg-gradient-to-br from-emerald-700 via-emerald-800 to-emerald-950 ${
        compact ? "h-44" : "h-72"
      }`}
      aria-hidden
    >
      {/* Cahaya lembut & ornamen emas */}
      <span className="animate-bid-halo absolute left-1/2 top-4 h-24 w-24 -translate-x-1/2 rounded-full bg-gold/40 blur-xl" />
      <span className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-emerald-400/20 blur-2xl" />
      <span className="animate-shine pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/15 to-transparent" />

      {/* Bingkai HP: layar aplikasi */}
      <div
        className={`absolute left-1/2 -translate-x-1/2 rounded-[20px] bg-emerald-950/70 p-1.5 shadow-2xl ring-1 ring-white/20 ${
          compact ? "top-2 w-[206px]" : "top-2 w-[228px]"
        }`}
      >
        <div className="overflow-hidden rounded-[15px] bg-cream">
          {/* Kepala aplikasi */}
          <div className="flex items-center gap-1.5 bg-white px-2.5 py-2">
            <Image src="/images/gavel.webp" alt="" width={20} height={20} className="animate-gavel h-5 w-5 shrink-0" />
            <div className="min-w-0 flex-1 leading-none">
              <p className="truncate text-[9px] font-extrabold text-emerald-800">Lelang Kebaikan</p>
              <p className="truncate text-[7px] font-semibold text-stone-400">Cigatas · Berbagi bersama</p>
            </div>
            <span className="relative flex h-4 w-4 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
              <Bell className="h-2.5 w-2.5" />
              <span className="animate-live-pulse absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-gold" />
            </span>
          </div>

          {/* Papan lelang berjalan */}
          <div className="mx-2 mt-2 flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-emerald-700 to-emerald-600 px-2 py-1.5">
            <Gavel className="h-3 w-3 shrink-0 text-gold" />
            <p className="min-w-0 flex-1 truncate text-[8px] font-extrabold text-white">Kebutuhan sedang dibuka</p>
            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-white/20 px-1 py-0.5 text-[6.5px] font-extrabold uppercase text-white">
              <span className="animate-live-pulse h-1 w-1 rounded-full bg-gold" /> Live
            </span>
          </div>

          {/* Kartu kebutuhan — sama seperti kartu asli di aplikasi */}
          <div className="space-y-1.5 px-2 pb-2 pt-1.5">
            <MiniItemCard
              emoji="🧻"
              name="Tisu Makan & Tisu Halus"
              target="Target: 20 Dus"
              status="Dalam proses"
              tone="amber"
              committed={72}
              received={45}
              delay="0s"
              withButton={!compact}
            />
            {!compact && (
              <MiniItemCard
                emoji="💧"
                name="Air Mineral"
                target="Target: 10 Dus"
                status="Terpenuhi"
                tone="emerald"
                committed={100}
                received={100}
                delay="0.5s"
                withButton={false}
                minimal
              />
            )}
          </div>
        </div>
      </div>

      {/* Kabar masuk ke layar — mengambang di atas bingkai */}
      {!compact && (
        <div className="animate-notif-in absolute bottom-3 left-3 right-3 rounded-xl bg-stone-900/95 px-2.5 py-2 shadow-xl ring-1 ring-white/10" style={{ animationDelay: "0.9s" }}>
          <div className="flex items-center gap-1">
            <Image src="/icon-192.png" alt="" width={12} height={12} className="h-3 w-3 rounded" />
            <p className="text-[7px] font-bold text-stone-400">Lelang Kebaikan · sekarang</p>
          </div>
          <p className="mt-0.5 truncate text-[9px] font-extrabold text-white">🎯 Aep Saepuloh Ikut Lelang Tisu Makan!</p>
          <p className="text-[7.5px] font-semibold text-stone-300">19:20:02 · Sabtu, 5 Desember 2026</p>
        </div>
      )}
    </div>
  );
}

/** Kartu kebutuhan mini: ikon, nama, target, bar progres ganda, tombol ikut lelang. */
function MiniItemCard({
  emoji,
  name,
  target,
  status,
  tone,
  committed,
  received,
  delay,
  withButton,
  minimal = false,
}: {
  emoji: string;
  name: string;
  target: string;
  status: string;
  tone: "amber" | "emerald";
  committed: number;
  received: number;
  delay: string;
  withButton: boolean;
  /** Baris ringkas: hanya nama, badge, dan bar — untuk kartu kedua di ilustrasi. */
  minimal?: boolean;
}) {
  const chip = {
    amber: "bg-amber-100 text-amber-800",
    emerald: "bg-emerald-100 text-emerald-800",
  }[tone];

  return (
    <div className="animate-bid-float rounded-lg bg-white px-2 py-1.5 shadow-sm ring-1 ring-emerald-900/5" style={{ animationDelay: delay }}>
      <div className="flex items-center gap-1.5">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-emerald-50 text-[10px] leading-none">{emoji}</span>
        <p className="min-w-0 flex-1 truncate text-[8.5px] font-extrabold leading-tight text-ink">{name}</p>
        <span className={`shrink-0 rounded-full px-1 py-0.5 text-[6px] font-extrabold ${chip}`}>{status}</span>
      </div>
      {!minimal && <p className="mt-0.5 text-[7px] font-semibold text-stone-400">{target}</p>}
      {/* Bar progres ganda: komitmen (emas) + diterima fisik (hijau) */}
      <div className="relative mt-1 h-1.5 overflow-hidden rounded-full bg-stone-100">
        <div className="absolute inset-y-0 left-0 rounded-full bg-amber-300" style={{ width: `${committed}%` }} />
        {received >= 100 ? (
          // Sudah terpenuhi: bar penuh, tidak perlu beranimasi.
          <div className="absolute inset-y-0 left-0 w-full rounded-full bg-gradient-to-r from-emerald-700 to-emerald-500" />
        ) : (
          <div
            className="animate-bid-fill absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-emerald-700 to-emerald-500"
            style={{ animationDelay: delay, maxWidth: `${received}%` }}
          />
        )}
      </div>
      {withButton ? (
        <button
          type="button"
          tabIndex={-1}
          className="animate-bid-tap mt-1.5 flex w-full items-center justify-center gap-1 rounded-md bg-emerald-600 py-1 text-[7.5px] font-extrabold text-white"
        >
          <HandHeart className="h-2.5 w-2.5" /> Ikut Lelang
        </button>
      ) : minimal ? null : (
        <p className="mt-1 flex items-center gap-0.5 text-[6.5px] font-bold text-emerald-700">
          <PackageCheck className="h-2 w-2" /> {received >= 100 ? "Kebutuhan terpenuhi" : "Menunggu kesediaan"}
        </p>
      )}
    </div>
  );
}

/**
 * Contoh notifikasi Android — bentuk & isinya sama dengan yang benar-benar
 * dikirim, supaya pengguna tahu apa yang akan muncul di layar HP.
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
        <Image src="/icon-192.png" alt="" width={14} height={14} className="h-3.5 w-3.5 rounded" />
        <span>Lelang Kebaikan</span>
        <span aria-hidden>·</span>
        <span>sekarang</span>
      </div>
      <p className="mt-1 text-[13px] font-extrabold leading-snug">{title}</p>
      <p className="mt-0.5 text-[11.5px] font-semibold leading-snug text-stone-300">{body}</p>
    </div>
  );
}
