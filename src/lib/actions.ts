"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import crypto from "node:crypto";
import { createSession, destroySession, isPanitia, newTrackCode, newProposalCode, slugify, verifyPassword } from "./auth";
import {
  getEventById,
  getItemById,
  getItemsWithStatus,
  getFulfillments,
  getPanitiaWa,
  surplusExists,
  announcementExists,
  getProposalById,
  getCashDonationById,
  getCashAllocationById,
  getCashAllocationReceipts,
  getCashAllocations,
  getCashDonations,
  getCashReallocations,
  getCashReallocationById,
} from "./queries";
import { checkSpam } from "./spam";
import { parseTargetQty as parseQty, guessUnit } from "./qty";
import { fmtQty } from "./item-status";
import { logStatus } from "./status-log";
import { dispatchActivity, notifyItemIfFulfilled } from "./notify";
import { isSupabaseConfigured, loadSqliteDb } from "./supabase";
import {
  sbSubmitHelp,
  sbCreateEvent,
  sbUpdateEvent,
  sbSetEventStatus,
  sbDeleteEvent,
  sbAddItem,
  sbUpdateItem,
  sbToggleItemOpen,
  sbDeleteItem,
  sbAddFulfillment,
  sbSetPic,
  sbAddSurplus,
  sbUpdateSurplus,
  sbDeleteSurplus,
  sbInsertPhoto,
  sbUpdatePhoto,
  sbGetPhotoMeta,
  sbDeletePhoto,
  sbSubmitProposal,
  sbDecideProposal,
  sbUpdateProposal,
  sbSetPanitiaWa,
  sbCreateAnnouncement,
  sbUpdateAnnouncement,
  sbDeleteAnnouncement,
  sbCreateCashDonation,
  sbUpdateCashDonation,
  sbSetCashDonationStatus,
  sbCreateCashAllocation,
  sbUpdateCashAllocation,
  sbSetCashAllocationStatus,
  sbCreateCashReallocation,
  sbVoidCashReallocation,
  sbUnlinkCashAllocation,
  type CashDonationInput,
  type CashAllocationInput,
} from "./supabase-actions";
import { isWorkerd } from "./storage";
import { SUBMISSION_DECISIONS, SURPLUS_DECISION_LABEL } from "./types";
import type { EventStatus, SubmissionStatus, SurplusDecision, ItemCategory, ProposalStatus } from "./types";
import { transitionSubmission, setFulfillmentReceived, deleteFulfillmentConsistent, purgeRejectedSubmissions } from "./submission-mutations";
import { archiveReason } from "./event-archive";
import { getAllEvents } from "./queries";
import { parseFulfillmentEdit, parseSubmissionEdit, describeEdit, fulfillmentChanges, submissionChanges, rebaseGeneratedQtyLabel } from "./donor-edit";
import { updateFulfillmentConsistent, updateSubmissionConsistent, getFulfillmentById, getSubmissionById, getItemEvent } from "./donor-mutations";
import { decisionToAction } from "./submission-flow";
import { isDateOnly, parseRupiah } from "./infaq-dana";
import { wibToday } from "./infaq-dana";
import { eventThanksAt } from "./event-time";
import { isEventType } from "./event-type";
import type { EventType } from "./event-type";
import { summarizeCashRecap } from "./cash-recap";
import {
  parsePublicVisibility,
  publicNotificationName,
  publicVisibilityFields,
  publicVisibilityOf,
} from "./public-name";

export type ActionResult = {
  ok: true;
  message?: string;
  code?: string;
  id?: number;
  status?: SubmissionStatus;
  fulfillmentId?: number | null;
  receivedAt?: string | null;
} | { ok: false; error: string };

const ok = (message?: string, extra?: { code?: string; id?: number; status?: SubmissionStatus; fulfillmentId?: number | null; receivedAt?: string | null }): ActionResult => ({ ok: true, message, ...extra });
const fail = (error: string): ActionResult => ({ ok: false, error });

/**
 * Kirim notifikasi aktivitas tanpa menahan aksi utama.
 * Notifikasi bersifat pelengkap: kalau layanan push bermasalah, kesediaan
 * anggota tetap tersimpan dan tidak ada galat yang ditampilkan ke pengguna.
 */
async function notifyActivity(
  kind: Parameters<typeof dispatchActivity>[0],
  data: Parameters<typeof dispatchActivity>[1]
): Promise<void> {
  try {
    await dispatchActivity(kind, data);
  } catch (e) {
    console.error("[actions] notifikasi aktivitas gagal", kind, e);
  }
}

async function guard(): Promise<boolean> {
  return isPanitia();
}

/** Id dari form/argumen harus bilangan bulat positif. Mencegah NaN lolos ke SQL. */
function validId(v: unknown): boolean {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 && Number.isInteger(n);
}

function revalidateAll() {
  revalidatePath("/", "layout");
}

// ---------- Auth ----------

export async function loginAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const password = String(formData.get("password") || "");
  try {
    if (!verifyPassword(password)) return fail("Kata sandi salah. Coba lagi.");
    await createSession();
  } catch (e) {
    console.error("[auth] login panitia belum siap", e);
    return fail("Login panitia belum siap. Hubungi administrator.");
  }
  redirect("/panitia");
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/panitia/login");
}

// ---------- Publik: pengajuan bantuan ----------

export async function submitHelpAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const itemId = Number(formData.get("item_id"));
  const nickname = String(formData.get("nickname") || "").trim().slice(0, 80);
  const qtyRaw = String(formData.get("qty") || "").trim();
  const qtyLabel = String(formData.get("qty_label") || "").trim().slice(0, 80);
  const message = String(formData.get("message") || "").trim().slice(0, 2000);
  const contact = String(formData.get("contact") || "").trim().slice(0, 80);
  const unit = String(formData.get("unit") || "").trim().slice(0, 30);
  const availability = String(formData.get("availability") || "").trim().slice(0, 150);
  const visibility = parsePublicVisibility(formData.get("public_visibility"));
  const { publicName, showPublic } = publicVisibilityFields(visibility, nickname);

  if (!nickname) return fail("Nama panggilan wajib diisi.");
  if (!contact) return fail("Nomor WhatsApp wajib diisi agar panitia bisa follow up.");
  const contactDigits = contact.replace(/\D/g, "");
  if (contactDigits.length < 9 || contactDigits.length > 15) return fail("Nomor WhatsApp tidak valid. Contoh: 0812xxxx.");
  const item = await getItemById(itemId);
  if (!item) return fail("Item tidak ditemukan.");
  const event = await getEventById(item.event_id);
  if (!event || event.status !== "active") return fail("Kegiatan ini sudah tidak menerima pengajuan.");
  if (!item.is_open) return fail("Item ini sudah terpenuhi. Pilih item lain ya.");

  let qty: number | null = null;
  if (qtyRaw) {
    // Parser Indonesia yang sama dengan target & rekap: "1.000" = 1000, "1.234,5" = 1234.5.
    qty = parseQty(qtyRaw);
    if (qty == null || qty <= 0) return fail("Jumlah kesediaan tidak valid.");
  }
  const isTenaga = item.kind === "tenaga";
  if (isTenaga) {
    if (!availability) return fail("Waktu ketersediaan wajib diisi (mis. Sabtu, 07.00–12.00 WIB).");
  } else if (qty == null && !qtyLabel) {
    return fail("Isi jumlah kesediaan (angka atau keterangan singkat).");
  }

  const finalUnit = unit || item.unit || "";
  const label =
    qtyLabel ||
    (qty != null ? `${qty}${finalUnit ? " " + finalUnit : ""}` : isTenaga ? "Siap membantu" : "");

  const spam = await checkSpam(formData, "infaq", contact);
  if (!spam.ok) return fail(spam.error);

  if (isSupabaseConfigured()) {
    const r = await sbSubmitHelp({
      eventId: item.event_id,
      itemId,
      nickname,
      qty,
      label,
      message,
      contact,
      unit: finalUnit,
      availability,
      publicName,
      showPublic,
    });
    if (r.ok && r.id) {
      await logStatus("submission", r.id, "pending", "Pengajuan infaq dikirim anggota.", "anggota");
      await notifyActivity("bid", {
        nickname: publicNotificationName(visibility, nickname),
        itemName: item.name,
        qtyLabel: label,
        eventSlug: event.slug,
        eventId: item.event_id,
        refId: r.id,
      });
    }
    revalidatePath(`/kegiatan/${event.slug}`);
    revalidatePath("/panitia/pengajuan");
    return r;
  }

  const { getDb } = await loadSqliteDb();
  const db = getDb();
  let code = newTrackCode();
  while (db.prepare("SELECT 1 FROM submissions WHERE track_code = ?").get(code)) code = newTrackCode();
  const res = db
    .prepare(
      `INSERT INTO submissions
       (event_id,item_id,nickname,public_name,show_public,qty,qty_label,unit,availability,message,contact,status,track_code)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,'pending',?)`
    )
    .run(item.event_id, itemId, nickname, publicName, showPublic ? 1 : 0, qty, label, finalUnit, availability, message, contact, code);

  const newId = Number(res.lastInsertRowid);
  await logStatus("submission", newId, "pending", "Pengajuan infaq dikirim anggota.", "anggota");
  await notifyActivity("bid", {
    nickname: publicNotificationName(visibility, nickname),
    itemName: item.name,
    qtyLabel: label,
    eventSlug: event.slug,
    eventId: item.event_id,
    refId: newId,
  });
  revalidatePath(`/kegiatan/${event.slug}`);
  revalidatePath("/panitia/pengajuan");
  return ok("Pengajuan terkirim! Simpan kode lacakmu.", { code, id: newId });
}


// ---------- Publik: usulan item baru ----------

export async function submitProposalAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const eventId = Number(formData.get("event_id"));
  const name = String(formData.get("name") || "").trim().slice(0, 100);
  const nickname = String(formData.get("nickname") || "").trim().slice(0, 80);
  const qtyRaw = String(formData.get("qty") || "").trim();
  const qtyLabel = String(formData.get("qty_label") || "").trim().slice(0, 80);
  const unit = String(formData.get("unit") || "").trim().slice(0, 30);
  const note = String(formData.get("note") || "").trim().slice(0, 1000);
  const contact = String(formData.get("contact") || "").trim().slice(0, 80);
  const category = parseCategory(formData);

  if (!name) return fail("Nama barang yang diusulkan wajib diisi.");
  if (!nickname) return fail("Nama panggilan wajib diisi.");
  const event = await getEventById(eventId);
  if (!event || event.status !== "active") return fail("Kegiatan ini sudah tidak menerima usulan.");
  if (contact) {
    const d = contact.replace(/\D/g, "");
    if (d.length < 9 || d.length > 15) return fail("Nomor WhatsApp tidak valid. Contoh: 0812xxxx.");
  }
  let qty: number | null = null;
  if (qtyRaw) {
    qty = parseQty(qtyRaw);
    if (qty == null || qty <= 0) return fail("Jumlah usulan tidak valid.");
  }
  const label = qtyLabel || (qty != null ? `${qty}${unit ? " " + unit : ""}` : "");

  const spam = await checkSpam(formData, "usulan", contact || nickname);
  if (!spam.ok) return fail(spam.error);

  if (isSupabaseConfigured()) {
    const r = await sbSubmitProposal({ eventId, name, qty, qtyLabel: label, unit, category, nickname, contact, note });
    if (r.ok && r.id) {
      await logStatus("proposal", r.id, "pending", "Usulan item baru dikirim anggota.", "anggota");
      // Hanya panitia yang diberi tahu: usulan belum tayang untuk anggota.
      await notifyActivity("proposal", {
        nickname,
        itemName: name,
        qtyLabel: label,
        eventSlug: event.slug,
        eventId,
        refId: r.id,
      });
    }
    revalidatePath(`/kegiatan/${event.slug}`);
    revalidatePath("/panitia/usulan");
    return r;
  }

  const { getDb } = await loadSqliteDb();
  const db = getDb();
  let code = newProposalCode();
  while (db.prepare("SELECT 1 FROM item_proposals WHERE track_code = ?").get(code)) code = newProposalCode();
  const res = db
    .prepare(
      `INSERT INTO item_proposals (event_id,name,qty,qty_label,unit,category,nickname,contact,note,status,track_code)
       VALUES (?,?,?,?,?,?,?,?,?,'pending',?)`
    )
    .run(eventId, name, qty, label, unit, category, nickname, contact, note, code);
  const newId = Number(res.lastInsertRowid);
  await logStatus("proposal", newId, "pending", "Usulan item baru dikirim anggota.", "anggota");
  await notifyActivity("proposal", {
    nickname,
    itemName: name,
    qtyLabel: label,
    eventSlug: event.slug,
    eventId,
    refId: newId,
  });
  revalidatePath(`/kegiatan/${event.slug}`);
  revalidatePath("/panitia/usulan");
  return ok("Usulan terkirim! Menunggu persetujuan panitia.", { code, id: newId });
}

