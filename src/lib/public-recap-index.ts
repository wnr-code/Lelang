import { eventTypeLabel, type EventType } from "./event-type";

export type PublicRecapIndexEvent = {
  slug: string;
  title: string;
  location: string;
  event_type: EventType;
  dateLabel: string;
  endDateLabel: string;
  timeLabel: string;
  dateSearchText: string;
};

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("id-ID")
    .trim();
}

/** Filter active recap cards by title, location, date, time, slug, or activity type. */
export function filterPublicRecapIndexEvents<T extends PublicRecapIndexEvent>(events: readonly T[], query: string): T[] {
  const normalizedQuery = normalizeSearch(query);
  if (!normalizedQuery) return [...events];

  return events.filter((event) => {
    const searchable = [
      event.title,
      event.location,
      event.slug,
      eventTypeLabel(event.event_type),
      event.dateLabel,
      event.endDateLabel,
      event.timeLabel,
      event.dateSearchText,
    ];
    return searchable.some((value) => normalizeSearch(value).includes(normalizedQuery));
  });
}
