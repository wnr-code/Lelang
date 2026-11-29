// Informasi terbaru: pengumuman singkat yang ditulis panitia di dashboard admin
// dan tampil ke publik (beranda + halaman Informasi) tanpa perlu login anggota.
// Disimpan di app_settings key `latest_info` sebagai JSON {text, updated_at}.

export type LatestInfo = { text: string; updatedAt: string | null };

export const LATEST_INFO_MAX = 1000;
export const LATEST_INFO_KEY = "latest_info";

/** Parse nilai tersimpan; toleran terhadap teks polos lama (legacy). */
export function parseLatestInfo(raw: string | null | undefined): LatestInfo {
  if (!raw) return { text: "", updatedAt: null };
  try {
    const o = JSON.parse(raw) as { text?: unknown; updated_at?: unknown };
    if (o && typeof o.text === "string") {
      return { text: o.text, updatedAt: typeof o.updated_at === "string" ? o.updated_at : null };
    }
  } catch {}
  return { text: String(raw), updatedAt: null };
}

/** Serialisasi untuk disimpan (selalu JSON dengan timestamp pembaruan). */
export function serializeLatestInfo(text: string): string {
  return JSON.stringify({ text, updated_at: new Date().toISOString() });
}
