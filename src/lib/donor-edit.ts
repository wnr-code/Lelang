// Validasi & wording edit data donatur — satu sumber untuk SQLite, Supabase, dan uji.
//
// Kenapa perlu modul sendiri: menyunting satu catatan donatur bisa menyentuh DUA
// tabel (submissions = janji awal anggota, fulfillments = catatan panitia). Aturan
// sinkronnya harus sama persis di kedua backend, kalau tidak resi donatur dan
// kartu publik bisa menampilkan angka yang berbeda.
//
// Aturan inti (menjaga prinsip "janji != diterima"):
//  - Nama, kontak, dan item adalah identitas/rute -> selalu disinkronkan.
//  - Jumlah: SEBELUM diterima hanya ada satu angka (kesediaan), jadi ikut disinkronkan.
//    SESUDAH diterima, fulfillments.qty adalah jumlah terverifikasi panitia dan
//    TIDAK boleh ditimpa oleh perubahan janji awal.
import { parseTargetQty, guessUnit } from "./qty";
import { fmtQty } from "./item-status";
import { ANONYMOUS_PUBLIC_NAME } from "./public-name";

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

const MAX_NAME = 80;
const MAX_LABEL = 80;
const MAX_NOTE = 1000;
const MAX_UNIT = 30;
const MAX_AVAILABILITY = 150;
const MAX_MESSAGE = 2000;

export type FulfillmentPatch = {
  person_name: string;
  qty: number | null;
  qty_label: string;
  note: string;
  item_id: number;
};

export type SubmissionPatch = {
  nickname: string;
  qty: number | null;
  qty_label: string;
  unit: string;
  availability: string;
  message: string;
  contact: string;
};

function clean(v: unknown, max: number): string {
  return String(v ?? "").trim().slice(0, max);
}

/** Nomor WA valid bila 9-15 digit (sama seperti batas saat anggota mengajukan). */
export function validContact(raw: string): boolean {
  const d = raw.replace(/\D/g, "");
  return d.length >= 9 && d.length <= 15;
}

/**
 * Jumlah + label harus menghasilkan keterangan yang bisa dibaca.
 * Boleh tanpa angka ("Team Randegan", "Secukupnya") asal labelnya terisi.
 */
function parseQtyPair(
  qtyRaw: unknown,
  labelRaw: unknown,
  unit: string
): Parsed<{ qty: number | null; qty_label: string }> {
  const raw = String(qtyRaw ?? "").trim();
  let qty: number | null = null;
  if (raw) {
    qty = parseTargetQty(raw);
    if (qty == null || qty <= 0) {
      return { ok: false, error: "Jumlah harus lebih dari 0. Jika belum bisa dihitung, kosongkan angka dan isi keterangannya." };
    }
  }
  const label = clean(labelRaw, MAX_LABEL);
  if (qty == null && label && parseTargetQty(label) === 0) {
    return { ok: false, error: "Keterangan jumlah tidak boleh menyatakan 0. Isi bantuan yang benar-benar diserahkan." };
  }
  if (qty == null && !label) {
    return { ok: false, error: "Isi jumlah lebih dari 0, atau tulis keterangan jumlah (mis. Team Randegan)." };
  }
  // Label dikosongkan -> bangun dari jumlah tercatat supaya kartu tidak kosong.
  const finalLabel = label || (qty != null ? `${fmtQty(qty)}${unit ? ` ${unit}` : ""}` : "");
  return { ok: true, value: { qty, qty_label: finalLabel } };
}

