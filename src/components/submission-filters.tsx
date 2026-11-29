"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { ChevronDown, Archive, Inbox } from "lucide-react";

type FilterOption = { key: string; label: string; count?: number };
type EventOption = { id: number; title: string };
export type SubmissionScope = "aktif" | "arsip";

/**
 * Filter pengajuan: pilih cakupan (Aktif / Arsip), filter status satu baris geser,
 * dan pilih kegiatan ringkas (tidak wrap berantakan di mobile).
 *
 * Daftar kegiatan sengaja hanya memuat kegiatan pada cakupan yang sedang dibuka,
 * supaya kegiatan arsip tidak muncul lagi di dasbor aktif.
 */
export function SubmissionFilters({
  filters,
  status,
  eventId,
  events,
  scope,
  scopeCounts,
}: {
  filters: FilterOption[];
  status: string;
  eventId?: number;
  events: EventOption[];
  scope: SubmissionScope;
  scopeCounts: { aktif: number; arsip: number };
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function go(nextStatus: string, nextEvent?: number, nextScope: SubmissionScope = scope) {
    const p = new URLSearchParams();
    if (nextScope === "arsip") p.set("arsip", "1");
    if (nextStatus && nextStatus !== "all") p.set("status", nextStatus);
    if (nextEvent) p.set("event", String(nextEvent));
    const qs = p.toString();
    startTransition(() => router.push(`/panitia/pengajuan${qs ? `?${qs}` : ""}`));
  }

  const scopes: { key: SubmissionScope; label: string; count: number; Icon: typeof Inbox }[] = [
    { key: "aktif", label: "Aktif", count: scopeCounts.aktif, Icon: Inbox },
    { key: "arsip", label: "Arsip", count: scopeCounts.arsip, Icon: Archive },
  ];

  return (
    <div className={`mb-4 space-y-2 ${pending ? "opacity-70" : ""}`}>
      <div className="flex gap-1 rounded-full bg-stone-100 p-1" role="tablist" aria-label="Cakupan pengajuan">
        {scopes.map((s) => {
          const active = scope === s.key;
          return (
            <button
              key={s.key}
              type="button"
              role="tab"
              aria-selected={active}
              // Pindah cakupan melepas filter kegiatan: daftar kegiatannya berbeda.
              onClick={() => go(status, undefined, s.key)}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-xs font-extrabold transition ${
                active
                  ? s.key === "arsip"
                    ? "bg-stone-800 text-white shadow-sm"
                    : "bg-white text-emerald-800 shadow-sm"
                  : "text-stone-500 hover:text-stone-700"
              }`}
            >
              <s.Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {s.label}
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                  active ? "bg-white/20" : "bg-white text-stone-500"
                }`}
              >
                {s.count}
              </span>
            </button>
          );
        })}
      </div>

      <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5" role="tablist" aria-label="Filter status pengajuan">
        {filters.map((f) => {
          const active = status === f.key;
          return (
            <button
              key={f.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => go(f.key, eventId)}
              className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-bold transition ${
                active ? "bg-emerald-700 text-white shadow-sm" : "bg-white text-stone-500 ring-1 ring-stone-200 hover:bg-stone-50"
              }`}
            >
              {f.label}
              {typeof f.count === "number" && f.count > 0 && (
                <span className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] ${active ? "bg-white/20" : "bg-stone-100 text-stone-500"}`}>
                  {f.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {events.length > 1 && (
        <div className="relative">
          <select
            value={eventId ?? ""}
            onChange={(e) => go(status, e.target.value ? Number(e.target.value) : undefined)}
            className="w-full appearance-none rounded-xl bg-white py-2.5 pl-3 pr-9 text-xs font-bold text-stone-600 ring-1 ring-stone-200"
            aria-label="Pilih kegiatan"
          >
            <option value="">{scope === "arsip" ? "Semua kegiatan arsip" : "Semua kegiatan aktif"}</option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>{ev.title}</option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
        </div>
      )}
    </div>
  );
}
