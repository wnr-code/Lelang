// Implementasi baca (read) lapisan data Supabase/PostgreSQL.
// Dipanggil oleh queries.ts bila isSupabaseConfigured() true.
import { getSupabase, throwIfError, TABLES } from "./supabase";
import {
  mapEvent,
  mapItem,
  mapSubmission,
  mapFulfillment,
  mapSurplus,
  mapPhoto,
  mapProposal,
  mapAnnouncement,
  mapCashDonation,
  mapCashAllocation,
  mapCashReallocation,
  normTs,
} from "./mappers";
import { computeItemsWithStatus, type ComputeItemsOptions } from "./item-status";
import { tallyPublicImpact, type PublicImpact } from "./public-impact";
import { publicContributorKey } from "./privacy";
import type {
  EventRow,
  ItemRow,
  ItemWithStatus,
  SubmissionRow,
  SubmissionStatus,
  FulfillmentRow,
  FulfillmentWithContact,
  SurplusRow,
  PhotoRow,
  ItemProposalRow,
  AnnouncementRow,
  CashDonationRow,
  CashAllocationRow,
  CashAllocationReceipt,
  CashReallocationRow,
  PublicCashDonation,
} from "./types";

type Raw = Record<string, unknown>;

const STATUS_RANK: Record<string, number> = { active: 0, draft: 1, completed: 2, cancelled: 3, archived: 4 };

export async function sbGetActiveEvents(): Promise<EventRow[]> {
  const { data, error } = await getSupabase()
    .from(TABLES.events)
    .select("*")
    .eq("status", "active")
    .order("event_date", { ascending: true, nullsFirst: false })
    .order("id", { ascending: false });
  throwIfError(error, "getActiveEvents");
  return (data ?? []).map(mapEvent);
}

export async function sbGetArchivedEvents(): Promise<EventRow[]> {
  const { data, error } = await getSupabase()
    .from(TABLES.events)
    .select("*")
    .in("status", ["completed", "archived"])
    .order("completed_at", { ascending: false, nullsFirst: false })
    .order("event_date", { ascending: false, nullsFirst: false });
  throwIfError(error, "getArchivedEvents");
  return (data ?? []).map(mapEvent);
}

export async function sbGetAllEvents(): Promise<EventRow[]> {
  const { data, error } = await getSupabase().from(TABLES.events).select("*");
  throwIfError(error, "getAllEvents");
  const rows = (data ?? []).map(mapEvent);
  rows.sort((a, b) => {
    const ra = STATUS_RANK[a.status] ?? 3;
    const rb = STATUS_RANK[b.status] ?? 3;
    if (ra !== rb) return ra - rb;
    const da = a.event_date ?? "";
    const db = b.event_date ?? "";
    if (da !== db) return da < db ? 1 : -1;
    return b.id - a.id;
  });
  return rows;
}

export async function sbGetEventBySlug(slug: string): Promise<EventRow | undefined> {
  const { data, error } = await getSupabase()
    .from(TABLES.events)
    .select("*")
    .eq("slug", slug)
    .maybeSingle();
  throwIfError(error, "getEventBySlug");
  return data ? mapEvent(data) : undefined;
}

export async function sbGetEventById(id: number): Promise<EventRow | undefined> {
  const { data, error } = await getSupabase()
    .from(TABLES.events)
    .select("*")
    .eq("id", id)
    .maybeSingle();
  throwIfError(error, "getEventById");
  return data ? mapEvent(data) : undefined;
}

export async function sbGetItemById(id: number): Promise<ItemRow | undefined> {
  const { data, error } = await getSupabase()
    .from(TABLES.items)
    .select("*")
    .eq("id", id)
    .maybeSingle();
  throwIfError(error, "getItemById");
  return data ? mapItem(data) : undefined;
}

