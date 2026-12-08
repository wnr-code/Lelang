import type { EventType } from "./event-type";

export type EventStatus = "draft" | "active" | "completed" | "archived" | "cancelled";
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
  event_type: EventType;
  event_date: string | null;
  event_time: string | null;
  end_date: string | null;
  auto_thanks: number;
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
  /** Nama yang boleh tampil publik; nama asli tetap di nickname untuk panitia. */
  public_name: string;
  /** 0 = jangan tampilkan nama di daftar publik. */
  show_public: number;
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
  /** Pilihan nama publik; bila submission_id ada, disalin dari pengajuan. */
  public_name: string;
  /** 0 = nama tidak masuk daftar publik, tetapi kontribusi tetap dihitung. */
  show_public: number;
  /** Bila barang dibeli dari Infaq Dana, tautan ke buku penggunaan uang. */
  cash_allocation_id: number | null;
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
export type CashDonationMethod = "cash" | "transfer";

export const CASH_DONATION_METHOD_LABEL: Record<CashDonationMethod, string> = {
  cash: "Tunai langsung",
  transfer: "Transfer",
};

export interface CashDonationRow {
  id: number;
  event_id: number | null;
  donor_name: string;
  public_name: string;
  show_public: number;
  amount: number;
  donated_on: string;
  payment_method: CashDonationMethod;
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

/**
 * Penggunaan/alokasi Infaq Dana — buku uang KELUAR, terpisah dari penerimaan.
 *
 * `allocated` berarti dana disisihkan tetapi belum keluar; `spent` berarti uang
 * benar-benar sudah dipakai. Keduanya tidak pernah menjadi penerimaan baru.
 * Barang hasil pembelian tetap dicatat pada `fulfillments` dan ditautkan lewat
 * `cash_allocation_id`, bukan disalin nominalnya ke sana.
 */
export type CashAllocationStatus = "allocated" | "spent" | "void";

export interface CashAllocationRow {
  id: number;
  event_id: number | null;
  amount: number;
  allocated_on: string;
  spent_on: string | null;
  purpose: string;
  recipient: string;
  note: string;
  status: CashAllocationStatus;
  void_reason: string;
  created_at: string;
  updated_at: string;
}

export interface CashAllocationWithEvent extends CashAllocationRow {
  event_title: string;
  event_slug: string;
}

/**
 * Perpindahan dana resmi antara infaq umum dan satu acara.
 *
 * Ini BUKAN donasi baru dan BUKAN pengeluaran. Baris ini hanya memindahkan
 * daya guna saldo agar acara dapat memakai infaq umum secara terbuka. Salah
 * satu sisi wajib infaq umum (event_id NULL); acara ke acara tidak diizinkan.
 */
export type CashReallocationStatus = "posted" | "void";

export interface CashReallocationRow {
  id: number;
  /** NULL berarti Infaq umum Cigatas sebagai sumber. */
  from_event_id: number | null;
  /** NULL berarti Infaq umum Cigatas sebagai tujuan. */
  to_event_id: number | null;
  amount: number;
  reallocated_on: string;
  reason: string;
  /** Nama pembuat catatan realokasi. */
  recorded_by: string;
  /** Nama yang menyetujui realokasi; boleh sama pada login panitia bersama. */
  approved_by: string;
  status: CashReallocationStatus;
  void_reason: string;
  voided_by: string;
  voided_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CashReallocationWithEvents extends CashReallocationRow {
  from_event_title: string;
  to_event_title: string;
}

export const CASH_REALLOCATION_STATUS_LABEL: Record<CashReallocationStatus, string> = {
  posted: "Tercatat",
  void: "Dibatalkan",
};

/** Tautan metadata ke penerimaan barang; nominal tetap hanya di alokasi. */
export interface CashAllocationReceipt {
  allocation_id: number;
  fulfillment_id: number;
  event_id: number;
  item_id: number;
  item_name: string;
  person_name: string;
  qty_label: string;
  received: number;
  received_at: string | null;
}

export const CASH_ALLOCATION_STATUS_LABEL: Record<CashAllocationStatus, string> = {
  allocated: "Dialokasikan",
  spent: "Sudah digunakan",
  void: "Dibatalkan",
};

/** Satu donatur pada sebuah item (untuk tampilan patungan publik). */
export interface ItemDonor {
  name: string;
  /** Kunci samaran untuk menghitung orang unik tanpa membuka nama asli. */
  person_key?: string;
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
  /** Daftar nama donatur yang DIIZINKAN tampil — tanpa WA & nominal uang. */
  donors: ItemDonor[];
  /** Orang yang memilih tanpa nama; tetap dihitung pada donor_count. */
  hidden_donor_count: number;
  /** Kunci samaran orang tanpa nama — untuk menghitung lintas kebutuhan. */
  hidden_person_keys?: string[];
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

/** Label kategori kebutuhan khusus proyek; kategori tetap berada di dalam event. */
export const PROJECT_ITEM_CATEGORY_LABEL: Record<ItemCategory, string> = {
  sembako: "Konsumsi Pekerja",
  barang: "Material & Perlengkapan",
  tenaga: "Tenaga & Keahlian",
  lainnya: "Lainnya",
};

export const PROJECT_ITEM_CATEGORY_ORDER: ItemCategory[] = ["barang", "tenaga", "sembako", "lainnya"];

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
