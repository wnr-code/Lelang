import "server-only";
// Sunting data donatur secara atomik & konsisten (SQLite transaksi; Supabase RPC).
//
// Satu catatan donatur bisa hidup di dua tabel:
//   submissions  = janji awal anggota (nama, jumlah kesediaan, kontak)
//   fulfillments = catatan panitia (nama, jumlah terverifikasi, diterima, PJ)
// Menyunting salah satunya tanpa menyelaraskan yang lain membuat resi donatur,
// kartu publik, dan pesan WhatsApp saling bertentangan. Semua penyelarasan ada
// di sini, satu tempat, untuk kedua backend.
import { isSupabaseConfigured, loadSqliteDb, getSupabase, throwIfError, TABLES } from "./supabase";
import { maySyncQty, publicNameAfterEdit, type FulfillmentPatch, type SubmissionPatch } from "./donor-edit";
import type { FulfillmentRow, SubmissionRow } from "./types";
import type { MutResult } from "./submission-mutations";

const ok = (message: string): MutResult => ({ ok: true, message });
const fail = (error: string): MutResult => ({ ok: false, error });

function sqliteNow(): string {
  return new Date().toISOString().slice(0, 19).replace("T", " ");
}

/** Item tujuan pindah harus ada DAN satu kegiatan dengan item asal. */
export type ItemBrief = { id: number; event_id: number; name: string; unit: string; kind: "barang" | "tenaga" };

export async function getItemEvent(itemId: number): Promise<ItemBrief | null> {
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabase().from(TABLES.items).select("id, event_id, name, unit, kind").eq("id", itemId).maybeSingle();
    throwIfError(error, "getItemEvent");
    if (!data) return null;
    const r = data as Record<string, unknown>;
    return {
      id: Number(r.id), event_id: Number(r.event_id), name: String(r.name ?? ""),
      unit: String(r.unit ?? ""), kind: r.kind === "tenaga" ? "tenaga" : "barang",
    };
  }
  const { getDb } = await loadSqliteDb();
  const r = getDb().prepare("SELECT id, event_id, name, unit, kind FROM items WHERE id=?").get(itemId) as
    | { id: number; event_id: number; name: string; unit: string; kind: string }
    | undefined;
  if (!r) return null;
  return { ...r, kind: r.kind === "tenaga" ? "tenaga" : "barang" };
}

export async function getFulfillmentById(id: number): Promise<FulfillmentRow | null> {
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabase().from(TABLES.fulfillments).select("*").eq("id", id).maybeSingle();
    throwIfError(error, "getFulfillmentById");
    if (!data) return null;
    const { mapFulfillment } = await import("./mappers");
    return mapFulfillment(data as Record<string, unknown>);
  }
  const { getDb } = await loadSqliteDb();
  const r = getDb().prepare("SELECT * FROM fulfillments WHERE id=?").get(id) as FulfillmentRow | undefined;
  return r ?? null;
}

export async function getSubmissionById(id: number): Promise<SubmissionRow | null> {
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabase().from(TABLES.submissions).select("*").eq("id", id).maybeSingle();
    throwIfError(error, "getSubmissionById");
    if (!data) return null;
    const { mapSubmission } = await import("./mappers");
    return mapSubmission(data as Record<string, unknown>);
  }
  const { getDb } = await loadSqliteDb();
  const r = getDb().prepare("SELECT * FROM submissions WHERE id=?").get(id) as SubmissionRow | undefined;
  return r ?? null;
}

/** Catatan pemenuhan milik satu pengajuan (paling satu, dijaga indeks unik). */
async function getFulfillmentBySubmission(submissionId: number): Promise<FulfillmentRow | null> {
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabase().from(TABLES.fulfillments).select("*").eq("submission_id", submissionId).maybeSingle();
    throwIfError(error, "getFulfillmentBySubmission");
    if (!data) return null;
    const { mapFulfillment } = await import("./mappers");
    return mapFulfillment(data as Record<string, unknown>);
  }
  const { getDb } = await loadSqliteDb();
  const r = getDb().prepare("SELECT * FROM fulfillments WHERE submission_id=?").get(submissionId) as FulfillmentRow | undefined;
  return r ?? null;
}

