// Helper murni (tanpa backend) untuk menghitung status kebutuhan.
// Dipakai oleh jalur SQLite maupun Supabase agar logika status konsisten.
import type { ItemRow, ItemWithStatus, ItemStatus, FulfillmentRow, SubmissionRow } from "./types";
import { parseTargetQty } from "./qty";
import { publicDisplayName } from "./public-name";

export interface ComputeItemsOptions {
  /** Publik: nama disaring sesuai izin dan memakai kunci samaran. */
  audience?: "internal" | "public";
  /** HMAC/acak dari lapisan server; dipakai menghitung orang tanpa nama asli. */
  contributorKey?: (personName: string) => string;
}

/**
 * Status kebutuhan. `receivedCount` = jumlah catatan yang sudah diterima fisik.
 *
 * Kenapa perlu receivedCount, bukan hanya receivedQty: bantuan tanpa angka
 * ("Team Randegan", "Secukupnya", "Seikhlasnya") disimpan dengan qty null, jadi
 * jumlah qty tetap 0 walau panitia sudah menandai diterima. Dulu itu membuat
 * item tidak pernah terhitung terpenuhi dan progres publik macet di 0.
 */
export function deriveItemStatus(
  item: ItemRow,
  receivedQty: number,
  approvedCount: number,
  receivedCount = 0
): ItemStatus {
  const adaDiterima = receivedCount > 0 || receivedQty > 0;
  const punyaTargetAngka = item.target_qty != null && item.target_qty > 0;

  if (punyaTargetAngka) {
    // Target berupa angka: tercapai bila jumlah diterima mencapai target.
    if (receivedQty >= (item.target_qty as number)) return "fulfilled";
  } else if (receivedCount > 0) {
    // Target "secukupnya" (tanpa angka): tidak ada angka yang bisa dicapai, jadi
    // bukti pemenuhannya adalah adanya penyerahan yang sudah diterima panitia.
    return "fulfilled";
  }

  if (!item.is_open) {
    // Ditutup panitia: ada penerimaan → cukup/terpenuhi; belum ada → "Ditutup".
    return adaDiterima ? "fulfilled" : "closed";
  }
  if (approvedCount > 0 || adaDiterima) return "process";
  return "open";
}

/**
 * Persentase progres SATU kebutuhan — satu rumus dipakai kartu, papan, dan
 * banner Lelang Live supaya tidak ada angka yang berbeda antar tampilan.
 * Untuk target tanpa angka, satuannya adalah orang/penyerahan, bukan qty.
 */
export function itemPercents(item: ItemWithStatus): { committed: number; received: number } {
  if (item.target_qty != null && item.target_qty > 0) {
    const max = item.target_qty;
    return {
      committed: Math.min(100, Math.round((item.committed_qty / max) * 100)),
      received: Math.min(100, Math.round((item.received_qty / max) * 100)),
    };
  }
  return {
    committed: item.donor_count > 0 ? 100 : 0,
    received: item.received_count > 0 ? 100 : 0,
  };
}

/**
 * Jumlah yang ditampilkan untuk satu penyerahan.
 *
 * `qty_label` adalah teks kesediaan awal dari anggota (mis. "2", "1 Pak Esse",
 * "Team Randegan"), sedangkan `qty` adalah jumlah yang DICATAT PANITIA setelah
 * barang benar-benar diterima. Keduanya bisa berbeda: contoh nyata, baner
 * diajukan dengan label "2" tetapi yang dibuat & dipasang hanya 1, sehingga
 * panitia mencatat qty = 1.
 *
 * Dulu label selalu menang, jadi kartu menulis "2" padahal progres menghitung
 * "1 Baner" — dan pesan follow up WhatsApp ikut menyebut jumlah yang salah.
 * Sekarang: bila angka pada label bertentangan dengan jumlah tercatat, jumlah
 * tercatat yang dipakai. Label yang membawa keterangan tambahan (merek, ukuran)
 * tetap dipertahankan karena angkanya cocok.
 */
