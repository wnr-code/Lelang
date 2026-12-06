import Link from "next/link";
import { redirect } from "next/navigation";
import { PackageCheck, CalendarClock } from "lucide-react";
import { isPanitia } from "@/lib/auth";
import { getAllEvents, getItemsWithStatus, getFulfillmentsWithContactForEvent, getEventProgress, getCashAllocations } from "@/lib/queries";
import { GoodsBoard } from "@/components/panitia-goods";
import { EmptyState, ProgressBar } from "@/components/ui";
import { fulfillmentDeadline, fulfillmentCutoff, formatDeadlineWIB, formatWIBDateTime, deadlinePhase, FULFILLMENT_DEADLINE_LABEL } from "@/lib/event-time";
import type { CashAllocationWithEvent } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function BarangPage({ searchParams }: { searchParams: Promise<{ event?: string }> }) {
  if (!(await isPanitia())) redirect("/panitia/login");
  const sp = await searchParams;
  const events = await getAllEvents();
  const selectedId = sp.event ? Number(sp.event) : (events.find((e) => e.status === "active")?.id ?? events[0]?.id);
  const selected = events.find((e) => e.id === selectedId);

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-xl font-extrabold text-ink">Barang & Patungan</h1>
        <p className="mt-0.5 text-sm text-stone-500">Catat donatur, tandai diterima, tetapkan PJ.</p>
      </div>

      {/* Pemilih kegiatan */}
      <div className="mb-4 flex flex-wrap gap-1.5">
        {events.map((ev) => (
          <Link
            key={ev.id}
            href={`/panitia/barang?event=${ev.id}`}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold ring-1 transition ${selectedId === ev.id ? "bg-emerald-600 text-white ring-emerald-600" : "bg-white text-stone-500 ring-stone-200 hover:bg-emerald-50"}`}
          >
            {ev.title}
          </Link>
        ))}
      </div>

      {!selected ? (
        <EmptyState icon={<PackageCheck className="h-10 w-10" />} title="Belum ada kegiatan" subtitle="Buat kegiatan dulu di menu Kelola Kegiatan." />
      ) : (
        <GoodsView eventId={selected.id} eventTitle={selected.title} eventDate={selected.event_date} eventTime={selected.event_time} />
      )}
    </div>
  );
}

async function GoodsView({ eventId, eventTitle, eventDate, eventTime }: { eventId: number; eventTitle: string; eventDate: string | null; eventTime: string | null }) {
  const [items, progress, allocations] = await Promise.all([
    getItemsWithStatus(eventId),
    getEventProgress(eventId),
    getCashAllocations(eventId),
  ]);
  // Satu kueri massal, bukan 2 kueri per item (dulu 14 item = 28 round-trip Supabase).
  const allFuls = await getFulfillmentsWithContactForEvent(eventId);
  const byItem = new Map<number, typeof allFuls>();
  for (const f of allFuls) {
    const list = byItem.get(f.item_id) ?? [];
    list.push(f);
    byItem.set(f.item_id, list);
  }
  const itemFuls = items.map((item) => ({ item, fulfillments: byItem.get(item.id) ?? [] }));
  const deadline = fulfillmentDeadline(eventDate);
  const cutoff = fulfillmentCutoff(eventDate, eventTime);
  const allFulfilled = progress.total > 0 && progress.fulfilled >= progress.total;
  const phase = deadlinePhase(eventDate, eventTime);
  const sisa = progress.total - progress.fulfilled;
  // Peringatan hanya bila masih ada yang kurang — jangan menakuti saat sudah cukup.
  const telat = !allFulfilled && sisa > 0 && (phase === "lewat-target" || phase === "hari-acara" || phase === "lewat-batas" || phase === "lewat-acara");

  return (
    <div>
      {deadline && (
        <div className="card mb-4 flex items-start gap-3 px-5 py-4">
          <CalendarClock className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          <div className="min-w-0">
            <p className="text-[13px] font-extrabold text-emerald-800">
              Target H-2: {formatDeadlineWIB(deadline)} sampai 23.59 WIB · batas akhir penyerahan: {cutoff ? formatWIBDateTime(cutoff) : "saat acara dimulai"}
            </p>
            <p className={`mt-1 text-[12px] font-bold ${allFulfilled ? "text-emerald-700" : telat ? "text-rose-600" : "text-amber-600"}`}>
              {allFulfilled
                ? "Seluruh kebutuhan sudah terpenuhi. ✓"
                : phase === "lewat-batas" || phase === "lewat-acara"
                  ? `${sisa} item belum terpenuhi — batas penyerahan saat acara dimulai sudah lewat.`
                  : telat
                    ? `${sisa} item belum terpenuhi — target ${FULFILLMENT_DEADLINE_LABEL} terlewati, tetapi masih bisa dipenuhi sebelum acara dimulai.`
                    : `${sisa} item masih perlu dipenuhi.`}
            </p>
          </div>
        </div>
      )}
      <div className="card mb-4 px-5 py-4">
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="font-bold text-stone-500">Progres pemenuhan kegiatan</span>
          <span className="font-extrabold text-emerald-700">{progress.fulfilled} dari {progress.total} item</span>
        </div>
        <ProgressBar value={progress.fulfilled} max={progress.total} />
      </div>
      {items.length === 0 ? (
        <EmptyState title="Belum ada item kebutuhan" subtitle="Tambahkan kebutuhan di menu Kelola Kebutuhan." />
      ) : (
        <GoodsBoard
          eventId={eventId}
          eventTitle={eventTitle}
          rows={itemFuls}
          cashAllocations={allocations.filter((a) => a.status === "spent")}
        />
      )}
    </div>
  );
}
