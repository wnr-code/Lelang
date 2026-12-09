"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Building2, CalendarDays, Clock3, MapPin, Search, X } from "lucide-react";
import { eventTypeLabel, groupPublicEvents, isProjectEvent, PUBLIC_EVENT_GROUP_META, type PublicEventGroup } from "@/lib/event-type";
import { filterPublicRecapIndexEvents, type PublicRecapIndexEvent } from "@/lib/public-recap-index";

const GROUP_ORDER: PublicEventGroup[] = ["events", "projects"];

export function PublicRecapIndex({ events }: { events: PublicRecapIndexEvent[] }) {
  const [query, setQuery] = useState("");
  const filteredEvents = useMemo(() => filterPublicRecapIndexEvents(events, query), [events, query]);
  const groupedEvents = groupPublicEvents(filteredEvents);
  const visibleGroups = GROUP_ORDER
    .map((key) => ({ key, ...PUBLIC_EVENT_GROUP_META[key], events: groupedEvents[key] }))
    .filter((group) => group.events.length > 0);
  const showSearch = events.length >= 4;

  return (
    <div className="mt-5 space-y-5">
      {showSearch && (
        <div className="card px-4 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari nama, lokasi, atau jenis kegiatan…"
              className="input py-2.5 pl-9 pr-10 text-sm"
              aria-label="Cari rekap kegiatan aktif"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
                aria-label="Bersihkan pencarian rekap"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
          <p className="mt-2 text-[11px] font-semibold text-stone-400" role="status" aria-live="polite">
            Menampilkan {filteredEvents.length} dari {events.length} rekap aktif.
          </p>
        </div>
      )}

      {filteredEvents.length === 0 ? (
        <div className="card px-5 py-7 text-center">
          <Search className="mx-auto h-8 w-8 text-stone-300" aria-hidden="true" />
          <p className="mt-2 text-sm font-extrabold text-ink">Kegiatan tidak ditemukan</p>
          <p className="mt-1 text-[12px] text-stone-500">Coba nama, lokasi, atau jenis kegiatan lain.</p>
          <button type="button" onClick={() => setQuery("")} className="btn-secondary mt-3 px-4 py-2 text-xs">
            Tampilkan semua
          </button>
        </div>
      ) : (
        visibleGroups.map((group) => (
          <section key={group.key} aria-labelledby={`recap-${group.key}-heading`}>
            <div className="mb-3">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <h2 id={`recap-${group.key}-heading`} className="text-[15px] font-extrabold text-ink">{group.title}</h2>
                <span className="chip bg-emerald-100 text-emerald-800">{group.events.length} rekap</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-stone-500">{group.description}</p>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2">
              {group.events.map((event) => {
                const project = isProjectEvent(event.event_type);
                const period = `${project ? "Periode rencana: " : ""}${event.dateLabel}${event.endDateLabel ? ` – ${event.endDateLabel}` : ""}`;
                return (
                  <li key={event.slug}>
                    <Link
                      href={`/rekap/${encodeURIComponent(event.slug)}`}
                      aria-label={`Buka rekap ${event.title}`}
                      className="group card flex h-full min-h-[154px] flex-col justify-between rounded-[22px] px-4 py-4 transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
                    >
                      <div>
                        <div className="flex items-start gap-3">
                          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-900/5">
                            {project ? <Building2 className="h-5 w-5" aria-hidden="true" /> : <CalendarDays className="h-5 w-5" aria-hidden="true" />}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="chip bg-emerald-100 text-emerald-800">{project ? "Proyek aktif" : "Kegiatan aktif"}</span>
                              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[9px] font-extrabold text-amber-800">{eventTypeLabel(event.event_type)}</span>
                            </div>
                            <h3 className="mt-1.5 break-words text-sm font-extrabold leading-snug text-ink group-hover:text-emerald-800">{event.title}</h3>
                          </div>
                          <ArrowUpRight className="mt-1 h-4 w-4 shrink-0 text-emerald-700 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden="true" />
                        </div>
                        <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 text-[11px] font-semibold text-stone-500">
                          <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />{period}</span>
                          {event.timeLabel && <span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />{event.timeLabel}</span>}
                          {event.location && <span className="inline-flex min-w-0 items-center gap-1"><MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" /><span className="break-words">{event.location}</span></span>}
                        </div>
                      </div>
                      <span className="mt-3 inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-700">
                        Buka rekap dan unduhan <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