// ---------- Panitia: usulan item baru ----------

export async function updateProposalAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  const id = Number(formData.get("id"));
  const name = String(formData.get("name") || "").trim().slice(0, 100);
  const qtyRaw = String(formData.get("qty") || "").trim();
  const qtyLabel = String(formData.get("qty_label") || "").trim().slice(0, 80);
  const unit = String(formData.get("unit") || "").trim().slice(0, 30);
  const note = String(formData.get("note") || "").trim().slice(0, 1000);
  const category = parseCategory(formData);
  if (!name) return fail("Nama usulan wajib diisi.");
  if (!validId(id)) return fail("Usulan tidak valid. Muat ulang halaman lalu coba lagi.");
  const prop = await getProposalById(id);
  if (!prop) return fail("Usulan sudah tidak ada. Muat ulang halaman.");
  // Usulan yang sudah diputuskan adalah riwayat: mengubahnya tidak mengubah item
  // yang sudah dibuat, sehingga data panitia dan publik bisa berbeda.
  if (prop.status !== "pending") {
    return fail("Usulan ini sudah diputuskan. Ubah kebutuhan resminya di menu Kelola Kebutuhan.");
  }
  let qty: number | null = null;
  if (qtyRaw) {
    qty = parseQty(qtyRaw);
    if (qty == null || qty < 0) return fail("Jumlah tidak valid.");
  }
  const label = qtyLabel || (qty != null ? `${qty}${unit ? " " + unit : ""}` : "");

  if (isSupabaseConfigured()) {
    const r = await sbUpdateProposal({ id, name, qty, qtyLabel: label, unit, category, note });
    if (r.ok) await logStatus("proposal", id, "pending", "Usulan diubah oleh panitia.", "panitia");
    revalidateAll();
    return r;
  }
  const { getDb } = await loadSqliteDb();
  getDb()
    .prepare("UPDATE item_proposals SET name=?, qty=?, qty_label=?, unit=?, category=?, note=? WHERE id=?")
    .run(name, qty, label, unit, category, note, id);
  await logStatus("proposal", id, "pending", "Usulan diubah oleh panitia.", "panitia");
  revalidateAll();
  return ok("Usulan diperbarui.");
}

export async function decideProposalAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  const id = Number(formData.get("id"));
  const decision = String(formData.get("decision") || "");
  const note = String(formData.get("note") || "").trim().slice(0, 300);
  if (decision !== "approved" && decision !== "rejected") return fail("Keputusan tidak valid.");

  // Override opsional saat menyetujui (admin boleh mengubah usulan).
  const name = String(formData.get("name") || "").trim().slice(0, 100) || undefined;
  const targetLabel = String(formData.get("target_label") || "").trim().slice(0, 80) || undefined;
  const unit = String(formData.get("unit") || "").trim().slice(0, 30) || undefined;
  const noteItem = String(formData.get("note_item") || "").trim().slice(0, 1000) || undefined;
  const catRaw = String(formData.get("category") || "");
  const category = (["sembako", "barang", "tenaga", "lainnya"].includes(catRaw) ? catRaw : undefined) as ItemCategory | undefined;

  if (isSupabaseConfigured()) {
    const r = await sbDecideProposal({ id, decision, note, name, targetLabel, unit, category, noteItem });
    if (r.ok) {
      await logStatus("proposal", id, decision, note || (decision === "approved" ? "Usulan disetujui & jadi kebutuhan resmi." : "Usulan ditolak."), "panitia");
      if (decision === "approved") await notifyProposalApproved(id, name);
    }
    revalidateAll();
    return r;
  }

  const { getDb } = await loadSqliteDb();
  const db = getDb();
  // Transaksi: cek status, buat item, dan tandai usulan harus satu kesatuan.
  // Tanpa ini dua panitia yang menekan bersamaan bisa membuat item ganda.
  let approvedItemId: number | null = null;
  db.exec("BEGIN IMMEDIATE");
  try {
  const prop = db.prepare("SELECT * FROM item_proposals WHERE id=?").get(id) as Record<string, unknown> | undefined;
  if (!prop) { db.exec("ROLLBACK"); return fail("Usulan tidak ditemukan."); }
  if (prop.status !== "pending") { db.exec("ROLLBACK"); return fail("Usulan ini sudah diputuskan sebelumnya."); }

  if (decision === "approved") {
    const cat = (category ?? String(prop.category)) as ItemCategory;
    const kind = cat === "tenaga" ? "tenaga" : "barang";
    const itemName = (name ?? String(prop.name)).slice(0, 100);
    const itemUnit = (unit ?? String(prop.unit ?? "")).slice(0, 30);
    const qty = prop.qty == null ? null : Number(prop.qty);
    const qtyLabel = String(prop.qty_label ?? "");
    const tLabel = (targetLabel ?? (qtyLabel || (qty != null ? `${qty}${itemUnit ? " " + itemUnit : ""}` : "Secukupnya"))).slice(0, 80);
    const tQty = parseTargetQty(tLabel);
    const max = (db.prepare("SELECT COALESCE(MAX(sort_order),0) AS m FROM items WHERE event_id=?").get(Number(prop.event_id)) as { m: number }).m;
    const ins = db
      .prepare("INSERT INTO items (event_id,name,target_qty,target_label,unit,note,sort_order,kind,category) VALUES (?,?,?,?,?,?,?,?,?)")
      .run(Number(prop.event_id), itemName, tQty, tLabel, itemUnit, (noteItem ?? String(prop.note ?? "")).slice(0, 1000), max + 1, kind, cat);
    approvedItemId = Number(ins.lastInsertRowid);
  }
  db.prepare("UPDATE item_proposals SET status=?, decided_at=datetime('now'), decision_note=?, approved_item_id=? WHERE id=?")
    .run(decision, note, approvedItemId, id);
  db.exec("COMMIT");
  } catch (e) {
    try { db.exec("ROLLBACK"); } catch {}
    throw e;
  }
  await logStatus("proposal", id, decision, note || (decision === "approved" ? "Usulan disetujui & jadi kebutuhan resmi." : "Usulan ditolak."), "panitia");
  if (decision === "approved") await notifyProposalApproved(id, name);
  revalidateAll();
  return ok(decision === "approved" ? "Usulan disetujui & menjadi kebutuhan resmi." : "Usulan ditolak.", { id: approvedItemId ?? undefined });
}

/** Kabar "item disetujui" — usulan anggota resmi jadi kebutuhan yang bisa dilelang. */
async function notifyProposalApproved(proposalId: number, nameOverride?: string): Promise<void> {
  const prop = await getProposalById(proposalId);
  if (!prop) return;
  const ev = await getEventById(prop.event_id);
  await notifyActivity("approved", {
    nickname: prop.nickname,
    itemName: nameOverride || prop.name,
    qtyLabel: prop.qty_label || "",
    eventSlug: ev?.slug,
    eventId: prop.event_id,
    refId: prop.id,
    source: "proposal",
  });
}

// ---------- Panitia: pengaturan WhatsApp ----------

export async function setPanitiaWaAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  const raw = String(formData.get("panitia_wa") || "").trim();
  const digits = raw.replace(/\D/g, "");
  if (digits && (digits.length < 9 || digits.length > 15)) return fail("Nomor WhatsApp tidak valid. Contoh: 0812xxxx atau 62812xxxx.");
  let wa = digits;
  if (wa.startsWith("0")) wa = "62" + wa.slice(1);
  if (isSupabaseConfigured()) {
    const r = await sbSetPanitiaWa(wa);
    revalidateAll();
    return r;
  }
  const { getDb } = await loadSqliteDb();
  getDb().prepare("INSERT OR REPLACE INTO app_settings (key, value) VALUES ('panitia_wa', ?)").run(wa);
  revalidateAll();
  return ok("Nomor WhatsApp panitia disimpan.");
}

// ---------- Panitia: informasi/pengumuman publik (halaman khusus, terpisah dari lelang) ----------

const ANN_TITLE_MAX = 120;
const ANN_BODY_MAX = 1000;

function readAnnouncementFields(formData: FormData): { title: string; body: string } {
  return {
    title: String(formData.get("title") || "").trim().slice(0, ANN_TITLE_MAX),
    body: String(formData.get("body") || "").trim().slice(0, ANN_BODY_MAX),
  };
}

export async function createAnnouncementAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  const { title, body } = readAnnouncementFields(formData);
  const urgent = formData.get("urgent") === "1";
  if (!body) return fail("Isi informasi tidak boleh kosong.");
  try {
    // Gambar ilustrasi opsional (dikompres seperti foto, disimpan prefix "info").
    let imagePath = "";
    const file = formData.get("photo");
    if (file instanceof File && file.size > 0) {
      const invalid = validatePhotoFile(file);
      if (invalid) return fail(invalid);
      const { bytes, mime, ext } = await processPhotoInput(file, formData.get("client_compressed") === "1");
      imagePath = await storePhotoBytes("info", bytes, mime, ext);
    }
    let id = 0;
    if (isSupabaseConfigured()) {
      const r = await sbCreateAnnouncement(title, body, imagePath);
      if (!r.ok) return r;
      id = r.id ?? 0;
      revalidateAll();
    } else {
      const { getDb } = await loadSqliteDb();
      const res = getDb().prepare("INSERT INTO announcements (title, body, image_path) VALUES (?, ?, ?)").run(title, body, imagePath);
      id = Number(res.lastInsertRowid);
      revalidateAll();
    }
    // Notifikasi push ke semua pelanggan (best-effort; gagal push tidak membatalkan info).
    let pushNote = "";
    try {
      const { sendAnnouncementPush } = await import("./push");
      const pr = await sendAnnouncementPush({ id, title, body, image_path: imagePath }, { urgent });
      if (pr.sent > 0) pushNote = ` Notifikasi${urgent ? " mendesak" : ""} terkirim ke ${pr.sent} perangkat.`;
    } catch (e) {
      console.error("push informasi", e);
    }
    return ok(`Informasi diterbitkan ke publik.${pushNote}`);
  } catch (e) {
    return photoActionError(e);
  }
}

export async function updateAnnouncementAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  const id = Number(formData.get("id"));
  const { title, body } = readAnnouncementFields(formData);
  if (!body) return fail("Isi informasi tidak boleh kosong.");
  try {
    // Gambar: file baru → simpan; remove_image=1 → hapus; selain itu pertahankan.
    let imagePath: string | undefined;
    const file = formData.get("photo");
    if (file instanceof File && file.size > 0) {
      const invalid = validatePhotoFile(file);
      if (invalid) return fail(invalid);
      const { bytes, mime, ext } = await processPhotoInput(file, formData.get("client_compressed") === "1");
      imagePath = await storePhotoBytes("info", bytes, mime, ext);
    } else if (formData.get("remove_image") === "1") {
      imagePath = "";
    }
    if (isSupabaseConfigured()) {
      const r = await sbUpdateAnnouncement(id, title, body, imagePath);
      revalidateAll();
      return r;
    }
    const { getDb } = await loadSqliteDb();
    const db = getDb();
    let r;
    if (imagePath !== undefined) {
      const old = db.prepare("SELECT image_path FROM announcements WHERE id=?").get(id) as { image_path: string } | undefined;
      if (old?.image_path?.startsWith("/api/uploads/")) {
        const fs = await import("node:fs");
        const path = await import("node:path");
        const p = path.join(process.cwd(), "data", "uploads", path.basename(old.image_path));
        if (fs.existsSync(p)) fs.unlinkSync(p);
      }
      r = db.prepare("UPDATE announcements SET title=?, body=?, image_path=?, updated_at=datetime('now') WHERE id=?").run(title, body, imagePath, id);
    } else {
      r = db.prepare("UPDATE announcements SET title=?, body=?, updated_at=datetime('now') WHERE id=?").run(title, body, id);
    }
    if (r.changes === 0) return fail("Informasi tidak ditemukan.");
    revalidateAll();
    return ok("Informasi diperbarui.");
  } catch (e) {
    return photoActionError(e);
  }
}

