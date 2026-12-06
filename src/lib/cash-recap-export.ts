import "server-only";

import type { CashDonationWithEvent } from "@/lib/queries";
import type {
  CashAllocationReceipt,
  CashAllocationWithEvent,
  CashReallocationWithEvents,
} from "@/lib/types";
import {
  summarizeCashDonationsByMethod,
  type CashRecapSummary,
  type CashScope,
  type CashScopeBalance,
} from "@/lib/cash-recap";
import {
  CASH_ALLOCATION_STATUS_LABEL,
  CASH_DONATION_METHOD_LABEL,
  CASH_REALLOCATION_STATUS_LABEL,
} from "@/lib/types";
import { formatWIBDate, formatWIBDateTime } from "@/lib/event-time";

export interface CashRecapExcelData {
  scope: CashScope;
  scopeTitle: string;
  summary: CashRecapSummary;
  balances: CashScopeBalance[];
  donations: CashDonationWithEvent[];
  reallocations: CashReallocationWithEvents[];
  allocations: CashAllocationWithEvent[];
  receipts: CashAllocationReceipt[];
  generatedAt: Date;
}

type CellValue = string | number;
type Column = { header: string; width: number };

const GREEN = "FF047857";
const PALE_GREEN = "FFE8F5EE";
const PALE_GRAY = "FFF5F5F4";
const WHITE = "FFFFFFFF";
const GRAY = "FF78716C";
const BORDER = "FFD6D3D1";
const MONEY_FORMAT = '#,##0;[Red]-#,##0';

function date(value: string | null | undefined): string {
  return value ? formatWIBDate(value) : "—";
}

function reallocationStatus(row: CashReallocationWithEvents): string {
  const label = CASH_REALLOCATION_STATUS_LABEL[row.status];
  if (!row.void_reason) return label;
  return `${label}: ${row.void_reason}${row.voided_by ? ` · oleh ${row.voided_by}` : ""}${row.voided_at ? ` · ${formatWIBDateTime(row.voided_at)}` : ""}`;
}

function allocationAudit(row: CashAllocationWithEvent): string {
  const notes: string[] = [];
  if (row.note) notes.push(row.note);
  if (row.void_reason) notes.push(`${row.status === "void" ? "Alasan batal" : "Riwayat batal"}: ${row.void_reason}`);
  return notes.join(" · ") || "—";
}

function donationAudit(row: CashDonationWithEvent): string {
  const notes: string[] = [];
  if (row.note) notes.push(row.note);
  if (row.void_reason) notes.push(`${row.status === "void" ? "Alasan batal" : "Riwayat batal"}: ${row.void_reason}`);
  return notes.join(" · ") || "—";
}

function summaryRow(title: string, summary: CashRecapSummary): CellValue[] {
  return [
    title,
    summary.incomeCount,
    summary.incomeVoidCount,
    summary.incomeTotal,
    summary.reallocatedInTotal,
    summary.reallocatedOutTotal,
    summary.availableTotal,
    summary.allocatedTotal,
    summary.spentTotal,
    summary.unallocatedBalance,
    summary.cashBalance,
    summary.overAllocated ? "Perlu diperiksa" : "Seimbang",
  ];
}

function donationMethodRows(data: CashRecapExcelData): CellValue[][] {
  const formatForScope = (title: string, rows: CashRecapExcelData["donations"]): CellValue[][] =>
    summarizeCashDonationsByMethod(rows).map((summary) => [
      title,
      CASH_DONATION_METHOD_LABEL[summary.paymentMethod],
      summary.verifiedCount,
      summary.verifiedTotal,
      summary.voidCount,
      summary.voidTotal,
    ]);

  return data.scope === "all"
    ? data.balances.flatMap((balance) =>
        formatForScope(balance.title, data.donations.filter((donation) => donation.event_id === balance.eventId))
      )
    : formatForScope(data.scopeTitle, data.donations);
}

function styleHeader(row: import("exceljs").Row, columnCount: number) {
  row.height = 32;
  for (let i = 1; i <= columnCount; i++) {
    const cell = row.getCell(i);
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: GREEN } };
    cell.font = { bold: true, color: { argb: WHITE }, size: 10 };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = { bottom: { style: "thin", color: { argb: GREEN } } };
  }
}

