import "server-only";
// Jejak audit untuk panitia: siapa mengubah apa, kapan.
//
// Sumbernya tabel status_logs yang sudah ditulis sejak awal (pengajuan, keputusan,
// sunting donatur, penghapusan). Kegiatan & nama pelakunya di-resolve lewat JOIN,
// jadi tidak perlu mengubah skema log maupun RPC yang sudah ada.
//
// Baris yang entitasnya sudah dihapus (mis. pengajuan ditolak yang dibersihkan
// lewat ikon sampah) tidak punya kegiatan lagi — dikumpulkan terpisah supaya
// tetap terlihat, bukan hilang diam-diam.
import { isSupabaseConfigured, getSupabase, loadSqliteDb, throwIfError, TABLES } from "./supabase";
import type { AuditRow, StatusEntity } from "./types";

/** View Supabase dengan kolom yang sama persis dengan SELECT SQLite di bawah. */
const AUDIT_VIEW = "audit_trail";

const SELECT_SQL = `
  SELECT l.id, l.entity_type, l.entity_id, l.status, l.note, l.actor, l.created_at,
         COALESCE(s.event_id, fi.event_id, p.event_id) AS event_id,
         COALESCE(s.nickname, f.person_name, p.nickname, '') AS subject,
         COALESCE(si.name, fi.name, p.name, '') AS item_name
  FROM status_logs l
  LEFT JOIN submissions s ON l.entity_type = 'submission' AND s.id = l.entity_id
  LEFT JOIN items si ON si.id = s.item_id
  LEFT JOIN fulfillments f ON l.entity_type = 'fulfillment' AND f.id = l.entity_id
  LEFT JOIN items fi ON fi.id = f.item_id
  LEFT JOIN item_proposals p ON l.entity_type = 'proposal' AND p.id = l.entity_id
`;

function mapRow(r: Record<string, unknown>): AuditRow {
  const ev = r.event_id;
  return {
    id: Number(r.id),
    entity_type: String(r.entity_type) as StatusEntity,
    entity_id: Number(r.entity_id),
    status: String(r.status ?? ""),
    note: String(r.note ?? ""),
    actor: (r.actor ?? "sistem") as AuditRow["actor"],
    created_at: String(r.created_at ?? ""),
    event_id: ev == null ? null : Number(ev),
    subject: String(r.subject ?? ""),
    item_name: String(r.item_name ?? ""),
  };
}

/**
 * Jejak audit satu kegiatan (atau semua kegiatan bila eventId kosong), terbaru dulu.
 *
 * Jejak audit adalah pelengkap laporan, bukan syaratnya: bila view belum siap
 * (mis. cache skema PostgREST belum dimuat ulang) halaman laporan & unduhan
 * tetap jalan dengan bagian audit kosong, bukan ikut gagal.
 */
export async function getAuditTrail(eventId?: number, limit = 200): Promise<AuditRow[]> {
  const n = Math.max(1, Math.min(500, Math.floor(limit)));
  try {
    if (isSupabaseConfigured()) {
      let q = getSupabase().from(AUDIT_VIEW).select("*").not("event_id", "is", null);
      if (eventId) q = q.eq("event_id", eventId);
      const { data, error } = await q.order("id", { ascending: false }).limit(n);
      throwIfError(error, "getAuditTrail");
      return (data ?? []).map((r) => mapRow(r as Record<string, unknown>));
    }
    const { getDb } = await loadSqliteDb();
    const db = getDb();
    const where = eventId ? "WHERE COALESCE(s.event_id, fi.event_id, p.event_id) = ?" : "WHERE COALESCE(s.event_id, fi.event_id, p.event_id) IS NOT NULL";
    const params = eventId ? [eventId, n] : [n];
    return (db.prepare(`${SELECT_SQL} ${where} ORDER BY l.id DESC LIMIT ?`).all(...params) as unknown as Record<string, unknown>[]).map(mapRow);
  } catch (e) {
    console.error("[audit] gagal membaca jejak audit", e);
    return [];
  }
}

/**
 * Catatan audit yang entitasnya sudah dihapus — tidak bisa lagi ditautkan ke
 * kegiatan. Tetap ditampilkan agar penghapusan tidak menghapus jejaknya.
 */
export async function getDetachedAudit(limit = 50): Promise<AuditRow[]> {
  const n = Math.max(1, Math.min(200, Math.floor(limit)));
  try {
    if (isSupabaseConfigured()) {
      const { data, error } = await getSupabase()
        .from(AUDIT_VIEW).select("*").is("event_id", null)
        .order("id", { ascending: false }).limit(n);
      throwIfError(error, "getDetachedAudit");
      return (data ?? []).map((r) => mapRow(r as Record<string, unknown>));
    }
    const { getDb } = await loadSqliteDb();
    return (getDb()
      .prepare(`${SELECT_SQL} WHERE COALESCE(s.event_id, fi.event_id, p.event_id) IS NULL ORDER BY l.id DESC LIMIT ?`)
      .all(n) as unknown as Record<string, unknown>[]).map(mapRow);
  } catch (e) {
    console.error("[audit] gagal membaca catatan lepas", e);
    return [];
  }
}

/**
 * Saring catatan yatim untuk satu kegiatan.
 *
 * Baris yang entitasnya sudah dihapus kehilangan tautan kegiatan, tetapi
 * catatan penghapusan menyebut nama kebutuhannya. Dipakai panel & dokumen
 * panitia supaya laporan satu acara tidak memuat catatan acara lain.
 */
export function detachedForEvent(rows: AuditRow[], itemNames: string[]): AuditRow[] {
  const nama = itemNames.map((n) => n.trim().toLowerCase()).filter(Boolean);
  if (nama.length === 0) return [];
  return rows.filter((r) => {
    const note = String(r.note ?? "").toLowerCase();
    return nama.some((n) => note.includes(n));
  });
}

// Label jenis entitas tinggal satu sumber di types.ts (dipakai panel & dokumen).
export { AUDIT_ENTITY_LABEL, AUDIT_STATUS_LABEL } from "./types";

/** Pastikan nama tabel log tetap satu sumber (dipakai pemeriksaan konsistensi). */
export const AUDIT_SOURCE_TABLE = TABLES.status_logs;
