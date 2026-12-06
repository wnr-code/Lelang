// Ringkasan keuangan Infaq Dana untuk bendahara — murni, tanpa akses database.
//
// Empat jalur tidak pernah dijumlahkan sebagai penerimaan:
//   * cash_donations     = uang tunai yang diterima atau transfer yang sudah cocok dengan rekening;
//   * cash_reallocations = perpindahan daya guna saldo umum <-> acara;
//   * cash_allocations   = uang disisihkan / digunakan (bukan penerimaan);
//   * fulfillments       = barang/tenaga yang benar-benar diterima.
//
// Realokasi bukan donasi baru: secara keseluruhan uangnya tidak bertambah.
// Pada satu cakupan, penerimaan realokasi menambah dana tersedia dan realokasi
// keluar menguranginya. Void tetap tersimpan untuk jejak audit, tetapi tidak
// ikut saldo. Barang hasil pembelian tidak pernah ditambahkan sebagai uang.
import type {
  CashAllocationRow,
  CashDonationMethod,
  CashDonationRow,
  CashReallocationRow,
  EventRow,
} from "./types";

export interface CashDonationMethodSummary {
  paymentMethod: CashDonationMethod;
  verifiedCount: number;
  verifiedTotal: number;
  voidCount: number;
  voidTotal: number;
}

/** Ringkasan penerimaan terpisah antara tunai langsung dan transfer. */
export function summarizeCashDonationsByMethod(
  donations: Array<Pick<CashDonationRow, "amount" | "status" | "payment_method">>
): CashDonationMethodSummary[] {
  return (["cash", "transfer"] as const).map((paymentMethod) => {
    const rows = donations.filter((donation) => donation.payment_method === paymentMethod);
    const verified = rows.filter((donation) => donation.status === "verified");
    const voided = rows.filter((donation) => donation.status === "void");
    return {
      paymentMethod,
      verifiedCount: verified.length,
      verifiedTotal: verified.reduce((total, donation) => total + donation.amount, 0),
      voidCount: voided.length,
      voidTotal: voided.reduce((total, donation) => total + donation.amount, 0),
    };
  });
}

export interface CashRecapSummary {
  /** Penerimaan terverifikasi (tunai atau transfer; bukan realokasi). */
  incomeCount: number;
  incomeTotal: number;
  /** Penerimaan yang dibatalkan; tidak ikut saldo. */
  incomeVoidCount: number;
  /** Daya guna saldo yang diterima dari cakupan lain. */
  reallocatedInTotal: number;
  /** Daya guna saldo yang dipindahkan ke cakupan lain. */
  reallocatedOutTotal: number;
  /** Penerimaan terverifikasi + realokasi masuk - realokasi keluar. */
  availableTotal: number;
  /** Dana disisihkan, belum menjadi uang keluar. */
  allocatedTotal: number;
  /** Uang benar-benar sudah digunakan. */
  spentTotal: number;
  /** Alokasi dibatalkan; tidak mengurangi saldo. */
  allocationVoidCount: number;
  /** Realokasi aktif yang menyentuh cakupan ini. */
  reallocationCount: number;
  /** Dana tersedia - dialokasikan - digunakan. */
  unallocatedBalance: number;
  /** Dana tersedia - digunakan (masih termasuk yang dialokasikan). */
  cashBalance: number;
  /**
   * Bagian bantuan Infaq umum yang masih bisa dikembalikan dari acara.
   * Donasi yang sejak awal khusus acara tidak pernah masuk hitungan ini.
   */
  returnableGeneralSupportTotal: number;
  /** True bila alokasi/penggunaan melebihi dana tersedia pada cakupan ini. */
  overAllocated: boolean;
}

/** Cakupan rekap: semua, infaq umum, atau satu kegiatan. */
export type CashScope = "all" | "general" | number;

type ReallocationAmount = Pick<
  CashReallocationRow,
  "from_event_id" | "to_event_id" | "amount" | "status"
>;

export function parseCashScope(raw: unknown): CashScope {
  if (raw === "general" || raw === "umum") return "general";
  if (raw === "all" || raw == null || raw === "") return "all";
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : "all";
}

export function cashScopeEventId(scope: CashScope): number | null | undefined {
  if (scope === "all") return undefined;
  if (scope === "general") return null;
  return scope;
}

export function cashScopeTitle(
  scope: CashScope,
  events: Array<Pick<EventRow, "id" | "title">>
): string {
  if (scope === "all") return "Semua kegiatan & infaq umum";
  if (scope === "general") return "Infaq umum Cigatas";
  return events.find((e) => e.id === scope)?.title ?? "Kegiatan";
}

export function inCashScope(eventId: number | null, scope: CashScope): boolean {
  if (scope === "all") return true;
  if (scope === "general") return eventId == null;
  return eventId === scope;
}

export function filterCashByScope<T extends { event_id: number | null }>(
  rows: T[],
  scope: CashScope
): T[] {
  return rows.filter((r) => inCashScope(r.event_id, scope));
}

/** Realokasi menyentuh cakupan bila menjadi sumber ATAU tujuan. */
export function inReallocationScope(
  row: Pick<CashReallocationRow, "from_event_id" | "to_event_id">,
  scope: CashScope
): boolean {
  if (scope === "all") return true;
  if (scope === "general") return row.from_event_id == null || row.to_event_id == null;
  return row.from_event_id === scope || row.to_event_id === scope;
}