export async function deleteAnnouncementAction(id: number): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  if (!validId(id)) return fail("Informasi tidak valid. Muat ulang halaman lalu coba lagi.");
  if (!(await announcementExists(id))) return fail("Informasi sudah tidak ada. Muat ulang halaman.");
  if (isSupabaseConfigured()) {
    const r = await sbDeleteAnnouncement(id);
    revalidateAll();
    return r;
  }
  const { getDb } = await loadSqliteDb();
  getDb().prepare("DELETE FROM announcements WHERE id=?").run(id);
  revalidateAll();
  return ok("Informasi dihapus.");
}

// ---------- Panitia: kegiatan ----------

export async function createEventAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  const title = String(formData.get("title") || "").trim().slice(0, 150);
  const description = String(formData.get("description") || "").trim().slice(0, 4000);
  const eventDate = String(formData.get("event_date") || "").trim();
  const endDate = String(formData.get("end_date") || "").trim();
  const location = String(formData.get("location") || "").trim().slice(0, 150);
  const eventTime = parseEventTime(formData);
  const eventType = parseEventType(formData);
  const autoThanks = parseAutoThanks(formData);
  if (!title) return fail("Nama kegiatan wajib diisi.");
  if (eventDate && !isDateOnly(eventDate)) return fail("Tanggal mulai kegiatan tidak valid.");
  if (endDate && !isDateOnly(endDate)) return fail("Tanggal akhir kegiatan tidak valid.");
  if (endDate && !eventDate) return fail("Isi tanggal mulai sebelum menentukan tanggal akhir.");
  if (eventDate && endDate && endDate < eventDate) return fail("Tanggal akhir tidak boleh sebelum tanggal mulai.");

  if (isSupabaseConfigured()) {
    const r = await sbCreateEvent({ title, description, eventType, eventDate, endDate, location, eventTime, autoThanks });
    revalidateAll();
    return r;
  }

  const { getDb } = await loadSqliteDb();
  const db = getDb();
  let slug = slugify(title);
  while (db.prepare("SELECT 1 FROM events WHERE slug = ?").get(slug)) slug = `${slug}-${crypto.randomBytes(2).toString("hex")}`;
  const res = db
    .prepare("INSERT INTO events (slug,title,description,event_type,event_date,event_time,end_date,auto_thanks,location,status) VALUES (?,?,?,?,?,?,?,?,?,'draft')")
    .run(slug, title, description, eventType, eventDate || null, eventTime, endDate || null, autoThanks ? 1 : 0, location);
  revalidateAll();
  return ok("Kegiatan dibuat sebagai draft.", { id: Number(res.lastInsertRowid) });
}

export async function updateEventAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  const id = Number(formData.get("id"));
  const title = String(formData.get("title") || "").trim().slice(0, 150);
  const description = String(formData.get("description") || "").trim().slice(0, 4000);
  const eventDate = String(formData.get("event_date") || "").trim();
  const endDate = String(formData.get("end_date") || "").trim();
  const location = String(formData.get("location") || "").trim().slice(0, 150);
  const eventTime = parseEventTime(formData);
  const autoThanks = parseAutoThanks(formData);
  if (!title) return fail("Nama kegiatan wajib diisi.");
  if (!validId(id)) return fail("Kegiatan tidak valid. Muat ulang halaman lalu coba lagi.");
  const existingEvent = await getEventById(id);
  if (!existingEvent) return fail("Kegiatan sudah tidak ada (mungkin dihapus panitia lain). Muat ulang halaman.");
  const eventType = parseEventType(formData, existingEvent.event_type);
  if (eventDate && !isDateOnly(eventDate)) return fail("Tanggal mulai kegiatan tidak valid.");
  if (endDate && !isDateOnly(endDate)) return fail("Tanggal akhir kegiatan tidak valid.");
  if (endDate && !eventDate) return fail("Isi tanggal mulai sebelum menentukan tanggal akhir.");
  if (eventDate && endDate && endDate < eventDate) return fail("Tanggal akhir tidak boleh sebelum tanggal mulai.");
  const scheduleChanged = eventDate !== (existingEvent.event_date || "") || eventTime !== existingEvent.event_time;
  const scheduledFor = eventThanksAt({
    event_date: eventDate || null,
    end_date: endDate || null,
    event_type: eventType,
    status: existingEvent.status,
    completed_at: existingEvent.completed_at,
  })?.toISOString() ?? null;

  if (isSupabaseConfigured()) {
    const r = await sbUpdateEvent({ id, title, description, eventType, eventDate, endDate, location, eventTime, autoThanks, scheduledFor, resetReminders: scheduleChanged });
    revalidateAll();
    return r;
  }

  const { getDb } = await loadSqliteDb();
  const db = getDb();
  db.prepare("UPDATE events SET title=?, description=?, event_type=?, event_date=?, event_time=?, end_date=?, auto_thanks=?, location=? WHERE id=?")
    .run(title, description, eventType, eventDate || null, eventTime, endDate || null, autoThanks ? 1 : 0, location, id);
  if (scheduleChanged) db.prepare("DELETE FROM push_reminders WHERE event_id=?").run(id);
  if (autoThanks) {
    db.prepare("UPDATE event_thank_jobs SET scheduled_for=?, status=CASE WHEN status='disabled' THEN 'pending' ELSE status END, updated_at=datetime('now') WHERE event_id=? AND status!='sent'")
      .run(scheduledFor, id);
  } else {
    db.prepare("UPDATE event_thank_jobs SET scheduled_for=?, status='disabled', updated_at=datetime('now') WHERE event_id=? AND status!='sent'")
      .run(scheduledFor, id);
  }
  revalidateAll();
  return ok("Kegiatan diperbarui.");
}

export async function setEventStatusAction(id: number, status: string): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  if (!["draft", "active", "completed", "archived", "cancelled"].includes(status)) return fail("Status tidak valid.");
  if (!validId(id)) return fail("Kegiatan tidak valid. Muat ulang halaman lalu coba lagi.");
  const existingEvent = await getEventById(id);
  if (!existingEvent) return fail("Kegiatan sudah tidak ada (mungkin dihapus panitia lain). Muat ulang halaman.");

  if (isSupabaseConfigured()) {
    const r = await sbSetEventStatus(id, status);
    revalidateAll();
    return r;
  }

  const { getDb } = await loadSqliteDb();
  const db = getDb();
  const nextStatus = status as EventStatus;
  const now = new Date().toISOString().slice(0, 19).replace("T", " ");
  const completedAt = status === "completed"
    ? (existingEvent.status === "completed" ? existingEvent.completed_at || now : now)
    : status === "archived"
      ? existingEvent.completed_at || now
      : null;
  db.prepare("UPDATE events SET status=?, completed_at=? WHERE id=?").run(status, completedAt, id);

  if (existingEvent.event_type === "pembangunan") {
    const scheduledFor = eventThanksAt({
      ...existingEvent,
      status: nextStatus,
      completed_at: completedAt,
    })?.toISOString() ?? null;
    const jobStatus = existingEvent.auto_thanks === 0 ? "disabled" : "pending";
    db.prepare(`UPDATE event_thank_jobs
      SET scheduled_for=?, status=CASE WHEN status='sent' THEN 'sent' ELSE ? END, updated_at=datetime('now')
      WHERE event_id=?`).run(scheduledFor, jobStatus, id);
  }

  revalidateAll();
  return ok("Status kegiatan diperbarui.");
}

export async function deleteEventAction(id: number): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  if (!validId(id)) return fail("Kegiatan tidak valid. Muat ulang halaman lalu coba lagi.");
  if (!(await getEventById(id))) return fail("Kegiatan sudah tidak ada (mungkin dihapus panitia lain). Muat ulang halaman.");
  // Catatan uang adalah buku bendahara. Jangan biarkan terhapus atau berpindah
  // menjadi infaq umum hanya karena kegiatannya dihapus. Arsipkan saja.
  const [donations, allocations, reallocations] = await Promise.all([
    getCashDonations(id),
    getCashAllocations(id),
    getCashReallocations(id),
  ]);
  if (donations.length > 0 || allocations.length > 0 || reallocations.length > 0) {
    return fail("Kegiatan memiliki catatan Infaq Dana. Arsipkan kegiatan, jangan hapus buku bendahara.");
  }
  if (isSupabaseConfigured()) {
    const r = await sbDeleteEvent(id);
    revalidateAll();
    return r;
  }
  const { getDb } = await loadSqliteDb();
  getDb().prepare("DELETE FROM events WHERE id=?").run(id);
  revalidateAll();
  return ok("Kegiatan dihapus.");
}

// ---------- Panitia: item kebutuhan ----------

function parseCategory(formData: FormData): ItemCategory {
  const raw = String(formData.get("category") || formData.get("kind") || "barang");
  if (raw === "tenaga" || raw === "sembako" || raw === "lainnya") return raw;
  return "barang";
}

/** Jam acara "HH:MM" (24 jam). Kosong = belum ditentukan. */
function parseEventTime(formData: FormData): string | null {
  const raw = String(formData.get("event_time") || "").trim();
  const m = raw.match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
  if (!m) return null;
  return `${m[1].padStart(2, "0")}:${m[2]}`;
}

function parseEventType(formData: FormData, fallback: EventType = "lainnya"): EventType {
  const value = formData.get("event_type");
  return isEventType(value) ? value : fallback;
}

/** Bila form lama tidak mengirim checkbox, pengaturan tetap pada nilai default aktif. */
function parseAutoThanks(formData: FormData): boolean {
  const values = formData.getAll("auto_thanks").map((value) => String(value).toLowerCase());
  if (values.length === 0) return true;
  return values.some((value) => value === "on" || value === "true" || value === "1");
}

function parseTargetQty(targetLabel: string): number | null {
  return parseQty(targetLabel);
}

export async function addItemAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  const eventId = Number(formData.get("event_id"));
  const name = String(formData.get("name") || "").trim().slice(0, 100);
  const targetLabel = String(formData.get("target_label") || "").trim().slice(0, 80);
  const rawUnit = String(formData.get("unit") || "").trim().slice(0, 30);
  const note = String(formData.get("note") || "").trim().slice(0, 1000);
  const category = parseCategory(formData);
  const kind = category === "tenaga" ? "tenaga" : "barang";
  if (!name) return fail("Nama item wajib diisi.");
  if (!targetLabel) return fail("Target kebutuhan wajib diisi (mis. 40 Kg atau Secukupnya).");
  // Kegiatan wajib ada — dulu event_id keliru memicu error FOREIGN KEY mentah (aplikasi tampak crash).
  if (!Number.isFinite(eventId) || eventId <= 0) return fail("Kegiatan belum dipilih. Muat ulang halaman lalu coba lagi.");
  if (!(await getEventById(eventId))) return fail("Kegiatan tidak ditemukan. Pilih kegiatan lain lalu coba lagi.");
  // Cegah nama kembar dalam satu kegiatan agar tidak membingungkan saat patungan.
  const siblings = await getItemsWithStatus(eventId);
  if (siblings.some((i) => i.name.trim().toLowerCase() === name.toLowerCase())) {
    return fail(`Kebutuhan "${name}" sudah ada di kegiatan ini. Ubah namanya atau edit kebutuhan yang sudah ada.`);
  }
  const targetQty = parseTargetQty(targetLabel);
  // Satuan kosong tapi tertulis di target ("40 Kg") → ambil otomatis agar progres bersatuan.
  const unit = rawUnit || guessUnit(targetLabel);

  if (isSupabaseConfigured()) {
    const r = await sbAddItem({ eventId, name, targetQty, targetLabel, unit, note, kind, category });
    revalidateAll();
    return r;
  }

  const { getDb } = await loadSqliteDb();
  const db = getDb();
  const max = (db.prepare("SELECT COALESCE(MAX(sort_order),0) AS m FROM items WHERE event_id=?").get(eventId) as { m: number }).m;
  db.prepare("INSERT INTO items (event_id,name,target_qty,target_label,unit,note,sort_order,kind,category) VALUES (?,?,?,?,?,?,?,?,?)")
    .run(eventId, name, targetQty, targetLabel, unit, note, max + 1, kind, category);
  revalidateAll();
  return ok(kind === "tenaga" ? "Kebutuhan tenaga ditambahkan." : "Item kebutuhan ditambahkan.");
}

