// Lapisan data dual-mode:
//  - Supabase (PostgreSQL) bila SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY diisi
//    (dipakai di produksi / Cloudflare Worker).
//  - SQLite (node:sqlite) bila belum dikonfigurasi (preview lokal / sandbox).
//    Modul SQLite di-import secara lazy agar tidak dievaluasi di Worker.
// Semua fungsi async; pemanggil melakukan `await`.
import { isSupabaseConfigured, loadSqliteDb } from "./supabase";
import {
  sbGetActiveEvents,
  sbGetArchivedEvents,
  sbGetAllEvents,
  sbGetEventBySlug,
  sbGetEventById,
  sbGetItemById,
  sbGetItemsWithStatus,
  sbGetItemsWithStatusForEvents,
  sbGetFulfillments,
  sbGetFulfillmentsWithContact,
  sbGetFulfillmentsWithContactForEvent,
  sbSurplusExists,
  sbAnnouncementExists,
  sbGetProposalById,
  sbGetFulfillmentsForEvent,
  sbGetSubmissions,
  sbGetSubmissionByCode,
  sbGetSurplus,
  sbGetPhotos,
  sbGetDashboardCounts,
  sbGetPublicImpact,
  sbGetProposals,
  sbGetProposalByCode,
  sbGetPanitiaWa,
  sbGetAnnouncements,
  sbGetLatestAnnouncement,
  sbGetCashDonations,
  sbGetCashDonationById,
  sbGetPublicCashDonations,
  sbGetCashAllocations,
  sbGetCashAllocationById,
  sbGetCashAllocationReceipts,
  sbGetCashReallocations,
  sbGetCashReallocationById,
  type SubmissionJoined,
  type SubmissionTracked,
  type ProposalJoined,
} from "./supabase-queries";
import { computeItemsWithStatus, deriveItemStatus, fmtQty } from "./item-status";
import { tallyPublicImpact, type PublicImpact } from "./public-impact";
import { publicContributorKey } from "./privacy";
import { isEventArchived, NEEDS_ACTION } from "./event-archive";
import type {
  EventRow,
  ItemRow,
  ItemWithStatus,
  FulfillmentRow,
  FulfillmentWithContact,
  SurplusRow,
  PhotoRow,
  AnnouncementRow,
  ItemProposalRow,
  CashDonationRow,
  CashAllocationRow,
  CashAllocationWithEvent,
  CashAllocationReceipt,
  CashReallocationRow,
  CashReallocationWithEvents,
  PublicCashDonation,
} from "./types";

export { deriveItemStatus, fmtQty };
export type { PublicImpact };
export type { SubmissionJoined, SubmissionTracked, ProposalJoined };

export type CashDonationWithEvent = CashDonationRow & {
  event_title: string;
  event_slug: string;
};

export async function getActiveEvents(): Promise<EventRow[]> {
  if (isSupabaseConfigured()) return sbGetActiveEvents();
  const { getDb } = await loadSqliteDb();
  return getDb()
    .prepare("SELECT * FROM events WHERE status = 'active' ORDER BY event_date IS NULL, event_date ASC, id DESC")
    .all() as unknown as EventRow[];
}

export async function getArchivedEvents(): Promise<EventRow[]> {
  if (isSupabaseConfigured()) return sbGetArchivedEvents();
  const { getDb } = await loadSqliteDb();
  return getDb()
    .prepare("SELECT * FROM events WHERE status IN ('completed','archived') ORDER BY completed_at DESC, event_date DESC")
    .all() as unknown as EventRow[];
}

export async function getAllEvents(): Promise<EventRow[]> {
  if (isSupabaseConfigured()) return sbGetAllEvents();
  const { getDb } = await loadSqliteDb();
  return getDb()
    .prepare("SELECT * FROM events ORDER BY CASE status WHEN 'active' THEN 0 WHEN 'draft' THEN 1 WHEN 'completed' THEN 2 WHEN 'cancelled' THEN 3 ELSE 4 END, event_date DESC, id DESC")
    .all() as unknown as EventRow[];
}