export async function sbGetItemsWithStatus(
  eventId: number,
  options: ComputeItemsOptions = {}
): Promise<ItemWithStatus[]> {
  const sb = getSupabase();
  const { data: itemData, error: itemErr } = await sb
    .from(TABLES.items)
    .select("*")
    .eq("event_id", eventId)
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });
  throwIfError(itemErr, "getItemsWithStatus(items)");
  const items = (itemData ?? []).map(mapItem);
  if (items.length === 0) return [];

  const itemIds = items.map((i) => i.id);
  const [{ data: fulData, error: fulErr }, { data: subData, error: subErr }] = await Promise.all([
    sb.from(TABLES.fulfillments).select("*").in("item_id", itemIds),
    sb.from(TABLES.submissions).select("*").eq("event_id", eventId),
  ]);
  throwIfError(fulErr, "getItemsWithStatus(fulfillments)");
  throwIfError(subErr, "getItemsWithStatus(submissions)");
  const fulfillments = (fulData ?? []).map(mapFulfillment);
  const submissions = (subData ?? []).map(mapSubmission);
  return computeItemsWithStatus(items, fulfillments, submissions, options);
}

/** Ringkasan item untuk banyak kegiatan dalam satu rangkaian kueri massal. */
export async function sbGetItemsWithStatusForEvents(eventIds: readonly number[]): Promise<ItemWithStatus[]> {
  const ids = [...new Set(eventIds.filter((id) => Number.isInteger(id) && id > 0))];
  if (ids.length === 0) return [];

  const sb = getSupabase();
  const { data: itemData, error: itemErr } = await sb
    .from(TABLES.items)
    .select("*")
    .in("event_id", ids)
    .order("event_id", { ascending: true })
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });
  throwIfError(itemErr, "getItemsWithStatusForEvents(items)");
  const items = (itemData ?? []).map(mapItem);
  if (items.length === 0) return [];

  const itemIds = items.map((item) => item.id);
  const [{ data: fulData, error: fulErr }, { data: subData, error: subErr }] = await Promise.all([
    sb.from(TABLES.fulfillments).select("*").in("item_id", itemIds),
    sb.from(TABLES.submissions).select("*").in("event_id", ids),
  ]);
  throwIfError(fulErr, "getItemsWithStatusForEvents(fulfillments)");
  throwIfError(subErr, "getItemsWithStatusForEvents(submissions)");

  return computeItemsWithStatus(
    items,
    (fulData ?? []).map(mapFulfillment),
    (subData ?? []).map(mapSubmission),
  );
}

/**
 * Angka kebaikan untuk publik. Kegiatan draft DIKECUALIKAN karena belum boleh
 * terlihat publik. Status item dihitung dengan computeItemsWithStatus yang sama
 * seperti halaman kegiatan, jadi angka beranda tidak mungkin beda dengan banner.
 *
 * Empat kueri massal (bukan per kegiatan) agar tetap ringan di produksi.
 */
export async function sbGetPublicImpact(): Promise<PublicImpact> {
  const sb = getSupabase();
  const { data: evData, error: evErr } = await sb.from(TABLES.events).select("id,status").neq("status", "draft");
  throwIfError(evErr, "getPublicImpact(events)");
  const eventIds = (evData ?? []).map((e) => Number((e as Raw).id));
  if (eventIds.length === 0) return { events: 0, donors: 0, items: 0, fulfilled: 0, received: 0 };

  const { data: itemData, error: itemErr } = await sb
    .from(TABLES.items).select("*").in("event_id", eventIds)
    .order("sort_order", { ascending: true }).order("id", { ascending: true });
  throwIfError(itemErr, "getPublicImpact(items)");
  const items = (itemData ?? []).map(mapItem);
  const itemIds = items.map((i) => i.id);

  const [fulRes, subRes] = itemIds.length
    ? await Promise.all([
        sb.from(TABLES.fulfillments).select("*").in("item_id", itemIds),
        sb.from(TABLES.submissions).select("*").in("event_id", eventIds),
      ])
    : [{ data: [], error: null }, { data: [], error: null }];
  throwIfError(fulRes.error, "getPublicImpact(fulfillments)");
  throwIfError(subRes.error, "getPublicImpact(submissions)");

  return tallyPublicImpact(
    eventIds.length,
    computeItemsWithStatus(
      items,
      (fulRes.data ?? []).map(mapFulfillment),
      (subRes.data ?? []).map(mapSubmission),
      { audience: "public", contributorKey: publicContributorKey }
    )
  );
}

