// Angka kebaikan untuk publik — helper murni, dipakai SQLite maupun Supabase.
//
// Sebelumnya angka ini hanya ada di dasbor panitia (jumlah donatur, kebutuhan
// terpenuhi, barang diterima). Padahal tidak ada data pribadi di dalamnya dan
// justru berguna untuk menyemangati warga, jadi sekarang ditampilkan di beranda.
import type { ItemWithStatus } from "./types";

export interface PublicImpact {
  /** Kegiatan yang boleh dilihat publik (draft tidak dihitung). */
  events: number;
  /** Orang unik yang bantuannya sudah dicatat panitia. */
  donors: number;
  /** Total kebutuhan pada kegiatan publik. */
  items: number;
  /** Kebutuhan yang sudah terpenuhi (diterima fisik). */
  fulfilled: number;
  /** Jumlah catatan penyerahan yang sudah diterima fisik. */
  received: number;
}

/**
 * Hitung ringkasan dari item yang statusnya sudah dihitung oleh
 * computeItemsWithStatus — sehingga definisi "terpenuhi" dan "donatur" persis
 * sama dengan kartu kebutuhan dan banner Lelang Live.
 *
 * Donatur diambil dari catatan pemenuhan (fulfillment), bukan dari pengajuan:
 * pengajuan yang masih menunggu atau ditolak belum menjadi kesediaan.
 */
export function tallyPublicImpact(events: number, items: ItemWithStatus[]): PublicImpact {
  const orang = new Set<string>();
  let received = 0;
  for (const it of items) {
    received += it.received_count;
    for (const d of it.donors ?? []) orang.add(d.person_key || d.name.trim().toLowerCase());
    // Kontribusi tanpa nama tetap dihitung sekali per orang lintas kebutuhan.
    const hiddenKeys = it.hidden_person_keys?.length
      ? it.hidden_person_keys
      : Array.from({ length: it.hidden_donor_count ?? 0 }, (_, i) => `hidden:${it.id}:${i}`);
    for (const key of hiddenKeys) orang.add(key);
  }
  return {
    events,
    donors: orang.size,
    items: items.length,
    fulfilled: items.filter((i) => i.status === "fulfilled").length,
    received,
  };
}