export async function getEventBySlug(slug: string): Promise<EventRow | undefined> {
  if (isSupabaseConfigured()) return sbGetEventBySlug(slug);
  const { getDb } = await loadSqliteDb();
  return getDb().prepare("SELECT * FROM events WHERE slug = ?").get(slug) as unknown as EventRow | undefined;
}

export async function getEventById(id: number): Promise<EventRow | undefined> {
  if (isSupabaseConfigured()) return sbGetEventById(id);
  const { getDb } = await loadSqliteDb();
  return getDb().prepare("SELECT * FROM events WHERE id = ?").get(id) as unknown as EventRow | undefined;
}

export async function getItemsWithStatus(
  eventId: number,
  audience: "internal" | "public" = "internal"
): Promise<ItemWithStatus[]> {
  const options = audience === "public"
    ? { audience, contributorKey: publicContributorKey }
    : { audience };
  if (isSupabaseConfigured()) return sbGetItemsWithStatus(eventId, options);
  const { getDb } = await loadSqliteDb();
  const db = getDb();
  const items = db
    .prepare("SELECT * FROM items WHERE event_id = ? ORDER BY sort_order ASC, id ASC")
    .all(eventId) as unknown as ItemRow[];
  const fulfillments = db
    .prepare("SELECT f.* FROM fulfillments f JOIN items i ON i.id = f.item_id WHERE i.event_id = ?")
    .all(eventId) as unknown as FulfillmentRow[];
  const submissions = db
    .prepare("SELECT * FROM submissions WHERE event_id = ?")
    .all(eventId) as unknown as import("./types").SubmissionRow[];
  return computeItemsWithStatus(items, fulfillments, submissions, options);
}

/**
 * Ringkasan status item untuk sejumlah kegiatan sekaligus. Menghindari satu
 * rangkaian kueri per kegiatan saat dasbor menampilkan banyak kegiatan.
 */
export async function getItemsWithStatusForEvents(eventIds: readonly number[]): Promise<ItemWithStatus[]> {
  const ids = [...new Set(eventIds.filter((id) => Number.isInteger(id) && id > 0))];
  if (ids.length === 0) return [];
  if (isSupabaseConfigured()) return sbGetItemsWithStatusForEvents(ids);

  const { getDb } = await loadSqliteDb();
  const db = getDb();
  const placeholders = ids.map(() => "?").join(", ");
  const items = db
    .prepare(`SELECT * FROM items WHERE event_id IN (${placeholders}) ORDER BY event_id, sort_order ASC, id ASC`)
    .all(...ids) as unknown as ItemRow[];
  if (items.length === 0) return [];
  const fulfillments = db
    .prepare(`SELECT * FROM fulfillments WHERE item_id IN (SELECT id FROM items WHERE event_id IN (${placeholders}))`)
    .all(...ids) as unknown as FulfillmentRow[];
  const submissions = db
    .prepare(`SELECT * FROM submissions WHERE event_id IN (${placeholders})`)
    .all(...ids) as unknown as import("./types").SubmissionRow[];
  return computeItemsWithStatus(items, fulfillments, submissions);
}

export async function getItemById(id: number): Promise<ItemRow | undefined> {
  if (isSupabaseConfigured()) return sbGetItemById(id);
  const { getDb } = await loadSqliteDb();
  return getDb().prepare("SELECT * FROM items WHERE id = ?").get(id) as unknown as ItemRow | undefined;
}