export function fulfillmentQtyLabel(
  f: Pick<FulfillmentRow, "qty" | "qty_label">,
  unit: string
): string {
  const tercatat = f.qty != null ? `${fmtQty(f.qty)}${unit ? ` ${unit}` : ""}` : "";
  const label = String(f.qty_label ?? "").trim();
  if (!label) return tercatat;
  if (f.qty == null) return label; // bantuan tanpa angka: label satu-satunya keterangan
  const angkaLabel = parseTargetQty(label);
  if (angkaLabel != null && angkaLabel !== f.qty) return tercatat;
  return label;
}

/** Label asli bila berbeda dari jumlah tercatat — untuk keterangan kecil panitia. */
export function staleQtyLabel(
  f: Pick<FulfillmentRow, "qty" | "qty_label">,
  unit: string
): string {
  const label = String(f.qty_label ?? "").trim();
  if (!label || f.qty == null) return "";
  const angkaLabel = parseTargetQty(label);
  return angkaLabel != null && angkaLabel !== f.qty ? label : "";
}

export function fmtQty(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, "");
}

/**
 * Apakah komitmen item sudah mencapai target (untuk item "secukupnya": ada donatur).
 *
 * Syaratnya target_qty > 0, sama seperti deriveItemStatus & itemPercents.
 * Dulu hanya diuji `!= null`, sehingga target 0 selalu dianggap "komitmen penuh"
 * walau belum ada satu pun donatur — banner menghitung item kosong sebagai janji.
 */
export function isCommittedFull(item: ItemWithStatus): boolean {
  if (item.target_qty != null && item.target_qty > 0) return item.committed_qty >= item.target_qty;
  return item.donor_count > 0;
}

export interface AuctionSummary {
  total: number;
  committedFull: number;
  fulfilled: number;
  process: number;
  open: number;
  closed: number;
  /** Jumlah ORANG unik satu kegiatan (satu orang membantu 3 item dihitung 1). */
  donors: number;
  /** Jumlah kesediaan per item — boleh lebih besar dari donors. */
  commitments: number;
  /** Masih butuh bantuan: dibuka + dalam proses. */
  needHelp: number;
}

/** Ringkasan perkembangan lelang: komitmen vs diterima fisik. */
export function summarizeAuction(items: ItemWithStatus[]): AuctionSummary {
  // Nama dinormalkan sama seperti donor_count per item (trim + huruf kecil).
  // Dulu donors = jumlah donor_count tiap item, sehingga orang yang membantu
  // beberapa kebutuhan dihitung berulang ("15 donatur" padahal 13 orang).
  const orang = new Set<string>();
  for (const it of items) {
    for (const d of it.donors ?? []) orang.add(d.person_key || d.name.trim().toLowerCase());
    // Yang memilih tanpa nama tetap dihitung sebagai orang, tanpa membuka nama.
    const hiddenKeys = it.hidden_person_keys?.length
      ? it.hidden_person_keys
      : Array.from({ length: it.hidden_donor_count ?? 0 }, (_, i) => `hidden:${it.id}:${i}`);
    for (const key of hiddenKeys) orang.add(key);
  }
  const open = items.filter((i) => i.status === "open").length;
  const process = items.filter((i) => i.status === "process").length;
  return {
    total: items.length,
    committedFull: items.filter(isCommittedFull).length,
    fulfilled: items.filter((i) => i.status === "fulfilled").length,
    process,
    open,
    closed: items.filter((i) => i.status === "closed").length,
    donors: orang.size,
    commitments: items.reduce((a, i) => a + i.donor_count, 0),
    needHelp: open + process,
  };
}

/**
 * Teks "Diterima" yang jujur untuk layar & dokumen.
 *
 * Dulu hanya angka yang ditampilkan, sehingga penyerahan berlabel saja
 * ("Team Randegan", "Dana bumbu dapur") tercetak "0" walau sudah diterima.
 * Sekarang: angka bila ada, label asli bila tidak ada angka, dan gabungan
 * bila keduanya ada — selalu disertai tanda "tanpa angka" agar tidak dibaca
 * sebagai nol barang.
 */
export function receivedDisplay(item: ItemWithStatus): { text: string; unnumbered: number; count: number } {
  const count = item.received_count;
  const unnumbered = item.received_unnumbered ?? 0;
  if (count === 0) return { text: "Belum ada", unnumbered: 0, count: 0 };
  const labels = (item.received_labels ?? []).filter(Boolean);
  const labelText = labels.length ? labels.join(", ") : "tanpa angka";
  if (item.received_qty > 0 && unnumbered > 0) {
    return { text: `${item.received_label} + ${unnumbered} tanpa angka`, unnumbered, count };
  }
  if (item.received_qty > 0) return { text: item.received_label, unnumbered: 0, count };
  return { text: `${labelText} (tanpa angka)`, unnumbered, count };
}