// ---------- Sunting catatan donatur (panel Barang & Patungan) ----------

export async function updateFulfillmentConsistent(
  id: number,
  patch: FulfillmentPatch,
  contact: string | null,
  audit: string,
  /** Satuan item tujuan — hanya dipakai saat pindah kebutuhan. */
  targetUnit: string | null = null
): Promise<MutResult> {
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabase().rpc("panitia_update_fulfillment", {
      p_id: id,
      p_person_name: patch.person_name,
      p_qty: patch.qty,
      p_qty_label: patch.qty_label,
      p_note: patch.note,
      p_item_id: patch.item_id,
      p_contact: contact,
      p_audit: audit.slice(0, 300),
      p_unit: targetUnit,
    });
    throwIfError(error, "updateFulfillment");
    const r = data as { ok?: boolean; error?: string; message?: string } | null;
    if (!r?.ok) return fail(r?.error || "Gagal menyimpan perubahan data donatur.");
    return ok(r.message || "Data donatur diperbarui.");
  }

  const { getDb } = await loadSqliteDb();
  const db = getDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    const f = db.prepare("SELECT * FROM fulfillments WHERE id=?").get(id) as FulfillmentRow | undefined;
    if (!f) { db.exec("ROLLBACK"); return fail("Catatan donatur sudah tidak ada. Muat ulang halaman."); }

    const asal = db.prepare("SELECT event_id FROM items WHERE id=?").get(f.item_id) as { event_id: number } | undefined;
    const moved = patch.item_id !== f.item_id;
    if (moved) {
      const tujuan = db.prepare("SELECT event_id FROM items WHERE id=?").get(patch.item_id) as { event_id: number } | undefined;
      if (!tujuan) { db.exec("ROLLBACK"); return fail("Kebutuhan tujuan tidak ditemukan."); }
      if (!asal || tujuan.event_id !== asal.event_id) {
        db.exec("ROLLBACK");
        return fail("Donatur hanya bisa dipindah ke kebutuhan lain pada kegiatan yang sama.");
      }
    }

    const s = f.submission_id != null
      ? db.prepare("SELECT * FROM submissions WHERE id=?").get(f.submission_id) as SubmissionRow | undefined
      : undefined;
    // Pada baris yang terhubung, pilihan nama publik kanonis ada di pengajuan.
    // Catatan manual memakai pilihan yang tersimpan langsung di fulfillment.
    const visibilitySource = s ?? f;
    const publicName = publicNameAfterEdit(visibilitySource.show_public, visibilitySource.public_name, patch.person_name);

    // Pindah kebutuhan melepas status PJ: PJ melekat pada item, dan item tujuan
    // bisa sudah punya PJ sendiri. Tanpa ini satu item bisa punya dua PJ.
    db.prepare("UPDATE fulfillments SET person_name=?, public_name=?, show_public=?, qty=?, qty_label=?, note=?, item_id=?, is_pic=? WHERE id=?")
      .run(patch.person_name, publicName, visibilitySource.show_public, patch.qty, patch.qty_label, patch.note, patch.item_id, moved ? 0 : f.is_pic, id);

    if (f.submission_id != null) {
      if (s) {
        // Nama publik bernama mengikuti koreksi identitas; anonim/tanpa nama tetap.
        // Jumlah terverifikasi tidak boleh menimpa janji awal setelah diterima.
        const syncQty = maySyncQty(f.received === 1);
        db.prepare(
          `UPDATE submissions SET nickname=?, public_name=?, contact=?, item_id=?, qty=?, qty_label=?, unit=? WHERE id=?`
        ).run(
          patch.person_name,
          publicName,
          contact ?? s.contact,
          patch.item_id,
          syncQty ? patch.qty : s.qty,
          syncQty ? patch.qty_label : s.qty_label,
          moved && targetUnit != null ? targetUnit : s.unit,
          f.submission_id
        );
        db.prepare("INSERT INTO status_logs (entity_type,entity_id,status,note,actor) VALUES ('submission',?,?,?,'panitia')")
          .run(f.submission_id, s.status, audit.slice(0, 300));
      } else {
        // Pengajuan sudah tidak ada (data lama) -> jejak tetap tersimpan di catatan.
        db.prepare("INSERT INTO status_logs (entity_type,entity_id,status,note,actor) VALUES ('fulfillment',?,'disunting',?,'panitia')")
          .run(id, audit.slice(0, 300));
      }
    } else {
      db.prepare("INSERT INTO status_logs (entity_type,entity_id,status,note,actor) VALUES ('fulfillment',?,'disunting',?,'panitia')")
        .run(id, audit.slice(0, 300));
    }
    db.exec("COMMIT");
    return ok("Data donatur diperbarui.");
  } catch (e) {
    try { db.exec("ROLLBACK"); } catch {}
    throw e;
  }
}

