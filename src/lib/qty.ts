/**
 * Parsing angka target kebutuhan — format Indonesia.
 *
 * Dipakai bersama oleh server action SQLite & Supabase supaya hasilnya selalu sama.
 * Sebelumnya "1.000 Pcs" terbaca 1 (bukan 1000) dan "2.500 Dus" terbaca 2.5, sehingga
 * target & progres pemenuhan salah. Sekarang titik ribuan dikenali dengan benar.
 *
 * Aturan:
 *  - "1.000"      → 1000   (titik = pemisah ribuan, kelompok 3 digit)
 *  - "2.500 Dus"  → 2500
 *  - "1.234,5 Kg" → 1234.5 (titik ribuan + koma desimal)
 *  - "1,5 Kg"     → 1.5    (koma = desimal)
 *  - "1.5 Kg"     → 1.5    (titik bukan kelompok 3 digit → desimal)
 *  - "Secukupnya" → null   (target tanpa angka)
 */

/** Ambil token angka di awal label, lalu normalisasi ke Number. */
export function parseTargetQty(targetLabel: string): number | null {
  const raw = String(targetLabel ?? "").trim();
  if (!raw) return null;
  // Angka di depan, boleh memakai titik/koma sebagai pemisah ribuan atau desimal.
  const m = raw.match(/^(\d[\d.,]*)/);
  if (!m) return null;
  let token = m[1];
  // Buang pemisah yang menggantung di akhir (mis. "40." atau "40,").
  token = token.replace(/[.,]+$/, "");
  if (!token) return null;

  const hasDot = token.includes(".");
  const hasComma = token.includes(",");

  if (hasDot && hasComma) {
    // Keduanya ada: titik = ribuan, koma = desimal (1.234,5).
    token = token.replace(/\./g, "").replace(",", ".");
  } else if (hasComma) {
    // Hanya koma: desimal bila satu koma & bukan kelompok 3 digit, selain itu ribuan.
    const parts = token.split(",");
    const isThousands = parts.length > 2 || (parts.length === 2 && parts[1].length === 3 && parts[0].length <= 3);
    token = isThousands ? parts.join("") : token.replace(",", ".");
  } else if (hasDot) {
    // Hanya titik: kelompok 3 digit berulang → ribuan (1.000 / 1.234.567), else desimal.
    const isThousands = /^\d{1,3}(\.\d{3})+$/.test(token);
    if (isThousands) token = token.replace(/\./g, "");
  }

  const n = Number(token);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

/**
 * Tebak satuan dari label target bila kolom satuan dikosongkan.
 * "40 Kg" → "Kg", "6 Orang" → "Orang", "Secukupnya" → "".
 */
export function guessUnit(targetLabel: string): string {
  const raw = String(targetLabel ?? "").trim();
  const m = raw.match(/^\d[\d.,]*\s+(.+)$/);
  if (!m) return "";
  return m[1].trim().slice(0, 30);
}



/**
 * Satuan yang tersimpan berbeda dengan satuan yang tertulis di target?
 * Mis. unit "Persegi" tetapi target "250 Mter" → laporan bisa menyesatkan.
 * Mengembalikan satuan yang tertulis bila berbeda, atau "" bila cocok/kosong.
 * Tidak mengubah data: hanya untuk peringatan & catatan pada dokumen.
 */
export function unitConflict(targetLabel: string, unit: string): string {
  const implied = guessUnit(targetLabel);
  const simpan = String(unit ?? "").trim();
  if (!implied || !simpan) return "";
  const a = implied.toLowerCase();
  const b = simpan.toLowerCase();
  // "5 Tabung 3 Kg" dengan satuan "Tabung" bukan konflik: satuan tersimpan adalah
  // kata pertama dari target tertulis. Hanya beda satuan nyata yang ditandai.
  if (a === b || a.startsWith(`${b} `) || b.startsWith(`${a} `)) return "";
  return implied;
}
