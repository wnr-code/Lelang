import "server-only";
// Laporan & rekap: satu sumber angka dengan halaman publik, waktu selalu WIB,
// dan lampiran yang membuat laporan bisa dipertanggungjawabkan (donatur,
// penyerahan, sisa barang, jejak audit).
//
// Batasan privasi yang tidak boleh dilanggar:
//   * nomor WhatsApp anggota tidak pernah ikut ke dokumen;
//   * tidak ada nominal uang;
//   * kegiatan draft tidak bisa diunduh publik;
//   * jejak audit hanya untuk laporan panitia, bukan rekap publik.
import { getEventById, getEventBySlug, getItemsWithStatus, getFulfillmentsForEvent, getSurplus, getPhotos, getSubmissions } from "./queries";
import { getAuditTrail, getDetachedAudit, detachedForEvent } from "./audit";
import {
  ITEM_STATUS_LABEL,
  SURPLUS_CONDITION_LABEL,
  SURPLUS_DECISION_LABEL,
  AUDIT_ENTITY_LABEL,
  AUDIT_STATUS_LABEL,
  type AuditRow,
  type EventRow,
  type ItemWithStatus,
} from "./types";
import {
  REPORT_SCOPE_LABEL,
  REPORT_SCOPE_DESC,
  filterForReportScope,
  fulfillmentQtyLabel,
  receivedDisplay,
  summarizeAuction,
  type ReportScope,
} from "./item-status";
import { unitConflict } from "./qty";
import { formatWIBDate, formatWIBDateTime, wibDateKey } from "./event-time";
import { publicRecapUrl } from "./site";
import { REPORT_LOGO_PNG_BASE64, REPORT_LOGO_WIDTH, REPORT_LOGO_HEIGHT } from "./report-logo";

export type ExportScope = ReportScope;
export type ExportFormat = "pdf" | "xlsx";
export const EXPORT_SCOPES: ExportScope[] = ["all", "collected", "partial", "pending", "closed"];
export const SCOPE_LABEL = REPORT_SCOPE_LABEL;
export const SCOPE_DESC = REPORT_SCOPE_DESC;

export interface ExportRow {
  no: number;
  name: string;
  unit: string;
  target: string;
  submitted: string;
  approved: string;
  /** Jumlah ORANG yang tercatat, termasuk yang dicatat langsung panitia. */
  donors: string;
  collected: string;
  /** "diterima/total catatan" — bukti penyerahan, bukan sekadar angka. */
  deliveries: string;
  remaining: string;
  status: string;
  receivedAt: string;
  pic: string;
}

export interface DonorExportRow {
  no: number;
  item: string;
  name: string;
  qty: string;
  status: string;
  receivedAt: string;
  pic: string;
}

export interface SurplusExportRow {
  no: number;
  item: string;
  qty: string;
  condition: string;
  decision: string;
  outcome: string;
  pic: string;
}

export interface AuditExportRow {
  no: number;
  time: string;
  actor: string;
  entity: string;
  status: string;
  note: string;
}

export interface ExportData {
  event: EventRow;
  scope: ExportScope;
  scopeLabel: string;
  rows: ExportRow[];
  summary: {
    total: number;
    fulfilled: number;
    process: number;
    open: number;
    closed: number;
    donors: number;
    commitments: number;
    rejected: number;
    manual: number;
    unnumbered: number;
  };
  /** Rincian per donatur + tanggal penyerahan (lampiran akuntabilitas). */
  donorRows: DonorExportRow[];
  surplusRows: SurplusExportRow[];
  photoRows: { no: number; caption: string; url: string }[];
  /** Hanya laporan panitia; rekap publik tidak memuat jejak internal. */
  auditRows: AuditExportRow[];
  detachedAuditRows: AuditExportRow[];
  /** Catatan kejujuran data: satuan berbeda, penyerahan tanpa angka, dll. */
  notes: string[];
  /** Nama seluruh kebutuhan kegiatan (untuk menautkan catatan audit yatim). */
  itemNames: string[];
  publicUrl: string;
  generatedAt: string;
  dateKey: string;
  /** "public" = rekap untuk anggota (tanpa login), "admin" = laporan panitia. */
  variant?: "admin" | "public";
}

/**
 * Sensor data kontak & uang pada teks catatan.
 *
 * Catatan audit sunting donatur menyebut nomor WhatsApp lama/baru. Panitia
 * boleh melihatnya di layar, tetapi dokumen (PDF/Excel) berjanji "tanpa nomor
 * WhatsApp & nominal uang" — jadi nilainya disamarkan, bukan dibuang seluruh
 * catatan, supaya jejak perubahannya tetap terbaca.
 */
export function redactSensitive(text: string): string {
  return String(text ?? "")
    // Nomor Indonesia: 08xx / 628xx / +62 8xx (boleh dipisah spasi, titik, strip).
    .replace(/(?:\+?\s?62[\s.-]?|0)8[1-9](?:[\s.-]?\d){6,11}/g, "[nomor disamarkan]")
    // Deret angka panjang lain yang menyerupai nomor telepon.
    .replace(/\b\d{9,15}\b/g, "[nomor disamarkan]")
    // Nominal uang.
    .replace(/\brp\.?\s*[\d.,]+/gi, "[nominal disamarkan]");
}