export async function updateItemAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  const id = Number(formData.get("id"));
  const name = String(formData.get("name") || "").trim().slice(0, 100);
  const targetLabel = String(formData.get("target_label") || "").trim().slice(0, 80);
  const rawUnit = String(formData.get("unit") || "").trim().slice(0, 30);
  const note = String(formData.get("note") || "").trim().slice(0, 1000);
  const category = parseCategory(formData);
  const kind = category === "tenaga" ? "tenaga" : "barang";
  if (!name || !targetLabel) return fail("Nama dan target item wajib diisi.");
  // Dulu id keliru tetap dilaporkan "Item diperbarui" padahal tidak ada yang berubah.
  if (!Number.isFinite(id) || id <= 0) return fail("Kebutuhan tidak valid. Muat ulang halaman lalu coba lagi.");
  const existing = await getItemById(id);
  if (!existing) return fail("Kebutuhan sudah tidak ada (mungkin dihapus panitia lain). Muat ulang halaman.");
  const siblings = await getItemsWithStatus(Number(existing.event_id));
  if (siblings.some((i) => i.id !== id && i.name.trim().toLowerCase() === name.toLowerCase())) {
    return fail(`Kebutuhan "${name}" sudah ada di kegiatan ini. Pakai nama lain agar tidak kembar.`);
  }
  const currentSummary = siblings.find((i) => i.id === id);
  if (kind !== existing.kind && currentSummary && (currentSummary.delivery_count > 0 || currentSummary.submitted_count > 0)) {
    return fail("Jenis kebutuhan tidak bisa diubah setelah ada pengajuan atau penyerahan. Buat kebutuhan baru dengan jenis yang benar.");
  }
  const targetQty = parseTargetQty(targetLabel);
  const unit = rawUnit || guessUnit(targetLabel);

  if (isSupabaseConfigured()) {
    const r = await sbUpdateItem({ id, name, targetQty, targetLabel, unit, note, kind, category });
    revalidateAll();
    return r;
  }

  const { getDb } = await loadSqliteDb();
  getDb().prepare("UPDATE items SET name=?, target_qty=?, target_label=?, unit=?, note=?, kind=?, category=? WHERE id=?")
    .run(name, targetQty, targetLabel, unit, note, kind, category, id);
  revalidateAll();
  return ok("Item diperbarui.");
}

export async function toggleItemOpenAction(id: number, isOpen: boolean): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  if (!Number.isFinite(id) || id <= 0) return fail("Kebutuhan tidak valid. Muat ulang halaman lalu coba lagi.");
  if (!(await getItemById(id))) return fail("Kebutuhan sudah tidak ada (mungkin dihapus panitia lain). Muat ulang halaman.");
  if (isSupabaseConfigured()) {
    const r = await sbToggleItemOpen(id, isOpen);
    revalidateAll();
    return r;
  }
  const { getDb } = await loadSqliteDb();
  getDb().prepare("UPDATE items SET is_open=? WHERE id=?").run(isOpen ? 1 : 0, id);
  revalidateAll();
  return ok(isOpen ? "Kebutuhan dibuka kembali." : "Kebutuhan ditutup — tidak menerima pengajuan lagi.");
}

export async function deleteItemAction(id: number): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  if (!Number.isFinite(id) || id <= 0) return fail("Kebutuhan tidak valid. Muat ulang halaman lalu coba lagi.");
  const existing = await getItemById(id);
  if (!existing) return fail("Kebutuhan sudah tidak ada (mungkin dihapus panitia lain). Muat ulang halaman.");
  const fulfillments = await getFulfillments(id);
  if (fulfillments.some((f) => f.cash_allocation_id != null)) {
    return fail("Masih ada catatan penyerahan tertaut ke Infaq Dana. Lepas tautan dengan alasan dari panel Barang sebelum menghapus kebutuhan.");
  }
  if (isSupabaseConfigured()) {
    const r = await sbDeleteItem(id);
    revalidateAll();
    return r;
  }
  const { getDb } = await loadSqliteDb();
  try {
    getDb().prepare("DELETE FROM items WHERE id=?").run(id);
  } catch (e) {
    if (String(e).includes("Infaq Dana")) {
      return fail("Masih ada catatan penyerahan tertaut ke Infaq Dana. Lepas tautan dengan alasan dari panel Barang sebelum menghapus kebutuhan.");
    }
    throw e;
  }
  revalidateAll();
  return ok(`Kebutuhan "${existing.name}" dihapus.`);
}

// ---------- Panitia: keputusan pengajuan ----------

export async function decideSubmissionAction(id: number, decision: SubmissionStatus, note: string): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  if (!SUBMISSION_DECISIONS.includes(decision)) return fail("Status keputusan tidak valid.");
  const action = decisionToAction(decision);
  if (!action) return fail("Status keputusan tidak valid.");
  const r = await transitionSubmission(id, action, note);
  if (r.ok) {
    if (decision === "approved") {
      const sub = await getSubmissionById(id);
      if (sub) {
        const item = await getItemById(sub.item_id);
        const ev = await getEventById(sub.event_id);
        await notifyActivity("approved", {
          nickname: publicNotificationName(
            publicVisibilityOf(sub.show_public, sub.public_name),
            sub.nickname
          ),
          itemName: item?.name || "kebutuhan",
          qtyLabel: sub.qty_label || "",
          eventSlug: ev?.slug,
          eventId: sub.event_id,
          refId: sub.id,
          source: "submission",
        });
      }
    } else if (decision === "done") {
      const sub = await getSubmissionById(id);
      if (sub) await notifyItemIfFulfilled(sub.item_id);
    }
  }
  revalidateAll();
  return r;
}

/**
 * Hapus permanen SEMUA pengajuan berstatus "Ditolak" pada cakupan yang sedang
 * dibuka panitia (aktif atau arsip, dan satu kegiatan bila sedang difilter).
 *
 * Cakupan dihitung ulang di server dari data kegiatan — bukan dari angka yang
 * dikirim browser — supaya tombol tidak bisa dipakai menghapus di luar layar
 * yang sedang dilihat. Pengajuan yang masih tercatat diterima fisik dilewati.
 */
export async function purgeRejectedSubmissionsAction(scope: "aktif" | "arsip", eventId?: number): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  if (scope !== "aktif" && scope !== "arsip") return fail("Cakupan tidak valid. Muat ulang halaman.");
  if (eventId != null && !validId(eventId)) return fail("Kegiatan tidak valid. Muat ulang halaman.");
  const events = await getAllEvents();
  const wantArchive = scope === "arsip";
  const scoped = events.filter((e) => (archiveReason(e) != null) === wantArchive);
  const targets = eventId != null ? scoped.filter((e) => e.id === Number(eventId)) : scoped;
  if (targets.length === 0) return ok("Tidak ada pengajuan ditolak pada cakupan ini.");
  const r = await purgeRejectedSubmissions(targets.map((e) => e.id));
  revalidateAll();
  if (!r.ok) return r;
  return ok(r.message);
}

/** Satu tombol: majukan status pengajuan ke tahap berikutnya di tempat (tanpa pindah tab). */
export async function advanceSubmissionAction(id: number, note = ""): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  const r = await transitionSubmission(id, "advance", note);
  revalidateAll();
  return r;
}

/** Batalkan tanda diterima fisik: pengajuan selesai → disetujui (belum diterima). */
export async function undoReceiveSubmissionAction(id: number): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  const r = await transitionSubmission(id, "undo_receive", "");
  revalidateAll();
  return r;
}

// ---------- Panitia: barang & penanggung jawab ----------

export async function addFulfillmentAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  const itemId = Number(formData.get("item_id"));
  const personName = String(formData.get("person_name") || "").trim().slice(0, 80);
  const qtyRaw = String(formData.get("qty") || "").trim();
  const qtyLabel = String(formData.get("qty_label") || "").trim().slice(0, 80);
  const note = String(formData.get("note") || "").trim().slice(0, 1000);
  if (!personName) return fail("Nama penanggung jawab / pembantu wajib diisi.");
  const item = await getItemById(itemId);
  if (!item) return fail("Item tidak ditemukan.");
  let qty: number | null = null;
  if (qtyRaw) {
    qty = parseQty(qtyRaw);
    if (qty == null || qty <= 0) return fail("Jumlah harus lebih dari 0. Jika belum bisa dihitung, kosongkan angka dan isi keterangannya.");
  }
  if (qty == null && qtyLabel && parseQty(qtyLabel) === 0) {
    return fail("Keterangan jumlah tidak boleh menyatakan 0. Isi bantuan yang benar-benar diserahkan.");
  }
  // Tanpa jumlah positif DAN tanpa label, catatan jadi kosong.
  if (qty == null && !qtyLabel) {
    return fail("Isi jumlah lebih dari 0, atau tulis keterangan jumlah (mis. 2 karung).");
  }
  const label = qtyLabel || (qty != null ? `${qty}${item.unit ? " " + item.unit : ""}` : "");
  const visibility = parsePublicVisibility(formData.get("public_visibility") ?? "named");
  const publicRaw = String(formData.get("public_name") || "").trim().slice(0, 120);
  const { publicName, showPublic } = publicVisibilityFields(visibility, publicRaw || personName);

  // Barang hasil pembelian Infaq Dana: uangnya tetap di buku alokasi, hanya
  // penerimaan fisiknya yang ditautkan. Alokasi wajib satu kegiatan dengan item.
  const allocationRaw = String(formData.get("cash_allocation_id") || "").trim();
  let cashAllocationId: number | null = null;
  if (allocationRaw) {
    cashAllocationId = Number(allocationRaw);
    if (!validId(cashAllocationId)) return fail("Alokasi dana tidak valid.");
    const allocation = await getCashAllocationById(cashAllocationId);
    if (!allocation) return fail("Alokasi dana tidak ditemukan. Muat ulang halaman.");
    if (allocation.status === "void") return fail("Alokasi dana sudah dibatalkan.");
    if (allocation.status !== "spent") return fail("Tandai alokasi sudah digunakan sebelum menautkan penerimaan barang.");
    if (allocation.event_id == null || Number(allocation.event_id) !== Number(item.event_id)) {
      return fail("Alokasi dana harus berasal dari kegiatan yang sama dengan kebutuhan ini.");
    }
  }

  if (isSupabaseConfigured()) {
    const r = await sbAddFulfillment({ itemId, personName, qty, label, note, cashAllocationId, publicName, showPublic });
    revalidateAll();
    return r;
  }

  const { getDb } = await loadSqliteDb();
  getDb().prepare("INSERT INTO fulfillments (item_id,person_name,public_name,show_public,qty,qty_label,note,cash_allocation_id) VALUES (?,?,?,?,?,?,?,?)")
    .run(itemId, personName, publicName, showPublic ? 1 : 0, qty, label, note, cashAllocationId);
  revalidateAll();
  return ok("Data barang ditambahkan.");
}

/**
 * Melepas metadata alokasi dari penerimaan barang. Nominal tidak pernah ada di
 * fulfillment, jadi pelepasan ini tidak mengubah saldo. Setelah tautan lepas,
 * alokasi boleh dikembalikan ke `allocated` atau dibatalkan dengan alasan.
 */
