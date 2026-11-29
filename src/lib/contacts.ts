// Direktori narahubung Lelang Kebaikan Cigatas (statis, bukan database).
// Semua nama, wilayah, dan nomor dipertahankan sebagaimana diberikan.
import { normalizeWa } from "./wa";

export interface Contact {
  name: string;
  wa: string;
  role?: string;
}
export interface RegionGroup {
  region: string;
  contacts: Contact[];
}

/** A. Majelis Pusat Qurrotul Ain (bagian pertama, tampilan khusus). */
export const MAJELIS_PUSAT: Contact = {
  name: "H. Aris Risnandi",
  wa: "+62 813-2177-2790",
  role: "Majelis Pusat Qurrotul Ain",
};

/** B. Pengurus Korwil Cigatas. */
export const PENGURUS_KORWIL: Contact[] = [
  { role: "Ketua", name: "Julian", wa: "+62 822-1566-8707" },
  { role: "Bendahara", name: "Jono Sujono", wa: "+62 853-2019-9545" },
  { role: "Sekretaris", name: "Zainal Arifin", wa: "+62 823-2191-1113" },
];

/** C. Penghubung Wilayah (dikelompokkan per wilayah, tidak digabung). */
export const PENGHUBUNG_WILAYAH: RegionGroup[] = [
  {
    region: "Ciamis",
    contacts: [
      { name: "Ust. Asep Hidayat", wa: "+62 822-9518-4841" },
      { name: "Aep Saepuloh", wa: "+62 821-2752-6055" },
    ],
  },
  {
    region: "Garut",
    contacts: [
      { name: "Ust. Dedi / Adi", wa: "+62 896-0285-1888" },
      { name: "Enur & Pian", wa: "+62 853-2206-8937" },
    ],
  },
  {
    region: "Tasik Cineam",
    contacts: [
      { name: "Ade Nurman", wa: "+62 852-2051-2080" },
    ],
  },
];

/** Judul seksi yang sama untuk pintu Narahubung di mana pun ia tampil. */
export const CONTACT_SECTION_TITLE = "Informasi & Narahubung";

/** Pesan awal otomatis yang sopan untuk tombol WhatsApp. */
export const CONTACT_MESSAGE =
  "Assalamu'alaikum, saya ingin bertanya mengenai Lelang Kebaikan Cigatas. Mohon informasinya. Terima kasih.";

/** Validasi nomor hasil normalisasi: harus format internasional 62 + 9–13 digit. */
export function isValidWa(digits: string): boolean {
  return /^62\d{9,13}$/.test(digits);
}

/** Nomor wa.me ternormalisasi & tervalidasi (string kosong bila tidak valid). */
export function contactWaDigits(raw: string): string {
  const d = normalizeWa(raw);
  return isValidWa(d) ? d : "";
}

/** Tautan wa.me ke narahubung dengan pesan sopan. "" bila nomor tidak valid. */
export function contactWaLink(raw: string, message: string = CONTACT_MESSAGE): string {
  const d = contactWaDigits(raw);
  return d ? `https://wa.me/${d}?text=${encodeURIComponent(message)}` : "";
}