export async function sbGetFulfillments(itemId: number): Promise<FulfillmentRow[]> {
  const { data, error } = await getSupabase()
    .from(TABLES.fulfillments)
    .select("*")
    .eq("item_id", itemId)
    .order("is_pic", { ascending: false })
    .order("id", { ascending: true });
  throwIfError(error, "getFulfillments");
  return (data ?? []).map(mapFulfillment);
}

export async function sbGetFulfillmentsWithContact(itemId: number): Promise<FulfillmentWithContact[]> {
  const fuls = await sbGetFulfillments(itemId);
  const subIds = [...new Set(fuls.map((f) => f.submission_id).filter((x): x is number => x != null))];
  const meta = new Map<number, { contact: string; track_code: string; status: SubmissionStatus }>();
  if (subIds.length > 0) {
    const { data, error } = await getSupabase()
      .from(TABLES.submissions)
      .select("id, contact, track_code, status")
      .in("id", subIds);
    throwIfError(error, "getFulfillmentsWithContact(submissions)");
    for (const r of (data ?? []) as Raw[]) {
      meta.set(Number(r.id), {
        contact: String(r.contact ?? ""),
        track_code: String(r.track_code ?? ""),
        status: String(r.status) as SubmissionStatus,
      });
    }
  }
  return fuls.map((f) => {
    const m = f.submission_id != null ? meta.get(f.submission_id) : undefined;
    return { ...f, contact: m?.contact ?? "", track_code: m?.track_code ?? "", submission_status: m?.status ?? null };
  });
}

export async function sbGetFulfillmentsForEvent(eventId: number): Promise<FulfillmentRow[]> {
  const sb = getSupabase();
  const { data: itemData, error: itemErr } = await sb
    .from(TABLES.items)
    .select("id, sort_order")
    .eq("event_id", eventId)
    .order("sort_order", { ascending: true });
  throwIfError(itemErr, "getFulfillmentsForEvent(items)");
  const items = (itemData ?? []) as Raw[];
  if (items.length === 0) return [];
  const orderMap = new Map<number, number>(items.map((i) => [Number(i.id), Number(i.sort_order)]));
  const itemIds = items.map((i) => Number(i.id));
  const { data: fulData, error: fulErr } = await sb
    .from(TABLES.fulfillments)
    .select("*")
    .in("item_id", itemIds);
  throwIfError(fulErr, "getFulfillmentsForEvent(fulfillments)");
  const rows = (fulData ?? []).map(mapFulfillment);
  rows.sort((a, b) => {
    const oa = orderMap.get(a.item_id) ?? 0;
    const ob = orderMap.get(b.item_id) ?? 0;
    if (oa !== ob) return oa - ob;
    return a.id - b.id;
  });
  return rows;
}

/**
 * Semua catatan pemenuhan satu kegiatan LENGKAP dengan kontak & kode lacak.
 * Hanya 3 kueri (items → fulfillments → submissions), bukan 2 kueri per item.
 * Halaman Barang & Patungan dulu memanggil per item: 14 item = 28 round-trip.
 */