export async function unlinkCashAllocationAction(
  fulfillmentId: number,
  reason: string
): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  if (!validId(fulfillmentId)) return fail("Catatan penerimaan tidak valid.");
  const cleanReason = String(reason || "").trim().slice(0, 300);
  if (!cleanReason) return fail("Alasan pelepasan tautan wajib diisi.");
  if (isSupabaseConfigured()) {
    const r = await sbUnlinkCashAllocation(fulfillmentId, cleanReason);
    if (!r.ok) return r;
  } else {
    const { getDb } = await loadSqliteDb();
    const db = getDb();
    db.exec("BEGIN IMMEDIATE");
    try {
      const fulfillment = db.prepare("SELECT cash_allocation_id FROM fulfillments WHERE id=?").get(fulfillmentId) as
        | { cash_allocation_id: number | null }
        | undefined;
      if (!fulfillment) {
        db.exec("ROLLBACK");
        return fail("Catatan penerimaan sudah tidak ada. Muat ulang halaman.");
      }
      if (fulfillment.cash_allocation_id == null) {
        db.exec("ROLLBACK");
        return fail("Penerimaan ini tidak sedang menautkan alokasi dana.");
      }
      const allocationId = fulfillment.cash_allocation_id;
      const updated = db.prepare("UPDATE fulfillments SET cash_allocation_id=NULL WHERE id=? AND cash_allocation_id=?")
        .run(fulfillmentId, allocationId);
      if (Number(updated.changes) === 0) {
        db.exec("ROLLBACK");
        return fail("Tautan alokasi sudah berubah. Muat ulang halaman.");
      }
      db.prepare("INSERT INTO status_logs (entity_type,entity_id,status,note,actor) VALUES ('fulfillment',?,'tautan-infaq-dilepas',?,'panitia')")
        .run(fulfillmentId, `Alokasi #${allocationId} dilepas: ${cleanReason}`.slice(0, 300));
      db.exec("COMMIT");
    } catch (e) {
      try { db.exec("ROLLBACK"); } catch {}
      throw e;
    }
  }

  // Supabase memakai RPC dan SQLite transaksi: pelepasan tautan dan alasan
  // audit selalu tersimpan atau gagal sebagai satu unit.
  revalidateCashAllocation();
  revalidateAll();
  return ok("Tautan alokasi dilepas. Status penggunaan dana kini dapat diperbaiki.");
}

/**
 * Catat jumlah nyata pada satu penyerahan.
 *
 * Perlu karena bantuan sering ditulis sebagai keterangan ("2 karung", "Team
 * Randegan") sehingga qty kosong. Untuk kebutuhan bertarget angka, tanpa jumlah
 * nyata progres tidak bisa bergerak walau barang sudah diterima. Panitia mengisi
 * angka setelah menimbang/menghitung; janji anggota tidak diubah.
 */
export async function setFulfillmentQtyAction(id: number, qtyRaw: string): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  if (!validId(id)) return fail("Data pemenuhan tidak valid. Muat ulang halaman lalu coba lagi.");
  const qty = parseQty(String(qtyRaw || "").trim());
  if (qty == null || qty <= 0) return fail("Isi jumlah lebih dari 0. Contoh: 10 atau 1.000.");

  if (isSupabaseConfigured()) {
    const { sbSetFulfillmentQty } = await import("./supabase-actions");
    const r = await sbSetFulfillmentQty(id, qty);
    if (r.ok) {
      const f = await getFulfillmentById(id);
      if (f) await notifyItemIfFulfilled(f.item_id);
    }
    revalidateAll();
    return r;
  }

  const { getDb } = await loadSqliteDb();
  const db = getDb();
  const row = db.prepare("SELECT id, item_id, received FROM fulfillments WHERE id = ?").get(id) as { id: number; item_id: number; received: number } | undefined;
  if (!row) return fail("Catatan pemenuhan tidak ditemukan (mungkin dihapus panitia lain).");
  if (!row.received) return fail("Jumlah nyata hanya dapat dicatat setelah penyerahan ditandai diterima fisik.");
  const updated = db.prepare("UPDATE fulfillments SET qty = ? WHERE id = ? AND received = 1").run(qty, id);
  if (Number(updated.changes) === 0) return fail("Catatan pemenuhan berubah atau sudah dihapus. Muat ulang halaman.");
  await notifyItemIfFulfilled(row.item_id);
  revalidateAll();
  return ok(`Jumlah dicatat: ${fmtQty(qty)}. Progres diperbarui.`);
}

export async function toggleReceivedAction(id: number, received: boolean): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  const r = await setFulfillmentReceived(id, received);
  if (r.ok && received) {
    const f = await getFulfillmentById(id);
    if (f) await notifyItemIfFulfilled(f.item_id);
  }
  revalidateAll();
  return r;
}

export async function setPicAction(itemId: number, fulfillmentId: number): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  if (!Number.isFinite(itemId) || itemId <= 0 || !Number.isFinite(fulfillmentId) || fulfillmentId <= 0) {
    return fail("Data PJ tidak valid. Muat ulang halaman lalu coba lagi.");
  }
  // PENTING: dulu semua is_pic item di-reset lebih dulu, baru target dipasang
  // dengan syarat item_id cocok. Bila catatan bukan milik item ini (atau sudah
  // dihapus), PJ lama hilang tanpa penggantinya — namun tetap dilaporkan
  // "Penanggung jawab ditetapkan". Sekarang kepemilikan diperiksa lebih dulu.
  if (isSupabaseConfigured()) {
    const r = await sbSetPic(itemId, fulfillmentId);
    revalidateAll();
    return r;
  }
  // node:sqlite hanya dimuat di jalur lokal — jangan sampai tersentuh di workerd.
  const { getDb } = await loadSqliteDb();
  const db = getDb();
  const target = db.prepare("SELECT id,item_id,person_name FROM fulfillments WHERE id=?").get(fulfillmentId) as
    | { id: number; item_id: number; person_name: string }
    | undefined;
  if (!target) return fail("Catatan donatur sudah tidak ada. Muat ulang halaman.");
  if (Number(target.item_id) !== itemId) return fail("Catatan donatur ini bukan milik kebutuhan tersebut. Muat ulang halaman.");
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare("UPDATE fulfillments SET is_pic=0 WHERE item_id=?").run(itemId);
    db.prepare("UPDATE fulfillments SET is_pic=1 WHERE id=?").run(fulfillmentId);
    db.exec("COMMIT");
  } catch (e) {
    try { db.exec("ROLLBACK"); } catch {}
    throw e;
  }
  revalidateAll();
  return ok(`${target.person_name} ditetapkan sebagai PJ (Penanggung Jawab).`);
}

/**
 * Sunting satu catatan donatur (nama, jumlah, keterangan, catatan, kontak,
 * atau pindah kebutuhan) — panitia menyunting atas nama donatur.
 *
 * Aturan yang dijaga:
 *  - Nama & kontak selalu selaras dengan pengajuan terkait, supaya resi donatur
 *    dan pesan WhatsApp tidak menyebut data lama.
 *  - Jumlah yang sudah diterima fisik TIDAK ditimpa ke janji awal; sebelum
 *    diterima, keduanya masih satu angka kesediaan sehingga ikut diselaraskan.
 *  - Pindah kebutuhan hanya dalam satu kegiatan dan melepas status PJ.
 *  - Setiap perubahan menulis jejak audit yang bisa dibaca donatur di resi.
 */
export async function updateFulfillmentAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  const id = Number(formData.get("id"));
  if (!validId(id)) return fail("Data donatur tidak valid. Muat ulang halaman lalu coba lagi.");
  const f = await getFulfillmentById(id);
  if (!f) return fail("Catatan donatur sudah tidak ada (mungkin dihapus panitia lain).");
  const item = await getItemEvent(f.item_id);
  if (!item) return fail("Kebutuhan asal tidak ditemukan.");

  // Tujuan pindah diperiksa SEBELUM validasi jumlah: satuan yang dipakai harus
  // satuan item tujuan. Kalau tidak, label otomatis bisa tertulis "5 Kg" padahal
  // kebutuhan tujuan bersatuan "Dus".
  const requestedItem = String(formData.get("item_id") ?? "").trim();
  const targetId = requestedItem ? Number(requestedItem) : f.item_id;
  if (!validId(targetId)) return fail("Kebutuhan tujuan tidak valid. Muat ulang halaman lalu coba lagi.");
  let target = item;
  let itemLabel: string | undefined;
  if (targetId !== f.item_id) {
    const tujuan = await getItemEvent(targetId);
    if (!tujuan) return fail("Kebutuhan tujuan tidak ditemukan.");
    if (tujuan.event_id !== item.event_id) {
      return fail("Donatur hanya bisa dipindah ke kebutuhan lain pada kegiatan yang sama.");
    }
    if (tujuan.kind !== item.kind) {
      return fail("Penyerahan tidak bisa dipindah antara kebutuhan barang dan tenaga; jenis datanya berbeda.");
    }
    target = tujuan;
    itemLabel = tujuan.name;
  }

  const parsed = parseFulfillmentEdit(
    {
      person_name: formData.get("person_name"),
      qty: formData.get("qty"),
      qty_label: formData.get("qty_label"),
      note: formData.get("note"),
      item_id: formData.get("item_id"),
      contact: formData.get("contact"),
    },
    { unit: target.unit, currentItemId: f.item_id, hasSubmission: f.submission_id != null }
  );
  if (!parsed.ok) return fail(parsed.error);
  const { patch, contact } = parsed.value;
  if (itemLabel) patch.qty_label = rebaseGeneratedQtyLabel(patch.qty_label, patch.qty, item.unit, target.unit);

  const sub = f.submission_id != null ? await getSubmissionById(f.submission_id) : null;
  const changes = fulfillmentChanges(f, patch, { itemLabel, contactBefore: sub?.contact ?? "", contactAfter: contact });
  // Tanpa perubahan nyata: jangan menulis log "disunting" yang mengotori riwayat donatur.
  if (changes.length === 0) return ok("Tidak ada perubahan untuk disimpan.");
  const audit = describeEdit(changes);
  const r = await updateFulfillmentConsistent(id, patch, contact, audit, itemLabel ? target.unit : null);
  revalidateAll();
  return r;
}

/**
 * Sunting pengajuan anggota atas nama donatur (nama, jumlah, satuan, waktu
 * tersedia, pesan, kontak). Jumlah pada catatan yang SUDAH diterima fisik tidak
 * ikut berubah — jumlah terverifikasi hanya bisa diubah lewat panel Barang.
 */
export async function updateSubmissionAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  const id = Number(formData.get("id"));
  if (!validId(id)) return fail("Pengajuan tidak valid. Muat ulang halaman lalu coba lagi.");
  const s = await getSubmissionById(id);
  if (!s) return fail("Pengajuan sudah tidak ada (mungkin dihapus panitia lain).");
  const item = await getItemEvent(s.item_id);
  if (!item) return fail("Kebutuhan pengajuan tidak ditemukan.");

  const parsed = parseSubmissionEdit(
    {
      nickname: formData.get("nickname"),
      qty: formData.get("qty"),
      qty_label: formData.get("qty_label"),
      unit: formData.get("unit"),
      // Waktu tersedia hanya bermakna untuk tenaga. Kolom barang tidak
      // ditampilkan, dan nilai lama (bila ada) jangan terhapus saat disunting.
      availability: item.kind === "tenaga" ? formData.get("availability") : s.availability,
      message: formData.get("message"),
      contact: formData.get("contact"),
    },
    { isTenaga: item.kind === "tenaga", fallbackUnit: item.unit, hadAvailability: Boolean(s.availability.trim()) }
  );
  if (!parsed.ok) return fail(parsed.error);

  const changes = submissionChanges(s, parsed.value);
  if (changes.length === 0) return ok("Tidak ada perubahan untuk disimpan.");
  const audit = describeEdit(changes);
  const r = await updateSubmissionConsistent(id, parsed.value, audit);
  revalidateAll();
  return r;
}

export async function deleteFulfillmentAction(id: number): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  const r = await deleteFulfillmentConsistent(id);
  revalidateAll();
  return r;
}

// ---------- Panitia: surplus / sisa barang ----------