function addDetailSheet(
  wb: import("exceljs").Workbook,
  name: string,
  title: string,
  subtitle: string,
  columns: Column[],
  rows: CellValue[][],
  moneyColumns: number[] = []
) {
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 3 }] });
  ws.columns = columns.map((column) => ({ width: column.width }));
  ws.pageSetup = {
    orientation: "landscape",
    paperSize: 9,
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: { left: 0.25, right: 0.25, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
  };

  ws.mergeCells(1, 1, 1, columns.length);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = title;
  titleCell.font = { bold: true, size: 15, color: { argb: GREEN } };
  titleCell.alignment = { vertical: "middle" };
  ws.getRow(1).height = 25;

  ws.mergeCells(2, 1, 2, columns.length);
  const subtitleCell = ws.getCell(2, 1);
  subtitleCell.value = subtitle;
  subtitleCell.font = { size: 9, color: { argb: GRAY } };
  subtitleCell.alignment = { vertical: "middle", wrapText: true };
  ws.getRow(2).height = 19;

  const header = ws.getRow(3);
  header.values = columns.map((column) => column.header);
  styleHeader(header, columns.length);

  const outputRows = rows.length ? rows : [["—", "Tidak ada catatan pada cakupan ini."]];
  for (const values of outputRows) {
    const row = ws.addRow(values);
    row.alignment = { vertical: "top", wrapText: true };
    for (let i = 1; i <= columns.length; i++) {
      const cell = row.getCell(i);
      cell.border = { bottom: { style: "hair", color: { argb: BORDER } } };
      if ((row.number - 4) % 2 === 1) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALE_GRAY } };
      }
      if (moneyColumns.includes(i) && typeof cell.value === "number") cell.numFmt = MONEY_FORMAT;
    }
  }

  ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: columns.length } };
  ws.views = [{ state: "frozen", ySplit: 3 }];
  return ws;
}