// ---------- Sunting pengajuan anggota (disunting panitia atas nama donatur) ----------

export async function updateSubmissionConsistent(
  id: number,
  patch: SubmissionPatch,
  audit: string
): Promise<MutResult> {
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabase().rpc("panitia_update_submission", {
      p_id: id,
      p_nickname: patch.nickname,
      p_qty: patch.qty,
      p_qty_label: patch.qty_label,
      p_unit: patch.unit,
      p_availability: patch.availability,
      p_message: patch.message,
      p_contact: patch.contact,
      p_audit: audit.slice(0, 300),
    });
    throwIfError(error, "updateSubmission");
    const r = data as { ok?: boolean; error?: string; message?: string } | null;
    if (!r?.ok) return fail(r?.error || "Gagal menyimpan perubahan pengajuan.");
    return ok(r.message || "Pengajuan diperbarui.");
  }

  const { getDb } = await loadSqliteDb();
  const db = getDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    const s = db.prepare("SELECT * FROM submissions WHERE id=?").get(id) as SubmissionRow | undefined;
    if (!s) { db.exec("ROLLBACK"); return fail("Pengajuan sudah tidak ada. Muat ulang halaman."); }

    const publicName = publicNameAfterEdit(s.show_public, s.public_name, patch.nickname);
    db.prepare("UPDATE submissions SET nickname=?, public_name=?, qty=?, qty_label=?, unit=?, availability=?, message=?, contact=? WHERE id=?")
      .run(patch.nickname, publicName, patch.qty, patch.qty_label, patch.unit, patch.availability, patch.message, patch.contact, id);

    const f = db.prepare("SELECT * FROM fulfillments WHERE submission_id=?").get(id) as FulfillmentRow | undefined;
    if (f) {
      // Nama dan izin tampilan selalu ikut; jumlah hanya sebelum diterima fisik.
      if (maySyncQty(f.received === 1)) {
        db.prepare("UPDATE fulfillments SET person_name=?, public_name=?, show_public=?, qty=?, qty_label=? WHERE id=?")
          .run(patch.nickname, publicName, s.show_public, patch.qty, patch.qty_label, f.id);
      } else {
        db.prepare("UPDATE fulfillments SET person_name=?, public_name=?, show_public=? WHERE id=?")
          .run(patch.nickname, publicName, s.show_public, f.id);
      }
    }
    db.prepare("INSERT INTO status_logs (entity_type,entity_id,status,note,actor) VALUES ('submission',?,?,?,'panitia')")
      .run(id, s.status, audit.slice(0, 300));
    db.exec("COMMIT");
    return ok("Pengajuan diperbarui.");
  } catch (e) {
    try { db.exec("ROLLBACK"); } catch {}
    throw e;
  }
}

export { getFulfillmentBySubmission };