export async function addSurplusAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  const eventId = Number(formData.get("event_id"));
  const itemIdRaw = String(formData.get("item_id") || "");
  const itemName = String(formData.get("item_name") || "").trim().slice(0, 100);
  const qtyRaw = String(formData.get("qty") || "").trim();
  const qtyLabel = String(formData.get("qty_label") || "").trim().slice(0, 80);
  const condition = String(formData.get("condition") || "sisa");
  const decision = String(formData.get("decision") || "disimpan");
  const decisionNote = String(formData.get("decision_note") || "").trim().slice(0, 1000);
  const picName = String(formData.get("pic_name") || "").trim().slice(0, 80);
  const outcome = String(formData.get("outcome") || "").trim().slice(0, 1000);
  if (!itemName) return fail("Nama barang wajib diisi.");
  if (!SURPLUS_DECISION_LABEL[decision as SurplusDecision]) return fail("Pilihan pengelolaan sisa tidak valid.");
  // Kondisi punya CHECK constraint di database — nilai ngawur dulu memicu error mentah.
  if (condition !== "sisa" && condition !== "berlebih") return fail("Kondisi barang tidak valid.");
  // Kegiatan & item wajib ada — dulu id keliru memicu FOREIGN KEY constraint failed.
  if (!validId(eventId)) return fail("Kegiatan belum dipilih. Muat ulang halaman lalu coba lagi.");
  if (!(await getEventById(eventId))) return fail("Kegiatan tidak ditemukan. Pilih kegiatan lain lalu coba lagi.");

  let qty: number | null = null;
  if (qtyRaw) {
    qty = parseQty(qtyRaw);
    if (qty == null || qty < 0) return fail("Jumlah tidak valid.");
  }
  const itemId = itemIdRaw ? Number(itemIdRaw) : null;
  if (itemId != null) {
    if (!validId(itemId)) return fail("Kebutuhan asal tidak valid. Kosongkan atau pilih yang benar.");
    const linked = await getItemById(itemId);
    if (!linked) return fail("Kebutuhan asal sudah tidak ada. Kosongkan pilihan kebutuhan lalu coba lagi.");
    if (Number(linked.event_id) !== eventId) return fail("Kebutuhan asal bukan milik kegiatan ini. Pilih ulang.");
  }

  if (isSupabaseConfigured()) {
    const r = await sbAddSurplus({ eventId, itemId, itemName, qty, qtyLabel, condition, decision, decisionNote, picName, outcome });
    revalidateAll();
    return r;
  }

  const { getDb } = await loadSqliteDb();
  getDb()
    .prepare(
      `INSERT INTO surplus (event_id,item_id,item_name,qty,qty_label,condition,decision,decision_note,pic_name,outcome,resolved_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`
    )
    .run(eventId, itemId, itemName, qty, qtyLabel, condition, decision, decisionNote, picName, outcome, outcome ? new Date().toISOString().slice(0, 19).replace("T", " ") : null);
  revalidateAll();
  return ok("Catatan sisa barang disimpan. Riwayat tidak akan hilang.");
}

export async function updateSurplusAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  const id = Number(formData.get("id"));
  const decision = String(formData.get("decision") || "disimpan");
  const decisionNote = String(formData.get("decision_note") || "").trim().slice(0, 1000);
  const picName = String(formData.get("pic_name") || "").trim().slice(0, 80);
  const outcome = String(formData.get("outcome") || "").trim().slice(0, 1000);
  if (!SURPLUS_DECISION_LABEL[decision as SurplusDecision]) return fail("Pilihan pengelolaan sisa tidak valid.");
  if (!validId(id)) return fail("Catatan sisa tidak valid. Muat ulang halaman lalu coba lagi.");
  if (!(await surplusExists(id))) return fail("Catatan sisa sudah tidak ada. Muat ulang halaman.");

  if (isSupabaseConfigured()) {
    const r = await sbUpdateSurplus({ id, decision, decisionNote, picName, outcome });
    revalidateAll();
    return r;
  }

  const { getDb } = await loadSqliteDb();
  getDb()
    .prepare("UPDATE surplus SET decision=?, decision_note=?, pic_name=?, outcome=?, resolved_at=? WHERE id=?")
    .run(decision, decisionNote, picName, outcome, outcome ? new Date().toISOString().slice(0, 19).replace("T", " ") : null, id);
  revalidateAll();
  return ok("Keputusan sisa barang diperbarui.");
}

export async function deleteSurplusAction(id: number): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  if (!validId(id)) return fail("Catatan sisa tidak valid. Muat ulang halaman lalu coba lagi.");
  if (!(await surplusExists(id))) return fail("Catatan sisa sudah tidak ada. Muat ulang halaman.");
  if (isSupabaseConfigured()) {
    const r = await sbDeleteSurplus(id);
    revalidateAll();
    return r;
  }
  const { getDb } = await loadSqliteDb();
  getDb().prepare("DELETE FROM surplus WHERE id=?").run(id);
  revalidateAll();
  return ok("Catatan dihapus.");
}

// ---------- Panitia: foto kegiatan ----------

/** Deteksi format gambar dari magic bytes — lebih andal daripada file.type HP. */
function sniffImage(bytes: Uint8Array): { ext: string; mime: string } | null {
  const b = bytes;
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: "jpg", mime: "image/jpeg" };
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { ext: "png", mime: "image/png" };
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return { ext: "webp", mime: "image/webp" };
  if (b.length >= 6 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return { ext: "gif", mime: "image/gif" };
  if (b.length >= 2 && b[0] === 0x42 && b[1] === 0x4d) return { ext: "bmp", mime: "image/bmp" };
  return null;
}

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

/** Validasi dasar file foto (ukuran + tipe). Mengembalikan pesan error atau null. */
function validatePhotoFile(file: File): string | null {
  if (file.size > MAX_PHOTO_BYTES) return "Ukuran foto maksimal 5 MB. Foto dikompres otomatis di HP; jika masih besar, pilih foto lain.";
  const looksLikeImage = file.type.startsWith("image/") || /\.(jpe?g|png|webp|gif|bmp)$/i.test(file.name);
  if (!looksLikeImage) return "File harus berupa gambar (JPG, PNG, atau WebP).";
  return null;
}

/** Proses bytes foto: hemat CPU bila sudah WebP dari HP; kompres photon; fallback simpan asli. */
async function processPhotoInput(file: File, clientCompressed: boolean): Promise<{ bytes: Uint8Array; mime: string; ext: string; note: string }> {
  const input = new Uint8Array(await file.arrayBuffer());
  const sniff = sniffImage(input);
  if (sniff?.ext === "webp" && (clientCompressed || input.length <= 400 * 1024)) {
    // Sudah WebP hasil kompres HP (atau WebP kecil) — simpan langsung,
    // hemat CPU/memory Worker (batas 128 MB, CPU paket gratis ketat).
    return { bytes: input, mime: "image/webp", ext: "webp", note: "" };
  }
  try {
    const { compressToWebp } = await import("./photo");
    return { bytes: await compressToWebp(input), mime: "image/webp", ext: "webp", note: " & dikompres otomatis" };
  } catch (e) {
    // Fallback: kompresi server gagal (format tak terbaca WASM, gambar terlalu
    // besar untuk memory Worker, dll). Selama magic bytes gambar valid, simpan
    // asli tanpa kompresi — upload tetap berhasil, tidak menggagalkan panitia.
    console.error("compressToWebp gagal, fallback simpan asli", e);
    if (!sniff) throw e;
    return { bytes: input, mime: sniff.mime, ext: sniff.ext, note: " (disimpan tanpa kompresi server)" };
  }
}

