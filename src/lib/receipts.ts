/**
 * Resi pelacakan milik anggota — salinan di perangkat (localStorage).
 *
 * Sumber kebenaran tetap di server: kolom `submissions.track_code` /
 * `item_proposals.track_code` di database, permanen. Salinan ini hanya supaya
 * anggota tidak kehilangan kode setelah menutup kartu sukses, dan bisa membuka
 * lagi lacak pengajuannya tanpa mengingat kode.
 *
 * Tidak menyimpan nomor WA maupun nominal uang — hanya kode, nama item, jenis.
 */
export interface Receipt {
  code: string;
  kind: "infaq" | "usulan";
  itemName: string;
  at: number;
}

export const RECEIPTS_KEY = "cigatas_resi";
const MAX_RECEIPTS = 60;

export function loadReceipts(): Receipt[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECEIPTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((r): r is Receipt => !!r && typeof r.code === "string" && typeof r.itemName === "string")
      .map((r): Receipt => ({
        code: r.code,
        kind: r.kind === "usulan" ? "usulan" : "infaq",
        itemName: r.itemName,
        at: Number(r.at) || 0,
      }))
      .sort((a, b) => b.at - a.at);
  } catch {
    return [];
  }
}

export function saveReceipt(r: Omit<Receipt, "at"> & { at?: number }): void {
  if (typeof window === "undefined") return;
  try {
    const list = loadReceipts().filter((x) => x.code !== r.code);
    list.unshift({ ...r, at: r.at ?? Date.now() });
    window.localStorage.setItem(RECEIPTS_KEY, JSON.stringify(list.slice(0, MAX_RECEIPTS)));
  } catch {
    /* penyimpanan penuh / mode privat — abaikan, kode tetap ada di server */
  }
}

export function removeReceipt(code: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(RECEIPTS_KEY, JSON.stringify(loadReceipts().filter((r) => r.code !== code)));
  } catch {}
}

export function clearReceipts(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(RECEIPTS_KEY);
  } catch {}
}
