// Pilihan nama publik untuk setiap kebaikan.
//
// Nama asli/nomor kontak tetap untuk panitia; pilihan ini hanya mengatur apa
// yang boleh dilihat publik. Dipakai bersama oleh lelang barang/tenaga, Infaq
// Dana, formulir, notifikasi, dan rekap.

export type PublicVisibility = "named" | "anonymous" | "hidden";

export const ANONYMOUS_PUBLIC_NAME = "Hamba Allah";
export const HIDDEN_PUBLIC_NAME = "Tanpa nama";

export const PUBLIC_VISIBILITY_LABEL: Record<PublicVisibility, string> = {
  named: "Tampilkan nama",
  anonymous: "Tampilkan sebagai Hamba Allah",
  hidden: "Tidak menampilkan nama kepada publik",
};

/** Baca pilihan form dengan nilai aman untuk data lama. */
export function parsePublicVisibility(raw: unknown): PublicVisibility {
  return raw === "anonymous" || raw === "hidden" || raw === "named" ? raw : "named";
}

export function publicVisibilityOf(showPublic: unknown, publicName: unknown): PublicVisibility {
  if (!showPublic) return "hidden";
  return String(publicName ?? "").trim() === ANONYMOUS_PUBLIC_NAME ? "anonymous" : "named";
}

/**
 * Ubah pilihan menjadi dua kolom yang disimpan.
 * `named` memakai nama yang sudah dibersihkan; bila kosong jatuh ke Hamba Allah.
 */
export function publicVisibilityFields(
  visibility: PublicVisibility,
  name: string
): { publicName: string; showPublic: boolean } {
  if (visibility === "hidden") return { publicName: "", showPublic: false };
  if (visibility === "anonymous") {
    return { publicName: ANONYMOUS_PUBLIC_NAME, showPublic: true };
  }
  return { publicName: name.trim() || ANONYMOUS_PUBLIC_NAME, showPublic: true };
}

/** Nama yang aman ditampilkan. String kosong berarti memang tidak ditampilkan. */
export function publicDisplayName(showPublic: unknown, publicName: unknown, fallback = ""): string {
  if (!showPublic) return "";
  return String(publicName ?? "").trim() || fallback.trim() || ANONYMOUS_PUBLIC_NAME;
}

/** Nama untuk notifikasi: pilihan "tanpa nama" tidak membocorkan nama asli. */
export function publicNotificationName(visibility: PublicVisibility, name: string): string {
  if (visibility === "anonymous") return ANONYMOUS_PUBLIC_NAME;
  if (visibility === "hidden") return "Seseorang";
  return name.trim() || ANONYMOUS_PUBLIC_NAME;
}
