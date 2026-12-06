"use client";

import { useEffect, useState } from "react";
import { Flame, TrendingUp, Users, PackageCheck, CalendarClock } from "lucide-react";
import { AnimatedGavel } from "./animated-gavel";
import { countdownParts, pad2 } from "@/lib/event-time";
import { OrganicWaveDivider, ORGANIC_WAVE_COLORS } from "./organic-wave-divider";

export interface LelangStats {
  total: number;
  committedFull: number;
  fulfilled: number;
  process: number;
  open: number;
  closed: number;
  /** Orang unik (bukan jumlah kesediaan per item). */
  donors: number;
  commitments: number;
  needHelp: number;
}

/**
 * Banner "Lelang Kebutuhan … Sedang Berlangsung" ala flash sale:
 * palu beranimasi, titik LIVE berdenyut, hitung mundur menuju target pemenuhan H-2,
 * dan progres perkembangan kebutuhan. Berdetak tiap detik di perangkat.
 */
export function LelangLive({
  eventTitle,
  startsAt,
  deadlineAt,
  stats,
  deadlineLabel = "",
  eventStartLabel = "",
}: {
  eventTitle: string;
  startsAt: string | null;
  /** Tenggat target pemenuhan H-2 (akhir hari, WIB). */
  deadlineAt: string | null;
  stats: LelangStats;
  /** Tanggal target H-2, mis. "21 Desember 2026". */
  deadlineLabel?: string;
  /** Waktu mulai acara, mis. "23 Desember 2026 pukul 19.30 WIB". */
  eventStartLabel?: string;
}) {
  const [now, setNow] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!startsAt && !deadlineAt) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [startsAt, deadlineAt]);

  const target = deadlineAt ? new Date(deadlineAt) : null;
  const valid = target && Number.isFinite(target.getTime());
  const c = valid ? countdownParts(target, new Date(now)) : null;
  const eventStart = startsAt ? new Date(startsAt) : null;
  const eventStarted = Boolean(eventStart && Number.isFinite(eventStart.getTime()) && eventStart.getTime() <= now);
  const commitPct = stats.total > 0 ? Math.round((stats.committedFull / stats.total) * 100) : 0;
  const recvPct = stats.total > 0 ? Math.round((stats.fulfilled / stats.total) * 100) : 0;

  return (
    <section className="relative overflow-hidden rounded-[22px] bg-gradient-to-br from-emerald-800 via-emerald-700 to-emerald-600 text-white shadow-[0_10px_30px_rgba(7,91,53,0.28)] ring-1 ring-emerald-900/20">
      <div className="relative px-5 pb-2 pt-5">
        {/* kilau emas melintas */}
        <span className="animate-shine pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/20 to-transparent" />
        {/* ornamen emas sudut */}
        <span className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-gold/20 blur-2xl" />

        <div className="relative flex items-start gap-3">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/95 shadow-inner ring-1 ring-white/40">
            <AnimatedGavel size={52} />
          </span>
          <div className="min-w-0 flex-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-white shadow">
              <span className="animate-live-pulse h-2 w-2 rounded-full bg-white" />
              Lelang Live
            </span>
            <h2 className="mt-2 text-[19px] font-extrabold leading-tight tracking-tight">
              Lelang Kebutuhan {eventTitle} Sedang Berlangsung
            </h2>
            <p className="mt-1 flex items-center gap-1.5 text-[12px] font-semibold text-emerald-50/90">
              <Flame className="h-3.5 w-3.5 text-gold" />
              {eventStarted
                ? "Alhamdulillah, acara sedang/sudah berlangsung."
                : c && !c.past
                  ? "Segera bantu sebelum target pemenuhan H-2!"
                  : c?.past
                    ? "Target H-2 terlewati; kebutuhan masih bisa dipenuhi sampai acara dimulai."
                    : "Segera bantu sebelum waktu habis!"}
            </p>
          </div>
        </div>

        {/* Hitung mundur menuju target pemenuhan H-2, bukan waktu mulai acara. */}
        {(c || deadlineLabel) && (
          <div className="relative mt-4">
            {c && !c.past ? (
              <>
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-widest text-gold">Target pemenuhan (H-2) dalam</p>
                <div className="flex items-end gap-1.5">
                  <TimeBox value={String(c.days)} label="hari" />
                  <Colon />
                  <TimeBox value={pad2(c.hours)} label="jam" />
                  <Colon />
                  <TimeBox value={pad2(c.minutes)} label="menit" />
                  <Colon />
                  <TimeBox value={pad2(c.seconds)} label="detik" highlight />
                </div>
              </>
            ) : c?.past ? (
              <p className="mb-1.5 text-[12px] font-extrabold text-amber-100">Target H-2 sudah terlewati</p>
            ) : null}
            {deadlineLabel && (
              <>
                <p className="mt-2 flex items-center gap-1.5 text-[11px] font-bold text-emerald-50/90">
                  <CalendarClock className="h-3.5 w-3.5 shrink-0 text-gold" />
                  Target pemenuhan {deadlineLabel} (H-2, sampai 23.59 WIB)
                </p>
                {eventStartLabel && (
                  <p className="mt-1 pl-5 text-[10.5px] leading-snug text-emerald-50/80">
                    Batas akhir penyerahan: saat acara dimulai, {eventStartLabel}.
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {/* Progres pemenuhan. Angka utama = DITERIMA FISIK, sama persis dengan
            "Progres pemenuhan" di kartu atas. Komitmen ditampilkan terpisah supaya
            tidak terlihat seperti progres yang macet saat barang sudah diterima. */}
        <div className="relative mt-4 rounded-2xl bg-white/12 px-3.5 py-3 ring-1 ring-white/20">
          <div className="flex items-center justify-between gap-2 text-[12px] font-bold">
            <span className="inline-flex items-center gap-1.5 text-emerald-50">
              <PackageCheck className="h-4 w-4 text-emerald-200" /> Progres pemenuhan
            </span>
            <span className="shrink-0 text-white">{stats.fulfilled}/{stats.total} item · {recvPct}%</span>
          </div>
          {/* Bar ganda: emas = komitmen penuh, hijau = diterima fisik */}
          <div className="relative mt-2 h-2.5 w-full overflow-hidden rounded-full bg-white/20">
            <div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-gold to-amber-300 transition-all duration-700" style={{ width: `${commitPct}%` }} />
            <div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-emerald-300 to-emerald-100 transition-all duration-700" style={{ width: `${recvPct}%` }} />
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-semibold text-emerald-50/90">
            <span className="inline-flex items-center gap-1"><PackageCheck className="h-3.5 w-3.5 text-emerald-200" /> {stats.fulfilled} diterima fisik</span>
            <span className="inline-flex items-center gap-1"><TrendingUp className="h-3.5 w-3.5 text-gold" /> {stats.committedFull} komitmen penuh · {commitPct}%</span>
            <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5 text-gold" /> {stats.donors} donatur</span>
            {stats.closed > 0 && <span className="inline-flex items-center gap-1">{stats.closed} ditutup</span>}
          </div>
          <p className="mt-1.5 text-[10.5px] leading-snug text-emerald-50/70">
            Emas = komitmen penuh (janji). Hijau = sudah diterima fisik. Janji belum dihitung terpenuhi sampai panitia menandai diterima.
            {" "}{stats.donors} donatur menulis {stats.commitments} kesediaan — satu orang boleh membantu beberapa kebutuhan.
          </p>
        </div>
      </div>
      <OrganicWaveDivider
        variant="flow"
        size="sm"
        color={ORGANIC_WAVE_COLORS.page}
      />
    </section>
  );
}

function TimeBox({ value, label, highlight = false }: { value: string; label: string; highlight?: boolean }) {
  return (
    <span className={`flex min-w-[50px] flex-col items-center rounded-xl px-2 py-1.5 shadow ${highlight ? "bg-gold text-emerald-900" : "bg-white/95 text-emerald-800"}`}>
      <span className="text-[22px] font-extrabold leading-none tabular-nums">{value}</span>
      <span className={`mt-0.5 text-[10px] font-bold uppercase ${highlight ? "text-emerald-800/80" : "text-emerald-700/70"}`}>{label}</span>
    </span>
  );
}

function Colon() {
  return <span className="pb-3 text-[18px] font-extrabold text-gold">:</span>;
}
