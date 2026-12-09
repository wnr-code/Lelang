"use client";

import { useMemo, useState } from "react";
import type { ComponentType } from "react";
import Link from "next/link";
import {
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Lightbulb,
  PackageCheck,
  Search,
  X,
} from "lucide-react";

type DashboardEventSummary = {
  id: number;
  title: string;
  status: "active" | "draft";
  event_date: string | null;
  event_time: string | null;
  end_date: string | null;
  location: string;
  totalItems: number;
  fulfilledItems: number;
  pendingSubmissions: number;
  pendingFulfillments: number;
  pendingProposals: number;
};

export function DashboardWorklist({ events }: { events: DashboardEventSummary[] }) {
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLocaleLowerCase("id-ID");
  const filtered = useMemo(
    () => events.filter((event) =>
      !normalizedQuery || `${event.title} ${event.location}`.toLocaleLowerCase("id-ID").includes(normalizedQuery),
    ),
    [events, normalizedQuery],
  );

  const active = filtered.filter((event) => event.status === "active");
  const drafts = filtered.filter((event) => event.status === "draft");
  const needsAction = sortEvents(active.filter(hasPendingWork));
  const noAction = sortEvents(active.filter((event) => !hasPendingWork(event)));
  const totalPendingEvents = events.filter((event) => event.status === "active" && hasPendingWork(event)).length;
  const showSearch = events.length >= 4;

  return (
    <div className="space-y-5">
      {showSearch && (
        <div className="card px-4 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" aria-hidden="true" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari nama kegiatan atau lokasi…"
              className="input py-2.5 pl-9 pr-9 text-sm"
              aria-label="Cari kegiatan di dashboard"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-stone-400 hover:bg-stone-100"
                aria-label="Bersihkan pencarian kegiatan"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <p className="mt-2 text-[11px] font-semibold text-stone-400">
            Menampilkan {filtered.length} dari {events.length} kegiatan aktif dan draft.
          </p>
        </div>
      )}

      {events.length === 0 ? (
        <div className="card px-5 py-8 text-center">
          <CalendarPlus className="mx-auto h-9 w-9 text-emerald-600" />
          <p className="mt-2 text-sm font-extrabold text-ink">Belum ada kegiatan aktif atau draft</p>
          <p className="mt-1 text-[12px] text-stone-500">Buat kegiatan baru untuk mulai menyiapkan kebutuhan.</p>
          <Link href="/panitia/kegiatan" className="btn-primary mt-4">
            <CalendarPlus className="h-4 w-4" /> Buat Kegiatan
          </Link>
        </div>
      ) : filtered.length === 0 ? (
        <div className="card px-5 py-7 text-center">
          <Search className="mx-auto h-8 w-8 text-stone-300" />
          <p className="mt-2 text-sm font-bold text-ink">Kegiatan tidak ditemukan</p>
          <p className="mt-1 text-[12px] text-stone-500">Coba kata pencarian lain.</p>
          <button type="button" onClick={() => setQuery("")} className="btn-secondary mt-3 px-4 py-2 text-xs">
            Tampilkan semua
          </button>
        </div>
      ) : (
        <>
          {active.length > 0 && <ActiveQueueSummary events={active} hasSearch={!!normalizedQuery} />}

          <section aria-labelledby="dashboard-active-heading">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 id="dashboard-active-heading" className="text-[15px] font-extrabold text-ink">Kegiatan Aktif</h2>
                <p className="mt-0.5 text-[12px] text-stone-500">Yang perlu ditindaklanjuti ditampilkan lebih dulu.</p>
              </div>
              <span className="chip bg-emerald-100 text-emerald-800">{active.length} kegiatan</span>
            </div>

            {active.length === 0 ? (
              <div className="card px-4 py-4 text-[13px] text-stone-500">Tidak ada kegiatan aktif yang cocok dengan pencarian.</div>
            ) : (
              <>
                {needsAction.length === 0 && (
                  <div className="mb-3 flex items-start gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-[12px] leading-relaxed text-emerald-800 ring-1 ring-emerald-100">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    Tidak ada pengajuan, penyerahan, atau usulan yang menunggu tindakan pada kegiatan aktif yang ditampilkan.
                  </div>
                )}
                {needsAction.map((event) => <ActiveEventCard key={event.id} event={event} />)}
                {noAction.length > 0 && (
                  <details className="card mt-3 px-4 py-3" open={needsAction.length === 0 && noAction.length <= 2}>
                    <summary className="flex cursor-pointer list-none items-center gap-2 text-[13px] font-extrabold text-stone-600 [&::-webkit-details-marker]:hidden">
                      <span className="flex-1">Kegiatan aktif tanpa antrean tindakan ({noAction.length})</span>
                      <ChevronDown className="h-4 w-4 shrink-0 transition-transform open:rotate-180" />
                    </summary>
                    <div className="mt-3 space-y-2">
                      {sortEvents(noAction).map((event) => <QuietEventCard key={event.id} event={event} />)}
                    </div>
                  </details>
                )}
              </>
            )}
          </section>

          {drafts.length > 0 && (
            <section aria-labelledby="dashboard-drafts-heading">
              <details className="card px-4 py-3" open={active.length === 0 && drafts.length <= 3}>
                <summary className="flex cursor-pointer list-none items-center gap-2 text-[13px] font-extrabold text-stone-600 [&::-webkit-details-marker]:hidden">
                  <span className="flex-1">
                    Persiapan draft ({drafts.length})
                    <span className="ml-2 font-semibold text-stone-400">belum ditayangkan ke publik</span>
                  </span>
                  <ChevronDown className="h-4 w-4 shrink-0" />
                </summary>
                <h2 id="dashboard-drafts-heading" className="sr-only">Persiapan draft</h2>
                <div className="mt-3 space-y-2">
                  {sortEvents(drafts).map((event) => <DraftEventCard key={event.id} event={event} />)}
                </div>
              </details>
            </section>
          )}

          {showSearch && normalizedQuery && totalPendingEvents > 0 && active.length === 0 && (
            <p className="text-center text-[12px] text-stone-400">Antrean kegiatan aktif lainnya tersembunyi oleh pencarian. Bersihkan pencarian untuk melihatnya.</p>
          )}
        </>
      )}
    </div>
  );
}

