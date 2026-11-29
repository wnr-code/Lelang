import "server-only";
import { getEventById, getEventBySlug, getItemsWithStatus } from "./queries";
import { ITEM_STATUS_LABEL } from "./types";
import type { EventRow, ItemWithStatus } from "./types";
import { REPORT_LOGO_PNG_BASE64, REPORT_LOGO_WIDTH, REPORT_LOGO_HEIGHT } from "./report-logo";

export type ExportScope = "all" | "collected" | "pending";
export type ExportFormat = "pdf" | "xlsx";

export interface ExportRow {
  no: number;
  name: string;
  unit: string;
  target: string;
  submitted: string;
  approved: string;
  collected: string;
  remaining: string;
  status: string;
  receivedAt: string;
  pic: string;
}

export interface ExportData {
  event: EventRow;
  scope: ExportScope;
  scopeLabel: string;
  rows: ExportRow[];
  summary: { total: number; fulfilled: number; process: number; open: number; closed: number };
  generatedAt: string;
  /** "public" = rekap untuk anggota (tanpa login), "admin" = laporan panitia. */
  variant?: "admin" | "public";
}

export const SCOPE_LABEL: Record<ExportScope, string> = {
  all: "Semua Kebutuhan",
  collected: "Sudah Terkumpul",
  pending: "Belum Terkumpul",
};

function fmtDate(s: string | null): string {
  if (!s) return "-";
  const d = new Date(s + (s.length === 10 ? "T00:00:00" : ""));
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
}

// Tanggal ringkas untuk kolom tabel (mis. "28 Nov 2026") agar muat satu baris.
function fmtDateShort(s: string | null): string {
  if (!s) return "-";
  const d = new Date(s + (s.length === 10 ? "T00:00:00" : ""));
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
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
  const items = await getItemsWithStatus(eventId);

  const summary = {
    total: items.length,
    fulfilled: items.filter((i) => i.status === "fulfilled").length,
    process: items.filter((i) => i.status === "process").length,
    open: items.filter((i) => i.status === "open").length,
    closed: items.filter((i) => i.status === "closed").length,
  };

  let filtered: ItemWithStatus[] = items;
  if (scope === "collected") filtered = items.filter((i) => i.status === "fulfilled");
  if (scope === "pending") filtered = items.filter((i) => i.status !== "fulfilled");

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
      collected: i.received_label || "0",
      remaining,
      status: ITEM_STATUS_LABEL[i.status],
      receivedAt: i.received_at ? fmtDateShort(i.received_at.slice(0, 10)) : "—",
      pic: i.pic_name || "—",
    };
  });

  return {
    event,
    scope,
    scopeLabel: SCOPE_LABEL[scope],
    rows,
    summary,
    generatedAt: new Date().toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short" }),
  };
}

/**
 * Data rekap untuk publik (tanpa login). Kegiatan draft tidak boleh diunduh.
 * Isinya sama seperti laporan panitia, namun seluruh kolomnya memang data publik:
 * tidak ada nomor WhatsApp anggota maupun nominal uang.
 */
export async function buildPublicExportData(slug: string, scope: ExportScope): Promise<ExportData | null> {
  const event = await getEventBySlug(slug);
  if (!event || event.status === "draft") return null;
  const data = await buildExportData(event.id, scope);
  if (!data) return null;
  return { ...data, variant: "public" };
}

export function exportFileName(data: ExportData, format: ExportFormat): string {
  const ext = format === "pdf" ? "pdf" : "xlsx";
  const prefix = data.variant === "public" ? "rekap" : "laporan";
  return `${prefix}-${data.event.slug}-${data.scope}.${ext}`;
}

// ---------- Excel (exceljs) ----------

