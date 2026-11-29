// Helper murni (tanpa backend) untuk menghitung status kebutuhan.
// Dipakai oleh jalur SQLite maupun Supabase agar logika status konsisten.
import type { ItemRow, ItemWithStatus, ItemStatus, FulfillmentRow, SubmissionRow } from "./types";

export function deriveItemStatus(item: ItemRow, receivedQty: number, approvedCount: number): ItemStatus {
  // Target tercapai lewat penerimaan fisik (target 0/tanpa angka tidak dihitung).
  if (item.target_qty != null && item.target_qty > 0 && receivedQty >= item.target_qty) return "fulfilled";
  if (!item.is_open) {
    // Ditutup panitia. Dulu selalu "fulfilled" walau 0 diterima sehingga progres
    // publik mengaku terpenuhi padahal belum ada barang masuk. Sekarang jujur:
    // ada penerimaan → panitia menyatakan cukup; belum ada → "Ditutup".
    return receivedQty > 0 ? "fulfilled" : "closed";
  }
  if (approvedCount > 0 || receivedQty > 0) return "process";
  return "open";
}

export function fmtQty(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, "");
}

/** Apakah komitmen item sudah mencapai target (untuk item "secukupnya": ada donatur). */
export function isCommittedFull(item: ItemWithStatus): boolean {
  if (item.target_qty != null) return item.committed_qty >= item.target_qty;
  return item.donor_count > 0;
}

export interface AuctionSummary {
  total: number;
  committedFull: number;
  fulfilled: number;
  process: number;
  open: number;
  closed: number;
  donors: number;
}

/** Ringkasan perkembangan lelang: komitmen vs diterima fisik. */
export function summarizeAuction(items: ItemWithStatus[]): AuctionSummary {
  return {
    total: items.length,
    committedFull: items.filter(isCommittedFull).length,
    fulfilled: items.filter((i) => i.status === "fulfilled").length,
    process: items.filter((i) => i.status === "process").length,
    open: items.filter((i) => i.status === "open").length,
    closed: items.filter((i) => i.status === "closed").length,
    donors: items.reduce((a, i) => a + i.donor_count, 0),
  };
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
  submissions: SubmissionRow[]
): ItemWithStatus[] {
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
    let committedQty = 0;
    let picName = "";
    let receivedAt: string | null = null;
    for (const f of fuls) {
      committedQty += f.qty ?? 0;
      if (f.received) {
        receivedQty += f.qty ?? 0;
        const ts = f.received_at ?? f.created_at;
        if (!receivedAt || ts > receivedAt) receivedAt = ts;
      }
      if (f.is_pic && f.person_name) picName = f.person_name;
    }
    const unitStr = item.unit ? ` ${item.unit}` : "";
    const donors = [...fuls]
      .sort((a, b) => (b.is_pic - a.is_pic) || (b.received - a.received) || a.id - b.id)
      .map((f) => ({
        name: f.person_name,
        qty_label: f.qty_label || (f.qty != null ? `${fmtQty(f.qty)}${unitStr}` : ""),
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
      donors,
      pic_name: picName,
      received_at: receivedAt,
      status: deriveItemStatus(item, receivedQty, approvedCount),
    };
  });
}
