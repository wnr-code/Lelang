/**
 * Kontrak notifikasi aktivitas yang dipakai bersama server & layar.
 * Sengaja tanpa "server-only" agar komponen klien bisa menampilkan matriks
 * sasaran tanpa menarik kode database ke bundel browser.
 */

import type { CigatasVoiceId } from "./cigatas-audio";

export type ActivityKind = "bid" | "proposal" | "approved" | "fulfilled";
export type PushRole = "anggota" | "panitia";

/** Matriks sasaran — satu sumber untuk dispatcher, uji, dan tabel di layar panitia. */
export const ACTIVITY_AUDIENCE: Record<ActivityKind, { panitia: boolean; anggota: boolean }> = {
  bid: { panitia: true, anggota: true },
  proposal: { panitia: true, anggota: false },
  approved: { panitia: true, anggota: true },
  fulfilled: { panitia: true, anggota: true },
};

export const ACTIVITY_LABEL: Record<ActivityKind, string> = {
  bid: "Anggota ikut lelang",
  proposal: "Pengajuan item baru",
  approved: "Item disetujui",
  fulfilled: "Item terpenuhi",
};

/** Urutan baris tabel "siapa menerima apa" di halaman panitia. */
export const ACTIVITY_ROWS: Array<{ kind: ActivityKind; label: string; panitia: boolean; anggota: boolean }> = (
  ["bid", "proposal", "approved", "fulfilled"] as ActivityKind[]
).map((kind) => ({ kind, label: ACTIVITY_LABEL[kind], ...ACTIVITY_AUDIENCE[kind] }));

export interface ActivityPayload {
  type: "activity";
  kind: ActivityKind;
  title: string;
  body: string;
  url: string;
  tag: string;
  image: string;
  /** Epoch milidetik — dipakai Android menampilkan waktu notifikasi. */
  timestamp: number;
  /** Voice diputar hanya di aplikasi dan hanya bila pengguna mengaktifkannya. */
  voiceId?: CigatasVoiceId;
}

export interface NotifyLogRow {
  id: number;
  kind: string;
  tag: string;
  title: string;
  body: string;
  panitia: number;
  anggota: number;
  sent: number;
  failed: number;
  created_at: string;
}
