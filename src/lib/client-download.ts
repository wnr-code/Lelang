// Unduhan berkas di sisi klien: fetch + blob, bukan window.location.href.
//
// Kenapa: navigasi langsung membuat halaman panitia "berpindah" sesaat, gagal
// tanpa pesan bila server mengembalikan JSON galat (mis. sesi habis), dan nama
// berkas tidak bisa dikendalikan. Dengan fetch kita bisa menampilkan spinner,
// pesan galat yang jelas, dan memakai nama berkas dari server (bertanggal WIB).

export interface DownloadResult {
  ok: boolean;
  filename: string;
  error?: string;
}

/** Ambil nama berkas dari Content-Disposition; jatuh ke nama cadangan. */
export function filenameFromDisposition(header: string | null, fallback: string): string {
  const raw = String(header ?? "");
  const utf = /filename\*=UTF-8''([^;]+)/i.exec(raw);
  if (utf?.[1]) {
    try {
      return decodeURIComponent(utf[1]).replace(/[/\\]/g, "-");
    } catch {
      /* header rusak: pakai cadangan */
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(raw);
  const name = (plain?.[1] ?? "").trim().replace(/[/\\]/g, "");
  return name || fallback;
}

/**
 * Unduh berkas dari endpoint aplikasi. Selalu melepas object URL agar tidak
 * menumpuk memori di HP, dan tidak pernah menavigasi keluar halaman.
 */
export async function downloadFile(url: string, fallbackName: string): Promise<DownloadResult> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) {
      let msg = "Gagal menyiapkan berkas. Coba lagi sebentar.";
      try {
        const j = await res.json();
        if (j?.error) msg = String(j.error);
      } catch {
        /* bukan JSON: pakai pesan umum */
      }
      if (res.status === 401) msg = "Sesi panitia berakhir. Muat ulang halaman lalu login kembali.";
      return { ok: false, filename: "", error: msg };
    }
    const filename = filenameFromDisposition(res.headers.get("Content-Disposition"), fallbackName);
    const blob = await res.blob();
    if (blob.size === 0) return { ok: false, filename: "", error: "Berkas kosong. Coba lagi sebentar." };
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = filename;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    // Jeda agar unduhan sempat mulai sebelum URL dilepas (Safari/Android).
    setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
    return { ok: true, filename };
  } catch {
    return { ok: false, filename: "", error: "Koneksi bermasalah. Periksa internet lalu coba lagi." };
  }
}