export async function getFulfillments(itemId: number): Promise<FulfillmentRow[]> {
  if (isSupabaseConfigured()) return sbGetFulfillments(itemId);
  const { getDb } = await loadSqliteDb();
  return getDb()
    .prepare("SELECT * FROM fulfillments WHERE item_id = ? ORDER BY is_pic DESC, id ASC")
    .all(itemId) as unknown as FulfillmentRow[];
}
export async function getFulfillmentsWithContact(itemId: number): Promise<FulfillmentWithContact[]> {
  if (isSupabaseConfigured()) return sbGetFulfillmentsWithContact(itemId);
  const { getDb } = await loadSqliteDb();
  return getDb()
    .prepare(
      `SELECT f.*, COALESCE(s.contact, '') AS contact, COALESCE(s.track_code, '') AS track_code, s.status AS submission_status
       FROM fulfillments f LEFT JOIN submissions s ON s.id = f.submission_id
       WHERE f.item_id = ? ORDER BY f.is_pic DESC, f.id ASC`
    )
    .all(itemId) as unknown as FulfillmentWithContact[];
}

export async function getFulfillmentsForEvent(eventId: number): Promise<FulfillmentRow[]> {
  if (isSupabaseConfigured()) return sbGetFulfillmentsForEvent(eventId);
  const { getDb } = await loadSqliteDb();
  return getDb()
    .prepare("SELECT f.* FROM fulfillments f JOIN items i ON i.id = f.item_id WHERE i.event_id = ? ORDER BY i.sort_order, f.id")
    .all(eventId) as unknown as FulfillmentRow[];
}

/** Semua catatan pemenuhan satu kegiatan + kontak & kode lacak dalam SATU kueri. */
export async function getFulfillmentsWithContactForEvent(eventId: number): Promise<FulfillmentWithContact[]> {
  if (isSupabaseConfigured()) return sbGetFulfillmentsWithContactForEvent(eventId);
  const { getDb } = await loadSqliteDb();
  return getDb()
    .prepare(
      `SELECT f.*, COALESCE(s.contact, '') AS contact, COALESCE(s.track_code, '') AS track_code, s.status AS submission_status
       FROM fulfillments f JOIN items i ON i.id = f.item_id
       LEFT JOIN submissions s ON s.id = f.submission_id
       WHERE i.event_id = ? ORDER BY i.sort_order, f.is_pic DESC, f.id ASC`
    )
    .all(eventId) as unknown as FulfillmentWithContact[];
}

export async function getSubmissions(eventId?: number, status?: string): Promise<SubmissionJoined[]> {
  if (isSupabaseConfigured()) return sbGetSubmissions(eventId, status);
  const { getDb } = await loadSqliteDb();
  const db = getDb();
  const where: string[] = [];
  const params: Array<number | string> = [];
  if (eventId) {
    where.push("s.event_id = ?");
    params.push(eventId);
  }
  if (status && status !== "all") {
    where.push("s.status = ?");
    params.push(status);
  }
  const sql = `
    SELECT s.*, i.name AS item_name, i.kind AS item_kind, e.title AS event_title, e.slug AS event_slug, f.received_at AS received_at
    FROM submissions s
    JOIN items i ON i.id = s.item_id
    JOIN events e ON e.id = s.event_id
    LEFT JOIN fulfillments f ON f.submission_id = s.id
    ${where.length ? "WHERE " + where.join(" AND ") : ""}
    ORDER BY CASE s.status WHEN 'pending' THEN 0 WHEN 'needs_confirmation' THEN 1 ELSE 2 END, s.created_at DESC, s.id DESC`;
  return db.prepare(sql).all(...params) as unknown as SubmissionJoined[];
}

export async function getSubmissionByCode(code: string): Promise<SubmissionTracked | undefined> {
  if (isSupabaseConfigured()) return sbGetSubmissionByCode(code);
  const { getDb } = await loadSqliteDb();
  return getDb()
    .prepare(
      `SELECT s.*, i.name AS item_name, i.kind AS item_kind, i.target_label, i.unit AS item_unit, i.note AS item_note, e.title AS event_title, e.slug AS event_slug, e.status AS event_status,
              COALESCE((SELECT person_name FROM fulfillments f WHERE f.submission_id = s.id AND f.is_pic = 1 LIMIT 1), '') AS pic_name,
              (SELECT f.qty FROM fulfillments f WHERE f.submission_id = s.id LIMIT 1) AS received_qty,
              COALESCE((SELECT f.qty_label FROM fulfillments f WHERE f.submission_id = s.id LIMIT 1), '') AS received_qty_label,
              COALESCE((SELECT f.received FROM fulfillments f WHERE f.submission_id = s.id LIMIT 1), 0) AS received_flag
       FROM submissions s
       JOIN items i ON i.id = s.item_id
       JOIN events e ON e.id = s.event_id
       WHERE s.track_code = ?`
    )
    .get(code) as unknown as SubmissionTracked | undefined;
}

