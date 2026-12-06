export type EventStatus = "draft" | "active" | "completed" | "archived";
export type SubmissionStatus = "pending" | "approved" | "needs_confirmation" | "rejected" | "done";
/** Status usulan item baru dari anggota (terpisah dari pengajuan infaq). */
export type ProposalStatus = "pending" | "approved" | "rejected";
export type StatusEntity = "submission" | "proposal" | "fulfillment";
export type ItemKind = "barang" | "tenaga";
export type ItemCategory = "sembako" | "barang" | "tenaga" | "lainnya";
export type ItemStatus = "open" | "process" | "fulfilled" | "closed";
export type SurplusCondition = "sisa" | "berlebih";
export type SurplusDecision =
  | "disimpan"
  | "kegiatan_berikutnya"
  | "ditukar"
  | "dijual"
  | "disalurkan"
  | "didonasikan"
  | "lainnya";

export interface EventRow {
  id: number;
  slug: string;
  title: string;
  description: string;
  event_date: string | null;
  event_time: string | null;
  location: string;
  status: EventStatus;
  cover_image: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface ItemRow {
  id: number;
  event_id: number;
  kind: ItemKind;
  category: ItemCategory;
  name: string;
  target_qty: number | null;
  target_label: string;
  unit: string;
  note: string;
  sort_order: number;
  is_open: number;
  created_at: string;
}

export interface SubmissionRow {
  id: number;
  event_id: number;
  item_id: number;
  nickname: string;
  qty: number | null;
  qty_label: string;
  unit: string;
  availability: string;
  message: string;
  contact: string;
  status: SubmissionStatus;
  track_code: string;
  created_at: string;
  decided_at: string | null;
  decision_note: string;
}

/** Usulan item baru dari anggota — menunggu persetujuan admin sebelum jadi kebutuhan resmi. */
export interface ItemProposalRow {
  id: number;
  event_id: number;
  name: string;
  qty: number | null;
  qty_label: string;
  unit: string;
  category: ItemCategory;
  nickname: string;
  contact: string;
  note: string;
  status: ProposalStatus;
  track_code: string;
  created_at: string;
  decided_at: string | null;
  decision_note: string;
  approved_item_id: number | null;
}

/** Riwayat status (pengajuan infaq & usulan item) — jejak audit lengkap. */
export interface StatusLogRow {
  id: number;
  entity_type: StatusEntity;
  entity_id: number;
  status: string;
  note: string;
  actor: "anggota" | "panitia" | "sistem";
  created_at: string;
}

export interface FulfillmentRow {
  id: number;
  item_id: number;
  submission_id: number | null;
  person_name: string;
  qty: number | null;
  qty_label: string;
  is_pic: number;
  received: number;
  received_at: string | null;
  note: string;
  created_at: string;
}

/** Pemenuhan diperkaya kontak dari pengajuan terkait (untuk follow-up WA panitia). */
export interface FulfillmentWithContact extends FulfillmentRow {
  contact: string;
  track_code: string;
  submission_status: SubmissionStatus | null;
}

export interface SurplusRow {
  id: number;
  event_id: number;
  item_id: number | null;
  item_name: string;
  qty: number | null;
  qty_label: string;
  condition: SurplusCondition;
  decision: SurplusDecision;
  decision_note: string;
  pic_name: string;
  outcome: string;
  created_at: string;
  resolved_at: string | null;
}

export interface PhotoRow {
  id: number;
  event_id: number;
  file_path: string;
  caption: string;
  created_at: string;
}

/** Informasi/pengumuman publik — dikelola terpisah di halaman khusus panitia. */
export interface AnnouncementRow {
  id: number;
  title: string;
  body: string;
  image_path: string;
  created_at: string;
  updated_at: string;
}

/**
 * Infaq Dana manual — BUKAN bagian dari lelang barang/tenaga.
 *
 * Nominal dan nama pengirim bersifat internal panitia. Baris ini tidak pernah
 * dipakai menghitung progres kebutuhan, donatur, atau dampak publik. Catatan
 * publik hanya membaca nama tampilan yang diizinkan, tanpa nominal.
 */
export type CashDonationStatus = "verified" | "void";

export interface CashDonationRow {
  id: number;
  event_id: number | null;
  donor_name: string;
  public_name: string;
  show_public: number;
  amount: number;
  donated_on: string;
  bank: string;
  reference: string;
  purpose: string;
  note: string;
  status: CashDonationStatus;
  void_reason: string;
  created_at: string;
  updated_at: string;
}

/** Baris aman untuk halaman publik: tanpa nominal, nama asli, referensi & catatan. */
export interface PublicCashDonation {
  id: number;
  event_id: number | null;
  event_title: string;
  event_slug: string;
  public_name: string;
  donated_on: string;
  purpose: string;
}

/** Satu donatur pada sebuah item (untuk tampilan patungan publik). */
export interface ItemDonor {
  name: string;
  qty_label: string;
  received: boolean;
  is_pic: boolean;
}

export interface ItemWithStatus extends ItemRow {
  received_qty: number;
  received_label: string;
  /** Total komitmen (disetujui, termasuk yang belum diterima fisik). */
  committed_qty: number;
  committed_label: string;
  submitted_count: number;
  approved_count: number;
  approved_qty: number;
  pending_count: number;
  /** Jumlah ORANG yang membantu item ini (patungan bila > 1). Nama unik, bukan jumlah catatan. */
  donor_count: number;
  /** Jumlah catatan penyerahan — satu orang bisa menyerahkan bertahap sehingga >= donor_count. */
  delivery_count: number;
  /**
   * Jumlah catatan yang SUDAH diterima fisik. Wajib ada terpisah dari received_qty:
   * bantuan tanpa angka (mis. "Team Randegan", "Secukupnya") punya qty null, sehingga
   * received_qty tetap 0 walau barang/tenaga benar-benar sudah diterima.
   */
  received_count: number;
  /** Daftar nama donatur (patungan) — tanpa WA & tanpa nominal uang. */
  donors: ItemDonor[];
  /** Penyerahan diterima yang jumlahnya belum dicatat (hanya label). */
  received_unnumbered: number;
  /** Label penyerahan tanpa angka, mis. "Team Randegan", "Dana bumbu dapur". */
  received_labels: string[];
  pic_name: string;
  received_at: string | null;
  status: ItemStatus;
}

/** Satu baris jejak audit untuk panel & laporan panitia. */
export interface AuditRow {
  id: number;
  entity_type: StatusEntity;
  entity_id: number;
  status: string;
  note: string;
  actor: "anggota" | "panitia" | "sistem";
  created_at: string;
  /** Null bila entitasnya sudah dihapus (mis. pengajuan ditolak yang dibersihkan). */
  event_id: number | null;
  /** Nama orang/usulan yang dikenai aksi, bila masih ada. */
  subject: string;
  /** Nama kebutuhan terkait, bila ada. */
  item_name: string;
}

/**
 * Label status pada jejak audit. Nilai status di status_logs bebas (pengajuan,
 * usulan, dan sunting donatur menulisnya sendiri), jadi dipetakan di satu tempat
 * agar panel panitia dan lampiran PDF/Excel menyebut hal yang sama.
 */
export const AUDIT_STATUS_LABEL: Record<string, string> = {
  pending: "Menunggu",
  approved: "Disetujui",
  needs_confirmation: "Perlu konfirmasi",
  rejected: "Ditolak",
  done: "Selesai",
  disunting: "Disunting",
  edited: "Disunting",
  deleted: "Dihapus",
  received: "Diterima",
  unreceived: "Batal diterima",
};

/** Jenis entitas yang dicatat di jejak audit. */
export const AUDIT_ENTITY_LABEL: Record<StatusEntity, string> = {
  submission: "Pengajuan",
  proposal: "Usulan",
  fulfillment: "Donatur",
};

export const ITEM_STATUS_LABEL: Record<ItemStatus, string> = {
  open: "Dibuka",
  closed: "Ditutup",
  process: "Dalam proses",
  fulfilled: "Terpenuhi",
};

export const PROPOSAL_STATUS_LABEL: Record<ProposalStatus, string> = {
  pending: "Menunggu persetujuan",
  approved: "Disetujui",
  rejected: "Ditolak",
};

export const SUBMISSION_STATUS_LABEL: Record<SubmissionStatus, string> = {
  pending: "Menunggu konfirmasi",
  approved: "Disetujui",
  needs_confirmation: "Perlu konfirmasi",
  rejected: "Ditolak",
  done: "Selesai",
};

/** Status yang boleh dipilih panitia saat meninjau pengajuan. */
export const SUBMISSION_DECISIONS: SubmissionStatus[] = ["approved", "needs_confirmation", "rejected", "done"];

export const ITEM_KIND_LABEL: Record<ItemKind, string> = {
  barang: "Barang / Sembako",
  tenaga: "Bantuan Tenaga",
};

/** Kategori kebutuhan — dipakai sebagai tab di halaman kegiatan. */
export const ITEM_CATEGORY_LABEL: Record<ItemCategory, string> = {
  sembako: "Sembako",
  barang: "Barang",
  tenaga: "Bantuan Tenaga",
  lainnya: "Lainnya",
};

export const ITEM_CATEGORY_ORDER: ItemCategory[] = ["sembako", "barang", "tenaga", "lainnya"];

/** Contoh bantuan tenaga untuk panduan panitia & anggota. */
export const TENAGA_EXAMPLES = [
  "Juru Parkir",
  "Tenaga Masak (Dapur Umum)",
  "Tenaga Bongkar & Angkut",
  "Tenaga Kebersihan",
  "Penerima Tamu",
  "Tenaga Dokumentasi",
];

export const SURPLUS_DECISION_LABEL: Record<SurplusDecision, string> = {
  disimpan: "Disimpan",
  kegiatan_berikutnya: "Digunakan untuk kegiatan berikutnya",
  ditukar: "Ditukar",
  dijual: "Dijual kembali",
  disalurkan: "Disalurkan",
  didonasikan: "Didonasikan",
  lainnya: "Lainnya",
};

/** Lima pilihan pengelolaan sisa barang sesuai ketentuan panitia. */
export const SURPLUS_DECISION_OPTIONS: SurplusDecision[] = [
  "disimpan",
  "kegiatan_berikutnya",
  "ditukar",
  "dijual",
  "disalurkan",
];

/** Satuan umum untuk infaq barang/sembako. */
export const UNIT_OPTIONS = ["Kg", "Gram", "Liter", "Dus", "Bungkus", "Pcs", "Karung", "Toples", "Orang", "Porsi"];

export const SURPLUS_CONDITION_LABEL: Record<SurplusCondition, string> = {
  sisa: "Sisa",
  berlebih: "Berlebih",
};
