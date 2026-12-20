/** Alamat resmi aplikasi — satu sumber untuk tautan verifikasi di dokumen. */
export const SITE_URL = "https://lelang.cgs.my.id";

/** Host DNS dengan titik penutup mengarah ke host yang sama, tetapi bukan URL kanonis. */
export function canonicalHostname(hostname: string): string {
  return hostname.replace(/\.+$/u, "");
}

/** Hapus titik root yang terselip dari URL HTTP(S), tanpa mengubah URL lain. */
export function normalizeHttpUrlHostname(value: string): string {
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return value;
    const hostname = canonicalHostname(url.hostname);
    if (hostname === url.hostname) return value;
    url.hostname = hostname;
    return url.href;
  } catch {
    return value;
  }
}

/** Buat URL berbagi mutlak dari path dan origin, bersihkan titik di kedua input. */
export function absoluteShareUrl(path: string, origin = SITE_URL): string {
  const canonicalOrigin = normalizeHttpUrlHostname(origin);
  return normalizeHttpUrlHostname(new URL(path, canonicalOrigin).toString());
}

/** Tautan rekap publik satu kegiatan (dipakai di footer PDF/Excel). */
export function publicRecapUrl(slug: string): string {
  return `${SITE_URL}/rekap/${encodeURIComponent(slug)}`;
}