export async function getSurplus(eventId: number): Promise<SurplusRow[]> {
  if (isSupabaseConfigured()) return sbGetSurplus(eventId);
  const { getDb } = await loadSqliteDb();
  return getDb()
    .prepare("SELECT * FROM surplus WHERE event_id = ? ORDER BY id ASC")
    .all(eventId) as unknown as SurplusRow[];
}

export async function getPhotos(eventId: number): Promise<PhotoRow[]> {
  if (isSupabaseConfigured()) return sbGetPhotos(eventId);
  const { getDb } = await loadSqliteDb();
  return getDb()
    .prepare("SELECT * FROM photos WHERE event_id = ? ORDER BY id ASC")
    .all(eventId) as unknown as PhotoRow[];
}

export async function getEventProgress(eventId: number): Promise<{ total: number; fulfilled: number }> {
  const items = await getItemsWithStatus(eventId);
  return { total: items.length, fulfilled: items.filter((i) => i.status === "fulfilled").length };
}

/**
 * Antrean kerja panitia: pengajuan yang menuntut tindakan pada kegiatan yang
 * statusnya belum final (belum selesai, dibatalkan, atau diarsipkan).
 *
 * Dulu badge navigasi memakai jumlah semua pengajuan menunggu termasuk kegiatan
 * arsip, padahal halaman Pengajuan menyembunyikan arsip sejak pemisahan cakupan.
 * Akibatnya badge menampilkan angka yang tidak ada di halaman tujuannya. Sekarang badge,
 * lonceng, halaman Notifikasi, dan daftar Pengajuan memakai sumber yang sama.
 */
export async function getActionQueue(): Promise<{ active: number; archived: number; rows: SubmissionJoined[] }> {
  const [events, all] = await Promise.all([getAllEvents(), getSubmissions(undefined, "all")]);
  const arsip = new Set(events.filter((e) => isEventArchived(e)).map((e) => e.id));
  const rows: SubmissionJoined[] = [];
  let archived = 0;
  for (const s of all) {
    if (!NEEDS_ACTION.has(s.status)) continue;
    if (arsip.has(s.event_id)) archived += 1;
    else rows.push(s);
  }
  return { active: rows.length, archived, rows };
}

/**
 * Angka kebaikan yang tampil di beranda publik — dulu hanya ada di dasbor panitia.
 * Kegiatan draft dikecualikan; status item memakai helper yang sama dengan
 * halaman kegiatan sehingga angka beranda = angka banner Lelang Live.
 */
export async function getPublicImpact(): Promise<PublicImpact> {
  if (isSupabaseConfigured()) return sbGetPublicImpact();
  const { getDb } = await loadSqliteDb();
  const db = getDb();
  const events = (db.prepare("SELECT COUNT(*) AS c FROM events WHERE status <> 'draft'").get() as { c: number }).c;
  const items = db
    .prepare("SELECT i.* FROM items i JOIN events e ON e.id = i.event_id WHERE e.status <> 'draft' ORDER BY i.sort_order ASC, i.id ASC")
    .all() as unknown as ItemRow[];
  const fulfillments = db
    .prepare("SELECT f.* FROM fulfillments f JOIN items i ON i.id = f.item_id JOIN events e ON e.id = i.event_id WHERE e.status <> 'draft'")
    .all() as unknown as FulfillmentRow[];
  const submissions = db
    .prepare("SELECT s.* FROM submissions s JOIN events e ON e.id = s.event_id WHERE e.status <> 'draft'")
    .all() as unknown as import("./types").SubmissionRow[];
  return tallyPublicImpact(
    events,
    computeItemsWithStatus(items, fulfillments, submissions, {
      audience: "public",
      contributorKey: publicContributorKey,
    })
  );
}

