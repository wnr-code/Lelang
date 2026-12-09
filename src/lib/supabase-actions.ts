// Implementasi mutasi (write) lapisan data Supabase/PostgreSQL + Storage.
// Dipanggil oleh actions.ts bila isSupabaseConfigured() true.
// revalidatePath tetap ditangani di actions.ts (Next.js).
import { getSupabase, throwIfError, TABLES, PHOTO_BUCKET } from "./supabase";
import { newTrackCode, newProposalCode, slugify } from "./auth";
import { mapPhoto } from "./mappers";
import { parseTargetQty as parseQty } from "./qty";
import { wibToday } from "./infaq-dana";
import { eventThanksAt } from "./event-time";
import { normalizeEventType, type EventType } from "./event-type";
import type { EventStatus, CashDonationMethod } from "./types";

type Res = { ok: true; message?: string; code?: string; id?: number } | { ok: false; error: string };
const ok = (message?: string, extra?: { code?: string; id?: number }): Res => ({ ok: true, message, ...extra });
const fail = (error: string): Res => ({ ok: false, error });

function nowISO(): string {
  return new Date().toISOString();
}

// ---------- Publik ----------

export async function sbSubmitHelp(p: {
  eventId: number;
  itemId: number;
  nickname: string;
  qty: number | null;
  label: string;
  message: string;
  contact: string;
  unit: string;
  availability: string;
  publicName: string;
  showPublic: boolean;
}): Promise<Res> {
  const sb = getSupabase();
  let code = newTrackCode();
  for (let i = 0; i < 8; i++) {
    const { data, error } = await sb.from(TABLES.submissions).select("id").eq("track_code", code).maybeSingle();
    throwIfError(error, "submitHelp(cek kode)");
    if (!data) break;
    code = newTrackCode();
  }
  const { data, error } = await sb
    .from(TABLES.submissions)
    .insert({
      event_id: p.eventId,
      item_id: p.itemId,
      nickname: p.nickname,
      qty: p.qty,
      qty_label: p.label,
      unit: p.unit,
      availability: p.availability,
      message: p.message,
      contact: p.contact,
      public_name: p.publicName,
      show_public: p.showPublic,
      status: "pending",
      track_code: code,
    })
    .select("id")
    .single();
  throwIfError(error, "submitHelp");
  return ok("Pengajuan terkirim! Simpan kode lacakmu.", { code, id: Number(data!.id) });
}

// ---------- Kegiatan ----------

export async function sbCreateEvent(p: {
  title: string;
  description: string;
  eventType: EventType;
  eventDate: string;
  endDate: string;
  location: string;
  eventTime: string | null;
  autoThanks: boolean;
}): Promise<Res> {
  const sb = getSupabase();
  let slug = slugify(p.title);
  for (let i = 0; i < 8; i++) {
    const { data, error } = await sb.from(TABLES.events).select("id").eq("slug", slug).maybeSingle();
    throwIfError(error, "createEvent(cek slug)");
    if (!data) break;
    slug = `${slugify(p.title)}-${Math.random().toString(16).slice(2, 6)}`;
  }
  const { data, error } = await sb
    .from(TABLES.events)
    .insert({
      slug,
      title: p.title,
      description: p.description,
      event_type: p.eventType,
      event_date: p.eventDate || null,
      event_time: p.eventTime,
      end_date: p.endDate || null,
      auto_thanks: p.autoThanks,
      location: p.location,
      status: "draft",
    })
    .select("id")
    .single();
  throwIfError(error, "createEvent");
  return ok("Kegiatan dibuat sebagai draft.", { id: Number(data!.id) });
}