function auditRows(rows: AuditRow[], startNo = 1): AuditExportRow[] {
  return rows.map((r, i) => ({
    no: startNo + i,
    time: formatWIBDateTime(r.created_at),
    actor: r.actor === "panitia" ? "Panitia" : r.actor === "anggota" ? "Anggota" : "Sistem",
    entity: `${AUDIT_ENTITY_LABEL[r.entity_type] ?? r.entity_type}${r.item_name ? ` · ${r.item_name}` : ""}${r.subject ? ` · ${r.subject}` : ""}`,
    status: AUDIT_STATUS_LABEL[r.status] ?? r.status,
    note: redactSensitive(r.note) || "—",
  }));
}

// Font standar PDF (Helvetica) hanya mengenal WinAnsi. Nama donatur atau
// catatan panitia bisa memuat aksara Sunda/Arab/emoji yang membuat pdf-lib
// melempar galat dan seluruh unduhan gagal. Teks disaring lebih dulu: bagian
// Latin dipertahankan apa adanya, sisanya dibuang; bila tidak ada yang bisa
// dicetak, kolom diberi tanda jujur, bukan diam-diam kosong.
const WINANSI_EXTRA = new Set([
  0x20ac, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160,
  0x2039, 0x0152, 0x017d, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014,
  0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0x017e, 0x0178,
]);
const TRANSLIT: Record<string, string> = {
  "\u2192": "->", "\u2190": "<-", "\u2265": ">=", "\u2264": "<=", "\u2248": "~",
  "\u2713": "v", "\u2714": "v", "\u2717": "x", "\u2718": "x", "\u00a0": " ",
};
const latinOk = (cp: number) => (cp >= 0x20 && cp <= 0x7e) || (cp >= 0xa0 && cp <= 0xff) || WINANSI_EXTRA.has(cp);

export function pdfText(input: string): string {
  const src = String(input ?? "");
  let out = "";
  for (const ch of src) {
    if (ch === "\n" || ch === "\r" || ch === "\t") { out += " "; continue; }
    const cp = ch.codePointAt(0) ?? 0;
    if (latinOk(cp)) { out += ch; continue; }
    if (TRANSLIT[ch] != null) { out += TRANSLIT[ch]; continue; }
    // Aksen yang bisa diurai (ā -> a) tetap terbaca.
    for (const c2 of ch.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")) {
      if (latinOk(c2.codePointAt(0) ?? 0)) out += c2;
    }
  }
  return out.replace(/\s+/g, " ").trim();
}

/**
 * Bungkus teks ke beberapa baris agar muat lebar kolom — TANPA memotong/menghilangkan teks.
 * `measure` mengembalikan lebar teks (mis. font.widthOfTextAtSize). Kata yang lebih lebar
 * dari kolom dipecah per karakter. Menggabungkan hasil dengan spasi menghasilkan teks asli.
 */
export function wrapLines(text: string, maxW: number, measure: (s: string) => number): string[] {
  const words = String(text ?? "").split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];
  const lines: string[] = [];
  let cur = "";
  for (const word of words) {
    const trial = cur ? cur + " " + word : word;
    if (measure(trial) <= maxW) { cur = trial; continue; }
    if (cur) { lines.push(cur); cur = ""; }
    if (measure(word) <= maxW) { cur = word; continue; }
    let chunk = "";
    for (const ch of word) {
      if (measure(chunk + ch) <= maxW) chunk += ch;
      else { if (chunk) lines.push(chunk); chunk = ch; }
    }
    cur = chunk;
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [""];
}