export async function getDashboardCounts(): Promise<{
  pending: number;
  active: number;
  archived: number;
  unresolvedSurplus: number;
  members: number;
  items: number;
  proposalsPending: number;
}> {
  if (isSupabaseConfigured()) return sbGetDashboardCounts();
  const { getDb } = await loadSqliteDb();
  const db = getDb();
  const pending = (db.prepare("SELECT COUNT(*) AS c FROM submissions WHERE status = 'pending'").get() as { c: number }).c;
  const active = (db.prepare("SELECT COUNT(*) AS c FROM events WHERE status = 'active'").get() as { c: number }).c;
  const archived = (db.prepare("SELECT COUNT(*) AS c FROM events WHERE status IN ('completed','archived','cancelled')").get() as { c: number }).c;
  const unresolvedSurplus = (db.prepare("SELECT COUNT(*) AS c FROM surplus WHERE outcome = ''").get() as { c: number }).c;
  // Samakan dengan Supabase: nama dihitung unik setelah trim + huruf kecil.
  const members = (db.prepare("SELECT COUNT(DISTINCT LOWER(TRIM(nickname))) AS c FROM submissions").get() as { c: number }).c;
  const items = (db.prepare("SELECT COUNT(*) AS c FROM items").get() as { c: number }).c;
  const proposalsPending = (db.prepare("SELECT COUNT(*) AS c FROM item_proposals WHERE status = 'pending'").get() as { c: number }).c;
  return { pending, active, archived, unresolvedSurplus, members, items, proposalsPending };
}

/** Keberadaan baris — agar aksi tidak melapor sukses palsu saat id keliru/hantu. */
export async function surplusExists(id: number): Promise<boolean> {
  if (isSupabaseConfigured()) return sbSurplusExists(id);
  const { getDb } = await loadSqliteDb();
  return !!getDb().prepare("SELECT 1 FROM surplus WHERE id=?").get(id);
}

export async function announcementExists(id: number): Promise<boolean> {
  if (isSupabaseConfigured()) return sbAnnouncementExists(id);
  const { getDb } = await loadSqliteDb();
  return !!getDb().prepare("SELECT 1 FROM announcements WHERE id=?").get(id);
}

export async function getProposalById(id: number): Promise<ItemProposalRow | undefined> {
  if (isSupabaseConfigured()) return sbGetProposalById(id);
  const { getDb } = await loadSqliteDb();
  return getDb().prepare("SELECT * FROM item_proposals WHERE id=?").get(id) as unknown as ItemProposalRow | undefined;
}

// ---------- Usulan item baru (proposal) ----------

export async function getProposals(eventId?: number, status?: string): Promise<ProposalJoined[]> {
  if (isSupabaseConfigured()) return sbGetProposals(eventId, status);
  const { getDb } = await loadSqliteDb();
  const db = getDb();
  const where: string[] = [];
  const params: Array<number | string> = [];
  if (eventId) { where.push("p.event_id = ?"); params.push(eventId); }
  if (status && status !== "all") { where.push("p.status = ?"); params.push(status); }
  const sql = `
    SELECT p.*, e.title AS event_title, e.slug AS event_slug
    FROM item_proposals p JOIN events e ON e.id = p.event_id
    ${where.length ? "WHERE " + where.join(" AND ") : ""}
    ORDER BY CASE p.status WHEN 'pending' THEN 0 ELSE 1 END, p.created_at DESC, p.id DESC`;
  return db.prepare(sql).all(...params) as unknown as ProposalJoined[];
}