function ActiveQueueSummary({ events, hasSearch }: { events: DashboardEventSummary[]; hasSearch: boolean }) {
  const totals = events.reduce(
    (result, event) => ({
      pendingSubmissions: result.pendingSubmissions + event.pendingSubmissions,
      pendingFulfillments: result.pendingFulfillments + event.pendingFulfillments,
      pendingProposals: result.pendingProposals + event.pendingProposals,
    }),
    { pendingSubmissions: 0, pendingFulfillments: 0, pendingProposals: 0 },
  );
  const scope = hasSearch ? "kegiatan aktif yang cocok" : "kegiatan aktif";

  return (
    <section className="card px-4 py-4 sm:px-5" aria-labelledby="dashboard-queue-heading">
      <div className="mb-3">
        <h2 id="dashboard-queue-heading" className="text-sm font-extrabold text-ink">Tindakan kegiatan aktif</h2>
        <p className="mt-0.5 text-[11px] text-stone-500">
          Jumlah gabungan dari {events.length} {scope}; rincian tiap kegiatan ada di bawah.
        </p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <QueueMetric icon={ClipboardCheck} label="Pengajuan" note="perlu ditinjau" value={totals.pendingSubmissions} />
        <QueueMetric icon={PackageCheck} label="Penyerahan" note="belum diterima" value={totals.pendingFulfillments} />
        <QueueMetric icon={Lightbulb} label="Usulan item" note="perlu ditinjau" value={totals.pendingProposals} />
      </div>
    </section>
  );
}

