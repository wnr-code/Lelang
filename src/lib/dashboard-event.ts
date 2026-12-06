import type { EventRow } from "./types";

/** Choose active work first, otherwise the draft being prepared; never an archive. */
export function selectDashboardEvent(events: readonly EventRow[]): EventRow | undefined {
  return events.find((event) => event.status === "active")
    ?? events.find((event) => event.status === "draft");
}
