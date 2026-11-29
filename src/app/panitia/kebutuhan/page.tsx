import Link from "next/link";
import { redirect } from "next/navigation";
import { Package } from "lucide-react";
import { isPanitia } from "@/lib/auth";
import { getAllEvents, getItemsWithStatus } from "@/lib/queries";
import { EventItemsPanel } from "@/components/panitia-items";
import { EmptyState, formatDate } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Kelola Kebutuhan" };

export default async function KebutuhanPage({ searchParams }: { searchParams: Promise<{ event?: string }> }) {
  if (!(await isPanitia())) redirect("/panitia/login");
  const sp = await searchParams;
  const events = await getAllEvents();
  const selectedId = sp.event ? Number(sp.event) : (events.find((e) => e.status === "active")?.id ?? events[0]?.id);
  const selected = events.find((e) => e.id === selectedId);

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-xl font-extrabold text-ink">Kelola Kebutuhan</h1>
        <p className="mt-0.5 text-sm text-stone-500">
          Daftar barang, sembako, dan kebutuhan tenaga per kegiatan lengkap dengan target & satuan.
        </p>
      </div>

      <div className="no-scrollbar mb-4 flex gap-1.5 overflow-x-auto pb-1">
        {events.map((ev) => (
          <Link
            key={ev.id}
            href={`/panitia/kebutuhan?event=${ev.id}`}
            className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold ring-1 transition ${
              selectedId === ev.id
                ? "bg-emerald-600 text-white ring-emerald-600"
                : "bg-white text-stone-500 ring-stone-200 hover:bg-emerald-50"
            }`}
          >
            {ev.title}
          </Link>
        ))}
      </div>

      {!selected ? (
        <EmptyState icon={<Package className="h-10 w-10" />} title="Belum ada kegiatan" subtitle="Buat kegiatan dulu di menu Kelola Kegiatan." />
      ) : (
        <KebutuhanView eventId={selected.id} title={selected.title} date={selected.event_date} />
      )}
    </div>
  );
}

async function KebutuhanView({ eventId, title, date }: { eventId: number; title: string; date: string | null }) {
  const items = await getItemsWithStatus(eventId);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-4 py-3 ring-1 ring-stone-100">
        <div className="min-w-0">
          <p className="text-sm font-extrabold text-ink">{title}</p>
          <p className="text-[12px] text-stone-400">{formatDate(date)}</p>
        </div>
        <Link href={`/panitia/barang?event=${eventId}`} className="btn-secondary shrink-0 px-3 py-1.5 text-[12px]">
          Barang &amp; Patungan
        </Link>
      </div>
      <EventItemsPanel eventId={eventId} items={items} />
    </div>
  );
}