export async function getProposalByCode(code: string): Promise<ProposalJoined | undefined> {
  if (isSupabaseConfigured()) return sbGetProposalByCode(code);
  const { getDb } = await loadSqliteDb();
  return getDb()
    .prepare(
      `SELECT p.*, e.title AS event_title, e.slug AS event_slug
       FROM item_proposals p JOIN events e ON e.id = p.event_id WHERE p.track_code = ?`
    )
    .get(code) as unknown as ProposalJoined | undefined;
}

/** Nomor WhatsApp panitia untuk tombol konfirmasi (disetel di Pengaturan panitia). */
export async function getPanitiaWa(): Promise<string> {
  if (isSupabaseConfigured()) return sbGetPanitiaWa();
  const { getDb } = await loadSqliteDb();
  const row = getDb().prepare("SELECT value FROM app_settings WHERE key = 'panitia_wa'").get() as { value: string } | undefined;
  return row?.value || "";
}

/** Daftar informasi/pengumuman publik, terbaru dulu (halaman khusus panitia). */
export async function getAnnouncements(): Promise<AnnouncementRow[]> {
  if (isSupabaseConfigured()) return sbGetAnnouncements();
  const { getDb } = await loadSqliteDb();
  return getDb().prepare("SELECT * FROM announcements ORDER BY created_at DESC, id DESC").all() as unknown as AnnouncementRow[];
}

/** Informasi paling baru untuk kartu Pengumuman di beranda (null bila belum ada). */
export async function getLatestAnnouncement(): Promise<AnnouncementRow | null> {
  if (isSupabaseConfigured()) return sbGetLatestAnnouncement();
  const { getDb } = await loadSqliteDb();
  const row = getDb().prepare("SELECT * FROM announcements ORDER BY created_at DESC, id DESC LIMIT 1").get() as unknown as AnnouncementRow | undefined;
  return row ?? null;
}

// ---------- Infaq Dana manual ----------

/**
 * Daftar internal panitia. Nominal hanya tersedia pada jalur ini.
 * `undefined` = semua cakupan, `null` = infaq umum, angka = satu kegiatan.
 */
export async function getCashDonations(eventId?: number | null): Promise<CashDonationWithEvent[]> {
  if (isSupabaseConfigured()) {
    const [rows, events] = await Promise.all([sbGetCashDonations(eventId), sbGetAllEvents()]);
    const map = new Map(events.map((e) => [e.id, e]));
    return rows.map((r) => ({
      ...r,
      event_title: r.event_id != null ? map.get(r.event_id)?.title ?? "Kegiatan terhapus" : "Infaq umum Cigatas",
      event_slug: r.event_id != null ? map.get(r.event_id)?.slug ?? "" : "",
    }));
  }
  const { getDb } = await loadSqliteDb();
  const where = eventId === null ? "WHERE d.event_id IS NULL" : eventId ? "WHERE d.event_id = ?" : "";
  const params = eventId ? [eventId] : [];
  return getDb()
    .prepare(
      `SELECT d.*,
              CASE WHEN d.event_id IS NULL THEN 'Infaq umum Cigatas'
                   ELSE COALESCE(e.title, 'Kegiatan terhapus') END AS event_title,
              COALESCE(e.slug, '') AS event_slug
       FROM cash_donations d LEFT JOIN events e ON e.id = d.event_id
       ${where}
       ORDER BY d.donated_on DESC, d.id DESC`
    )
    .all(...params) as unknown as CashDonationWithEvent[];
}

export async function getCashDonationById(id: number): Promise<CashDonationRow | undefined> {
  if (isSupabaseConfigured()) return sbGetCashDonationById(id);
  const { getDb } = await loadSqliteDb();
  return getDb().prepare("SELECT * FROM cash_donations WHERE id = ?").get(id) as unknown as CashDonationRow | undefined;
}

/**
 * Catatan publik yang aman. Fungsi ini sengaja tidak memilih `amount` maupun
 * `donor_name`; hanya verified + show_public. Tidak masuk statistik lelang.
 */