export async function sbUpdateEvent(p: {
  id: number;
  title: string;
  description: string;
  eventType: EventType;
  eventDate: string;
  endDate: string;
  location: string;
  eventTime: string | null;
  autoThanks: boolean;
  scheduledFor: string | null;
  resetReminders: boolean;
}): Promise<Res> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from(TABLES.events)
    .update({
      title: p.title,
      description: p.description,
      event_type: p.eventType,
      event_date: p.eventDate || null,
      event_time: p.eventTime,
      end_date: p.endDate || null,
      auto_thanks: p.autoThanks,
      location: p.location,
    })
    .eq("id", p.id)
    .select("id");
  throwIfError(error, "updateEvent");
  if (!data || data.length === 0) return fail("Kegiatan sudah tidak ada. Muat ulang halaman.");

  if (p.resetReminders) {
    const { error: reminderError } = await sb.from(TABLES.push_reminders).delete().eq("event_id", p.id);
    throwIfError(reminderError, "updateEvent(reset reminders)");
  }
  const { error: jobError } = await sb
    .from(TABLES.event_thank_jobs)
    .update({ scheduled_for: p.scheduledFor, status: p.autoThanks ? "pending" : "disabled", updated_at: nowISO() })
    .eq("event_id", p.id)
    .neq("status", "sent");
  throwIfError(jobError, "updateEvent(thank schedule)");
  return ok("Kegiatan diperbarui.");
}

export async function sbSetEventStatus(id: number, status: string): Promise<Res> {
  const sb = getSupabase();
  const { data: event, error: readError } = await sb.from(TABLES.events)
    .select("event_type,event_date,end_date,auto_thanks,status,completed_at")
    .eq("id", id)
    .maybeSingle();
  throwIfError(readError, "setEventStatus(baca)");
  if (!event) return fail("Kegiatan sudah tidak ada. Muat ulang halaman.");

  const now = nowISO();
  const completedAt = status === "completed"
    ? (event.status === "completed" ? (event.completed_at ? String(event.completed_at) : now) : now)
    : status === "archived"
      ? (event.completed_at ? String(event.completed_at) : now)
      : null;
  const { data: updated, error: updateError } = await sb.from(TABLES.events)
    .update({ status, completed_at: completedAt })
    .eq("id", id)
    .select("id");
  throwIfError(updateError, "setEventStatus");
  if (!updated?.length) return fail("Kegiatan sudah tidak ada. Muat ulang halaman.");

  const eventType = normalizeEventType(event.event_type);
  if (eventType === "pembangunan") {
    const scheduledFor = eventThanksAt({
      event_date: event.event_date == null ? null : String(event.event_date),
      end_date: event.end_date == null ? null : String(event.end_date),
      event_type: eventType,
      status: status as EventStatus,
      completed_at: completedAt,
    })?.toISOString() ?? null;
    const jobStatus = event.auto_thanks === false || event.auto_thanks === 0 ? "disabled" : "pending";
    const { error: jobError } = await sb.from(TABLES.event_thank_jobs)
      .update({ scheduled_for: scheduledFor, status: jobStatus, updated_at: nowISO() })
      .eq("event_id", id)
      .neq("status", "sent");
    throwIfError(jobError, "setEventStatus(thank schedule)");
  }
  return ok("Status kegiatan diperbarui.");
}

export async function sbDeleteEvent(id: number): Promise<Res> {
  const { data, error } = await getSupabase().from(TABLES.events).delete().eq("id", id).select("id");
  throwIfError(error, "deleteEvent");
  if (!data || data.length === 0) return fail("Kegiatan sudah tidak ada. Muat ulang halaman.");
  return ok("Kegiatan dihapus.");
}

// ---------- Item ----------