export async function buildExportData(eventId: number, scope: ExportScope): Promise<ExportData | null> {
  const event = await getEventById(eventId);
  if (!event) return null;
  const [items, fulfillments, surplus, photos, submissions] = await Promise.all([
    getItemsWithStatus(eventId),
    getFulfillmentsForEvent(eventId),
    getSurplus(eventId),
    getPhotos(eventId),
    getSubmissions(eventId),
  ]);

  const stats = summarizeAuction(items);
  const rejected = submissions.filter((s) => s.status === "rejected").length;
  const manual = fulfillments.filter((f) => f.submission_id == null).length;
  const unnumbered = items.reduce((a, i) => a + (i.received_unnumbered ?? 0), 0);
  const summary = {
    total: stats.total,
    fulfilled: stats.fulfilled,
    process: stats.process,
    open: stats.open,
    closed: stats.closed,
    donors: stats.donors,
    commitments: stats.commitments,
    rejected,
    manual,
    unnumbered,
  };

  const filtered = filterForReportScope(items, scope);
  const rows: ExportRow[] = filtered.map((i, idx) => {
    let remaining = "—";
    if (i.target_qty != null) {
      const rem = Math.max(0, i.target_qty - i.received_qty);
      remaining = rem > 0 ? `${rem}${i.unit ? " " + i.unit : ""}` : "Cukup";
    }
    return {
      no: idx + 1,
      name: i.kind === "tenaga" ? `${i.name} (tenaga)` : i.name,
      unit: i.unit || "—",
      target: i.target_label,
      submitted: String(i.submitted_count),
      approved: String(i.approved_count),
      donors: String(i.donor_count),
      collected: receivedDisplay(i).text,
      deliveries: `${i.received_count}/${i.delivery_count}`,
      remaining,
      status: ITEM_STATUS_LABEL[i.status],
      receivedAt: i.received_at ? formatWIBDate(i.received_at, true) : "—",
      pic: i.pic_name || "—",
    };
  });

  // Lampiran donatur: satu baris per catatan kesediaan, urut kebutuhan lalu PJ.
  const itemById = new Map(items.map((i) => [i.id, i]));
  const donorRows: DonorExportRow[] = [...fulfillments]
    .sort((a, b) => {
      const ia = itemById.get(a.item_id);
      const ib = itemById.get(b.item_id);
      return (ia?.sort_order ?? 0) - (ib?.sort_order ?? 0) || a.item_id - b.item_id || (b.is_pic - a.is_pic) || a.id - b.id;
    })
    .map((f, idx) => {
      const it = itemById.get(f.item_id);
      return {
        no: idx + 1,
        item: it?.name ?? `#${f.item_id}`,
        name: f.person_name,
        qty: fulfillmentQtyLabel(f, it?.unit ?? ""),
        status: f.received ? "Diterima" : "Menunggu penyerahan",
        receivedAt: f.received ? formatWIBDate(f.received_at ?? f.created_at, true) : "—",
        pic: f.is_pic ? "PJ" : "—",
      };
    });

  const surplusRows: SurplusExportRow[] = surplus.map((s, idx) => ({
    no: idx + 1,
    item: s.item_name,
    qty: s.qty_label || (s.qty != null ? String(s.qty) : "—"),
    condition: SURPLUS_CONDITION_LABEL[s.condition] ?? s.condition,
    decision: SURPLUS_DECISION_LABEL[s.decision] ?? s.decision,
    outcome: s.outcome || s.decision_note || "Belum dicatat",
    pic: s.pic_name || "—",
  }));

  const photoRows = photos.map((p, idx) => ({
    no: idx + 1,
    caption: p.caption || "Tanpa keterangan",
    url: p.file_path.startsWith("http") ? p.file_path : `${publicRecapUrl(event.slug).split("/rekap/")[0]}${p.file_path}`,
  }));

  // Catatan kejujuran data — supaya pembaca tidak salah menafsirkan angka.
  const notes: string[] = [];
  const konflik = items.filter((i) => unitConflict(i.target_label, i.unit));
  if (konflik.length) {
    const daftar = konflik.slice(0, 5).map((i) => `${i.name} (satuan "${i.unit}", target "${i.target_label}")`).join("; ");
    notes.push(`Satuan berbeda dengan target tertulis pada ${konflik.length} kebutuhan: ${daftar}${konflik.length > 5 ? "; dll" : ""}. Angka mengikuti satuan yang tersimpan.`);
  }
  const tanpaAngka = items.filter((i) => (i.received_unnumbered ?? 0) > 0);
  if (tanpaAngka.length) {
    notes.push(`${tanpaAngka.length} kebutuhan sudah diterima tanpa angka jumlah (ditulis "tanpa angka", bukan nol): ${tanpaAngka.slice(0, 5).map((i) => i.name).join("; ")}${tanpaAngka.length > 5 ? "; dll" : ""}.`);
  }
  if (manual > 0) notes.push(`${manual} catatan donatur dicatat langsung oleh panitia (tanpa pengajuan anggota), sehingga jumlah Donatur bisa lebih besar dari kolom Ajuan.`);
  if (rejected > 0) notes.push(`${rejected} pengajuan berstatus ditolak tidak dihitung sebagai komitmen maupun penerimaan.`);
  if (scope === "partial") notes.push("Cakupan ini adalah bagian dari \"Masih Dibutuhkan\": barang sudah diterima sebagian, tetapi target belum tercapai.");

  const now = new Date();
  return {
    event,
    scope,
    scopeLabel: SCOPE_LABEL[scope],
    rows,
    summary,
    donorRows,
    surplusRows,
    photoRows,
    auditRows: [],
    detachedAuditRows: [],
    notes,
    itemNames: items.map((i) => i.name),
    publicUrl: publicRecapUrl(event.slug),
    generatedAt: formatWIBDateTime(now),
    dateKey: wibDateKey(now),
  };
}

/**
 * Laporan panitia: sama seperti rekap publik + jejak audit internal.
 *
 * Catatan yang datanya sudah dihapus tidak lagi tertaut kegiatan, jadi untuk
 * dokumen satu kegiatan hanya yang menyebut kebutuhan kegiatan ini yang ikut.
 * Tanpa saringan itu, laporan satu acara bisa memuat catatan acara lain.
 */
export async function buildAdminExportData(eventId: number, scope: ExportScope): Promise<ExportData | null> {
  const data = await buildExportData(eventId, scope);
  if (!data) return null;
  const [trail, detached] = await Promise.all([getAuditTrail(eventId, 200), getDetachedAudit(60)]);
  const milikIni = detachedForEvent(detached, data.itemNames);
  return { ...data, variant: "admin", auditRows: auditRows(trail), detachedAuditRows: auditRows(milikIni) };
}