/** Edit catatan donatur di panel Barang & Patungan. */
export function parseFulfillmentEdit(
  input: {
    person_name?: unknown;
    qty?: unknown;
    qty_label?: unknown;
    note?: unknown;
    item_id?: unknown;
    contact?: unknown;
  },
  ctx: { unit: string; currentItemId: number; hasSubmission: boolean }
): Parsed<{ patch: FulfillmentPatch; contact: string | null }> {
  const name = clean(input.person_name, MAX_NAME);
  if (!name) return { ok: false, error: "Nama donatur wajib diisi." };

  const pair = parseQtyPair(input.qty, input.qty_label, ctx.unit);
  if (!pair.ok) return pair;

  const itemRaw = String(input.item_id ?? "").trim();
  let itemId = ctx.currentItemId;
  if (itemRaw) {
    const n = Number(itemRaw);
    if (!Number.isFinite(n) || n <= 0 || !Number.isInteger(n)) {
      return { ok: false, error: "Kebutuhan tujuan tidak valid. Muat ulang halaman lalu coba lagi." };
    }
    itemId = n;
  }

  // Kontak hanya dimiliki pengajuan. Catatan manual (tanpa pengajuan) tidak
  // menyimpan nomor, jadi kolomnya tidak dikirim dan tidak divalidasi.
  let contact: string | null = null;
  if (ctx.hasSubmission) {
    const c = clean(input.contact, MAX_NAME);
    // Kosong boleh (pengajuan lama memang ada yang tanpa nomor) — memaksa mengisi
    // akan memblokir perbaikan nama/jumlah. Bila diisi, formatnya harus valid.
    if (c && !validContact(c)) return { ok: false, error: "Nomor WhatsApp tidak valid. Contoh: 0812xxxx." };
    contact = c;
  }

  return {
    ok: true,
    value: {
      patch: { person_name: name, qty: pair.value.qty, qty_label: pair.value.qty_label, note: clean(input.note, MAX_NOTE), item_id: itemId },
      contact,
    },
  };
}

/** Edit pengajuan anggota (disunting panitia atas nama donatur). */
export function parseSubmissionEdit(
  input: {
    nickname?: unknown;
    qty?: unknown;
    qty_label?: unknown;
    unit?: unknown;
    availability?: unknown;
    message?: unknown;
    contact?: unknown;
  },
  ctx: { isTenaga: boolean; fallbackUnit: string; hadAvailability: boolean }
): Parsed<SubmissionPatch> {
  const name = clean(input.nickname, MAX_NAME);
  if (!name) return { ok: false, error: "Nama panggilan wajib diisi." };

  const contact = clean(input.contact, MAX_NAME);
  if (contact && !validContact(contact)) return { ok: false, error: "Nomor WhatsApp tidak valid. Contoh: 0812xxxx." };

  const unit = clean(input.unit, MAX_UNIT) || ctx.fallbackUnit;
  const pair = parseQtyPair(input.qty, input.qty_label, unit);
  if (!pair.ok) return pair;

  const availability = clean(input.availability, MAX_AVAILABILITY);
  // Waktu tersedia wajib saat anggota mengajukan (dia tahu jadwalnya sendiri).
  // Saat panitia menyunting, jangan memblokir koreksi nama/jumlah hanya karena
  // data lama kosong — contoh nyata: Team Parkir (tenaga) tanpa waktu tersedia.
  // Yang dilarang hanya MENGHAPUS waktu yang sudah terisi.
  if (ctx.isTenaga && ctx.hadAvailability && !availability) {
    return { ok: false, error: "Waktu ketersediaan sudah terisi — jangan dikosongkan. Perbaiki isinya bila keliru." };
  }

  return {
    ok: true,
    value: {
      nickname: name,
      qty: pair.value.qty,
      qty_label: pair.value.qty_label,
      unit,
      availability,
      message: clean(input.message, MAX_MESSAGE),
      contact,
    },
  };
}

/** Satu baris perubahan untuk jejak audit, mis. `jumlah 2 -> 1`. */
function diff(label: string, before: string, after: string): string {
  const b = before.trim();
  const a = after.trim();
  if (b === a) return "";
  if (!b) return `${label} diisi "${a}"`;
  if (!a) return `${label} dikosongkan`;
  return `${label} "${b}" menjadi "${a}"`;
}

