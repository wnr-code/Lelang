// Helper murni (tanpa backend) untuk menghitung status kebutuhan.
// Dipakai oleh jalur SQLite maupun Supabase agar logika status konsisten.
import type { ItemRow, ItemWithStatus, ItemStatus, FulfillmentRow, SubmissionRow } from "./types";

export function deriveItemStatus(item: ItemRow, receivedQty: number, approvedCount: number): ItemStatus {
  if (!item.is_open) return "fulfilled";
  if (item.target_qty != null && receivedQty >= item.target_qty) return "fulfilled";
  if (approvedCount > 0 || receivedQty > 0) return "process";
  return "open";
}

export function fmtQty(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, "");
}

/**
 * Urutan tampil papan lelang publik: kebutuhan yang BELUM punya koordinator
 * (penanggung jawab) ditaruh paling atas agar segera terlihat & dibantu,
 * lalu yang masih terbuka, lalu urutan panitia. Tidak mengubah data.
 */
export function auctionSort(items: ItemWithStatus[]): ItemWithStatus[] {
  const rank = (i: ItemWithStatus) => (i.status === "fulfilled" ? 2 : i.status === "open" ? 0 : 1);
  return [...items].sort(
    (a, b) =>
      (a.pic_name ? 1 : 0) - (b.pic_name ? 1 : 0) || // tanpa koordinator dulu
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
    let picName = "";
    let receivedAt: string | null = null;
    for (const f of fuls) {
      if (f.received) {
        receivedQty += f.qty ?? 0;
        const ts = f.received_at ?? f.created_at;
        if (!receivedAt || ts > receivedAt) receivedAt = ts;
      }
      if (f.is_pic && f.person_name) picName = f.person_name;
    }
    const approvedSubs = subs.filter((s) => s.status === "approved" || s.status === "done");
    const approvedCount = approvedSubs.length;
    const approvedQty = approvedSubs.reduce((a, s) => a + (s.qty ?? 0), 0);
    const pendingCount = subs.filter((s) => s.status === "pending" || s.status === "needs_confirmation").length;
    const unit = item.unit ? ` ${item.unit}` : "";
    return {
      ...item,
      received_qty: receivedQty,
      received_label: receivedQty > 0 ? `${fmtQty(receivedQty)}${unit}` : "",
      submitted_count: subs.length,
      approved_count: approvedCount,
      approved_qty: approvedQty,
      pending_count: pendingCount,
      donor_count: fuls.length,
      pic_name: picName,
      received_at: receivedAt,
      status: deriveItemStatus(item, receivedQty, approvedCount),
    };
  });
}