/** Cakupan laporan/unduhan. Satu sumber untuk PDF, Excel, dan tombolnya. */
export type ReportScope = "all" | "collected" | "partial" | "pending" | "closed";

export const REPORT_SCOPE_LABEL: Record<ReportScope, string> = {
  all: "Semua Kebutuhan",
  collected: "Sudah Terpenuhi",
  partial: "Sebagian Diterima",
  pending: "Masih Dibutuhkan",
  closed: "Ditutup Panitia",
};

export const REPORT_SCOPE_DESC: Record<ReportScope, string> = {
  all: "Seluruh kebutuhan kegiatan",
  collected: "Sudah diterima penuh / sudah ada penyerahan diterima",
  partial: "Sudah ada yang diterima, tetapi belum memenuhi target",
  pending: "Masih dibuka atau dalam proses (termasuk yang baru sebagian)",
  closed: "Ditutup panitia tanpa barang masuk",
};

/**
 * Saringan baris laporan. "collected + pending + closed" membagi habis "all";
 * "partial" adalah irisannya dengan penerimaan nyata (bukan tambahan kategori).
 */
export function filterForReportScope(items: ItemWithStatus[], scope: ReportScope): ItemWithStatus[] {
  switch (scope) {
    case "collected":
      return items.filter((i) => i.status === "fulfilled");
    case "partial":
      return items.filter((i) => i.status !== "fulfilled" && (i.received_count > 0 || i.received_qty > 0));
    case "pending":
      return items.filter((i) => i.status === "open" || i.status === "process");
    case "closed":
      return items.filter((i) => i.status === "closed");
    default:
      return items;
  }
}

/** Saringan status papan lelang publik: "all" = tab Semua. */
export type StatusFilter = ItemStatus | "all";

/**
 * Saring kebutuhan menurut status. Tab "Semua" mengembalikan daftar apa adanya
 * (tidak menyalin & tidak mengurutkan ulang) supaya urutan panitia tetap.
 * "fulfilled" = barang/tenaga sudah diterima panitia — lihat deriveItemStatus.
 */
export function filterItemsByStatus(items: ItemWithStatus[], status: StatusFilter): ItemWithStatus[] {
  return status === "all" ? items : items.filter((i) => i.status === status);
}

/** Jumlah kebutuhan per status, untuk angka pada tab status. */
export function countItemStatuses(items: ItemWithStatus[]): Record<ItemStatus, number> {
  const m: Record<ItemStatus, number> = { open: 0, process: 0, fulfilled: 0, closed: 0 };
  for (const i of items) m[i.status] += 1;
  return m;
}

/**
 * Urutan tampil papan lelang publik: kebutuhan yang BELUM punya PJ
 * (penanggung jawab) ditaruh paling atas agar segera terlihat & dibantu,
 * lalu yang masih terbuka, lalu urutan panitia. Tidak mengubah data.
 */
export function auctionSort(items: ItemWithStatus[]): ItemWithStatus[] {
  const rank = (i: ItemWithStatus) => (i.status === "fulfilled" || i.status === "closed" ? 2 : i.status === "open" ? 0 : 1);
  return [...items].sort(
    (a, b) =>
      (a.pic_name ? 1 : 0) - (b.pic_name ? 1 : 0) || // tanpa PJ dulu
      rank(a) - rank(b) || // terbuka -> proses -> terpenuhi
      a.sort_order - b.sort_order ||
      a.id - b.id
  );
}

/**
 * Hitung ItemWithStatus[] dari baris mentah items + fulfillments + submissions
 * (semua sudah difilter untuk satu kegiatan). Logika identik dengan agregasi SQL
 * SQLite: received_qty = SUM(qty WHERE received), pic = person_name WHERE is_pic,
 * approved/pending = COUNT submissions per status.
 */