/**
 * Catatan audit yang dibaca donatur di resi. Ditulis spesifik supaya jelas
 * panitia mengubah apa — bukan sekadar "data diperbarui".
 */
export function describeEdit(changes: string[]): string {
  const parts = changes.filter(Boolean);
  if (parts.length === 0) return "Panitia membuka data donatur tanpa mengubah isi.";
  return `Disunting panitia: ${parts.join("; ")}.`.slice(0, 300);
}

export function fulfillmentChanges(
  before: { person_name: string; qty: number | null; qty_label: string; note: string; item_id: number },
  after: FulfillmentPatch,
  extra?: { itemLabel?: string; contactBefore?: string; contactAfter?: string | null }
): string[] {
  const out = [
    diff("nama", before.person_name, after.person_name),
    diff("jumlah", before.qty == null ? "" : fmtQty(before.qty), after.qty == null ? "" : fmtQty(after.qty)),
    diff("keterangan jumlah", before.qty_label, after.qty_label),
    diff("catatan", before.note, after.note),
  ];
  if (extra?.itemLabel && before.item_id !== after.item_id) out.push(`dipindah ke ${extra.itemLabel}`);
  if (extra?.contactAfter != null) out.push(diff("nomor WhatsApp", extra.contactBefore ?? "", extra.contactAfter));
  return out.filter(Boolean);
}

export function submissionChanges(
  before: { nickname: string; qty: number | null; qty_label: string; unit: string; availability: string; message: string; contact: string },
  after: SubmissionPatch
): string[] {
  return [
    diff("nama", before.nickname, after.nickname),
    diff("jumlah", before.qty == null ? "" : fmtQty(before.qty), after.qty == null ? "" : fmtQty(after.qty)),
    diff("keterangan jumlah", before.qty_label, after.qty_label),
    diff("satuan", before.unit, after.unit),
    diff("waktu tersedia", before.availability, after.availability),
    diff("pesan", before.message, after.message),
    diff("nomor WhatsApp", before.contact, after.contact),
  ].filter(Boolean);
}

/**
 * Apakah jumlah pada catatan pemenuhan boleh ikut berubah saat janji awal disunting.
 * Hanya sebelum diterima fisik — sesudah itu jumlah terverifikasi harus tetap.
 */
export function maySyncQty(received: boolean): boolean {
  return !received;
}

/**
 * Nama publik pada formulir barang/tenaga mengikuti nama donatur bila pilihan
 * publiknya "tampilkan nama". Pilihan anonim dan tersembunyi harus tetap utuh
 * saat panitia membetulkan nama internal.
 */
export function publicNameAfterEdit(
  showPublic: boolean | number,
  currentPublicName: string,
  nextPrivateName: string
): string {
  const current = String(currentPublicName ?? "").trim();
  if (!showPublic || current === ANONYMOUS_PUBLIC_NAME) return String(currentPublicName ?? "");
  return String(nextPrivateName ?? "").trim();
}

/**
 * Saat penyerahan dipindah ke kebutuhan dengan satuan lain, perbarui hanya
 * label angka otomatis (mis. "5 Kg"). Label deskriptif buatan panitia tidak
 * diubah diam-diam.
 */
export function rebaseGeneratedQtyLabel(
  label: string,
  qty: number | null,
  fromUnit: string,
  toUnit: string
): string {
  const current = String(label ?? "").trim();
  const from = String(fromUnit ?? "").trim();
  const to = String(toUnit ?? "").trim();
  if (qty == null || from.toLowerCase() === to.toLowerCase()) return current;
  const number = fmtQty(qty);
  const labelQty = parseTargetQty(current);
  const labelUnit = guessUnit(current).toLowerCase();
  const generatedNumber = labelQty === qty && !labelUnit;
  const generatedWithUnit = Boolean(from) && labelQty === qty && labelUnit === from.toLowerCase();
  if (!generatedNumber && !generatedWithUnit) return current;
  return `${number}${to ? ` ${to}` : ""}`.trim();
}