/** Simpan bytes foto ke R2 (produksi) atau filesystem (preview); kembalikan path. */
async function storePhotoBytes(prefix: string, bytes: Uint8Array, mime: string, ext: string): Promise<string> {
  if (isWorkerd()) {
    const { putPhoto } = await import("./storage");
    const key = `${prefix}/${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
    await putPhoto(key, bytes, mime);
    return `/api/foto/${key}`;
  }
  const fs = await import("node:fs");
  const path = await import("node:path");
  const uploadDir = path.join(process.cwd(), "data", "uploads");
  fs.mkdirSync(uploadDir, { recursive: true });
  const name = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
  fs.writeFileSync(path.join(uploadDir, name), bytes);
  return `/api/uploads/${name}`;
}

/** Pesan error ramah untuk kegagalan proses foto (dengan penyebab teknis singkat). */

// ---------- Panitia: Infaq Dana manual (terpisah dari lelang) ----------

type CashDonationFormResult =
  | { ok: true; value: CashDonationInput }
  | { ok: false; error: string };

/**
 * Validasi bersama tambah/edit. Nilai ini tidak pernah masuk submissions atau
 * fulfillments, sehingga tidak mengubah progres lelang barang/tenaga.
 */
async function readCashDonationForm(formData: FormData): Promise<CashDonationFormResult> {
  const donorName = String(formData.get("donor_name") || "").trim().slice(0, 120);
  if (!donorName) return { ok: false, error: "Nama pemberi wajib diisi untuk catatan internal." };

  const amount = parseRupiah(formData.get("amount"));
  if (amount == null) {
    return { ok: false, error: "Nominal tidak valid. Tulis rupiah bulat, mis. 150000 atau 1.500.000." };
  }

  const donatedOn = String(formData.get("donated_on") || "").trim();
  if (!isDateOnly(donatedOn)) return { ok: false, error: "Tanggal penerimaan tidak valid." };

  const rawPaymentMethod = formData.get("payment_method");
  const paymentMethod = rawPaymentMethod == null ? "transfer" : String(rawPaymentMethod).trim();
  if (paymentMethod !== "cash" && paymentMethod !== "transfer") {
    return { ok: false, error: "Cara penerimaan tidak valid." };
  }

  const eventRaw = String(formData.get("event_id") || "").trim();
  let eventId: number | null = null;
  if (eventRaw) {
    eventId = Number(eventRaw);
    if (!validId(eventId)) return { ok: false, error: "Kegiatan tidak valid." };
    const event = await getEventById(eventId);
    if (!event) return { ok: false, error: "Kegiatan tidak ditemukan. Muat ulang halaman." };
  }

  const publicRaw = String(formData.get("public_name") || "").trim().slice(0, 120);
  // Form baru memakai tiga pilihan yang sama dengan bantuan barang/tenaga.
  // Dukungan show_public lama dipertahankan untuk kompatibilitas.
  const visibilityRaw = formData.get("public_visibility");
  let showPublic: boolean;
  let publicName: string;
  if (visibilityRaw != null) {
    const fields = publicVisibilityFields(parsePublicVisibility(visibilityRaw), publicRaw);
    showPublic = fields.showPublic;
    publicName = fields.publicName;
  } else {
    showPublic = String(formData.get("show_public") || "") === "1";
    // Nama asli rekening tidak otomatis dipublikasikan. Bila panitia memilih
    // tampil namun mengosongkan nama, gunakan sebutan netral.
    publicName = showPublic ? publicRaw || "Hamba Allah" : publicRaw;
  }

  return {
    ok: true,
    value: {
      eventId,
      donorName,
      publicName,
      showPublic,
      amount,
      donatedOn,
      paymentMethod,
      bank: paymentMethod === "transfer" ? String(formData.get("bank") || "BCA").trim().slice(0, 40) || "BCA" : "",
      reference: paymentMethod === "transfer" ? String(formData.get("reference") || "").trim().slice(0, 120) : "",
      purpose: String(formData.get("purpose") || "").trim().slice(0, 180),
      note: String(formData.get("note") || "").trim().slice(0, 1500),
    },
  };
}

function revalidateCashDonation(eventSlug = "") {
  revalidatePath("/infaq-dana");
  revalidatePath("/panitia/infaq-dana");
  revalidatePath("/panitia/infaq-dana/rekap");
  if (eventSlug) revalidatePath(`/kegiatan/${eventSlug}`);
  revalidateAll();
}

/** Push hanya untuk ucapan Infaq Dana yang memang boleh tampil publik. */
async function notifyPublicCashDonation(p: CashDonationInput): Promise<number> {
  if (!p.showPublic) return 0;
  try {
    if (p.eventId) {
      const event = await getEventById(p.eventId);
      // Donasi kegiatan draft tidak muncul di halaman publik, jadi jangan umumkan.
      if (!event || event.status === "draft") return 0;
    }
    const { sendInfaqDonationPush } = await import("./push");
    const result = await sendInfaqDonationPush();
    return result.sent;
  } catch (e) {
    // Push adalah pelengkap: catatan terverifikasi tetap berhasil meski layanan push bermasalah.
    console.error("[actions] notifikasi Infaq Dana gagal", e);
    return 0;
  }
}

export async function createCashDonationAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  const parsed = await readCashDonationForm(formData);
  if (!parsed.ok) return fail(parsed.error);
  const p = parsed.value;

  if (isSupabaseConfigured()) {
    const r = await sbCreateCashDonation(p);
    if (r.ok) {
      revalidateCashDonation();
      const sent = await notifyPublicCashDonation(p);
      if (sent > 0) {
        return { ...r, message: `${r.message || "Infaq dana tercatat dan sudah terverifikasi."} Notifikasi terkirim ke ${sent} perangkat.` };
      }
    }
    return r;
  }

  const { getDb } = await loadSqliteDb();
  const res = getDb()
    .prepare(
      `INSERT INTO cash_donations
       (event_id, donor_name, public_name, show_public, amount, donated_on, payment_method, bank, reference, purpose, note, status)
       VALUES (?,?,?,?,?,?,?,?,?,?,?, 'verified')`
    )
    .run(
      p.eventId,
      p.donorName,
      p.publicName,
      p.showPublic ? 1 : 0,
      p.amount,
      p.donatedOn,
      p.paymentMethod,
      p.bank,
      p.reference,
      p.purpose,
      p.note
    );
  const id = Number(res.lastInsertRowid);
  revalidateCashDonation();
  const sent = await notifyPublicCashDonation(p);
  const pushNote = sent > 0 ? ` Notifikasi terkirim ke ${sent} perangkat.` : "";
  return ok(`Infaq dana tercatat dan sudah terverifikasi.${pushNote}`, { id });
}

export async function updateCashDonationAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  const id = Number(formData.get("id"));
  if (!validId(id)) return fail("Catatan infaq dana tidak valid.");
  const existing = await getCashDonationById(id);
  if (!existing) return fail("Catatan infaq dana sudah tidak ada. Muat ulang halaman.");
  const parsed = await readCashDonationForm(formData);
  if (!parsed.ok) return fail(parsed.error);
  const p = parsed.value;
  if (p.eventId !== existing.event_id) {
    return fail(
      "Cakupan penerimaan tidak dipindah manual. Batalkan catatan dengan alasan lalu buat catatan baru sesuai penerimaan; infaq umum ke acara harus melalui realokasi resmi."
    );
  }

  if (isSupabaseConfigured()) {
    const r = await sbUpdateCashDonation({ ...p, id });
    if (r.ok) revalidateCashDonation();
    return r;
  }

  const { getDb } = await loadSqliteDb();
  getDb()
    .prepare(
      `UPDATE cash_donations SET
         event_id=?, donor_name=?, public_name=?, show_public=?, amount=?, donated_on=?, payment_method=?,
         bank=?, reference=?, purpose=?, note=?, updated_at=datetime('now')
       WHERE id=?`
    )
    .run(
      p.eventId,
      p.donorName,
      p.publicName,
      p.showPublic ? 1 : 0,
      p.amount,
      p.donatedOn,
      p.paymentMethod,
      p.bank,
      p.reference,
      p.purpose,
      p.note,
      id
    );
  revalidateCashDonation();
  return ok("Catatan infaq dana diperbarui.", { id });
}

export async function voidCashDonationAction(id: number, reason: string): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  if (!validId(id)) return fail("Catatan infaq dana tidak valid.");
  const existing = await getCashDonationById(id);
  if (!existing) return fail("Catatan infaq dana sudah tidak ada. Muat ulang halaman.");
  const cleanReason = String(reason || "").trim().slice(0, 300) || "Dibatalkan oleh panitia.";

  if (isSupabaseConfigured()) {
    const r = await sbSetCashDonationStatus(id, "void", cleanReason);
    if (r.ok) revalidateCashDonation();
    return r;
  }

  const { getDb } = await loadSqliteDb();
  getDb()
    .prepare("UPDATE cash_donations SET status='void', void_reason=?, updated_at=datetime('now') WHERE id=?")
    .run(cleanReason, id);
  revalidateCashDonation();
  return ok("Catatan dibatalkan dan tidak dihitung lagi.", { id });
}

export async function restoreCashDonationAction(id: number): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  if (!validId(id)) return fail("Catatan infaq dana tidak valid.");
  const existing = await getCashDonationById(id);
  if (!existing) return fail("Catatan infaq dana sudah tidak ada. Muat ulang halaman.");
  if (existing.status !== "void") return fail("Catatan ini tidak sedang dibatalkan.");

  if (isSupabaseConfigured()) {
    const r = await sbSetCashDonationStatus(id, "verified", "");
    if (r.ok) revalidateCashDonation();
    return r;
  }

  const { getDb } = await loadSqliteDb();
  // Status diaktifkan kembali, tetapi alasan pembatalan sebelumnya tetap
  // disimpan sebagai riwayat pemeriksaan.
  getDb()
    .prepare("UPDATE cash_donations SET status='verified', updated_at=datetime('now') WHERE id=? AND status='void'")
    .run(id);
  revalidateCashDonation();
  return ok("Catatan diaktifkan kembali. Riwayat pembatalan tetap tersimpan.", { id });
}

// ---------- Panitia: penggunaan/alokasi Infaq Dana ----------

type CashAllocationFormResult =
  | { ok: true; value: CashAllocationInput }
  | { ok: false; error: string };

/**
 * Buku uang keluar. Status `allocated` baru menyisihkan dana; `spent` berarti
 * uang sudah digunakan. Penerimaan barang tidak dibuat di sini — panitia
 * menautkannya dari Barang & Patungan agar tidak ada penerimaan ganda.
 */
async function readCashAllocationForm(formData: FormData): Promise<CashAllocationFormResult> {
  const amount = parseRupiah(formData.get("amount"));
  if (amount == null) {
    return { ok: false, error: "Nominal tidak valid. Tulis rupiah bulat, mis. 150000 atau 1.500.000." };
  }
  const purpose = String(formData.get("purpose") || "").trim().slice(0, 180);
  if (!purpose) return { ok: false, error: "Keperluan penggunaan dana wajib diisi." };

  const allocatedOn = String(formData.get("allocated_on") || "").trim();
  if (!isDateOnly(allocatedOn)) return { ok: false, error: "Tanggal alokasi tidak valid." };

  const status: "allocated" | "spent" = String(formData.get("status") || "") === "spent" ? "spent" : "allocated";
  let spentOn: string | null = null;
  if (status === "spent") {
    const raw = String(formData.get("spent_on") || "").trim();
    spentOn = raw || allocatedOn;
    if (!isDateOnly(spentOn)) return { ok: false, error: "Tanggal penggunaan tidak valid." };
  }

  const eventRaw = String(formData.get("event_id") || "").trim();
  let eventId: number | null = null;
  if (eventRaw) {
    eventId = Number(eventRaw);
    if (!validId(eventId)) return { ok: false, error: "Kegiatan tidak valid." };
    const event = await getEventById(eventId);
    if (!event) return { ok: false, error: "Kegiatan tidak ditemukan. Muat ulang halaman." };
  }

  return {
    ok: true,
    value: {
      eventId,
      amount,
      allocatedOn,
      spentOn,
      purpose,
      recipient: String(formData.get("recipient") || "").trim().slice(0, 120),
      note: String(formData.get("note") || "").trim().slice(0, 1500),
      status,
    },
  };
}

function revalidateCashAllocation(eventSlug = "") {
  revalidatePath("/panitia/infaq-dana");
  revalidatePath("/panitia/infaq-dana/rekap");
  revalidatePath("/panitia/barang");
  if (eventSlug) revalidatePath(`/kegiatan/${eventSlug}`);
  revalidateAll();
}

export async function createCashAllocationAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  const parsed = await readCashAllocationForm(formData);
  if (!parsed.ok) return fail(parsed.error);
  const p = parsed.value;

  if (isSupabaseConfigured()) {
    const r = await sbCreateCashAllocation(p);
    if (r.ok) revalidateCashAllocation();
    return r;
  }

  const { getDb } = await loadSqliteDb();
  const res = getDb()
    .prepare(
      `INSERT INTO cash_allocations
       (event_id, amount, allocated_on, spent_on, purpose, recipient, note, status)
       VALUES (?,?,?,?,?,?,?,?)`
    )
    .run(p.eventId, p.amount, p.allocatedOn, p.spentOn, p.purpose, p.recipient, p.note, p.status);
  const id = Number(res.lastInsertRowid);
  revalidateCashAllocation();
  return ok("Penggunaan dana tercatat.", { id });
}

export async function updateCashAllocationAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  const id = Number(formData.get("id"));
  if (!validId(id)) return fail("Catatan penggunaan dana tidak valid.");
  const existing = await getCashAllocationById(id);
  if (!existing) return fail("Catatan penggunaan dana sudah tidak ada. Muat ulang halaman.");
  if (existing.status === "void") {
    return fail("Catatan yang dibatalkan harus diaktifkan lagi lewat tombol Aktifkan lagi, bukan disunting langsung.");
  }
  const parsed = await readCashAllocationForm(formData);
  if (!parsed.ok) return fail(parsed.error);
  const p = parsed.value;

  const linked = (await getCashAllocationReceipts()).some((r) => r.allocation_id === id);
  if (existing.event_id !== p.eventId) {
    return fail(
      linked
        ? "Alokasi sudah menautkan penerimaan barang dan cakupannya tidak dapat dipindah. Lepas tautan di Barang & Patungan lebih dulu."
        : "Cakupan penggunaan tidak dipindah manual. Batalkan dengan alasan lalu buat catatan baru; infaq umum ke acara harus melalui realokasi resmi."
    );
  }
  // Tautan penerimaan barang juga mengunci keadaan "sudah digunakan".
  if (linked && p.status !== "spent") {
    return fail("Alokasi sudah menautkan penerimaan barang. Biarkan berstatus sudah digunakan atau lepas tautannya lebih dulu.");
  }

  if (isSupabaseConfigured()) {
    const r = await sbUpdateCashAllocation({ ...p, id });
    if (r.ok) revalidateCashAllocation();
    return r;
  }

  const { getDb } = await loadSqliteDb();
  getDb()
    .prepare(
      `UPDATE cash_allocations SET
         event_id=?, amount=?, allocated_on=?, spent_on=?, purpose=?, recipient=?, note=?, status=?, updated_at=datetime('now')
       WHERE id=?`
    )
    .run(p.eventId, p.amount, p.allocatedOn, p.spentOn, p.purpose, p.recipient, p.note, p.status, id);
  revalidateCashAllocation();
  return ok("Catatan penggunaan dana diperbarui.", { id });
}

export async function setCashAllocationStatusAction(
  id: number,
  status: "allocated" | "spent" | "void",
  reason = "",
  spentOn = ""
): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  if (!validId(id)) return fail("Catatan penggunaan dana tidak valid.");
  const existing = await getCashAllocationById(id);
  if (!existing) return fail("Catatan penggunaan dana sudah tidak ada. Muat ulang halaman.");
  if (!["allocated", "spent", "void"].includes(status)) return fail("Status penggunaan dana tidak valid.");
  if (existing.status === "void" && status === "void") {
    return fail("Catatan penggunaan dana ini sudah dibatalkan.");
  }
  if (existing.status === "void" && status !== "allocated") {
    return fail("Aktifkan dulu sebagai alokasi sebelum menandai penggunaan dana.");
  }
  if (status !== "spent") {
    const linked = (await getCashAllocationReceipts()).some((r) => r.allocation_id === id);
    if (linked) {
      return fail("Alokasi sudah menautkan penerimaan barang. Lepas tautannya dulu sebelum mengubah status dari sudah digunakan.");
    }
  }
  const cleanReason = String(reason || "").trim().slice(0, 300) || "Dibatalkan oleh panitia.";
  let cleanSpentOn: string | null = null;
  if (status === "spent") {
    cleanSpentOn = String(spentOn || "").trim() || existing.spent_on || wibToday();
    if (!isDateOnly(cleanSpentOn)) return fail("Tanggal penggunaan tidak valid.");
  }

  if (isSupabaseConfigured()) {
    const r = await sbSetCashAllocationStatus(id, status, {
      reason: cleanReason,
      spentOn: cleanSpentOn,
    });
    if (r.ok) revalidateCashAllocation();
    return r;
  }

  const { getDb } = await loadSqliteDb();
  const db = getDb();
  if (status === "void") {
    db.prepare(
      `UPDATE cash_allocations SET
         status='void', spent_on=NULL, void_reason=?, updated_at=datetime('now')
       WHERE id=?`
    ).run(cleanReason, id);
  } else if (status === "spent") {
    // Alasan pembatalan sebelumnya tidak dihapus: tetap menjadi riwayat.
    db.prepare(
      `UPDATE cash_allocations SET
         status='spent', spent_on=?, updated_at=datetime('now')
       WHERE id=?`
    ).run(cleanSpentOn, id);
  } else {
    db.prepare(
      `UPDATE cash_allocations SET
         status='allocated', spent_on=NULL, updated_at=datetime('now')
       WHERE id=?`
    ).run(id);
  }
  revalidateCashAllocation();
  return ok(
    status === "void"
      ? "Penggunaan dana dibatalkan dan tidak dihitung lagi."
      : status === "spent"
        ? "Dana ditandai sudah digunakan."
        : existing.status === "void"
          ? "Catatan diaktifkan kembali sebagai alokasi. Riwayat pembatalan tetap tersimpan."
          : "Dana dikembalikan menjadi alokasi.",
    { id }
  );
}

// ---------- Panitia: realokasi resmi Infaq umum <-> acara ----------

type CashReallocationFormResult =
  | { ok: true; value: { fromEventId: number | null; toEventId: number | null; amount: number; reallocatedOn: string; reason: string; recordedBy: string; approvedBy: string } }
  | { ok: false; error: string };

/**
 * Realokasi hanya antara infaq umum dan SATU acara. Tidak mengubah donasi,
 * tidak menjadi penerimaan baru, dan tidak bisa dilakukan acara ke acara.
 */
async function readCashReallocationForm(formData: FormData): Promise<CashReallocationFormResult> {
  const amount = parseRupiah(formData.get("amount"));
  if (amount == null) {
    return { ok: false, error: "Nominal tidak valid. Tulis rupiah bulat, mis. 150000 atau 1.500.000." };
  }
  const reallocatedOn = String(formData.get("reallocated_on") || "").trim();
  if (!isDateOnly(reallocatedOn)) return { ok: false, error: "Tanggal realokasi tidak valid." };

  const eventId = Number(String(formData.get("event_id") || "").trim());
  if (!validId(eventId)) return { ok: false, error: "Pilih acara untuk realokasi." };
  const event = await getEventById(eventId);
  if (!event) return { ok: false, error: "Acara tidak ditemukan. Muat ulang halaman." };

  const direction = String(formData.get("direction") || "to_event");
  if (direction !== "to_event" && direction !== "to_general") {
    return { ok: false, error: "Arah realokasi tidak valid." };
  }
  const reason = String(formData.get("reason") || "").trim().slice(0, 300);
  if (!reason) return { ok: false, error: "Alasan realokasi wajib diisi agar dapat dipertanggungjawabkan." };
  const recordedBy = String(formData.get("recorded_by") || "").trim().slice(0, 120);
  if (!recordedBy) return { ok: false, error: "Nama pencatat wajib diisi." };
  const approvedBy = String(formData.get("approved_by") || "").trim().slice(0, 120);
  if (!approvedBy) return { ok: false, error: "Nama penyetuju realokasi wajib diisi." };

  return {
    ok: true,
    value: {
      fromEventId: direction === "to_event" ? null : eventId,
      toEventId: direction === "to_event" ? eventId : null,
      amount,
      reallocatedOn,
      reason,
      recordedBy,
      approvedBy,
    },
  };
}

function revalidateCashReallocation() {
  revalidatePath("/panitia/infaq-dana");
  revalidatePath("/panitia/infaq-dana/rekap");
  revalidateAll();
}

export async function createCashReallocationAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  const parsed = await readCashReallocationForm(formData);
  if (!parsed.ok) return fail(parsed.error);
  const p = parsed.value;
  // Realokasi memindahkan dana yang benar-benar tersedia, bukan dana yang
  // sudah disisihkan untuk penggunaan. Pemeriksaan ini menjaga saldo sumber
  // tidak menjadi negatif karena salah nominal.
  const sourceScope = p.fromEventId == null ? "general" : p.fromEventId;
  const [sourceDonations, sourceAllocations, sourceReallocations] = await Promise.all([
    getCashDonations(p.fromEventId),
    getCashAllocations(p.fromEventId),
    getCashReallocations(p.fromEventId),
  ]);
  const source = summarizeCashRecap(
    sourceDonations,
    sourceAllocations,
    sourceReallocations,
    sourceScope
  );
  if (p.amount > source.unallocatedBalance) {
    return fail("Dana yang belum dialokasikan pada cakupan sumber tidak cukup untuk realokasi ini.");
  }
  if (p.toEventId === null && p.amount > source.returnableGeneralSupportTotal) {
    return fail(
      "Pengembalian ke Infaq umum hanya boleh berasal dari bantuan Infaq umum yang belum terpakai. " +
      "Donasi yang sejak awal dikhususkan untuk acara tidak dapat dipindahkan tanpa persetujuan donatur."
    );
  }

  if (isSupabaseConfigured()) {
    const r = await sbCreateCashReallocation(p);
    if (r.ok) revalidateCashReallocation();
    return r;
  }

  const { getDb } = await loadSqliteDb();
  const res = getDb()
    .prepare(
      `INSERT INTO cash_reallocations
       (from_event_id, to_event_id, amount, reallocated_on, reason, recorded_by, approved_by, status)
       VALUES (?,?,?,?,?,?,?, 'posted')`
    )
    .run(
      p.fromEventId,
      p.toEventId,
      p.amount,
      p.reallocatedOn,
      p.reason,
      p.recordedBy,
      p.approvedBy
    );
  const id = Number(res.lastInsertRowid);
  revalidateCashReallocation();
  return ok("Realokasi dana tercatat.", { id });
}

export async function voidCashReallocationAction(
  id: number,
  reason: string,
  actor: string
): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  if (!validId(id)) return fail("Catatan realokasi tidak valid.");
  const existing = await getCashReallocationById(id);
  if (!existing) return fail("Catatan realokasi sudah tidak ada. Muat ulang halaman.");
  if (existing.status === "void") return fail("Realokasi ini sudah dibatalkan.");
  const cleanReason = String(reason || "").trim().slice(0, 300);
  const cleanActor = String(actor || "").trim().slice(0, 120);
  if (!cleanReason) return fail("Alasan pembatalan wajib diisi.");
  if (!cleanActor) return fail("Nama pembatal wajib diisi.");

  if (isSupabaseConfigured()) {
    const r = await sbVoidCashReallocation(id, cleanReason, cleanActor);
    if (r.ok) revalidateCashReallocation();
    return r;
  }

  const { getDb } = await loadSqliteDb();
  getDb()
    .prepare(
      `UPDATE cash_reallocations SET
         status='void', void_reason=?, voided_by=?, voided_at=datetime('now'), updated_at=datetime('now')
       WHERE id=? AND status='posted'`
    )
    .run(cleanReason, cleanActor, id);
  revalidateCashReallocation();
  return ok("Realokasi dibatalkan dan tidak dihitung lagi.", { id });
}

function photoActionError(e: unknown): ActionResult {
  console.error("photoAction", e);
  const msg = e instanceof Error ? e.message : String(e);
  if (/binding r2|bucket/i.test(msg)) {
    return fail("Penyimpanan foto belum siap. Hubungi pengelola untuk memasang R2 bucket `liqo` (binding `Lelang`).");
  }
  if (/size|large|payload|entity|too big/i.test(msg)) {
    return fail("Foto terlalu besar. Maksimal 5 MB.");
  }
  return fail(`Gagal memproses foto: ${msg.slice(0, 140)}. Gunakan JPG/PNG/WebP yang valid, maks. 5 MB.`);
}

export async function uploadPhotoAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  const eventId = Number(formData.get("event_id"));
  const caption = String(formData.get("caption") || "").trim().slice(0, 500);
  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) return fail("Pilih file foto terlebih dahulu.");
  const invalid = validatePhotoFile(file);
  if (invalid) return fail(invalid);
  const event = await getEventById(eventId);
  if (!event) return fail("Kegiatan tidak ditemukan.");

  try {
    const { bytes, mime, ext, note } = await processPhotoInput(file, formData.get("client_compressed") === "1");
    const filePath = await storePhotoBytes(String(eventId), bytes, mime, ext);
    if (isSupabaseConfigured()) {
      const r = await sbInsertPhoto(eventId, caption, filePath);
      revalidateAll();
      return r;
    }
    const { getDb } = await loadSqliteDb();
    getDb().prepare("INSERT INTO photos (event_id,file_path,caption) VALUES (?,?,?)").run(eventId, filePath, caption);
    revalidateAll();
    return ok(`Foto diupload${note} (${Math.round(bytes.length / 1024)} KB).`);
  } catch (e) {
    return photoActionError(e);
  }
}

/** Edit foto: ubah keterangan dan/atau ganti file foto (opsional). */
export async function updatePhotoAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  const id = Number(formData.get("id"));
  const caption = String(formData.get("caption") || "").trim().slice(0, 500);
  const file = formData.get("photo");
  const hasNewFile = file instanceof File && file.size > 0;
  if (hasNewFile) {
    const invalid = validatePhotoFile(file);
    if (invalid) return fail(invalid);
  }

  try {
    // Baca foto lama untuk event_id (kunci R2) & pembersihan file lama.
    let existing: { event_id: number; file_path: string } | null;
    if (isSupabaseConfigured()) {
      existing = await sbGetPhotoMeta(id);
    } else {
      const { getDb } = await loadSqliteDb();
      existing = (getDb().prepare("SELECT event_id, file_path FROM photos WHERE id=?").get(id) as { event_id: number; file_path: string } | undefined) ?? null;
    }
    if (!existing) return fail("Foto tidak ditemukan.");

    let newPath: string | undefined;
    if (hasNewFile) {
      const { bytes, mime, ext } = await processPhotoInput(file, formData.get("client_compressed") === "1");
      newPath = await storePhotoBytes(String(existing.event_id), bytes, mime, ext);
    }

    if (isSupabaseConfigured()) {
      const r = await sbUpdatePhoto(id, caption, newPath);
      revalidateAll();
      return r;
    }
    const { getDb } = await loadSqliteDb();
    const db = getDb();
    if (newPath) {
      // Hapus file lama di filesystem preview bila ada.
      if (existing.file_path.startsWith("/api/uploads/")) {
        const fs = await import("node:fs");
        const path = await import("node:path");
        const p = path.join(process.cwd(), "data", "uploads", path.basename(existing.file_path));
        if (fs.existsSync(p)) fs.unlinkSync(p);
      }
      db.prepare("UPDATE photos SET caption=?, file_path=? WHERE id=?").run(caption, newPath, id);
    } else {
      db.prepare("UPDATE photos SET caption=? WHERE id=?").run(caption, id);
    }
    revalidateAll();
    return ok(newPath ? "Foto & keterangan diperbarui." : "Keterangan foto diperbarui.");
  } catch (e) {
    return photoActionError(e);
  }
}

export async function deletePhotoAction(id: number): Promise<ActionResult> {
  if (!(await guard())) return fail("Sesi panitia berakhir. Silakan login ulang.");
  if (!validId(id)) return fail("Foto tidak valid. Muat ulang halaman lalu coba lagi.");
  if (isSupabaseConfigured()) {
    const r = await sbDeletePhoto(id);
    revalidateAll();
    return r;
  }

  const { getDb } = await loadSqliteDb();
  const fs = await import("node:fs");
  const path = await import("node:path");
  const db = getDb();
  const photo = db.prepare("SELECT * FROM photos WHERE id=?").get(id) as { file_path: string } | undefined;
  if (!photo) return fail("Foto sudah tidak ada. Muat ulang halaman.");
  if (photo.file_path.startsWith("/api/uploads/")) {
    const uploadDir = path.join(process.cwd(), "data", "uploads");
    const p = path.join(uploadDir, path.basename(photo.file_path));
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
  db.prepare("DELETE FROM photos WHERE id=?").run(id);
  revalidateAll();
  return ok("Foto dihapus.");
}
