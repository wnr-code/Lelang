import Link from "next/link";
import { ArrowRight, Building2, CalendarDays, Clock3, MapPin, PackageCheck, PackageOpen } from "lucide-react";
import { GavelBrandIcon } from "@/components/gavel-brand-icon";
import { formatDate } from "@/components/ui";
import { formatEventTime } from "@/lib/event-time";
import { eventTypeLabel, isProjectEvent } from "@/lib/event-type";
import { summarizeAuction } from "@/lib/item-status";
import type { EventRow } from "@/lib/types";

export function PublicEventCard({ event, summary }: { event: EventRow; summary: ReturnType<typeof summarizeAuction> }) {
  const project = isProjectEvent(event.event_type);
  const eventTime = project ? "" : formatEventTime(event.event_time);
  const needText = summary.needHelp > 0
    ? `${summary.needHelp} kebutuhan masih menunggu bantuan`
    : summary.fulfilled === summary.total
      ? "Alhamdulillah, semua kebutuhan terpenuhi"
      : "Tidak ada kebutuhan yang sedang dibuka";
  const period = `${formatDate(event.event_date)}${event.end_date && event.end_date !== event.event_date ? ` – ${formatDate(event.end_date)}` : ""}`;

  return (
    <li>
      <Link
        href={`/kegiatan/${event.slug}`}
        aria-label={project ? `Lihat detail proyek ${event.title}` : `Lihat detail kegiatan ${event.title}`}
        className="card group relative block overflow-hidden rounded-[26px] px-4 py-4 shadow-[0_8px_24px_rgba(7,91,53,0.07)] ring-1 ring-emerald-900/5 transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgba(7,91,53,0.13)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 motion-reduce:transition-none sm:px-5"
      >
        <span className={`absolute inset-y-4 left-0 w-1 rounded-r-full ${project ? "bg-gradient-to-b from-emerald-400 via-emerald-600 to-emerald-900" : "bg-gradient-to-b from-gold via-emerald-500 to-emerald-800"}`} aria-hidden="true" />
        <div className="pl-1">
          <div className="flex items-start gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-50 to-amber-50 ring-1 ring-emerald-900/5 transition-transform duration-300 group-hover:scale-105">
              {project
                ? <Building2 className="h-7 w-7 text-emerald-700" strokeWidth={1.8} />
                : <GavelBrandIcon size={42} className="drop-shadow-[0_2px_3px_rgba(7,91,53,0.18)]" />}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="chip shrink-0 bg-emerald-100 text-emerald-800">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" /> {project ? "Proyek aktif" : "Acara aktif"}
                </span>
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[9px] font-extrabold text-amber-800">
                  {eventTypeLabel(event.event_type)}
                </span>
              </div>
              <h3 className="mt-1 break-words text-[16px] font-extrabold leading-snug text-ink">{event.title}</h3>
            </div>
            <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 transition group-hover:bg-emerald-700 group-hover:text-white">
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </span>
          </div>

          <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 text-[11px] font-semibold text-stone-500">
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              {project ? `Periode rencana: ${period}` : period}
            </span>
            {!project && eventTime && (
              <span className="inline-flex items-center gap-1">
                <Clock3 className="h-3.5 w-3.5 shrink-0 text-emerald-600" /> {eventTime}
              </span>
            )}
            {event.location && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span className="break-words">{event.location}</span>
              </span>
            )}
          </div>

          {event.description && <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-stone-500">{event.description}</p>}

          {summary.total > 0 ? (
            <div className="mt-4 rounded-[18px] bg-[#f4faf5] p-3.5 ring-1 ring-emerald-900/5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] font-bold text-stone-500">{project ? "Progres kebutuhan proyek" : "Progres kebaikan"}</span>
                <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-extrabold text-emerald-800">
                  <PackageCheck className="h-3.5 w-3.5" /> {summary.fulfilled}/{summary.total} terpenuhi
                </span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-white ring-1 ring-emerald-900/5" role="progressbar" aria-label={`Progres ${project ? "proyek" : "kegiatan"} ${event.title}`} aria-valuemin={0} aria-valuemax={summary.total} aria-valuenow={summary.fulfilled}>
                <div className="h-full rounded-full bg-gradient-to-r from-emerald-700 via-emerald-500 to-emerald-400 transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${Math.min(100, Math.round((summary.fulfilled / summary.total) * 100))}%` }} />
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-2">
                <span className={`inline-flex items-center gap-1.5 text-[11px] font-extrabold ${summary.needHelp > 0 ? "text-amber-800" : "text-emerald-800"}`}>
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-amber-700 shadow-sm"><PackageOpen className="h-3.5 w-3.5" /></span>
                  {needText}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-700">
                  {project ? "Lihat kategori kebutuhan" : "Lihat kebutuhan"} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </div>
            </div>
          ) : (
            <p className="mt-4 rounded-2xl bg-stone-50 px-3.5 py-3 text-[11px] font-semibold text-stone-500 ring-1 ring-stone-200/60">
              {project ? "Kebutuhan proyek sedang disiapkan panitia." : "Kebutuhan kegiatan sedang disiapkan panitia."}
            </p>
          )}
        </div>
      </Link>
    </li>
  );
}
