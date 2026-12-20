// Infaq Dana — jalur MANUAL yang sengaja dipisahkan dari lelang barang/tenaga.
//
// Tidak ada pembayaran di website dan tidak ada nominal pada penawaran publik.
// Panitia mencatat transfer setelah memeriksa rekening atau uang tunai setelah
// diterima langsung; nominal hanya untuk pembukuan internal. Catatan publik
// hanya memuat nama yang diizinkan.

export const INFAQ_BANK_ACCOUNTS = [
  {
    name: "BCA",
    number: "0540911088",
    holder: "Jono Sujono, Bendahara Cigatas",
  },
  {
    name: "Mandiri",
    number: "1770020743396",
    holder: "Jono Sujono",
  },
] as const;

// Alias BCA dipertahankan untuk pemakaian lama pada rekap bendahara.
export const INFAQ_BANK_NAME = INFAQ_BANK_ACCOUNTS[0].name;
export const INFAQ_BANK_ACCOUNT = INFAQ_BANK_ACCOUNTS[0].number;
export const INFAQ_BANK_HOLDER = INFAQ_BANK_ACCOUNTS[0].holder;
export const INFAQ_CONFIRM_WA = "6285320199545";
export const INFAQ_CONFIRM_WA_DISPLAY = "+62 853-2019-9545";
export const INFAQ_ADMIN_WA = "6282127526055";
export const INFAQ_ADMIN_WA_DISPLAY = "0821-2752-6055";

/** Tautan untuk meminta laporan transparansi kepada Bendahara atau Admin. */
export function infaqTransparencyWhatsappLink(recipient: "bendahara" | "admin"): string {
  const phone = recipient === "admin" ? INFAQ_ADMIN_WA : INFAQ_CONFIRM_WA;
  const text = "Assalamu'alaikum, saya ingin meminta laporan transparansi Infaq Dana, termasuk ringkasan penerimaan serta penggunaan/alokasi dana. Mohon informasi cara melihat laporan tersebut. Terima kasih.";
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

export const CASH_DONATION_STATUS_LABEL = {
  verified: "Terverifikasi",
  void: "Dibatalkan",
} as const;

/** Rincian formulir yang disiapkan sebagai pesan konfirmasi WhatsApp. */
export interface InfaqWhatsappDetails {
  purpose: string;
  donorName: string;
  transferDate: string;
  amount: string;
  bankAccount: string;
  nameDisplayChoice: string;
  displayName?: string;
}

export function infaqWhatsappLink(details: InfaqWhatsappDetails): string {
  const text = [
    "Assalamu'alaikum, saya ingin konfirmasi infaq dana.",
    `Tujuan infaq: ${details.purpose.trim()}`,
    `Nama pengirim: ${details.donorName.trim()}`,
    `Tanggal transfer: ${details.transferDate.trim()}`,
    `Jumlah transfer: ${details.amount.trim()}`,
    `Rekening tujuan: ${details.bankAccount.trim()}`,
    `Pilihan nama di halaman ucapan terima kasih: ${details.nameDisplayChoice.trim()}`,
    `Nama untuk ditampilkan: ${details.displayName?.trim() || "-"}`,
    "Setelah WhatsApp terbuka, saya akan melampirkan bukti transfer sendiri di chat.",
    "Terima kasih.",
  ].join("\n");
  return `https://wa.me/${INFAQ_CONFIRM_WA}?text=${encodeURIComponent(text)}`;
}

/**
 * Baca nominal rupiah bulat. Menerima "150000", "1.500.000", atau "Rp 1.500.000".
 * Tidak menerima angka desimal/negatif agar pembukuan tidak menyimpan sen.
 */
export function parseRupiah(raw: unknown): number | null {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  const cleaned = text.replace(/^rp\s*/i, "").replace(/\s+/g, "");
  if (!/^\d{1,3}(\.\d{3})*$|^\d+$/.test(cleaned)) return null;
  const n = Number(cleaned.replace(/\./g, ""));
  if (!Number.isSafeInteger(n) || n <= 0 || n > 999_999_999_999) return null;
  return n;
}

/** "Rp1.500.000" untuk layar internal panitia. */
export function formatRupiah(amount: number): string {
  return `Rp${Math.round(amount).toLocaleString("id-ID")}`;
}

/** Validasi tanggal penerimaan "YYYY-MM-DD" tanpa menggeser zona waktu. */
export function isDateOnly(raw: unknown): raw is string {
  const s = String(raw ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Hari ini menurut WIB untuk nilai awal formulir tanggal. */
export function wibToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}