export async function generateExcel(data: ExportData): Promise<Buffer> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Lelang Kebaikan Cigatas";
  wb.created = new Date();
  const ws = wb.addWorksheet("Laporan", { views: [{ state: "frozen", ySplit: 6 }] });

  ws.columns = [
    { key: "no", width: 5 },
    { key: "name", width: 28 },
    { key: "unit", width: 10 },
    { key: "target", width: 18 },
    { key: "submitted", width: 11 },
    { key: "approved", width: 11 },
    { key: "collected", width: 16 },
    { key: "remaining", width: 14 },
    { key: "status", width: 16 },
    { key: "receivedAt", width: 16 },
    { key: "pic", width: 26 },
  ];

  const emerald = "FF059669";
  const cream = "FFFAF6EE";

  // Kop surat: logo CIGATAS di kiri (baris 1-4, kolom A-B), identitas di kanan.
  ws.getRow(1).height = 30;
  ws.getRow(2).height = 22;
  ws.getRow(3).height = 24;
  ws.getRow(4).height = 24;
  ws.getRow(5).height = 16;
  const logoId = wb.addImage({ base64: REPORT_LOGO_PNG_BASE64, extension: "png" });
  ws.addImage(logoId, { tl: { col: 0, row: 0 }, ext: { width: 150, height: 100 } });

  ws.mergeCells("C1:K1");
  const title = ws.getCell("C1");
  title.value = "LELANG KEBAIKAN CIGATAS";
  title.font = { bold: true, size: 16, color: { argb: emerald } };
  title.alignment = { vertical: "middle", horizontal: "left" };

  ws.mergeCells("C2:K2");
  ws.getCell("C2").value = "Korwil Cigatas · Bersama dalam Kebaikan";
  ws.getCell("C2").font = { italic: true, size: 10, color: { argb: "FF047857" } };
  ws.getCell("C2").alignment = { vertical: "middle", horizontal: "left" };

  ws.mergeCells("C3:K3");
  ws.getCell("C3").value = `${data.event.title} — ${data.scopeLabel}`;
  ws.getCell("C3").font = { bold: true, size: 12 };
  ws.getCell("C3").alignment = { vertical: "middle", horizontal: "left" };

  ws.mergeCells("C4:K4");
  ws.getCell("C4").value = `Tanggal kegiatan: ${fmtDate(data.event.event_date)}${data.event.location ? " · " + data.event.location : ""}`;
  ws.getCell("C4").font = { size: 10, color: { argb: "FF78716C" } };
  ws.getCell("C4").alignment = { vertical: "middle", horizontal: "left" };

  ws.mergeCells("A5:K5");
  ws.getCell("A5").value = `Ringkasan: ${data.summary.fulfilled} terpenuhi · ${data.summary.process} dalam proses · ${data.summary.open} dibuka${data.summary.closed ? ` · ${data.summary.closed} ditutup` : ""} (dari ${data.summary.total} item)  ·  PJ = Penanggung Jawab`;
  ws.getCell("A5").font = { size: 10, color: { argb: "FF78716C" } };
  ws.getCell("A5").alignment = { vertical: "middle", horizontal: "left" };

  // Header tabel (baris 6)
  const header = ws.getRow(6);
  header.values = ["No", "Barang / Tenaga", "Satuan", "Target", "Pengajuan", "Disetujui", "Diterima", "Kekurangan", "Status", "Tgl Penerimaan", "PJ"];
  header.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: emerald } };
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = { bottom: { style: "thin", color: { argb: "FF047857" } } };
  });
  header.height = 24;

  // Baris data
  data.rows.forEach((r, idx) => {
    const row = ws.addRow([r.no, r.name, r.unit, r.target, r.submitted, r.approved, r.collected, r.remaining, r.status, r.receivedAt, r.pic]);
    row.eachCell((cell) => {
      cell.alignment = { vertical: "middle", wrapText: true };
      cell.border = { bottom: { style: "hair", color: { argb: "FFE7E5E4" } } };
      if (idx % 2 === 1) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: cream } };
    });
    row.getCell(1).alignment = { horizontal: "center", vertical: "middle" };
    const statusCell = row.getCell(9);
    const color = r.status === "Terpenuhi" ? "FF047857" : r.status === "Dalam proses" ? "FFB45309" : r.status === "Ditutup" ? "FF78716C" : "FF0369A1";
    statusCell.font = { bold: true, color: { argb: color } };
    // Tinggi baris dibiarkan otomatis agar teks wrap tidak terpotong (Excel auto-fit saat dibuka).
  });

  if (data.rows.length === 0) {
    ws.mergeCells(`A7:K7`);
    ws.getCell("A7").value = "Tidak ada data untuk pilihan ini.";
    ws.getCell("A7").font = { italic: true, color: { argb: "FF78716C" } };
  }

  // Catatan kaki
  const footRow = ws.addRow([]);
  const footIdx = footRow.number + 1;
  ws.mergeCells(`A${footIdx}:K${footIdx}`);
  ws.getCell(`A${footIdx}`).value = `Dibuat: ${data.generatedAt} · Satu Kepedulian, Banyak Kebaikan · Tidak memuat nominal uang`;
  ws.getCell(`A${footIdx}`).font = { size: 9, italic: true, color: { argb: "FFA8A29E" } };

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

// ---------- PDF (pdf-lib: font tersemat, tanpa baca file disk) ----------

