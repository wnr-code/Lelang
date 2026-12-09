import Link from "next/link";
import { redirect } from "next/navigation";
import { Lightbulb } from "lucide-react";
import { isPanitia } from "@/lib/auth";
import { getAllEvents, getProposals } from "@/lib/queries";
import { PanitiaProposals } from "@/components/panitia-proposals";
import type { EventStatus } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Kelola Usulan" };

const EVENT_STATUS_LABEL: Record<EventStatus, string> = {
  draft: "Draft",
  active: "Aktif",
  completed: "Selesai",
  archived: "Arsip",
  cancelled: "Dibatalkan",
};

const FILTERS = [
  { id: "all", label: "Semua" },
  { id: "pending", label: "Menunggu" },
  { id: "approved", label: "Disetujui" },
  { id: "rejected", label: "Ditolak" },
];

export default async function UsulanPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; event?: string }>;
}) {
  if (!(await isPanitia())) redirect("/panitia/login");
  const sp = await searchParams;
  const filter = sp.status && FILTERS.some((f) => f.id === sp.status) ? sp.status : "pending";
  const [events, allPending] = await Promise.all([
    getAllEvents(),
    getProposals(undefined, "pending"),
  ]);
  const requestedEventId = sp.event ? Number(sp.event) : undefined;
  const selectedEvent = Number.isInteger(requestedEventId)
    ? events.find((event) => event.id === requestedEventId)
    : undefined;
  const proposals = await getProposals(selectedEvent?.id, filter);
  const pendingCount = allPending.filter((proposal) => !selectedEvent || proposal.event_id === selectedEvent.id).length;

  return (
    <div>
      <div className="mb-5 flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100 text-amber-600">
          <Lightbulb className="h-6 w-6" strokeWidth={1.9} />
        </span>
        <div>
          <h1 className="text-xl font-extrabold text-ink">Kelola Usulan Item</h1>
          <p className="text-[13px] text-stone-500">Setujui usulan anggota menjadi kebutuhan resmi.</p>
          {selectedEvent && <p className="mt-0.5 text-[11px] font-bold text-emerald-700">Filter: {selectedEvent.title}</p>}
        </div>
      </div>

      <form action="/panitia/usulan" method="get" className="mb-3 flex flex-wrap items-end gap-2 rounded-xl bg-white p-3 ring-1 ring-stone-100">
        <label className="min-w-[220px] flex-1 text-[11px] font-bold text-stone-500">
          Tampilkan usulan untuk kegiatan
          <select name="event" defaultValue={selectedEvent ? String(selectedEvent.id) : ""} className="input mt-1 py-2 text-xs">
            <option value="">Semua kegiatan</option>
            {events.map((event) => (
              <option key={event.id} value={event.id}>{event.title} · {EVENT_STATUS_LABEL[event.status]}</option>
            ))}
          </select>
        </label>
        <input type="hidden" name="status" value={filter} />
        <button type="submit" className="btn-secondary px-4 py-2 text-xs">Terapkan</button>
      </form>

      <div className="no-scrollbar mb-4 flex gap-2 overflow-x-auto">
        {FILTERS.map((f) => {
          const params = new URLSearchParams({ status: f.id });
          if (selectedEvent) params.set("event", String(selectedEvent.id));
          return (
            <Link
              key={f.id}
              href={`/panitia/usulan?${params.toString()}`}
              className={`shrink-0 rounded-full px-4 py-2 text-[13px] font-bold transition ${
                filter === f.id ? "bg-emerald-700 text-white" : "bg-white text-emerald-800 ring-1 ring-emerald-900/10 hover:bg-emerald-50"
              }`}
            >
              {f.label}{f.id === "pending" && pendingCount > 0 ? ` (${pendingCount})` : ""}
            </Link>
          );
        })}
      </div>

      <PanitiaProposals proposals={proposals} />
    </div>
  );
}