export async function sbGetFulfillmentsWithContactForEvent(eventId: number): Promise<FulfillmentWithContact[]> {
  const fuls = await sbGetFulfillmentsForEvent(eventId);
  const subIds = [...new Set(fuls.map((f) => f.submission_id).filter((x): x is number => x != null))];
  const meta = new Map<number, { contact: string; track_code: string; status: SubmissionStatus }>();
  if (subIds.length > 0) {
    const { data, error } = await getSupabase()
      .from(TABLES.submissions)
      .select("id, contact, track_code, status")
      .in("id", subIds);
    throwIfError(error, "getFulfillmentsWithContactForEvent(submissions)");
    for (const r of (data ?? []) as Raw[]) {
      meta.set(Number(r.id), {
        contact: String(r.contact ?? ""),
        track_code: String(r.track_code ?? ""),
        status: String(r.status) as SubmissionStatus,
      });
    }
  }
  return fuls.map((f) => {
    const m = f.submission_id != null ? meta.get(f.submission_id) : undefined;
    return { ...f, contact: m?.contact ?? "", track_code: m?.track_code ?? "", submission_status: m?.status ?? null };
  });
}

export type SubmissionJoined = SubmissionRow & {
  item_name: string;
  item_kind: string;
  event_title: string;
  event_slug: string;
  received_at: string | null;
};

export async function sbGetSubmissions(eventId?: number, status?: string): Promise<SubmissionJoined[]> {
  let q = getSupabase()
    .from(TABLES.submissions)
    .select("*, items(name, kind), events(title, slug), fulfillments(received_at)");
  if (eventId) q = q.eq("event_id", eventId);
  if (status && status !== "all") q = q.eq("status", status);
  const { data, error } = await q;
  throwIfError(error, "getSubmissions");
  const rows = (data ?? []) as Raw[];
  const mapped: SubmissionJoined[] = rows.map((r) => {
    const item = (r.items ?? {}) as Raw;
    const event = (r.events ?? {}) as Raw;
    const ful = (Array.isArray(r.fulfillments) ? r.fulfillments[0] : r.fulfillments) as Raw | undefined;
    return {
      ...mapSubmission(r),
      item_name: String(item.name ?? ""),
      item_kind: item.kind === "tenaga" ? "tenaga" : "barang",
      event_title: String(event.title ?? ""),
      event_slug: String(event.slug ?? ""),
      received_at: normTs(ful?.received_at),
    };
  });
  mapped.sort((a, b) => {
    const pa = a.status === "pending" || a.status === "needs_confirmation" ? 0 : 1;
    const pb = b.status === "pending" || b.status === "needs_confirmation" ? 0 : 1;
    if (pa !== pb) return pa - pb;
    if (a.created_at !== b.created_at) return a.created_at < b.created_at ? 1 : -1;
    return b.id - a.id;
  });
  return mapped;
}

export type SubmissionTracked = SubmissionRow & {
  item_name: string;
  item_kind: string;
  target_label: string;
  item_unit: string;
  item_note: string;
  event_title: string;
  event_slug: string;
  event_status: string;
  pic_name: string;
  /** Jumlah yang benar-benar dicatat panitia saat menerima (bukan janji awal). */
  received_qty: number | null;
  received_qty_label: string;
  received_flag: number;
};

export async function sbGetSubmissionByCode(code: string): Promise<SubmissionTracked | undefined> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from(TABLES.submissions)
    .select("*, items(name, kind, target_label, unit, note), events(title, slug, status)")
    .eq("track_code", code)
    .maybeSingle();
  throwIfError(error, "getSubmissionByCode");
  if (!data) return undefined;
  const r = data as Raw;
  const item = (r.items ?? {}) as Raw;
  const event = (r.events ?? {}) as Raw;
  const base = mapSubmission(r);
  // Satu pengajuan punya tepat satu catatan pemenuhan. Diambil utuh supaya resi
  // bisa menunjukkan jumlah yang benar-benar diterima, bukan hanya janji awal.
  const { data: fulData, error: fulErr } = await sb
    .from(TABLES.fulfillments)
    .select("person_name, is_pic, qty, qty_label, received")
    .eq("submission_id", base.id)
    .limit(1)
    .maybeSingle();
  throwIfError(fulErr, "getSubmissionByCode(fulfillment)");
  const ful = (fulData ?? null) as Raw | null;
  return {
    ...base,
    item_name: String(item.name ?? ""),
    item_kind: item.kind === "tenaga" ? "tenaga" : "barang",
    target_label: String(item.target_label ?? ""),
    item_unit: String(item.unit ?? ""),
    item_note: String(item.note ?? ""),
    event_title: String(event.title ?? ""),
    event_slug: String(event.slug ?? ""),
    event_status: String(event.status ?? ""),
    pic_name: ful && ful.is_pic ? String(ful.person_name ?? "") : "",
    received_qty: ful && ful.qty != null ? Number(ful.qty) : null,
    received_qty_label: ful ? String(ful.qty_label ?? "") : "",
    received_flag: ful && ful.received ? 1 : 0,
  };
}