/** Buat Excel rinci khusus panitia; endpoint pemanggil wajib menguji sesi panitia. */
export async function generateCashRecapExcel(data: CashRecapExcelData): Promise<Buffer> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Lelang Kebaikan Cigatas — Bendahara";
  wb.created = data.generatedAt;
  wb.subject = `Rekap Infaq Dana · ${data.scopeTitle}`;
  wb.company = "Lelang Kebaikan Cigatas";

  const summaryRows = data.scope === "all"
    ? data.balances.map((balance) => summaryRow(balance.title, balance.summary))
    : [summaryRow(data.scopeTitle, data.summary)];
  const summarySheet = addDetailSheet(
    wb,
    "Ringkasan",
    "Rekap Infaq Dana — Ringkasan",
    `Cakupan: ${data.scopeTitle} · Dicetak ${formatWIBDateTime(data.generatedAt)} · Semua waktu WIB`,
    [
      { header: "Cakupan", width: 30 },
      { header: "Penerimaan terverifikasi (jumlah)", width: 23 },
      { header: "Penerimaan batal (jumlah)", width: 19 },
      { header: "Dana masuk (Rp)", width: 18 },
      { header: "Realokasi masuk (Rp)", width: 18 },
      { header: "Realokasi keluar (Rp)", width: 18 },
      { header: "Dana tersedia (Rp)", width: 18 },
      { header: "Dialokasikan (Rp)", width: 18 },
      { header: "Sudah digunakan (Rp)", width: 18 },
      { header: "Belum dialokasikan (Rp)", width: 20 },
      { header: "Saldo kas setelah penggunaan (Rp)", width: 25 },
      { header: "Keadaan", width: 18 },
    ],
    summaryRows,
    [4, 5, 6, 7, 8, 9, 10, 11]
  );
  summarySheet.addRow([]);
  const summaryNote = summarySheet.addRow([
    data.scope === "all"
      ? "Catatan: saldo per acara dan infaq umum ditampilkan terpisah. Jangan menjumlahkan atau memakai surplus satu cakupan untuk menutup kekurangan cakupan lain. Realokasi bukan donasi baru."
      : "Catatan: dana masuk adalah penerimaan tunai/transfer terverifikasi; realokasi bukan penerimaan baru. Saldo kas setelah penggunaan masih termasuk dana yang dialokasikan.",
  ]);
  summarySheet.mergeCells(summaryNote.number, 1, summaryNote.number, 12);
  summaryNote.getCell(1).font = { italic: true, size: 9, color: { argb: GRAY } };
  summaryNote.getCell(1).alignment = { wrapText: true, vertical: "top" };
  summaryNote.height = 32;

  summarySheet.addRow([]);
  const methodTitle = summarySheet.addRow(["Penerimaan menurut cara"]);
  summarySheet.mergeCells(methodTitle.number, 1, methodTitle.number, 6);
  methodTitle.getCell(1).font = { bold: true, size: 11, color: { argb: GREEN } };
  const methodHeader = summarySheet.addRow(["Cakupan", "Cara diterima", "Sah (#)", "Sah (Rp)", "Batal (#)", "Batal (Rp)"]);
  styleHeader(methodHeader, 6);
  for (const values of donationMethodRows(data)) {
    const row = summarySheet.addRow(values);
    row.alignment = { vertical: "top", wrapText: true };
    for (let column = 1; column <= 6; column++) {
      const cell = row.getCell(column);
      cell.border = { bottom: { style: "hair", color: { argb: BORDER } } };
      if ((row.number - methodHeader.number) % 2 === 1) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALE_GRAY } };
      }
    }
    row.getCell(4).numFmt = MONEY_FORMAT;
    row.getCell(6).numFmt = MONEY_FORMAT;
  }

  addDetailSheet(
    wb,
    "Donasi",
    "Rincian Uang Masuk",
    `${data.donations.length} catatan · nominal, identitas, referensi, dan catatan hanya untuk panitia`,
    [
      { header: "ID", width: 9 },
      { header: "Tanggal", width: 15 },
      { header: "Cakupan", width: 28 },
      { header: "Nama pemberi (internal)", width: 26 },
      { header: "Nama tampilan publik", width: 24 },
      { header: "Tampil publik", width: 14 },
      { header: "Nominal (Rp)", width: 18 },
      { header: "Cara diterima", width: 18 },
      { header: "Bank", width: 14 },
      { header: "Referensi", width: 22 },
      { header: "Peruntukan", width: 28 },
      { header: "Status", width: 17 },
      { header: "Catatan / riwayat", width: 42 },
    ],
    data.donations.map((row) => [
      row.id,
      date(row.donated_on),
      row.event_title,
      row.donor_name,
      row.public_name || "Hamba Allah",
      row.show_public ? "Ya" : "Tidak",
      row.amount,
      CASH_DONATION_METHOD_LABEL[row.payment_method],
      row.bank,
      row.reference || "—",
      row.purpose || "—",
      row.status === "verified" ? "Terverifikasi" : "Dibatalkan",
      donationAudit(row),
    ]),
    [7]
  );

  addDetailSheet(
    wb,
    "Realokasi",
    "Rincian Realokasi Dana",
    `${data.reallocations.length} catatan · perpindahan saldo, bukan penerimaan baru`,
    [
      { header: "ID", width: 9 },
      { header: "Tanggal", width: 15 },
      { header: "Dari cakupan", width: 28 },
      { header: "Ke cakupan", width: 28 },
      { header: "Nominal (Rp)", width: 18 },
      { header: "Alasan", width: 36 },
      { header: "Dicatat oleh", width: 22 },
      { header: "Disetujui oleh", width: 22 },
      { header: "Status", width: 16 },
      { header: "Riwayat pembatalan", width: 42 },
    ],
    data.reallocations.map((row) => [
      row.id,
      date(row.reallocated_on),
      row.from_event_title,
      row.to_event_title,
      row.amount,
      row.reason,
      row.recorded_by || "—",
      row.approved_by || "—",
      CASH_REALLOCATION_STATUS_LABEL[row.status],
      reallocationStatus(row),
    ]),
    [5]
  );

  addDetailSheet(
    wb,
    "Penggunaan",
    "Rincian Penggunaan & Alokasi Dana",
    `${data.allocations.length} catatan · alokasi dan uang yang sudah digunakan dibedakan`,
    [
      { header: "ID", width: 9 },
      { header: "Cakupan", width: 28 },
      { header: "Tanggal alokasi", width: 16 },
      { header: "Tanggal digunakan", width: 18 },
      { header: "Keperluan", width: 36 },
      { header: "Nominal (Rp)", width: 18 },
      { header: "Status", width: 20 },
      { header: "Penerima / toko", width: 26 },
      { header: "Catatan / riwayat", width: 44 },
    ],
    data.allocations.map((row) => [
      row.id,
      row.event_title,
      date(row.allocated_on),
      date(row.spent_on),
      row.purpose,
      row.amount,
      CASH_ALLOCATION_STATUS_LABEL[row.status],
      row.recipient || "—",
      allocationAudit(row),
    ]),
    [6]
  );

  const allocationById = new Map(data.allocations.map((row) => [row.id, row]));
  addDetailSheet(
    wb,
    "Barang Terkait",
    "Penerimaan Barang Terkait Penggunaan Dana",
    `${data.receipts.length} catatan · tautan barang, bukan tambahan penerimaan uang`,
    [
      { header: "ID penggunaan", width: 14 },
      { header: "Cakupan", width: 26 },
      { header: "Keperluan alokasi", width: 30 },
      { header: "Barang / kebutuhan", width: 30 },
      { header: "Nama penerima (internal)", width: 26 },
      { header: "Jumlah / keterangan", width: 28 },
      { header: "Status penerimaan", width: 20 },
      { header: "Tanggal diterima", width: 18 },
    ],
    data.receipts.map((receipt) => {
      const allocation = allocationById.get(receipt.allocation_id);
      return [
        receipt.allocation_id,
        allocation?.event_title ?? "Kegiatan tidak ditemukan",
        allocation?.purpose ?? "—",
        receipt.item_name,
        receipt.person_name || "—",
        receipt.qty_label || "Tanpa rincian jumlah",
        receipt.received ? "Sudah diterima" : "Belum diterima",
        date(receipt.received_at),
      ];
    })
  );

  const info = wb.addWorksheet("Info");
  info.columns = [{ width: 30 }, { width: 110 }];
  info.mergeCells("A1:B1");
  info.getCell("A1").value = "Informasi & Cara Membaca Rekap";
  info.getCell("A1").font = { bold: true, size: 15, color: { argb: GREEN } };
  info.getRow(1).height = 25;
  const notes: [string, string][] = [
    ["Cakupan berkas", data.scopeTitle],
    ["Waktu dibuat", formatWIBDateTime(data.generatedAt)],
    ["Uang masuk", "Donasi tunai langsung atau transfer yang sudah terverifikasi pada buku cash_donations."],
    ["Realokasi", "Perpindahan saldo antar-infaq umum dan satu acara; bukan donasi baru."],
    ["Penggunaan", "Dana yang dialokasikan atau sudah benar-benar dipakai; bukan penerimaan."],
    ["Saldo semua cakupan", "Disajikan per acara dan infaq umum; tidak ada saldo operasional gabungan."],
    ["Privasi", "Berkas ini memuat rincian internal (nama pemberi, nominal, referensi, dan catatan). Simpan dan bagikan hanya kepada pihak berwenang."],
  ];
  for (const [label, value] of notes) {
    const row = info.addRow([label, value]);
    row.alignment = { vertical: "top", wrapText: true };
    row.getCell(1).font = { bold: true, color: { argb: GREEN } };
    row.getCell(2).alignment = { vertical: "top", wrapText: true };
  }

  const buffer = await wb.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

/** Nama berkas ASCII aman untuk Content-Disposition. */
export function cashRecapExcelFileName(scopeTitle: string, dateKey: string): string {
  const slug = scopeTitle
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "cakupan";
  return `rekap-infaq-dana-${slug}-${dateKey}.xlsx`;
}
