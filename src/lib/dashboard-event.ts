import type { ItemWithStatus } from "./types";

export interface DashboardEventWork {
  totalItems: number;
  fulfilledItems: number;
  pendingSubmissions: number;
  pendingFulfillments: number;
  pendingProposals: number;
}

/**
 * Ringkasan satu kegiatan untuk dasbor. Hitung hanya antrean yang perlu
 * tindakan panitia; komitmen tidak pernah disamakan dengan barang diterima.
 */
export function summarizeDashboardEventWork(
  items: readonly ItemWithStatus[],
  pendingProposals = 0,
): DashboardEventWork {
  return {
    totalItems: items.length,
    fulfilledItems: items.filter((item) => item.status === "fulfilled").length,
    pendingSubmissions: items.reduce((total, item) => total + item.pending_count, 0),
    pendingFulfillments: items.reduce(
      (total, item) => total + Math.max(0, item.delivery_count - item.received_count),
      0,
    ),
    pendingProposals,
  };
}