export async function sbGetSurplus(eventId: number): Promise<SurplusRow[]> {
  const { data, error } = await getSupabase()
    .from(TABLES.surplus)
    .select("*")
    .eq("event_id", eventId)
    .order("id", { ascending: true });
  throwIfError(error, "getSurplus");
  return (data ?? []).map(mapSurplus);
}

export async function sbGetPhotos(eventId: number): Promise<PhotoRow[]> {
  const { data, error } = await getSupabase()
    .from(TABLES.photos)
    .select("*")
    .eq("event_id", eventId)
    .order("id", { ascending: true });
  throwIfError(error, "getPhotos");
  return (data ?? []).map(mapPhoto);
}

export async function sbGetDashboardCounts(): Promise<{
  pending: number;
  active: number;
  archived: number;
  unresolvedSurplus: number;
  members: number;
  items: number;
  proposalsPending: number;
}> {
  const sb = getSupabase();
  const countOf = async (table: string, apply: (q: any) => any): Promise<number> => {
    const { count, error } = await apply(sb.from(table).select("*", { count: "exact", head: true }));
    throwIfError(error, `count(${table})`);
    return count ?? 0;
  };
  const [pending, active, archived, unresolvedSurplus, items, proposalsPending, nicknames] = await Promise.all([
    countOf(TABLES.submissions, (q) => q.eq("status", "pending")),
    countOf(TABLES.events, (q) => q.eq("status", "active")),
    countOf(TABLES.events, (q) => q.in("status", ["completed", "archived", "cancelled"])),
    countOf(TABLES.surplus, (q) => q.eq("outcome", "")),
    countOf(TABLES.items, (q) => q),
    countOf(TABLES.item_proposals, (q) => q.eq("status", "pending")),
    sb.from(TABLES.submissions).select("nickname").limit(5000),
  ]);
  throwIfError(nicknames.error, "count(members)");
  const members = new Set((nicknames.data ?? []).map((r: { nickname: string }) => String(r.nickname).trim().toLowerCase())).size;
  return { pending, active, archived, unresolvedSurplus, members, items, proposalsPending };
}

/** Keberadaan baris — dipakai agar aksi tidak melapor sukses palsu saat id keliru. */
export async function sbSurplusExists(id: number): Promise<boolean> {
  const { data, error } = await getSupabase().from(TABLES.surplus).select("id").eq("id", id).maybeSingle();
  throwIfError(error, "surplusExists");
  return !!data;
}

export async function sbAnnouncementExists(id: number): Promise<boolean> {
  const { data, error } = await getSupabase().from(TABLES.announcements).select("id").eq("id", id).maybeSingle();
  throwIfError(error, "announcementExists");
  return !!data;
}

export async function sbGetProposalById(id: number): Promise<ItemProposalRow | undefined> {
  const { data, error } = await getSupabase().from(TABLES.item_proposals).select("*").eq("id", id).maybeSingle();
  throwIfError(error, "getProposalById");
  return data ? mapProposal(data) : undefined;
}

// ---------- Usulan item baru (proposal) ----------

export type ProposalJoined = ItemProposalRow & { event_title: string; event_slug: string };

