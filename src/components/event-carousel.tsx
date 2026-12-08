"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { MapPin, CalendarDays, CalendarPlus, Clock3, Building2 } from "lucide-react";
import { EventCountdown } from "@/components/event-countdown";
import { eventStartsAt, formatEventTime } from "@/lib/event-time";
import { eventTypeLabel, isProjectEvent } from "@/lib/event-type";
import type { EventRow } from "@/lib/types";

function shortDate(dateStr: string | null) {
  if (!dateStr) return "";
  const d = new Date(dateStr + (dateStr.length === 10 ? "T00:00:00" : ""));
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

function projectPeriod(event: Pick<EventRow, "event_date" | "end_date">) {
  const start = shortDate(event.event_date);
  if (!start) return "Periode rencana menyusul";
  const end = event.end_date && event.end_date !== event.event_date ? shortDate(event.end_date) : "";
  return `Rencana ${start}${end ? ` – ${end}` : ""}`;
}

function dateBlock(dateStr: string | null) {
  if (!dateStr) return { day: "—", mon: "", dow: "" };
  const d = new Date(dateStr + (dateStr.length === 10 ? "T00:00:00" : ""));
  if (Number.isNaN(d.getTime())) return { day: "—", mon: "", dow: "" };
  return {
    day: String(d.getDate()),
    mon: d.toLocaleDateString("id-ID", { month: "short" }),
    dow: d.toLocaleDateString("id-ID", { weekday: "short" }),
  };
}

/** Lebar satu kartu + jarak antar kartu (px) — dipakai menghitung panjang loop. */
const CARD_STEP = 260;
/** Jumlah kartu minimal pada satu set agar layar lebar tetap terisi penuh. */
const MIN_CARDS = 6;

/**
 * Semua acara dan proyek aktif berjalan otomatis dalam marquee horizontal.
 *
 * Tetap berjalan walau hanya ada SATU kegiatan: kartunya digandakan sampai cukup
 * mengisi layar, lalu set itu diulang dua kali supaya sambungan loop mulus
 * (animasi digeser -50%). Berhenti saat disentuh, di-hover, atau difokuskan
 * agar mudah diklik, dan mati bila perangkat memilih "kurangi animasi".
 */
export function EventCarousel({ events }: { events: EventRow[] }) {
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!mq) return;
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  if (events.length === 0) return null;

  // Semua jenis kegiatan aktif ikut marquee; proyek tidak memakai RSVP/countdown.
  // Gandakan bila kegiatan sedikit supaya pita tetap penuh dan bisa berjalan.
  const repeats = Math.max(1, Math.ceil(MIN_CARDS / events.length));
  const base: EventRow[] = [];
  for (let i = 0; i < repeats; i++) base.push(...events);
  const loop = [...base, ...base];
  // Kecepatan tetap ±40 px/dtk agar terasa sama berapapun jumlah acara.
  const duration = Math.round((base.length * CARD_STEP) / 40);
  const animate = !reduced && !paused;

  function holdBriefly() {
    setPaused(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setPaused(false), 2500);
  }

  return (
    <div
      className="group relative -mx-4 overflow-hidden"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={holdBriefly}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      {/* tepi memudar mengikuti warna latar halaman */}
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-6 bg-gradient-to-r from-[#f7fcf8] to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-6 bg-gradient-to-l from-[#f7fcf8] to-transparent" />
      <div
        className="flex w-max gap-3 px-4 py-1"
        style={{
          animation: `cigatasMarquee ${duration}s linear infinite`,
          animationPlayState: animate ? "running" : "paused",
        }}
      >
        {loop.map((ev, idx) => {
          const db = dateBlock(ev.event_date);
          const project = isProjectEvent(ev.event_type);
          const starts = project ? null : eventStartsAt(ev);
          // Hanya set pertama yang bisa difokus; duplikatnya dekoratif agar
          // navigasi keyboard tidak mengulang kartu yang sama berkali-kali.
          const duplicate = idx >= base.length;
          return (
            <Link
              key={`${ev.id}-${idx}`}
              href={`/kegiatan/${ev.slug}`}
              tabIndex={duplicate ? -1 : 0}
              aria-hidden={duplicate || undefined}
              className="flex w-[248px] shrink-0 flex-col rounded-2xl bg-white p-3.5 shadow-[0_4px_14px_rgba(7,91,53,0.06)] ring-1 ring-emerald-900/10 transition hover:shadow-md"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex w-[54px] shrink-0 flex-col items-center rounded-xl bg-emerald-100/70 py-1.5">
                  <span className="text-[20px] font-extrabold leading-none text-emerald-900">{db.day}</span>
                  <span className="text-[11px] font-extrabold text-emerald-900">{db.mon}</span>
                  {db.dow && <span className="mt-0.5 rounded-full bg-emerald-600 px-1.5 text-[9px] font-bold text-white">{db.dow}</span>}
                </div>
                <div className="min-w-0 flex-1">
                  <p className={`mb-0.5 truncate text-[9px] font-extrabold uppercase tracking-wide ${project ? "text-emerald-700" : "text-amber-700"}`}>{eventTypeLabel(ev.event_type)}</p>
                  <p className="line-clamp-2 text-[14px] font-extrabold leading-tight text-ink">{ev.title}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-stone-500">
                    <MapPin className="h-3 w-3 shrink-0 text-emerald-600" />
                    <span className="truncate">{ev.location || "Cigatas"}</span>
                  </p>
                </div>
              </div>
              <div className="mt-2 flex items-start justify-between gap-2">
                {project ? (
                  <span className="inline-flex min-w-0 items-start gap-1 text-[10px] font-bold leading-4 text-emerald-700">
                    <CalendarDays className="mt-0.5 h-3 w-3 shrink-0" />
                    <span className="line-clamp-2">{projectPeriod(ev)}</span>
                  </span>
                ) : starts ? (
                  <EventCountdown startsAt={starts.toISOString()} compact />
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                    <Clock3 className="h-3 w-3" /> {formatEventTime(ev.event_time) || "Jadwal menyusul"}
                  </span>
                )}
                {project ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-extrabold text-emerald-800">
                    <Building2 className="h-3 w-3" /> Detail
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-700 px-2.5 py-1 text-[10px] font-extrabold text-white">
                    <CalendarPlus className="h-3 w-3" /> Ikut
                  </span>
                )}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
