import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarDays } from "lucide-react";
import { isPanitia } from "@/lib/auth";
import { getAllEvents, getItemsWithStatusForEvents, getProposals } from "@/lib/queries";
import { summarizeDashboardEventWork } from "@/lib/dashboard-event";
import { DashboardWorklist } from "@/components/dashboard-worklist";

export const dynamic = "force-dynamic";

export default async function PanitiaDashboard() {
  if (!(await isPanitia())) redirect("/panitia/login");

  const [events, pendingProposals] = await Promise.all([
    getAllEvents(),
    getProposals(undefined, "pending"),
  ]);
  const workEvents = events.filter((event) => event.status === "active" || event.status === "draft");
  const items = await getItemsWithStatusForEvents(workEvents.map((event) => event.id));

  const itemsByEvent = new Map<number, typeof items>();
  for (const item of items) {
    const eventItems = itemsByEvent.get(item.event_id) ?? [];
    eventItems.push(item);
    itemsByEvent.set(item.event_id, eventItems);
  }
  const proposalsByEvent = new Map<number, number>();
  for (const proposal of pendingProposals) {
    proposalsByEvent.set(proposal.event_id, (proposalsByEvent.get(proposal.event_id) ?? 0) + 1);
  }

  const summaries = workEvents.map((event) => ({
    id: event.id,
    title: event.title,
    status: event.status as "active" | "draft",
    event_date: event.event_date,
    event_time: event.event_time,
    end_date: event.end_date,
    location: event.location,
    ...summarizeDashboardEventWork(
      itemsByEvent.get(event.id) ?? [],
      proposalsByEvent.get(event.id) ?? 0,
    ),
  }));

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-ink">Dashboard Panitia</h1>
          <p className="mt-0.5 max-w-2xl text-sm text-stone-500">
            Antrean dan progres ditampilkan per kegiatan agar status tidak tertukar.
          </p>
        </div>
        <Link href="/panitia/kegiatan" className="btn-secondary px-3.5 py-2 text-xs">
          <CalendarDays className="h-4 w-4" /> Kelola Kegiatan
        </Link>
      </header>

      <DashboardWorklist events={summaries} />
    </div>
  );
}