function QueueMetric({
  icon: Icon,
  label,
  note,
  value,
}: {
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
  label: string;
  note: string;
  value: number;
}) {
  const hasWork = value > 0;
  return (
    <div className={`min-w-0 rounded-xl px-2 py-3 text-center ${hasWork ? "bg-amber-50" : "bg-stone-50"}`}>
      <Icon className={`mx-auto h-5 w-5 ${hasWork ? "text-amber-700" : "text-stone-400"}`} strokeWidth={2} />
      <p className="mt-1 text-xl font-extrabold leading-tight text-ink">{value.toLocaleString("id-ID")}</p>
      <p className="mt-0.5 text-[10px] font-extrabold leading-tight text-ink">{label}</p>
      <p className="text-[9px] leading-tight text-stone-500">{note}</p>
    </div>
  );
}

function ActiveEventCard({ event }: { event: DashboardEventSummary }) {
  const percent = event.totalItems > 0 ? Math.round((event.fulfilledItems / event.totalItems) * 100) : 0;
  return (
    <article className="card mb-3 px-4 py-4 sm:px-5">
      <EventHeading event={event} />

      <div className="mt-3 grid grid-cols-3 gap-1.5">
        <WorkMetric label="Pengajuan" note="perlu ditinjau" value={event.pendingSubmissions} />
        <WorkMetric label="Penyerahan" note="belum diterima" value={event.pendingFulfillments} />
        <WorkMetric label="Usulan item" note="perlu ditinjau" value={event.pendingProposals} />
      </div>

      <div className="mt-3">
        <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
          <span className="font-bold text-stone-500">Kebutuhan terpenuhi</span>
          <span className="font-extrabold text-emerald-700">{event.fulfilledItems}/{event.totalItems} item · {percent}%</span>
        </div>
        <div
          className="h-2 overflow-hidden rounded-full bg-stone-100"
          role="progressbar"
          aria-label={`Kebutuhan terpenuhi untuk ${event.title}`}
          aria-valuemin={0}
          aria-valuemax={event.totalItems || 1}
          aria-valuenow={event.fulfilledItems}
        >
          <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${percent}%` }} />
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {event.pendingSubmissions > 0 && (
          <Link href={`/panitia/pengajuan?event=${event.id}`} className="btn-secondary px-3 py-2 text-[11px]">
            <ClipboardCheck className="h-3.5 w-3.5" /> Tinjau {event.pendingSubmissions} pengajuan
          </Link>
        )}
        {event.pendingFulfillments > 0 && (
          <Link href={`/panitia/barang?event=${event.id}`} className="btn-secondary px-3 py-2 text-[11px]">
            <PackageCheck className="h-3.5 w-3.5" /> Periksa {event.pendingFulfillments} penyerahan
          </Link>
        )}
        {event.pendingProposals > 0 && (
          <Link href={`/panitia/usulan?event=${event.id}`} className="btn-secondary px-3 py-2 text-[11px]">
            <Lightbulb className="h-3.5 w-3.5" /> Tinjau {event.pendingProposals} usulan
          </Link>
        )}
        <Link href={`/panitia/kebutuhan?event=${event.id}`} className="btn-ghost px-3 py-2 text-[11px]">
          Kelola kebutuhan
        </Link>
      </div>
    </article>
  );
}

function QuietEventCard({ event }: { event: DashboardEventSummary }) {
  return (
    <article className="flex flex-wrap items-center gap-2 rounded-xl bg-stone-50 px-3 py-2.5">
      <span className="min-w-0 flex-1 truncate text-[13px] font-bold text-ink">{event.title}</span>
      <span className="text-[11px] font-semibold text-stone-500">
        {event.fulfilledItems}/{event.totalItems} kebutuhan terpenuhi
      </span>
      <Link href={`/panitia/kebutuhan?event=${event.id}`} className="btn-ghost px-2.5 py-1 text-[11px]">
        Buka
      </Link>
    </article>
  );
}

function DraftEventCard({ event }: { event: DashboardEventSummary }) {
  return (
    <article className="rounded-xl bg-stone-50 px-3 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-stone-200 text-stone-600">
          <CalendarDays className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-extrabold text-ink">{event.title}</p>
          <p className="mt-0.5 text-[11px] text-stone-500">
            {event.totalItems} kebutuhan disiapkan · belum dipublikasikan
          </p>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {event.pendingSubmissions > 0 && (
          <Link href={`/panitia/pengajuan?event=${event.id}`} className="btn-secondary px-2.5 py-1.5 text-[11px]">
            <ClipboardCheck className="h-3.5 w-3.5" /> Tinjau {event.pendingSubmissions} pengajuan
          </Link>
        )}
        {event.pendingFulfillments > 0 && (
          <Link href={`/panitia/barang?event=${event.id}`} className="btn-secondary px-2.5 py-1.5 text-[11px]">
            <PackageCheck className="h-3.5 w-3.5" /> Periksa {event.pendingFulfillments} penyerahan
          </Link>
        )}
        {event.pendingProposals > 0 && (
          <Link href={`/panitia/usulan?event=${event.id}`} className="btn-secondary px-2.5 py-1.5 text-[11px]">
            <Lightbulb className="h-3.5 w-3.5" /> Tinjau {event.pendingProposals} usulan
          </Link>
        )}
        <Link href={`/panitia/kebutuhan?event=${event.id}`} className="btn-primary px-2.5 py-1.5 text-[11px]">
          Lanjutkan persiapan
        </Link>
      </div>
    </article>
  );
}

function EventHeading({ event }: { event: DashboardEventSummary }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <span className="chip bg-emerald-100 text-emerald-800">Aktif</span>
          <h3 className="min-w-0 text-[15px] font-extrabold leading-snug text-ink">{event.title}</h3>
        </div>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-stone-500">
          <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" />{eventDateLabel(event)}</span>
          {event.location && <span>· {event.location}</span>}
        </p>
      </div>
    </div>
  );
}

function WorkMetric({ label, note, value }: { label: string; note: string; value: number }) {
  const pending = value > 0;
  return (
    <div className={`min-w-0 rounded-xl px-2 py-2 text-center ${pending ? "bg-amber-50 text-amber-900" : "bg-stone-50 text-stone-600"}`}>
      <p className="text-lg font-extrabold leading-none">{value.toLocaleString("id-ID")}</p>
      <p className="mt-1 text-[10px] font-bold leading-tight">{label}</p>
      <p className="text-[9px] leading-tight opacity-75">{note}</p>
    </div>
  );
}

function eventDateLabel(event: DashboardEventSummary): string {
  if (!event.event_date) return "Tanggal belum ditentukan";
  const start = formatShortDate(event.event_date);
  const end = event.end_date && event.end_date !== event.event_date ? `–${formatShortDate(event.end_date)}` : "";
  const time = event.event_time ? ` · ${event.event_time.slice(0, 5)} WIB` : "";
  return `${start}${end}${time}`;
}

function formatShortDate(value: string): string {
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

function hasPendingWork(event: DashboardEventSummary): boolean {
  return event.pendingSubmissions + event.pendingFulfillments + event.pendingProposals > 0;
}

function sortEvents(events: DashboardEventSummary[]): DashboardEventSummary[] {
  return [...events].sort((a, b) => {
    const workDifference = (b.pendingSubmissions + b.pendingFulfillments + b.pendingProposals)
      - (a.pendingSubmissions + a.pendingFulfillments + a.pendingProposals);
    if (workDifference !== 0) return workDifference;
    return (a.event_date ?? "9999-12-31").localeCompare(b.event_date ?? "9999-12-31")
      || a.title.localeCompare(b.title, "id");
  });
}