/**
 * Data rekap untuk publik (tanpa login). Kegiatan draft tidak boleh diunduh.
 * Kolomnya memang data publik: tidak ada nomor WhatsApp, nominal uang, maupun
 * jejak audit internal panitia.
 */
export async function buildPublicExportData(slug: string, scope: ExportScope): Promise<ExportData | null> {
  const event = await getEventBySlug(slug);
  if (!event || event.status === "draft") return null;
  const data = await buildExportData(event.id, scope);
  if (!data) return null;
  return { ...data, variant: "public" };
}

const SCOPE_SLUG: Record<ExportScope, string> = {
  all: "semua",
  collected: "terpenuhi",
  partial: "sebagian",
  pending: "dibutuhkan",
  closed: "ditutup",
};

/** Nama berkas bertanggal WIB supaya arsip lama tidak tertimpa. */
export function exportFileName(data: ExportData, format: ExportFormat): string {
  const ext = format === "pdf" ? "pdf" : "xlsx";
  const prefix = data.variant === "public" ? "rekap" : "laporan";
  const tgl = data.dateKey ? `-${data.dateKey}` : "";
  return `${prefix}-${data.event.slug}-${SCOPE_SLUG[data.scope]}${tgl}.${ext}`;
}

/**
 * Kalimat pembuka lampiran donatur.
 *
 * Jumlah catatan penyerahan bisa lebih besar dari jumlah kesediaan: satu orang
 * boleh menyerahkan bertahap (mis. 4 Pak Samsu lalu 1 Pak Esse). Tanpa penjelasan
 * ini, angka ringkasan dan angka lampiran terlihat saling bertentangan.
 */
function donorSubtitle(d: ExportData): string {
  const catatan = d.donorRows.length;
  const beda = catatan !== d.summary.commitments;
  const dasar = `${catatan} catatan penyerahan dari ${d.summary.commitments} kesediaan (${d.summary.donors} donatur).`;
  const penjelas = beda ? " Satu orang bisa menyerahkan bertahap, jadi jumlah catatan bisa lebih besar dari kesediaan." : "";
  return `${dasar}${penjelas} Nama ditampilkan sebagai bentuk apresiasi; nomor WhatsApp tidak dicantumkan.`;
}

function summaryLine(d: ExportData): string {
  const s = d.summary;
  return `${s.fulfilled} terpenuhi · ${s.process} dalam proses · ${s.open} dibuka${s.closed ? ` · ${s.closed} ditutup` : ""} (dari ${s.total} item) · ${s.donors} donatur · ${s.commitments} kesediaan`;
}

const LEGEND =
  "Ajuan = pengajuan anggota · Setuju = disetujui/diterima · Donatur = orang tercatat (termasuk yang dicatat panitia) · Serah = penyerahan diterima/total catatan · PJ = Penanggung Jawab";

// ---------- Excel (exceljs) ----------