export function filterReallocationsByScope<T extends ReallocationAmount>(
  rows: T[],
  scope: CashScope
): T[] {
  return rows.filter((r) => inReallocationScope(r, scope));
}

function incomingForScope(row: ReallocationAmount, scope: CashScope): boolean {
  if (scope === "all") return true;
  if (scope === "general") return row.to_event_id == null;
  return row.to_event_id === scope;
}

function outgoingForScope(row: ReallocationAmount, scope: CashScope): boolean {
  if (scope === "all") return true;
  if (scope === "general") return row.from_event_id == null;
  return row.from_event_id === scope;
}

/**
 * Ringkasan satu cakupan. Argumen `reallocations` boleh berisi semua baris;
 * fungsi tetap hanya menghitung arah yang sesuai `scope`.
 */
export function summarizeCashRecap(
  donations: Array<Pick<CashDonationRow, "amount" | "status">>,
  allocations: Array<Pick<CashAllocationRow, "amount" | "status">>,
  reallocations: ReallocationAmount[] = [],
  scope: CashScope = "all"
): CashRecapSummary {
  const income = donations.filter((d) => d.status === "verified");
  const allocated = allocations.filter((a) => a.status === "allocated");
  const spent = allocations.filter((a) => a.status === "spent");
  const posted = reallocations.filter((r) => r.status === "posted");
  const incomeTotal = income.reduce((sum, d) => sum + d.amount, 0);
  const allocatedTotal = allocated.reduce((sum, a) => sum + a.amount, 0);
  const spentTotal = spent.reduce((sum, a) => sum + a.amount, 0);
  const reallocatedInTotal = posted
    .filter((r) => incomingForScope(r, scope))
    .reduce((sum, r) => sum + r.amount, 0);
  const reallocatedOutTotal = posted
    .filter((r) => outgoingForScope(r, scope))
    .reduce((sum, r) => sum + r.amount, 0);
  const availableTotal = incomeTotal + reallocatedInTotal - reallocatedOutTotal;
  const unallocatedBalance = availableTotal - allocatedTotal - spentTotal;
  // Pada cakupan acara, donasi yang masuk langsung adalah donasi khusus acara.
  // Yang boleh kembali ke Infaq umum hanya bantuan umum yang masih tersisa
  // setelah seluruh alokasi/penggunaan diperhitungkan. Hasilnya nol bila dana
  // umum sudah terpakai, sehingga donasi khusus acara tidak dapat ikut pindah.
  const returnableGeneralSupportTotal = typeof scope === "number"
    ? Math.max(0, unallocatedBalance - incomeTotal)
    : 0;
  return {
    incomeCount: income.length,
    incomeTotal,
    incomeVoidCount: donations.length - income.length,
    reallocatedInTotal,
    reallocatedOutTotal,
    availableTotal,
    allocatedTotal,
    spentTotal,
    allocationVoidCount: allocations.filter((a) => a.status === "void").length,
    reallocationCount: posted.filter((r) => inReallocationScope(r, scope)).length,
    unallocatedBalance,
    cashBalance: availableTotal - spentTotal,
    returnableGeneralSupportTotal,
    overAllocated: availableTotal < 0 || allocatedTotal + spentTotal > availableTotal,
  };
}

export interface CashScopeBalance {
  /** null = infaq umum. */
  eventId: number | null;
  title: string;
  summary: CashRecapSummary;
  donationCount: number;
  allocationCount: number;
  reallocationCount: number;
}

/**
 * Saldo per kegiatan. Infaq umum dipisah; acara yang belum punya catatan tidak
 * perlu memenuhi tabel rekap. Realokasi hanya dihitung pada cakupan sumber dan
 * tujuan, bukan sebagai penerimaan baru secara keseluruhan.
 */
export function summarizeCashByScope(
  donations: Array<Pick<CashDonationRow, "event_id" | "amount" | "status">>,
  allocations: Array<Pick<CashAllocationRow, "event_id" | "amount" | "status">>,
  events: Array<Pick<EventRow, "id" | "title">>,
  reallocations: ReallocationAmount[] = []
): CashScopeBalance[] {
  const ids = new Set<number | null>();
  for (const d of donations) ids.add(d.event_id);
  for (const a of allocations) ids.add(a.event_id);
  for (const r of reallocations) {
    ids.add(r.from_event_id);
    ids.add(r.to_event_id);
  }
  const eventTitle = new Map(events.map((e) => [e.id, e.title]));
  return [...ids]
    .sort((a, b) => {
      if (a == null) return -1;
      if (b == null) return 1;
      return (eventTitle.get(a) ?? "").localeCompare(eventTitle.get(b) ?? "", "id");
    })
    .map((eventId) => {
      const scope = eventId == null ? "general" : eventId;
      const ds = donations.filter((d) => d.event_id === eventId);
      const as = allocations.filter((a) => a.event_id === eventId);
      const rs = filterReallocationsByScope(reallocations, scope);
      return {
        eventId,
        title: eventId == null ? "Infaq umum Cigatas" : eventTitle.get(eventId) ?? "Kegiatan terhapus",
        summary: summarizeCashRecap(ds, as, rs, scope),
        donationCount: ds.length,
        allocationCount: as.length,
        reallocationCount: rs.length,
      };
    });
}

/** Label ringkas yang dipakai layar dan dokumen rekap. */
export function cashBalanceLabel(summary: CashRecapSummary): string {
  return summary.overAllocated
    ? "Alokasi melebihi dana tersedia — periksa kembali"
    : "Saldo kas setelah penggunaan (masih termasuk yang dialokasikan)";
}