export async function getPublicCashDonations(eventId?: number): Promise<PublicCashDonation[]> {
  if (isSupabaseConfigured()) {
    const [rows, events] = await Promise.all([sbGetPublicCashDonations(eventId), sbGetAllEvents()]);
    // Jangan membocorkan nama kegiatan draft lewat catatan infaq.
    const map = new Map(events.filter((e) => e.status !== "draft").map((e) => [e.id, e]));
    return rows
      .filter((r) => r.event_id == null || map.has(r.event_id))
      .map((r) => ({
      ...r,
      event_title: r.event_id != null ? map.get(r.event_id)?.title ?? "Kegiatan terdahulu" : "Infaq umum Cigatas",
      event_slug: r.event_id != null ? map.get(r.event_id)?.slug ?? "" : "",
    }));
  }
  const { getDb } = await loadSqliteDb();
  const where = ["d.status = 'verified'", "d.show_public = 1"];
  const params: number[] = [];
  if (eventId) {
    where.push("d.event_id = ?");
    params.push(eventId);
  }
  return getDb()
    .prepare(
      `SELECT d.id, d.event_id, d.public_name, d.donated_on, d.purpose,
              CASE WHEN d.event_id IS NULL THEN 'Infaq umum Cigatas'
                   ELSE COALESCE(e.title, 'Kegiatan terdahulu') END AS event_title,
              COALESCE(e.slug, '') AS event_slug
       FROM cash_donations d
       LEFT JOIN events e ON e.id = d.event_id AND e.status <> 'draft'
       WHERE ${where.join(" AND ")}
         AND (d.event_id IS NULL OR e.id IS NOT NULL)
       ORDER BY d.donated_on DESC, d.id DESC`
    )
    .all(...params)
    .map((r) => {
      const row = r as unknown as PublicCashDonation;
      return { ...row, public_name: row.public_name.trim() || "Hamba Allah" };
    });
}

/** Ringkasan internal. Void tidak dihitung; nominal tidak pernah dikirim publik. */
export async function getCashDonationSummary(eventId?: number | null): Promise<{
  count: number;
  total: number;
  voidCount: number;
}> {
  const rows = await getCashDonations(eventId);
  const verified = rows.filter((r) => r.status === "verified");
  return {
    count: verified.length,
    total: verified.reduce((sum, r) => sum + r.amount, 0),
    voidCount: rows.length - verified.length,
  };
}

// ---------- Infaq Dana: penggunaan/alokasi uang keluar ----------

/**
 * Buku uang keluar. `undefined` = semua, `null` = infaq umum, angka = kegiatan.
 * Tidak pernah dibaca oleh progres kebutuhan atau statistik publik.
 */
export async function getCashAllocations(eventId?: number | null): Promise<CashAllocationWithEvent[]> {
  if (isSupabaseConfigured()) {
    const [rows, events] = await Promise.all([sbGetCashAllocations(eventId), sbGetAllEvents()]);
    const map = new Map(events.map((e) => [e.id, e]));
    return rows.map((r) => ({
      ...r,
      event_title: r.event_id != null ? map.get(r.event_id)?.title ?? "Kegiatan terhapus" : "Infaq umum Cigatas",
      event_slug: r.event_id != null ? map.get(r.event_id)?.slug ?? "" : "",
    }));
  }
  const { getDb } = await loadSqliteDb();
  const where = eventId === null ? "WHERE a.event_id IS NULL" : eventId ? "WHERE a.event_id = ?" : "";
  const params = eventId ? [eventId] : [];
  return getDb()
    .prepare(
      `SELECT a.*,
              CASE WHEN a.event_id IS NULL THEN 'Infaq umum Cigatas'
                   ELSE COALESCE(e.title, 'Kegiatan terhapus') END AS event_title,
              COALESCE(e.slug, '') AS event_slug
       FROM cash_allocations a LEFT JOIN events e ON e.id = a.event_id
       ${where}
       ORDER BY a.allocated_on DESC, a.id DESC`
    )
    .all(...params) as unknown as CashAllocationWithEvent[];
}