export async function generateExcel(data: ExportData): Promise<Buffer> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Lelang Kebaikan Cigatas";
  wb.created = new Date();
  const emerald = "FF059669";
  const cream = "FFFAF6EE";
  const muted = "FF78716C";

  const styleHeader = (row: import("exceljs").Row) => {
    row.eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: emerald } };
      cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
      cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    });
    row.height = 24;
  };
  const styleBody = (ws: import("exceljs").Worksheet, fromRow: number) => {
    for (let r = fromRow; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      row.alignment = { vertical: "top", wrapText: true };
      if ((r - fromRow) % 2 === 1) {
        row.eachCell((cell) => {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: cream } };
        });
      }
    }
  };

  // ---- Sheet 1: Laporan (kop + tabel utama) ----
  const ws = wb.addWorksheet("Laporan", { views: [{ state: "frozen", ySplit: 6 }] });
  ws.columns = [
    { key: "no", width: 5 },
    { key: "name", width: 30 },
    { key: "unit", width: 10 },
    { key: "target", width: 18 },
    { key: "submitted", width: 8 },
    { key: "approved", width: 8 },
    { key: "donors", width: 9 },
    { key: "collected", width: 22 },
    { key: "deliveries", width: 10 },
    { key: "remaining", width: 14 },
    { key: "status", width: 15 },
    { key: "receivedAt", width: 14 },
    { key: "pic", width: 24 },
  ];
  ws.getRow(1).height = 30;
  ws.getRow(2).height = 22;
  ws.getRow(3).height = 24;
  ws.getRow(4).height = 24;
  ws.getRow(5).height = 30;
  const logoId = wb.addImage({ base64: REPORT_LOGO_PNG_BASE64, extension: "png" });
  ws.addImage(logoId, { tl: { col: 0, row: 0 }, ext: { width: 150, height: 100 } });

  const setMerged = (range: string, value: string, font: Partial<import("exceljs").Font>) => {
    ws.mergeCells(range);
    const cell = ws.getCell(range.split(":")[0]);
    cell.value = value;
    cell.font = font as import("exceljs").Font;
    cell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
  };
  setMerged("C1:M1", "LELANG KEBAIKAN CIGATAS", { bold: true, size: 16, color: { argb: emerald } });
  setMerged("C2:M2", "Korwil Cigatas · Bersama dalam Kebaikan", { italic: true, size: 10, color: { argb: "FF047857" } });
  setMerged("C3:M3", `${data.event.title} — ${data.scopeLabel}`, { bold: true, size: 12 });
  setMerged("C4:M4", `Tanggal kegiatan: ${formatWIBDate(data.event.event_date)}${data.event.location ? " · " + data.event.location : ""}`, { size: 10, color: { argb: muted } });
  setMerged("A5:M5", `${data.variant === "public" ? "Rekap publik · " : ""}Ringkasan: ${summaryLine(data)}`, { size: 10, color: { argb: muted } });

  const header = ws.getRow(6);
  header.values = ["No", "Barang / Tenaga", "Satuan", "Target", "Ajuan", "Setuju", "Donatur", "Diterima", "Serah", "Kekurangan", "Status", "Tgl Terima", "PJ"];
  styleHeader(header);
  data.rows.forEach((r) => ws.addRow(r));
  styleBody(ws, 7);
  ws.autoFilter = { from: { row: 6, column: 1 }, to: { row: 6, column: 13 } };

  // ---- Sheet 2: Donatur & penyerahan ----
  const wd = wb.addWorksheet("Donatur", { views: [{ state: "frozen", ySplit: 3 }] });
  wd.columns = [
    { key: "no", width: 5 },
    { key: "item", width: 30 },
    { key: "name", width: 28 },
    { key: "qty", width: 24 },
    { key: "status", width: 22 },
    { key: "receivedAt", width: 14 },
    { key: "pic", width: 6 },
  ];
  setSheetTitle(wd, "Rincian Donatur & Penyerahan", `${data.event.title} · ${donorSubtitle(data)}`, 7);
  const hd = wd.getRow(3);
  hd.values = ["No", "Kebutuhan", "Nama Donatur", "Jumlah / Keterangan", "Status", "Tgl Terima", "PJ"];
  styleHeader(hd);
  data.donorRows.forEach((r) => wd.addRow(r));
  styleBody(wd, 4);

  // ---- Sheet 3: Sisa barang ----
  if (data.surplusRows.length) {
    const wsr = wb.addWorksheet("Sisa Barang", { views: [{ state: "frozen", ySplit: 3 }] });
    wsr.columns = [
      { key: "no", width: 5 },
      { key: "item", width: 28 },
      { key: "qty", width: 16 },
      { key: "condition", width: 12 },
      { key: "decision", width: 30 },
      { key: "outcome", width: 40 },
      { key: "pic", width: 22 },
    ];
    setSheetTitle(wsr, "Kelebihan Barang & Pemanfaatannya", `${data.event.title} · ${data.surplusRows.length} catatan`, 7);
    const hr = wsr.getRow(3);
    hr.values = ["No", "Barang", "Jumlah", "Kondisi", "Keputusan", "Pemanfaatan", "PJ"];
    styleHeader(hr);
    data.surplusRows.forEach((r) => wsr.addRow(r));
    styleBody(wsr, 4);
  }

  // ---- Sheet 4: Jejak audit (panitia saja) ----
  if (data.variant !== "public" && (data.auditRows.length || data.detachedAuditRows.length)) {
    const wa = wb.addWorksheet("Jejak Audit", { views: [{ state: "frozen", ySplit: 3 }] });
    wa.columns = [
      { key: "no", width: 5 },
      { key: "time", width: 34 },
      { key: "actor", width: 12 },
      { key: "entity", width: 44 },
      { key: "status", width: 20 },
      { key: "note", width: 70 },
    ];
    setSheetTitle(wa, "Jejak Audit", `${data.event.title} · terbaru lebih dulu · waktu WIB`, 6);
    const ha = wa.getRow(3);
    ha.values = ["No", "Waktu (WIB)", "Pelaku", "Entitas", "Status", "Catatan"];
    styleHeader(ha);
    data.auditRows.forEach((r) => wa.addRow(r));
    if (data.detachedAuditRows.length) {
      const sep = wa.addRow({ note: "Catatan yang datanya sudah dihapus (tidak lagi tertaut kegiatan)" });
      sep.font = { bold: true, italic: true, color: { argb: muted } };
      data.detachedAuditRows.forEach((r) => wa.addRow(r));
    }
    styleBody(wa, 4);
  }

  // ---- Sheet terakhir: Info & catatan data ----
  const wi = wb.addWorksheet("Info");
  wi.columns = [{ width: 26 }, { width: 100 }];
  setSheetTitle(wi, "Informasi Dokumen", data.event.title, 2);
  const info: [string, string][] = [
    ["Kegiatan", data.event.title],
    ["Tanggal kegiatan", formatWIBDate(data.event.event_date)],
    ["Lokasi", data.event.location || "—"],
    ["Cakupan", `${data.scopeLabel} — ${SCOPE_DESC[data.scope]}`],
    ["Jenis dokumen", data.variant === "public" ? "Rekap publik (tanpa login)" : "Laporan panitia"],
    ["Dibuat", data.generatedAt],
    ["Tautan verifikasi", data.publicUrl],
    ["Ringkasan", summaryLine(data)],
    ["Legenda", LEGEND],
    ["Privasi", "Tidak memuat nomor WhatsApp anggota maupun nominal uang."],
  ];
  info.forEach(([k, v]) => {
    const row = wi.addRow([k, v]);
    row.getCell(1).font = { bold: true };
    row.alignment = { vertical: "top", wrapText: true };
  });
  if (data.notes.length) {
    wi.addRow([]);
    const t = wi.addRow(["Catatan data", ""]);
    t.getCell(1).font = { bold: true, color: { argb: emerald } };
    data.notes.forEach((n) => {
      const row = wi.addRow(["", n]);
      row.alignment = { vertical: "top", wrapText: true };
    });
  }
  if (data.photoRows.length) {
    wi.addRow([]);
    const t = wi.addRow(["Dokumentasi", `${data.photoRows.length} foto`]);
    t.getCell(1).font = { bold: true, color: { argb: emerald } };
    data.photoRows.forEach((p) => {
      const row = wi.addRow([p.caption, p.url]);
      row.alignment = { vertical: "top", wrapText: true };
    });
  }

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

