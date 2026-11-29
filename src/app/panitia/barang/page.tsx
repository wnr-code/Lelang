import Link from "next/link";
import { redirect } from "next/navigation";
import { PackageCheck, CalendarClock } from "lucide-react";
import { isPanitia } from "@/lib/auth";
import { getAllEvents, getItemsWithStatus, getFulfillmentsWithContact, getEventProgress } from "@/lib/queries";
import { GoodsItemCard } from "@/components/panitia-goods";
import { EmptyState, ProgressBar } from "@/components/ui";
import { fulfillmentDeadline, formatDeadlineWIB } from "@/lib/event-time";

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
        <p className="mt-0.5 text-sm text-stone-500">Satu item bisa dipenuhi banyak orang (patungan). Catat tiap donatur, tandai penerimaan satu per satu, dan tetapkan koordinator bila perlu.</p>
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
        <GoodsView eventId={selected.id} eventTitle={selected.title} eventDate={selected.event_date} />
      )}
    </div>
  );
}

async function GoodsView({ eventId, eventTitle, eventDate }: { eventId: number; eventTitle: string; eventDate: string | null }) {
  const items = await getItemsWithStatus(eventId);
  const progress = await getEventProgress(eventId);
  const itemFuls = await Promise.all(
    items.map(async (item) => ({ item, fulfillments: await getFulfillmentsWithContact(item.id) }))
  );
  const deadline = fulfillmentDeadline(eventDate);
  const allFulfilled = progress.total > 0 && progress.fulfilled >= progress.total;

  return (
    <div>
      {deadline && (
        <div className="card mb-4 flex items-start gap-3 px-5 py-4">
          <CalendarClock className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          <div className="min-w-0">
            <p className="text-[13px] font-extrabold text-emerald-800">
              Target pemenuhan: paling lambat {formatDeadlineWIB(deadline)} <span className="font-bold text-stone-400">(H+2)</span>
            </p>
            <p className="mt-0.5 text-[12px] leading-relaxed text-stone-500">
              Tidak harus terkumpul semua sebelum hari acara. Pantau kesediaan, penerimaan bertahap, dan kekurangan tiap item di bawah — koordinasikan penyerahan dengan donatur.
            </p>
            <p className={`mt-1.5 text-[12px] font-bold ${allFulfilled ? "text-emerald-700" : "text-amber-600"}`}>
              {allFulfilled
                ? "Seluruh kebutuhan sudah terpenuhi. ✓"
                : `${progress.total - progress.fulfilled} item masih perlu dipenuhi hingga batas target.`}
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
      <div className="space-y-3">
        {itemFuls.map(({ item, fulfillments }) => (
          <GoodsItemCard key={item.id} item={item} fulfillments={fulfillments} eventTitle={eventTitle} />
        ))}
        {items.length === 0 && (
          <EmptyState title="Belum ada item kebutuhan" subtitle="Tambahkan kebutuhan di menu Kelola Kegiatan." />
        )}
      </div>
    </div>
  );
}