export async function sbGetProposals(eventId?: number, status?: string): Promise<ProposalJoined[]> {
  let q = getSupabase().from(TABLES.item_proposals).select("*, events(title, slug)");
  if (eventId) q = q.eq("event_id", eventId);
  if (status && status !== "all") q = q.eq("status", status);
  const { data, error } = await q;
  throwIfError(error, "getProposals");
  const mapped = (data ?? []).map((r) => {
    const ev = ((r as Raw).events ?? {}) as Raw;
    return { ...mapProposal(r as Raw), event_title: String(ev.title ?? ""), event_slug: String(ev.slug ?? "") };
  });
  mapped.sort((a, b) => {
    const pa = a.status === "pending" ? 0 : 1;
    const pb = b.status === "pending" ? 0 : 1;
    if (pa !== pb) return pa - pb;
    if (a.created_at !== b.created_at) return a.created_at < b.created_at ? 1 : -1;
    return b.id - a.id;
  });
  return mapped;
}

export async function sbGetProposalByCode(code: string): Promise<ProposalJoined | undefined> {
  const { data, error } = await getSupabase()
    .from(TABLES.item_proposals)
    .select("*, events(title, slug)")
    .eq("track_code", code)
    .maybeSingle();
  throwIfError(error, "getProposalByCode");
  if (!data) return undefined;
  const ev = ((data as Raw).events ?? {}) as Raw;
  return { ...mapProposal(data as Raw), event_title: String(ev.title ?? ""), event_slug: String(ev.slug ?? "") };
}

export async function sbGetPanitiaWa(): Promise<string> {
  const { data, error } = await getSupabase().from(TABLES.app_settings).select("value").eq("key", "panitia_wa").maybeSingle();
  throwIfError(error, "getPanitiaWa");
  return data?.value ? String(data.value) : "";
}

export async function sbGetAnnouncements(): Promise<AnnouncementRow[]> {
  const { data, error } = await getSupabase().from(TABLES.announcements).select("*").order("created_at", { ascending: false }).order("id", { ascending: false });
  throwIfError(error, "getAnnouncements");
  return (data ?? []).map((r) => mapAnnouncement(r as Raw));
}

export async function sbGetLatestAnnouncement(): Promise<AnnouncementRow | null> {
  const { data, error } = await getSupabase().from(TABLES.announcements).select("*").order("created_at", { ascending: false }).order("id", { ascending: false }).limit(1).maybeSingle();
  throwIfError(error, "getLatestAnnouncement");
  return data ? mapAnnouncement(data as Raw) : null;
}

// ---------- Infaq Dana manual (terpisah dari lelang) ----------

export async function sbGetCashDonations(eventId?: number | null): Promise<CashDonationRow[]> {
  let q = getSupabase().from(TABLES.cash_donations).select("*");
  if (eventId === null) q = q.is("event_id", null);
  else if (eventId) q = q.eq("event_id", eventId);
  const { data, error } = await q
    .order("donated_on", { ascending: false })
    .order("id", { ascending: false });
  throwIfError(error, "getCashDonations");
  return (data ?? []).map(mapCashDonation);
}

export async function sbGetCashDonationById(id: number): Promise<CashDonationRow | undefined> {
  const { data, error } = await getSupabase()
    .from(TABLES.cash_donations)
    .select("*")
    .eq("id", id)
    .maybeSingle();
  throwIfError(error, "getCashDonationById");
  return data ? mapCashDonation(data) : undefined;
}

/**
 * Data publik sengaja TIDAK memilih amount, donor_name, reference, note,
 * void_reason, maupun created_at. Nominal tidak meninggalkan server.
 */
