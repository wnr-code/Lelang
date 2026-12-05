/** Alamat resmi aplikasi — satu sumber untuk tautan verifikasi di dokumen. */
export const SITE_URL = "https://lelang.cgs.my.id";

/** Tautan rekap publik satu kegiatan (dipakai di footer PDF/Excel). */
export function publicRecapUrl(slug: string): string {
  return `${SITE_URL}/rekap/${encodeURIComponent(slug)}`;
}