export async function sbAddItem(p: {
  eventId: number;
  name: string;
  targetQty: number | null;
  targetLabel: string;
  unit: string;
  note: string;
  kind: "barang" | "tenaga";
  category: "sembako" | "barang" | "tenaga" | "lainnya";
}): Promise<Res> {
  const sb = getSupabase();
  const { data: maxRow, error: maxErr } = await sb
    .from(TABLES.items)
    .select("sort_order")
    .eq("event_id", p.eventId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  throwIfError(maxErr, "addItem(max sort)");
  const nextSort = (maxRow?.sort_order != null ? Number(maxRow.sort_order) : 0) + 1;
  const { error } = await sb.from(TABLES.items).insert({
    event_id: p.eventId,
    name: p.name,
    target_qty: p.targetQty,
    target_label: p.targetLabel,
    unit: p.unit,
    note: p.note,
    sort_order: nextSort,
    kind: p.kind,
    category: p.category,
  });
  throwIfError(error, "addItem");
  return ok(p.kind === "tenaga" ? "Kebutuhan tenaga ditambahkan." : "Item kebutuhan ditambahkan.");
}

export async function sbUpdateItem(p: {
  id: number;
  name: string;
  targetQty: number | null;
  targetLabel: string;
  unit: string;
  note: string;
  kind: "barang" | "tenaga";
  category: "sembako" | "barang" | "tenaga" | "lainnya";
}): Promise<Res> {
  const { error } = await getSupabase()
    .from(TABLES.items)
    .update({ name: p.name, target_qty: p.targetQty, target_label: p.targetLabel, unit: p.unit, note: p.note, kind: p.kind, category: p.category })
    .eq("id", p.id);
  throwIfError(error, "updateItem");
  return ok("Item diperbarui.");
}

export async function sbToggleItemOpen(id: number, isOpen: boolean): Promise<Res> {
  const { error } = await getSupabase().from(TABLES.items).update({ is_open: isOpen }).eq("id", id);
  throwIfError(error, "toggleItemOpen");
  return ok(isOpen ? "Item dibuka kembali." : "Item ditandai terpenuhi.");
}

export async function sbDeleteItem(id: number): Promise<Res> {
  const { error } = await getSupabase().from(TABLES.items).delete().eq("id", id);
  if (error && error.message.includes("Infaq Dana")) {
    return fail("Masih ada catatan penyerahan tertaut ke Infaq Dana. Lepas tautan dengan alasan dari panel Barang sebelum menghapus kebutuhan.");
  }
  throwIfError(error, "deleteItem");
  return ok("Item dihapus.");
}

// Keputusan pengajuan & penerimaan kini ditangani atomik oleh RPC
// `panitia_submission_transition` / `panitia_delete_fulfillment`
// (lihat src/lib/submission-mutations.ts). Tidak ada mutasi multi-langkah di sini.

// ---------- Barang & penanggung jawab ----------

export async function sbAddFulfillment(p: {
  itemId: number;
  personName: string;
  qty: number | null;
  label: string;
  note: string;
  cashAllocationId?: number | null;
  publicName: string;
  showPublic: boolean;
}): Promise<Res> {
  const { error } = await getSupabase().from(TABLES.fulfillments).insert({
    item_id: p.itemId,
    person_name: p.personName,
    qty: p.qty,
    qty_label: p.label,
    note: p.note,
    cash_allocation_id: p.cashAllocationId ?? null,
    public_name: p.publicName,
    show_public: p.showPublic,
  });
  throwIfError(error, "addFulfillment");
  return ok("Data barang ditambahkan.");
}

/** Lepas tautan beserta alasan audit secara atomik; nominal uang tidak berpindah. */
export async function sbUnlinkCashAllocation(fulfillmentId: number, reason: string): Promise<Res> {
  const { data, error } = await getSupabase().rpc("panitia_unlink_cash_allocation", {
    p_fulfillment_id: fulfillmentId,
    p_reason: reason,
  });
  throwIfError(error, "unlinkCashAllocation");
  const r = data as { ok?: boolean; error?: string; message?: string; allocation_id?: number } | null;
  if (!r?.ok) return fail(r?.error || "Gagal melepas tautan alokasi.");
  return ok(r.message || "Tautan alokasi dilepas.", { id: Number(r.allocation_id) || undefined });
}
export async function sbSetFulfillmentQty(id: number, qty: number): Promise<Res> {
  const sb = getSupabase();
  const { data, error } = await sb.from(TABLES.fulfillments)
    .update({ qty })
    .eq("id", id)
    .eq("received", true)
    .select("id");
  throwIfError(error, "setFulfillmentQty");
  if (!data || data.length === 0) {
    return fail("Jumlah nyata hanya dapat dicatat setelah penyerahan ditandai diterima fisik; catatan mungkin sudah dihapus.");
  }
  return ok("Jumlah dicatat. Progres diperbarui.");
}

export async function sbSetPic(itemId: number, fulfillmentId: number): Promise<Res> {
  const sb = getSupabase();
  // Periksa kepemilikan dulu: jangan menghapus PJ lama bila target keliru.
  const { data: target, error: readErr } = await sb
    .from(TABLES.fulfillments)
    .select("id, item_id, person_name")
    .eq("id", fulfillmentId)
    .maybeSingle();
  throwIfError(readErr, "setPic(baca)");
  if (!target) return fail("Catatan donatur sudah tidak ada. Muat ulang halaman.");
  if (Number((target as { item_id: number }).item_id) !== itemId) {
    return fail("Catatan donatur ini bukan milik kebutuhan tersebut. Muat ulang halaman.");
  }
  const { error: e1 } = await sb.from(TABLES.fulfillments).update({ is_pic: false }).eq("item_id", itemId);
  throwIfError(e1, "setPic(reset)");
  const { error: e2 } = await sb.from(TABLES.fulfillments).update({ is_pic: true }).eq("id", fulfillmentId).eq("item_id", itemId);
  throwIfError(e2, "setPic");
  return ok(`${String((target as { person_name?: string }).person_name ?? "Donatur")} ditetapkan sebagai PJ (Penanggung Jawab).`);
}

// ---------- Surplus ----------

export async function sbAddSurplus(p: {
  eventId: number;
  itemId: number | null;
  itemName: string;
  qty: number | null;
  qtyLabel: string;
  condition: string;
  decision: string;
  decisionNote: string;
  picName: string;
  outcome: string;
}): Promise<Res> {
  const { error } = await getSupabase().from(TABLES.surplus).insert({
    event_id: p.eventId,
    item_id: p.itemId,
    item_name: p.itemName,
    qty: p.qty,
    qty_label: p.qtyLabel,
    condition: p.condition,
    decision: p.decision,
    decision_note: p.decisionNote,
    pic_name: p.picName,
    outcome: p.outcome,
    resolved_at: p.outcome ? nowISO() : null,
  });
  throwIfError(error, "addSurplus");
  return ok("Catatan sisa barang disimpan. Riwayat tidak akan hilang.");
}

export async function sbUpdateSurplus(p: {
  id: number;
  decision: string;
  decisionNote: string;
  picName: string;
  outcome: string;
}): Promise<Res> {
  const { data, error } = await getSupabase()
    .from(TABLES.surplus)
    .update({
      decision: p.decision,
      decision_note: p.decisionNote,
      pic_name: p.picName,
      outcome: p.outcome,
      resolved_at: p.outcome ? nowISO() : null,
    })
    .eq("id", p.id)
    .select("id");
  throwIfError(error, "updateSurplus");
  if (!data || data.length === 0) return fail("Catatan sisa sudah tidak ada. Muat ulang halaman.");
  return ok("Keputusan sisa barang diperbarui.");
}

export async function sbDeleteSurplus(id: number): Promise<Res> {
  const { data, error } = await getSupabase().from(TABLES.surplus).delete().eq("id", id).select("id");
  throwIfError(error, "deleteSurplus");
  if (!data || data.length === 0) return fail("Catatan sisa sudah tidak ada. Muat ulang halaman.");
  return ok("Catatan dihapus.");
}

// ---------- Foto (metadata di Supabase; bytes di R2 / filesystem) ----------

export async function sbInsertPhoto(eventId: number, caption: string, filePath: string): Promise<Res> {
  const { error } = await getSupabase()
    .from(TABLES.photos)
    .insert({ event_id: eventId, file_path: filePath, caption });
  throwIfError(error, "insertPhoto(db)");
  return ok("Foto tersimpan.");
}

/** Hapus objek foto tersimpan (R2 di Worker, atau Supabase Storage legacy). */
async function removeStoredPhotoObject(filePath: string): Promise<void> {
  if (filePath.startsWith("/api/foto/")) {
    const { isWorkerd, deletePhotoObject } = await import("./storage");
    if (isWorkerd()) await deletePhotoObject(filePath.slice("/api/foto/".length));
  } else {
    const marker = `/object/public/${PHOTO_BUCKET}/`;
    const idx = filePath.indexOf(marker);
    if (idx >= 0) await getSupabase().storage.from(PHOTO_BUCKET).remove([filePath.slice(idx + marker.length)]);
  }
}

export async function sbGetPhotoMeta(id: number): Promise<{ event_id: number; file_path: string } | null> {
  const { data, error } = await getSupabase().from(TABLES.photos).select("event_id,file_path").eq("id", id).maybeSingle();
  throwIfError(error, "getPhotoMeta");
  return data ? { event_id: Number(data.event_id), file_path: String(data.file_path) } : null;
}

export async function sbUpdatePhoto(id: number, caption: string, filePath?: string): Promise<Res> {
  const sb = getSupabase();
  const { data, error } = await sb.from(TABLES.photos).select("*").eq("id", id).maybeSingle();
  throwIfError(error, "updatePhoto(baca)");
  if (!data) return fail("Foto tidak ditemukan.");
  const old = mapPhoto(data);
  const update: Record<string, unknown> = { caption };
  if (filePath && filePath !== old.file_path) {
    await removeStoredPhotoObject(old.file_path);
    update.file_path = filePath;
  }
  const { error: upErr } = await sb.from(TABLES.photos).update(update).eq("id", id);
  throwIfError(upErr, "updatePhoto");
  return ok("Foto diperbarui.");
}

export async function sbDeletePhoto(id: number): Promise<Res> {
  const sb = getSupabase();
  const { data, error } = await sb.from(TABLES.photos).select("*").eq("id", id).maybeSingle();
  throwIfError(error, "deletePhoto(baca)");
  if (data) await removeStoredPhotoObject(mapPhoto(data).file_path);
  if (!data) return fail("Foto sudah tidak ada. Muat ulang halaman.");
  const { error: delErr } = await sb.from(TABLES.photos).delete().eq("id", id);
  throwIfError(delErr, "deletePhoto");
  return ok("Foto dihapus.");
}

// ---------- Usulan item baru (proposal) ----------

export async function sbSubmitProposal(p: {
  eventId: number;
  name: string;
  qty: number | null;
  qtyLabel: string;
  unit: string;
  category: "sembako" | "barang" | "tenaga" | "lainnya";
  nickname: string;
  contact: string;
  note: string;
}): Promise<Res> {
  const sb = getSupabase();
  let code = newProposalCode();
  for (let i = 0; i < 8; i++) {
    const { data, error } = await sb.from(TABLES.item_proposals).select("id").eq("track_code", code).maybeSingle();
    throwIfError(error, "submitProposal(cek kode)");
    if (!data) break;
    code = newProposalCode();
  }
  const { data, error } = await sb
    .from(TABLES.item_proposals)
    .insert({
      event_id: p.eventId,
      name: p.name,
      qty: p.qty,
      qty_label: p.qtyLabel,
      unit: p.unit,
      category: p.category,
      nickname: p.nickname,
      contact: p.contact,
      note: p.note,
      status: "pending",
      track_code: code,
    })
    .select("id")
    .single();
  throwIfError(error, "submitProposal");
  return ok("Usulan terkirim! Menunggu persetujuan panitia.", { code, id: Number(data!.id) });
}

export async function sbUpdateProposal(p: {
  id: number;
  name: string;
  qty: number | null;
  qtyLabel: string;
  unit: string;
  category: "sembako" | "barang" | "tenaga" | "lainnya";
  note: string;
}): Promise<Res> {
  const { data, error } = await getSupabase()
    .from(TABLES.item_proposals)
    .update({ name: p.name, qty: p.qty, qty_label: p.qtyLabel, unit: p.unit, category: p.category, note: p.note })
    .eq("id", p.id)
    .select("id");
  throwIfError(error, "updateProposal");
  if (!data || data.length === 0) return fail("Usulan sudah tidak ada. Muat ulang halaman.");
  return ok("Usulan diperbarui.");
}

export async function sbDecideProposal(p: {
  id: number;
  decision: "approved" | "rejected";
  note: string;
  name?: string;
  targetLabel?: string;
  unit?: string;
  category?: "sembako" | "barang" | "tenaga" | "lainnya";
  noteItem?: string;
}): Promise<Res> {
  const sb = getSupabase();
  const { data: prop, error } = await sb.from(TABLES.item_proposals).select("*").eq("id", p.id).maybeSingle();
  throwIfError(error, "decideProposal(baca)");
  if (!prop) return fail("Usulan tidak ditemukan.");
  const row = prop as Record<string, unknown>;
  if (row.status !== "pending") return fail("Usulan ini sudah diputuskan sebelumnya.");

  let approvedItemId: number | null = null;
  if (p.decision === "approved") {
    const category = (p.category ?? String(row.category)) as "sembako" | "barang" | "tenaga" | "lainnya";
    const kind = category === "tenaga" ? "tenaga" : "barang";
    const name = (p.name ?? String(row.name)).slice(0, 100);
    const unit = (p.unit ?? String(row.unit ?? "")).slice(0, 30);
    const qtyLabel = String(row.qty_label ?? "");
    const qty = row.qty == null ? null : Number(row.qty);
    const targetLabel = (p.targetLabel ?? (qtyLabel || (qty != null ? `${qty}${unit ? " " + unit : ""}` : "Secukupnya"))).slice(0, 80);
    const targetQty = parseTargetQtyServer(targetLabel);
    const itemRes = await sbAddItem({
      eventId: Number(row.event_id),
      name,
      targetQty,
      targetLabel,
      unit,
      note: (p.noteItem ?? String(row.note ?? "")).slice(0, 1000),
      kind,
      category,
    });
    if (!itemRes.ok) return itemRes;
    approvedItemId = itemRes.id ?? null;
  }
  // Syarat status masih pending: dua panitia yang menekan bersamaan tidak boleh
  // sama-sama membuat item. Yang kalah harus menarik kembali item buatannya.
  const { data: decided, error: upErr } = await sb
    .from(TABLES.item_proposals)
    .update({ status: p.decision, decided_at: nowISO(), decision_note: p.note.slice(0, 300), approved_item_id: approvedItemId })
    .eq("id", p.id)
    .eq("status", "pending")
    .select("id");
  throwIfError(upErr, "decideProposal");
  if (!decided || decided.length === 0) {
    if (approvedItemId != null) {
      const { error: undoErr } = await sb.from(TABLES.items).delete().eq("id", approvedItemId);
      throwIfError(undoErr, "decideProposal(batalkan item ganda)");
    }
    return fail("Usulan ini sudah diputuskan sebelumnya.");
  }
  return ok(p.decision === "approved" ? "Usulan disetujui & menjadi kebutuhan resmi." : "Usulan ditolak.", { id: approvedItemId ?? undefined });
}

function parseTargetQtyServer(targetLabel: string): number | null {
  return parseQty(targetLabel);
}

export async function sbSetPanitiaWa(wa: string): Promise<Res> {
  const { error } = await getSupabase().from(TABLES.app_settings).upsert({ key: "panitia_wa", value: wa });
  throwIfError(error, "setPanitiaWa");
  return ok("Nomor WhatsApp panitia disimpan.");
}

export async function sbCreateAnnouncement(title: string, body: string, imagePath = ""): Promise<Res> {
  const { data, error } = await getSupabase().from(TABLES.announcements).insert({ title, body, image_path: imagePath }).select("id").single();
  throwIfError(error, "createAnnouncement");
  return ok("Informasi diterbitkan ke publik.", { id: data ? Number(data.id) : undefined });
}

export async function sbUpdateAnnouncement(id: number, title: string, body: string, imagePath?: string): Promise<Res> {
  const update: Record<string, unknown> = { title, body, updated_at: nowISO() };
  if (imagePath !== undefined) update.image_path = imagePath;
  const { error } = await getSupabase().from(TABLES.announcements).update(update).eq("id", id);
  throwIfError(error, "updateAnnouncement");
  return ok("Informasi diperbarui.");
}

export async function sbDeleteAnnouncement(id: number): Promise<Res> {
  const { data, error } = await getSupabase().from(TABLES.announcements).delete().eq("id", id).select("id");
  throwIfError(error, "deleteAnnouncement");
  if (!data || data.length === 0) return fail("Informasi sudah tidak ada. Muat ulang halaman.");
  return ok("Informasi dihapus.");
}

// ---------- Infaq Dana manual ----------

export type CashDonationInput = {
  eventId: number | null;
  donorName: string;
  publicName: string;
  showPublic: boolean;
  amount: number;
  donatedOn: string;
  paymentMethod: CashDonationMethod;
  bank: string;
  reference: string;
  purpose: string;
  note: string;
};

export async function sbCreateCashDonation(p: CashDonationInput): Promise<Res> {
  const { data, error } = await getSupabase()
    .from(TABLES.cash_donations)
    .insert({
      event_id: p.eventId,
      donor_name: p.donorName,
      public_name: p.publicName,
      show_public: p.showPublic,
      amount: p.amount,
      donated_on: p.donatedOn,
      payment_method: p.paymentMethod,
      bank: p.bank,
      reference: p.reference,
      purpose: p.purpose,
      note: p.note,
      status: "verified",
    })
    .select("id")
    .single();
  throwIfError(error, "createCashDonation");
  return ok("Infaq dana tercatat dan sudah terverifikasi.", { id: Number(data!.id) });
}

export async function sbUpdateCashDonation(p: CashDonationInput & { id: number }): Promise<Res> {
  const { data, error } = await getSupabase()
    .from(TABLES.cash_donations)
    .update({
      event_id: p.eventId,
      donor_name: p.donorName,
      public_name: p.publicName,
      show_public: p.showPublic,
      amount: p.amount,
      donated_on: p.donatedOn,
      payment_method: p.paymentMethod,
      bank: p.bank,
      reference: p.reference,
      purpose: p.purpose,
      note: p.note,
      updated_at: nowISO(),
    })
    .eq("id", p.id)
    .select("id");
  throwIfError(error, "updateCashDonation");
  if (!data || data.length === 0) return fail("Catatan infaq dana sudah tidak ada. Muat ulang halaman.");
  return ok("Catatan infaq dana diperbarui.", { id: p.id });
}

export async function sbSetCashDonationStatus(
  id: number,
  status: "verified" | "void",
  reason: string
): Promise<Res> {
  const patch: Record<string, unknown> = {
    status,
    updated_at: nowISO(),
  };
  // Alasan pembatalan adalah riwayat. Saat diaktifkan kembali, alasan lama
  // tidak dihapus agar pemeriksaan tetap dapat menelusuri koreksi.
  if (status === "void") patch.void_reason = reason;
  let query = getSupabase()
    .from(TABLES.cash_donations)
    .update(patch)
    .eq("id", id);
  if (status === "verified") query = query.eq("status", "void");
  const { data, error } = await query.select("id");
  throwIfError(error, "setCashDonationStatus");
  if (!data || data.length === 0) {
    return fail(status === "void" ? "Catatan infaq dana sudah tidak ada." : "Catatan tidak sedang dibatalkan.");
  }
  return ok(status === "void" ? "Catatan dibatalkan dan tidak dihitung lagi." : "Catatan diaktifkan kembali. Riwayat pembatalan tetap tersimpan.", { id });
}

// ---------- Infaq Dana: penggunaan/alokasi uang keluar ----------

export type CashAllocationInput = {
  eventId: number | null;
  amount: number;
  allocatedOn: string;
  spentOn: string | null;
  purpose: string;
  recipient: string;
  note: string;
  status: "allocated" | "spent";
};

export async function sbCreateCashAllocation(p: CashAllocationInput): Promise<Res> {
  const { data, error } = await getSupabase()
    .from(TABLES.cash_allocations)
    .insert({
      event_id: p.eventId,
      amount: p.amount,
      allocated_on: p.allocatedOn,
      spent_on: p.status === "spent" ? p.spentOn : null,
      purpose: p.purpose,
      recipient: p.recipient,
      note: p.note,
      status: p.status,
    })
    .select("id")
    .single();
  throwIfError(error, "createCashAllocation");
  return ok("Penggunaan dana tercatat.", { id: Number(data!.id) });
}

export async function sbUpdateCashAllocation(p: CashAllocationInput & { id: number }): Promise<Res> {
  const { data, error } = await getSupabase()
    .from(TABLES.cash_allocations)
    .update({
      event_id: p.eventId,
      amount: p.amount,
      allocated_on: p.allocatedOn,
      spent_on: p.status === "spent" ? p.spentOn : null,
      purpose: p.purpose,
      recipient: p.recipient,
      note: p.note,
      status: p.status,
      updated_at: nowISO(),
    })
    .eq("id", p.id)
    .select("id");
  throwIfError(error, "updateCashAllocation");
  if (!data || data.length === 0) return fail("Catatan penggunaan dana sudah tidak ada. Muat ulang halaman.");
  return ok("Catatan penggunaan dana diperbarui.", { id: p.id });
}

export async function sbSetCashAllocationStatus(
  id: number,
  status: "allocated" | "spent" | "void",
  options: { reason?: string; spentOn?: string | null } = {}
): Promise<Res> {
  const patch: Record<string, unknown> = {
    status,
    updated_at: nowISO(),
  };
  if (status === "void") {
    patch.void_reason = options.reason ?? "Dibatalkan oleh panitia.";
    // Tanggal pemakaian lama tidak lagi relevan setelah catatan dibatalkan.
    // Samakan dengan jalur SQLite agar void tidak tampak seperti uang keluar.
    patch.spent_on = null;
  } else {
    // Jangan kosongkan void_reason: alasan pembatalan lama adalah riwayat.
    if (status === "spent") patch.spent_on = options.spentOn ?? wibToday();
    if (status === "allocated") patch.spent_on = null;
  }
  const { data, error } = await getSupabase()
    .from(TABLES.cash_allocations)
    .update(patch)
    .eq("id", id)
    .select("id");
  throwIfError(error, "setCashAllocationStatus");
  if (!data || data.length === 0) return fail("Catatan penggunaan dana sudah tidak ada. Muat ulang halaman.");
  return ok(
    status === "void"
      ? "Penggunaan dana dibatalkan dan tidak dihitung lagi."
      : status === "spent"
        ? "Dana ditandai sudah digunakan."
        : "Catatan diaktifkan kembali sebagai alokasi. Riwayat pembatalan tetap tersimpan.",
    { id }
  );
}

// ---------- Infaq Dana: realokasi resmi umum <-> acara ----------

export type CashReallocationInput = {
  fromEventId: number | null;
  toEventId: number | null;
  amount: number;
  reallocatedOn: string;
  reason: string;
  recordedBy: string;
  approvedBy: string;
};

export async function sbCreateCashReallocation(p: CashReallocationInput): Promise<Res> {
  const { data, error } = await getSupabase()
    .from(TABLES.cash_reallocations)
    .insert({
      from_event_id: p.fromEventId,
      to_event_id: p.toEventId,
      amount: p.amount,
      reallocated_on: p.reallocatedOn,
      reason: p.reason,
      recorded_by: p.recordedBy,
      approved_by: p.approvedBy,
      status: "posted",
    })
    .select("id")
    .single();
  throwIfError(error, "createCashReallocation");
  return ok("Realokasi dana tercatat.", { id: Number(data!.id) });
}

export async function sbVoidCashReallocation(
  id: number,
  reason: string,
  actor: string
): Promise<Res> {
  const { data, error } = await getSupabase()
    .from(TABLES.cash_reallocations)
    .update({
      status: "void",
      void_reason: reason,
      voided_by: actor,
      voided_at: nowISO(),
      updated_at: nowISO(),
    })
    .eq("id", id)
    .eq("status", "posted")
    .select("id");
  throwIfError(error, "voidCashReallocation");
  if (!data || data.length === 0) return fail("Realokasi sudah dibatalkan atau tidak ditemukan.");
  return ok("Realokasi dibatalkan dan tidak dihitung lagi.", { id });
}