export async function getCashAllocationById(id: number): Promise<CashAllocationRow | undefined> {
  if (isSupabaseConfigured()) return sbGetCashAllocationById(id);
  const { getDb } = await loadSqliteDb();
  return getDb().prepare("SELECT * FROM cash_allocations WHERE id = ?").get(id) as unknown as CashAllocationRow | undefined;
}

/**
 * Realokasi resmi infaq umum <-> acara. `undefined` = semua,
 * `null` = yang menyentuh infaq umum, angka = yang menyentuh acara itu.
 */
export async function getCashReallocations(eventId?: number | null): Promise<CashReallocationWithEvents[]> {
  if (isSupabaseConfigured()) {
    const [rows, events] = await Promise.all([sbGetCashReallocations(eventId), sbGetAllEvents()]);
    const titles = new Map(events.map((e) => [e.id, e.title]));
    const name = (id: number | null) => id == null ? "Infaq umum Cigatas" : titles.get(id) ?? "Kegiatan terhapus";
    return rows.map((r) => ({
      ...r,
      from_event_title: name(r.from_event_id),
      to_event_title: name(r.to_event_id),
    }));
  }
  const { getDb } = await loadSqliteDb();
  const where = eventId === null
    ? "WHERE r.from_event_id IS NULL OR r.to_event_id IS NULL"
    : eventId
      ? "WHERE r.from_event_id = ? OR r.to_event_id = ?"
      : "";
  const params = eventId ? [eventId, eventId] : [];
  return getDb()
    .prepare(
      `SELECT r.*,
              CASE WHEN r.from_event_id IS NULL THEN 'Infaq umum Cigatas'
                   ELSE COALESCE(fe.title, 'Kegiatan terhapus') END AS from_event_title,
              CASE WHEN r.to_event_id IS NULL THEN 'Infaq umum Cigatas'
                   ELSE COALESCE(te.title, 'Kegiatan terhapus') END AS to_event_title
       FROM cash_reallocations r
       LEFT JOIN events fe ON fe.id = r.from_event_id
       LEFT JOIN events te ON te.id = r.to_event_id
       ${where}
       ORDER BY r.reallocated_on DESC, r.id DESC`
    )
    .all(...params) as unknown as CashReallocationWithEvents[];
}

export async function getCashReallocationById(id: number): Promise<CashReallocationRow | undefined> {
  if (isSupabaseConfigured()) return sbGetCashReallocationById(id);
  const { getDb } = await loadSqliteDb();
  return getDb().prepare("SELECT * FROM cash_reallocations WHERE id = ?").get(id) as unknown as CashReallocationRow | undefined;
}

/** Penerimaan barang yang ditautkan ke alokasi, tetap pada kegiatan masing-masing. */
export async function getCashAllocationReceipts(eventId?: number | null): Promise<CashAllocationReceipt[]> {
  if (isSupabaseConfigured()) return sbGetCashAllocationReceipts(eventId);
  const { getDb } = await loadSqliteDb();
  const where = eventId === null
    ? "a.event_id IS NULL"
    : eventId
      ? "i.event_id = ?"
      : "1 = 1";
  const params = eventId ? [eventId] : [];
  return getDb()
    .prepare(
      `SELECT f.cash_allocation_id AS allocation_id, f.id AS fulfillment_id,
              i.event_id AS event_id, i.id AS item_id, i.name AS item_name,
              f.person_name, f.qty_label, f.received, f.received_at
       FROM fulfillments f
       JOIN items i ON i.id = f.item_id
       JOIN cash_allocations a ON a.id = f.cash_allocation_id
       WHERE f.cash_allocation_id IS NOT NULL AND ${where}
       ORDER BY f.received DESC, f.id ASC`
    )
    .all(...params) as unknown as CashAllocationReceipt[];
}