export async function sbGetPublicCashDonations(
  eventId?: number
): Promise<Array<Omit<PublicCashDonation, "event_title" | "event_slug">>> {
  let q = getSupabase()
    .from(TABLES.cash_donations)
    .select("id, event_id, public_name, donated_on, purpose")
    .eq("status", "verified")
    .eq("show_public", true);
  if (eventId) q = q.eq("event_id", eventId);
  const { data, error } = await q
    .order("donated_on", { ascending: false })
    .order("id", { ascending: false });
  throwIfError(error, "getPublicCashDonations");
  return ((data ?? []) as Raw[]).map((r) => ({
    id: Number(r.id),
    event_id: r.event_id == null ? null : Number(r.event_id),
    public_name: String(r.public_name ?? "").trim() || "Hamba Allah",
    donated_on: String(r.donated_on ?? ""),
    purpose: String(r.purpose ?? ""),
  }));
}

// ---------- Infaq Dana: penggunaan/alokasi uang keluar ----------

export async function sbGetCashAllocations(eventId?: number | null): Promise<CashAllocationRow[]> {
  let q = getSupabase().from(TABLES.cash_allocations).select("*");
  if (eventId === null) q = q.is("event_id", null);
  else if (eventId) q = q.eq("event_id", eventId);
  const { data, error } = await q
    .order("allocated_on", { ascending: false })
    .order("id", { ascending: false });
  throwIfError(error, "getCashAllocations");
  return (data ?? []).map(mapCashAllocation);
}

export async function sbGetCashAllocationById(id: number): Promise<CashAllocationRow | undefined> {
  const { data, error } = await getSupabase()
    .from(TABLES.cash_allocations)
    .select("*")
    .eq("id", id)
    .maybeSingle();
  throwIfError(error, "getCashAllocationById");
  return data ? mapCashAllocation(data) : undefined;
}

/** Tautan penerimaan barang hasil pembelian; nominal tidak ikut dibaca. */
export async function sbGetCashAllocationReceipts(eventId?: number | null): Promise<CashAllocationReceipt[]> {
  let q = getSupabase()
    .from(TABLES.fulfillments)
    .select("id, cash_allocation_id, person_name, qty_label, received, received_at, items!inner(id, event_id, name), cash_allocations!inner(event_id)")
    .not("cash_allocation_id", "is", null);
  if (eventId === null) q = q.is("cash_allocations.event_id", null);
  else if (eventId) q = q.eq("items.event_id", eventId);
  const { data, error } = await q.order("id", { ascending: true });
  throwIfError(error, "getCashAllocationReceipts");
  return ((data ?? []) as Raw[]).map((r) => {
    const item = (r.items ?? {}) as Raw;
    return {
      allocation_id: Number(r.cash_allocation_id),
      fulfillment_id: Number(r.id),
      event_id: Number(item.event_id ?? 0),
      item_id: Number(item.id ?? 0),
      item_name: String(item.name ?? ""),
      person_name: String(r.person_name ?? ""),
      qty_label: String(r.qty_label ?? ""),
      received: r.received ? 1 : 0,
      received_at: normTs(r.received_at),
    };
  });
}

// ---------- Infaq Dana: realokasi umum <-> acara ----------

/**
 * `undefined` = semua, `null` = yang menyentuh infaq umum,
 * angka = yang menyentuh satu kegiatan (sebagai sumber atau tujuan).
 */
export async function sbGetCashReallocations(eventId?: number | null): Promise<CashReallocationRow[]> {
  let q = getSupabase().from(TABLES.cash_reallocations).select("*");
  if (eventId === null) q = q.or("from_event_id.is.null,to_event_id.is.null");
  else if (eventId) q = q.or(`from_event_id.eq.${eventId},to_event_id.eq.${eventId}`);
  const { data, error } = await q
    .order("reallocated_on", { ascending: false })
    .order("id", { ascending: false });
  throwIfError(error, "getCashReallocations");
  return (data ?? []).map(mapCashReallocation);
}

export async function sbGetCashReallocationById(id: number): Promise<CashReallocationRow | undefined> {
  const { data, error } = await getSupabase()
    .from(TABLES.cash_reallocations)
    .select("*")
    .eq("id", id)
    .maybeSingle();
  throwIfError(error, "getCashReallocationById");
  return data ? mapCashReallocation(data) : undefined;
}