function setSheetTitle(ws: import("exceljs").Worksheet, title: string, subtitle: string, cols: number) {
  ws.mergeCells(1, 1, 1, cols);
  const c = ws.getCell(1, 1);
  c.value = title;
  c.font = { bold: true, size: 14, color: { argb: "FF059669" } };
  ws.getRow(1).height = 24;
  ws.mergeCells(2, 1, 2, cols);
  const s = ws.getCell(2, 1);
  s.value = subtitle;
  s.font = { size: 10, color: { argb: "FF78716C" } };
  ws.getRow(2).height = 18;
}

// ---------- PDF (pdf-lib) ----------

type PdfColor = import("pdf-lib").RGB;
interface Col { label: string; w: number; align?: "left" | "center" }

export async function generatePdf(data: ExportData): Promise<Buffer> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const isPublic = data.variant === "public";
  const docTitle = isPublic ? `Rekap Pemenuhan ${data.event.title}` : `Laporan ${data.event.title} — ${data.scopeLabel}`;
  const doc = await PDFDocument.create();
  doc.setTitle(docTitle);
  doc.setAuthor("Lelang Kebaikan Cigatas");
  doc.setCreator("Lelang Kebaikan Cigatas");
  doc.setSubject(`${data.scopeLabel} · dibuat ${data.generatedAt}`);

  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const oblique = await doc.embedFont(StandardFonts.HelveticaOblique);
  const logoPng = await doc.embedPng(Buffer.from(REPORT_LOGO_PNG_BASE64, "base64"));

  const emerald = rgb(0.02, 0.59, 0.41);
  const ink = rgb(0.12, 0.16, 0.22);
  const muted = rgb(0.47, 0.44, 0.42);
  const cream = rgb(0.98, 0.965, 0.933);
  const line = rgb(0.906, 0.898, 0.894);
  const white = rgb(1, 1, 1);
  const rose = rgb(0.72, 0.11, 0.24);

  // A4 landscape
  const W = 841.89;
  const H = 595.28;
  const M = 40;
  const pageW = W - M * 2;
  const BOTTOM = H - 52;
  const SIZE = 8.5;
  const LINE_H = 11;
  const PAD_V = 4;
  const PAD_X = 4;

  let page = doc.addPage([W, H]);
  let y = 0;
  let sectionName = data.scopeLabel;

  const wrap = (text: string, f: typeof font, size: number, maxW: number) => {
    const bersih = pdfText(text);
    const siap = bersih || (String(text ?? "").trim() ? "(aksara non-Latin)" : "");
    return wrapLines(siap, maxW, (s) => f.widthOfTextAtSize(s, size));
  };

  const drawText = (text: string, x: number, yTop: number, opts: { f?: typeof font; size?: number; color?: PdfColor; align?: "left" | "center"; maxW?: number } = {}) => {
    const f = opts.f ?? font;
    const size = opts.size ?? 9;
    let xx = x;
    const str = pdfText(text);
    if (opts.align === "center" && opts.maxW != null) {
      xx = x + Math.max(0, (opts.maxW - f.widthOfTextAtSize(str, size)) / 2);
    }
    page.drawText(str, { x: xx, y: H - yTop - size, size, font: f, color: opts.color ?? ink });
  };
  const rect = (x: number, yTop: number, w: number, h: number, color: PdfColor) => {
    page.drawRectangle({ x, y: H - yTop - h, width: w, height: h, color });
  };
  const hline = (yTop: number) => {
    page.drawLine({ start: { x: M, y: H - yTop }, end: { x: M + pageW, y: H - yTop }, thickness: 0.5, color: line });
  };
  const drawLogo = (x: number, yTop: number, w: number) => {
    const h = (w * REPORT_LOGO_HEIGHT) / REPORT_LOGO_WIDTH;
    page.drawImage(logoPng, { x, y: H - yTop - h, width: w, height: h });
  };
  const paragraph = (text: string, opts: { f?: typeof font; size?: number; color?: PdfColor; gap?: number } = {}) => {
    const f = opts.f ?? font;
    const size = opts.size ?? 8.5;
    const lines = wrap(text, f, size, pageW);
    for (const l of lines) {
      if (y + LINE_H > BOTTOM) continuationPage();
      drawText(l, M, y, { f, size, color: opts.color ?? muted });
      y += LINE_H;
    }
    y += opts.gap ?? 4;
  };
  const continuationPage = () => {
    page = doc.addPage([W, H]);
    drawLogo(M, 20, 36);
    drawText("LELANG KEBAIKAN CIGATAS", M + 46, 24, { f: bold, size: 11, color: emerald });
    drawText(`${data.event.title} — ${sectionName}${isPublic ? " (rekap publik)" : ""}`, M + 46, 39, { size: 9, color: muted });
    hline(56);
    y = 68;
  };
  const sectionTitle = (title: string, subtitle?: string) => {
    sectionName = title;
    if (y + 60 > BOTTOM) continuationPage();
    else y += 10;
    rect(M, y, 3, 16, emerald);
    drawText(title, M + 10, y + 1, { f: bold, size: 12, color: emerald });
    y += 20;
    if (subtitle) paragraph(subtitle, { size: 8.5, gap: 6 });
  };
  const drawCellLines = (lines: string[], x: number, yTop: number, w: number, opts: { f?: typeof font; color?: PdfColor; align?: "left" | "center" }) => {
    const f = opts.f ?? font;
    let ly = yTop + PAD_V;
    for (const l of lines) {
      drawText(l, x + PAD_X, ly, { f, size: SIZE, color: opts.color ?? ink, align: opts.align, maxW: w - PAD_X * 2 });
      ly += LINE_H;
    }
  };
  const table = (cols: Col[], rows: string[][], opts: { empty?: string; color?: (row: string[], ci: number) => PdfColor | undefined } = {}) => {
    const header = () => {
      const hl = cols.map((c) => wrap(c.label, bold, SIZE, c.w - PAD_X * 2));
      const hH = Math.max(...hl.map((l) => l.length)) * LINE_H + PAD_V * 2;
      rect(M, y, pageW, hH, emerald);
      let x = M;
      cols.forEach((c, ci) => {
        drawCellLines(hl[ci], x, y, c.w, { f: bold, color: white, align: c.align ?? "left" });
        x += c.w;
      });
      y += hH;
    };
    if (y + 40 > BOTTOM) continuationPage();
    header();
    if (rows.length === 0) {
      drawText(opts.empty ?? "Tidak ada data untuk bagian ini.", M + PAD_X, y + 5, { f: oblique, size: 9, color: muted });
      y += 20;
      return;
    }
    rows.forEach((vals, idx) => {
      const lines = cols.map((c, ci) => wrap(vals[ci] ?? "", font, SIZE, c.w - PAD_X * 2));
      const rH = Math.max(...lines.map((l) => l.length)) * LINE_H + PAD_V * 2;
      if (y + rH > BOTTOM) {
        continuationPage();
        header();
      }
      if (idx % 2 === 1) rect(M, y, pageW, rH, cream);
      let x = M;
      cols.forEach((c, ci) => {
        drawCellLines(lines[ci], x, y, c.w, { align: c.align ?? "left", color: opts.color?.(vals, ci) });
        x += c.w;
      });
      hline(y + rH);
      y += rH;
    });
    y += 6;
  };

  // ---- Halaman pertama: kop + ringkasan ----
  const logoW = 96;
  drawLogo(M, 26, logoW);
  const tx = M + logoW + 16;
  drawText("LELANG KEBAIKAN CIGATAS", tx, 32, { f: bold, size: 17, color: emerald });
  drawText("Korwil Cigatas · Bersama dalam Kebaikan", tx, 54, { f: oblique, size: 9, color: muted });
  drawText(`${data.event.title} — ${data.scopeLabel}`, tx, 70, { f: bold, size: 12, color: ink });
  drawText(isPublic ? "Rekap publik · tanpa login" : "Laporan panitia", tx, 86, { f: oblique, size: 8.5, color: muted });
  hline(104);
  y = 112;
  paragraph(`Tanggal kegiatan: ${formatWIBDate(data.event.event_date)}${data.event.location ? "  ·  " + data.event.location : ""}`, { size: 9, gap: 2 });
  paragraph(`Ringkasan: ${summaryLine(data)}`, { size: 9, gap: 2 });
  paragraph(LEGEND, { f: oblique, size: 7.8, gap: 8 });

  // Lebar kolom dihitung agar judulnya sendiri muat satu baris (judul yang
  // terpotong seperti "Donatu / r" membuat laporan terlihat tidak rapi).
  const main: Col[] = [
    { label: "No", w: 24, align: "center" },
    { label: "Barang / Tenaga", w: 145 },
    { label: "Target", w: 76 },
    { label: "Ajuan", w: 36, align: "center" },
    { label: "Setuju", w: 36, align: "center" },
    { label: "Donatur", w: 44, align: "center" },
    { label: "Diterima", w: 92 },
    { label: "Serah", w: 36, align: "center" },
    { label: "Kurang", w: 62 },
    { label: "Status", w: 64 },
    { label: "Tgl Terima", w: 68 },
    { label: "PJ", w: pageW - 683 },
  ];
  const statusColor = (v: string): PdfColor =>
    v === "Terpenuhi" ? rgb(0.016, 0.47, 0.34) : v === "Dalam proses" ? rgb(0.706, 0.325, 0.035) : v === "Ditutup" ? muted : rgb(0.012, 0.41, 0.63);
  table(
    main,
    data.rows.map((r) => [String(r.no), r.name, r.target, r.submitted, r.approved, r.donors, r.collected, r.deliveries, r.remaining, r.status, r.receivedAt, r.pic]),
    {
      empty: "Tidak ada kebutuhan pada cakupan ini.",
      color: (row, ci) => (ci === 9 ? statusColor(row[9]) : ci === 6 && row[6].includes("tanpa angka") ? rose : undefined),
    }
  );

  // ---- Lampiran: donatur & penyerahan ----
  sectionTitle("Rincian Donatur & Penyerahan", donorSubtitle(data));
  table(
    [
      { label: "No", w: 24, align: "center" },
      { label: "Kebutuhan", w: 168 },
      { label: "Nama Donatur", w: 150 },
      { label: "Jumlah / Keterangan", w: 150 },
      { label: "Status", w: 110 },
      { label: "Tgl Terima", w: 70 },
      { label: "PJ", w: pageW - 672, align: "center" },
    ],
    data.donorRows.map((r) => [String(r.no), r.item, r.name, r.qty, r.status, r.receivedAt, r.pic]),
    {
      empty: "Belum ada donatur yang tercatat.",
      color: (row, ci) => (ci === 4 ? (row[4] === "Diterima" ? rgb(0.016, 0.47, 0.34) : rgb(0.706, 0.325, 0.035)) : undefined),
    }
  );

  // ---- Lampiran: sisa barang ----
  sectionTitle("Kelebihan Barang & Pemanfaatannya", "Barang sisa/berlebih beserta keputusan panitia dan pemanfaatannya.");
  table(
    [
      { label: "No", w: 24, align: "center" },
      { label: "Barang", w: 150 },
      { label: "Jumlah", w: 70 },
      { label: "Kondisi", w: 60 },
      { label: "Keputusan", w: 150 },
      { label: "Pemanfaatan", w: 218 },
      { label: "PJ", w: pageW - 672 },
    ],
    data.surplusRows.map((r) => [String(r.no), r.item, r.qty, r.condition, r.decision, r.outcome, r.pic]),
    { empty: "Tidak ada sisa barang — semua tersalurkan." }
  );

  // ---- Lampiran: jejak audit (panitia) ----
  if (!isPublic && (data.auditRows.length || data.detachedAuditRows.length)) {
    sectionTitle("Jejak Audit", "Perubahan data terbaru lebih dulu, waktu WIB. Termasuk suntingan donatur dan penghapusan pengajuan ditolak.");
    const auditCols: Col[] = [
      { label: "No", w: 24, align: "center" },
      { label: "Waktu (WIB)", w: 132 },
      { label: "Pelaku", w: 52 },
      { label: "Entitas", w: 188 },
      { label: "Status", w: 76 },
      { label: "Catatan", w: pageW - 472 },
    ];
    table(auditCols, data.auditRows.map((r) => [String(r.no), r.time, r.actor, r.entity, r.status, r.note]), { empty: "Belum ada jejak audit untuk kegiatan ini." });
    if (data.detachedAuditRows.length) {
      paragraph("Catatan yang datanya sudah dihapus (tidak lagi tertaut kegiatan):", { f: bold, size: 8.5, color: muted, gap: 3 });
      table(auditCols, data.detachedAuditRows.map((r) => [String(r.no), r.time, r.actor, r.entity, r.status, r.note]));
    }
  }

  // ---- Lampiran: dokumentasi ----
  if (data.photoRows.length) {
    sectionTitle("Dokumentasi Kegiatan", `${data.photoRows.length} foto. Gambar tidak dicetak agar berkas ringan; tautannya bisa dibuka.`);
    table(
      [
        { label: "No", w: 24, align: "center" },
        { label: "Keterangan", w: 260 },
        { label: "Tautan", w: pageW - 284 },
      ],
      data.photoRows.map((r) => [String(r.no), r.caption, r.url])
    );
  }

  // ---- Catatan data ----
  if (data.notes.length) {
    sectionTitle("Catatan Data", "Penjelasan supaya angka pada laporan ini tidak salah ditafsirkan.");
    data.notes.forEach((n, i) => paragraph(`${i + 1}. ${n}`, { size: 8.5, color: ink, gap: 3 }));
  }

  // ---- Footer semua halaman ----
  const pages = doc.getPages();
  const foot = pdfText(`Data per ${data.generatedAt}  ·  Verifikasi: ${data.publicUrl}  ·  Tanpa nomor WhatsApp & nominal uang`);
  pages.forEach((p, i) => {
    const size = 7.5;
    const fw = oblique.widthOfTextAtSize(foot, size);
    p.drawText(foot, { x: Math.max(M, (W - fw) / 2), y: 30, size, font: oblique, color: muted });
    const pn = pdfText(`Halaman ${i + 1}/${pages.length}`);
    p.drawText(pn, { x: W - M - font.widthOfTextAtSize(pn, 8), y: 18, size: 8, font, color: muted });
  });

  const bytes = await doc.save();
  return Buffer.from(bytes);
}