export function computeItemsWithStatus(
  items: ItemRow[],
  fulfillments: FulfillmentRow[],
  submissions: SubmissionRow[],
  options: ComputeItemsOptions = {}
): ItemWithStatus[] {
  const publik = options.audience === "public";
  const fulByItem = new Map<number, FulfillmentRow[]>();
  for (const f of fulfillments) {
    const arr = fulByItem.get(f.item_id) ?? [];
    arr.push(f);
    fulByItem.set(f.item_id, arr);
  }
  const subByItem = new Map<number, SubmissionRow[]>();
  for (const s of submissions) {
    const arr = subByItem.get(s.item_id) ?? [];
    arr.push(s);
    subByItem.set(s.item_id, arr);
  }

  return items.map((item) => {
    const fuls = fulByItem.get(item.id) ?? [];
    const subs = subByItem.get(item.id) ?? [];
    let receivedQty = 0;
    let receivedCount = 0;
    let committedQty = 0;
    let picName = "";
    let receivedAt: string | null = null;
    let receivedUnnumbered = 0;
    const receivedLabels: string[] = [];
    const hiddenPeople = new Set<string>();
    for (const f of fuls) {
      committedQty += f.qty ?? 0;
      if (f.show_public === 0) hiddenPeople.add(f.person_name.trim().toLowerCase());
      if (f.received) {
        receivedCount += 1;
        receivedQty += f.qty ?? 0;
        // Penyerahan berlabel saja (mis. "Team Randegan") tetap bukti pemenuhan.
        // Tanpa ini laporan menulis "Diterima 0" padahal statusnya Terpenuhi.
        if (f.qty == null) {
          receivedUnnumbered += 1;
          const lbl = String(f.qty_label ?? "").trim();
          // Keterangan bisa memuat nama samaran (mis. "Team Randegan").
          // Pilihan tanpa nama tidak boleh bocor lewat teks penerimaan.
          if (lbl && (!publik || f.show_public !== 0)) receivedLabels.push(lbl);
        }
        const ts = f.received_at ?? f.created_at;
        if (!receivedAt || ts > receivedAt) receivedAt = ts;
      }
      if (f.is_pic && f.person_name) {
        picName = publik
          ? publicDisplayName(f.show_public, f.public_name)
          : f.person_name;
      }
    }
    const unitStr = item.unit ? ` ${item.unit}` : "";
    const donors = [...fuls]
      .sort((a, b) => (b.is_pic - a.is_pic) || (b.received - a.received) || a.id - b.id)
      .filter((f) => !publik || f.show_public !== 0)
      .map((f) => ({
        name: publik ? publicDisplayName(f.show_public, f.public_name) : f.person_name,
        person_key: options.contributorKey?.(f.person_name),
        qty_label: fulfillmentQtyLabel(f, item.unit),
        received: !!f.received,
        is_pic: !!f.is_pic,
      }));
    const approvedSubs = subs.filter((s) => s.status === "approved" || s.status === "done");
    const approvedCount = approvedSubs.length;
    const approvedQty = approvedSubs.reduce((a, s) => a + (s.qty ?? 0), 0);
    const pendingCount = subs.filter((s) => s.status === "pending" || s.status === "needs_confirmation").length;
    return {
      ...item,
      received_qty: receivedQty,
      received_label: receivedQty > 0 ? `${fmtQty(receivedQty)}${unitStr}` : "",
      received_unnumbered: receivedUnnumbered,
      received_labels: receivedLabels,
      committed_qty: committedQty,
      committed_label: committedQty > 0 ? `${fmtQty(committedQty)}${unitStr}` : "",
      submitted_count: subs.length,
      approved_count: approvedCount,
      approved_qty: approvedQty,
      pending_count: pendingCount,
      // Jumlah ORANG (bukan jumlah catatan). Penyerahan bertahap membuat satu
      // orang punya beberapa catatan; dulu "Patungan · 4 orang" padahal 2 orang.
      donor_count: new Set(fuls.map((f) => f.person_name.trim().toLowerCase())).size,
      delivery_count: fuls.length,
      received_count: receivedCount,
      donors,
      hidden_donor_count: hiddenPeople.size,
      hidden_person_keys: [...hiddenPeople].map((n) => options.contributorKey?.(n) || n),
      pic_name: picName,
      received_at: receivedAt,
      status: deriveItemStatus(item, receivedQty, approvedCount, receivedCount),
    };
  });
}