export async function generatePdf(data: ExportData): Promise<Buffer> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const isPublic = data.variant === "public";
  const docTitle = isPublic ? `Rekap Pemenuhan ${data.event.title}` : `Laporan ${data.event.title} — ${data.scopeLabel}`;
  const doc = await PDFDocument.create();
  doc.setTitle(docTitle);
  doc.setAuthor("Lelang Kebaikan Cigatas");
  doc.setCreator("Lelang Kebaikan Cigatas");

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

  // A4 landscape
  const W = 841.89;
  const H = 595.28;
  const M = 40;
  const pageW = W - M * 2;

  const fixed = [26, 150, 46, 72, 40, 40, 72, 62, 72, 72];
  const cols = [
    { label: "No", w: fixed[0], align: "center" as const },
    { label: "Barang / Tenaga", w: fixed[1], align: "left" as const },
    { label: "Satuan", w: fixed[2], align: "left" as const },
    { label: "Target", w: fixed[3], align: "left" as const },
    { label: "Ajuan", w: fixed[4], align: "center" as const },
    { label: "Setuju", w: fixed[5], align: "center" as const },
    { label: "Diterima", w: fixed[6], align: "left" as const },
    { label: "Kurang", w: fixed[7], align: "left" as const },
    { label: "Status", w: fixed[8], align: "left" as const },
    { label: "Tgl Terima", w: fixed[9], align: "left" as const },
    { label: "PJ", w: pageW - fixed.reduce((a, b) => a + b, 0), align: "left" as const },
  ];

  // Potong teks agar muat dalam kolom (pdf-lib tidak auto-truncate).
  const fit = (text: string, f: typeof font, size: number, maxW: number): string => {
    if (f.widthOfTextAtSize(text, size) <= maxW) return text;
    let t = text;
    while (t.length > 1 && f.widthOfTextAtSize(t + "…", size) > maxW) t = t.slice(0, -1);
    return t + "…";
  };

  // Bungkus teks ke beberapa baris agar muat kolom (tanpa memotong "...").
  const SIZE = 9;
  const LINE_H = 12;
  const PAD_V = 5;
  const PAD_X = 5;
  const wrap = (text: string, f: typeof font, size: number, maxW: number): string[] =>
    wrapLines(text, maxW, (s) => f.widthOfTextAtSize(s, size));

  let page = doc.addPage([W, H]);
  // y dihitung dari atas; konversi ke koordinat pdf-lib (dari bawah).
  const drawText = (text: string, x: number, yTop: number, opts: { f?: typeof font; size?: number; color?: ReturnType<typeof rgb>; align?: "left" | "center"; maxW?: number } = {}) => {
    const f = opts.f ?? font;
    const size = opts.size ?? 9;
    const color = opts.color ?? ink;
    let str = text;
    if (opts.maxW != null) str = fit(text, f, size, opts.maxW);
    let xx = x;
    if (opts.align === "center" && opts.maxW != null) {
      const tw = f.widthOfTextAtSize(str, size);
      xx = x + Math.max(0, (opts.maxW - tw) / 2);
    }
    page.drawText(str, { x: xx, y: H - yTop - size, size, font: f, color });
  };
  const rect = (x: number, yTop: number, w: number, h: number, color: ReturnType<typeof rgb>) => {
    page.drawRectangle({ x, y: H - yTop - h, width: w, height: h, color });
  };
  const hline = (yTop: number) => {
    page.drawLine({ start: { x: M, y: H - yTop }, end: { x: M + pageW, y: H - yTop }, thickness: 0.5, color: line });
  };
  const drawLogo = (x: number, yTop: number, w: number) => {
    const h = (w * REPORT_LOGO_HEIGHT) / REPORT_LOGO_WIDTH;
    page.drawImage(logoPng, { x, y: H - yTop - h, width: w, height: h });
  };
  const drawCellLines = (lines: string[], x: number, yTop: number, w: number, opts: { f?: typeof font; color?: ReturnType<typeof rgb>; align?: "left" | "center" }) => {
    const f = opts.f ?? font;
    let ly = yTop + PAD_V;
    for (const ln of lines) {
      let xx = x + PAD_X;
      if (opts.align === "center") {
        const tw = f.widthOfTextAtSize(ln, SIZE);
        xx = x + Math.max(PAD_X, (w - tw) / 2);
      }
      page.drawText(ln, { x: xx, y: H - ly - SIZE, size: SIZE, font: f, color: opts.color ?? ink });
      ly += LINE_H;
    }
  };

  // Header halaman pertama: logo CIGATAS + identitas
  const logoW = 100;
  drawLogo(M, 30, logoW);
  const tx = M + logoW + 16;
  const tw = pageW - logoW - 16;
  drawText("LELANG KEBAIKAN CIGATAS", tx, 36, { f: bold, size: 17, color: emerald, maxW: tw });
  drawText("Korwil Cigatas · Bersama dalam Kebaikan", tx, 58, { f: oblique, size: 9, color: muted, maxW: tw });
  drawText(`${data.event.title} — ${data.scopeLabel}`, tx, 74, { f: bold, size: 12, color: ink, maxW: tw });
  drawText(`Tanggal kegiatan: ${fmtDate(data.event.event_date)}${data.event.location ? "  ·  " + data.event.location : ""}`, M, 104, { size: 9, color: muted, maxW: pageW });
  drawText(`${isPublic ? "Rekap publik · " : ""}Ringkasan: ${data.summary.fulfilled} terpenuhi · ${data.summary.process} dalam proses · ${data.summary.open} dibuka${data.summary.closed ? ` · ${data.summary.closed} ditutup` : ""} (dari ${data.summary.total} item)`, M, 117, { size: 9, color: muted, maxW: pageW });
  // Keterangan singkatan supaya kolom "PJ" tetap jelas di dokumen cetak.
  drawText("PJ = Penanggung Jawab", M, 129, { f: oblique, size: 8, color: muted, maxW: pageW });

  const rowH = 22;
  let y = 146;

  const drawTableHeader = () => {
    const hl = cols.map((c) => wrap(c.label, bold, SIZE, c.w - PAD_X * 2));
    const hH = Math.max(...hl.map((l) => l.length)) * LINE_H + PAD_V * 2;
    rect(M, y, pageW, hH, emerald);
    let x = M;
    cols.forEach((c, ci) => {
      drawCellLines(hl[ci], x, y, c.w, { f: bold, color: white, align: c.align });
      x += c.w;
    });
    y += hH;
  };
  drawTableHeader();

  if (data.rows.length === 0) {
    drawText("Tidak ada data untuk pilihan ini.", M + 5, y + 6, { f: oblique, size: 9, color: muted });
    y += rowH;
  }

  data.rows.forEach((r, idx) => {
    const vals = [String(r.no), r.name, r.unit, r.target, r.submitted, r.approved, r.collected, r.remaining, r.status, r.receivedAt, r.pic];
    const cellFont = (ci: number) => (ci === 8 ? bold : font);
    const lines = cols.map((c, ci) => wrap(vals[ci], cellFont(ci), SIZE, c.w - PAD_X * 2));
    const rH = Math.max(...lines.map((l) => l.length)) * LINE_H + PAD_V * 2;
    if (y + rH > H - 56) {
      page = doc.addPage([W, H]);
      drawLogo(M, 22, 40);
      drawText("LELANG KEBAIKAN CIGATAS", M + 52, 26, { f: bold, size: 11, color: emerald });
      drawText(`${data.event.title} — ${data.scopeLabel}${isPublic ? " (rekap publik)" : ""}`, M + 52, 42, { size: 9, color: muted, maxW: pageW - 52 });
      y = 64;
      drawTableHeader();
    }
    if (idx % 2 === 1) rect(M, y, pageW, rH, cream);
    let x = M;
    cols.forEach((c, ci) => {
      const isStatus = ci === 8;
      const color = isStatus
        ? r.status === "Terpenuhi" ? rgb(0.016, 0.47, 0.34) : r.status === "Dalam proses" ? rgb(0.706, 0.325, 0.035) : r.status === "Ditutup" ? rgb(0.47, 0.44, 0.42) : rgb(0.012, 0.41, 0.63)
        : ink;
      drawCellLines(lines[ci], x, y, c.w, { f: cellFont(ci), color, align: c.align });
      x += c.w;
    });
    hline(y + rH);
    y += rH;
  });

  // Footer di setiap halaman
  const pages = doc.getPages();
  const foot = isPublic
    ? `Dibuat: ${data.generatedAt}  ·  Rekap publik Lelang Kebaikan Cigatas  ·  Tanpa nomor WhatsApp & nominal uang`
    : `Dibuat: ${data.generatedAt}  ·  Satu Kepedulian, Banyak Kebaikan  ·  Tidak memuat nominal uang`;
  pages.forEach((p, i) => {
    const fw = oblique.widthOfTextAtSize(foot, 8);
    p.drawText(foot, { x: (W - fw) / 2, y: 30, size: 8, font: oblique, color: muted });
    const pn = `Halaman ${i + 1}/${pages.length}`;
    p.drawText(pn, { x: W - M - font.widthOfTextAtSize(pn, 8), y: 30, size: 8, font, color: muted });
  });

  const bytes = await doc.save();
  return Buffer.from(bytes);
}
