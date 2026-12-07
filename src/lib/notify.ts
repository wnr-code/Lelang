import "server-only";
/**
 * Backend dispatcher notifikasi aktivitas lelang.
 *
 * Satu pintu yang menentukan SIAPA yang menerima sebuah aktivitas, lalu
 * mengirim Web Push standar (tanpa Firebase/FCM) ke perangkat yang berlangganan.
 *
 * Matriks sasaran (sesuai ketentuan panitia):
 *
 *   Aktivitas              | Admin | Pengguna
 *   -----------------------|-------|---------
 *   Anggota ikut lelang    |  ya   |   ya
 *   Pengajuan item baru    |  ya   |   tidak
 *   Item disetujui         |  ya   |   ya
 *   Item terpenuhi         |  ya   |   ya
 *
 * Batasan yang dijaga:
 *   * tidak pernah memuat nomor WhatsApp anggota maupun nominal uang;
 *   * peran perangkat diambil dari sesi server, bukan klaim browser;
 *   * gagal kirim tidak boleh menggagalkan aksi utama (best-effort);
 *   * langganan yang sudah mati (410/404) dibersihkan otomatis.
 */
import { getVapidKeys, listSubscriptions, removeSubscription, type PushSubRow } from "./push";
import { sendWebPush } from "./webpush";
import { formatWIBClock, formatWIBStamp } from "./event-time";
import { isSupabaseConfigured, getSupabase, loadSqliteDb, throwIfError, TABLES } from "./supabase";
import { ACTIVITY_AUDIENCE } from "./notify-types";
import type { ActivityKind, ActivityPayload, NotifyLogRow } from "./notify-types";

// Matriks & bentuk payload dibagi dengan layar lewat modul tanpa server-only.
export { ACTIVITY_AUDIENCE, ACTIVITY_LABEL, ACTIVITY_ROWS } from "./notify-types";
export type { ActivityKind, PushRole, ActivityPayload, NotifyLogRow } from "./notify-types";

export interface ActivityData {
  /** Nama orang yang melakukan aksi (nama publik, bukan nomor kontak). */
  nickname: string;
  itemName: string;
  /** Keterangan jumlah, mis. "10 Dus" / "Secukupnya". Tanpa nominal uang. */
  qtyLabel?: string;
  eventSlug?: string;
  eventId?: number;
  /** Kunci pencegah notifikasi ganda untuk aktivitas yang sama. */
  refId?: number | string;
  /** Waktu aktivitas; bawaan sekarang. */
  at?: Date;
  /** Untuk "approved": apakah yang disetujui kesediaan anggota atau usulan item. */
  source?: "submission" | "proposal";
}

export interface DispatchResult {
  ok: boolean;
  kind: ActivityKind;
  /** Jumlah perangkat yang dikirimi, dipisah per peran. */
  panitia: number;
  anggota: number;
  sent: number;
  failed: number;
  title: string;
  /** true bila aktivitas ini sudah pernah dikirim (tidak dikirim dua kali). */
  skipped?: boolean;
}

const EMPTY: Omit<DispatchResult, "kind" | "title"> = { ok: true, panitia: 0, anggota: 0, sent: 0, failed: 0 };

/** Nama ringkas agar judul notifikasi tidak terlalu panjang di layar HP. */
function short(text: string, max: number): string {
  const t = String(text ?? "").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

/**
 * Susun judul & isi notifikasi. Bentuknya mengikuti contoh layar Android:
 *   🎯 Aep Saepuloh Ikut Lelang Tisu Makan & Tisu Halus!
 *   19:20:02 · Sabtu, 5 Desember 2026
 */
export function buildActivityPayload(kind: ActivityKind, d: ActivityData): ActivityPayload {
  const at = d.at ?? new Date();
  const nama = short(d.nickname || "Anggota", 40);
  const item = short(d.itemName || "kebutuhan", 60);
  const jumlah = short(d.qtyLabel || "", 30);
  const stamp = formatWIBStamp(at);
  const slug = d.eventSlug || "";
  const ref = d.refId != null ? String(d.refId) : `${nama}-${item}`;

  switch (kind) {
    case "bid":
      return {
        type: "activity",
        kind,
        title: `🎯 ${nama} Ikut Lelang ${item}!`,
        body: stamp,
        url: slug ? `/kegiatan/${slug}` : "/",
        tag: `lelang-${ref}`,
        image: "/images/gavel.webp",
        timestamp: at.getTime(),
      };
    case "proposal":
      return {
        type: "activity",
        kind,
        title: `📦 Pengajuan Item Baru dari ${nama}`,
        body: `${jumlah ? `${item} ${jumlah}` : item} · ${formatWIBClock(at, false)}`,
        url: "/panitia/usulan",
        tag: `usulan-${ref}`,
        image: "/images/gavel.webp",
        timestamp: at.getTime(),
        voiceId: "proposal",
      };
    case "approved":
      return d.source === "proposal"
        ? {
            type: "activity",
            kind,
            title: `✅ Item Baru Disetujui: ${item}`,
            body: `Usulan ${nama}${jumlah ? ` · ${jumlah}` : ""} · ${stamp}`,
            url: slug ? `/kegiatan/${slug}` : "/",
            tag: `setuju-usulan-${ref}`,
            image: "/images/gavel.webp",
            timestamp: at.getTime(),
          }
        : {
            type: "activity",
            kind,
            title: `✅ Kesediaan ${nama} Disetujui`,
            body: `${item}${jumlah ? ` · ${jumlah}` : ""} · ${stamp}`,
            url: slug ? `/kegiatan/${slug}` : "/",
            tag: `setuju-${ref}`,
            image: "/images/gavel.webp",
            timestamp: at.getTime(),
          };
    case "fulfilled":
      return {
        type: "activity",
        kind,
        title: `🎉 ${item} Terpenuhi!`,
        body: `Alhamdulillah, kebutuhan sudah diterima panitia. ${stamp}`,
        url: slug ? `/rekap/${slug}` : "/arsip",
        tag: `penuhi-${ref}`,
        image: "/images/gavel.webp",
        timestamp: at.getTime(),
        voiceId: "fulfilled",
      };
  }
}

/** Perangkat mana yang berhak menerima aktivitas ini. */
export function audienceFor(kind: ActivityKind, subs: PushSubRow[]): PushSubRow[] {
  const allow = ACTIVITY_AUDIENCE[kind];
  return subs.filter((s) => (s.role === "panitia" ? allow.panitia : allow.anggota));
}

/**
 * Kirim satu aktivitas ke perangkat yang berhak. Best-effort: galat dicatat,
 * tidak dilempar, supaya aksi anggota/panitia tetap berhasil.
 */
export async function dispatchActivity(kind: ActivityKind, data: ActivityData): Promise<DispatchResult> {
  const payload = buildActivityPayload(kind, data);
  try {
    // Cegah kabar ganda: menandai diterima lalu membatalkan lalu menandai lagi
    // tidak boleh membuat anggota menerima "terpenuhi" berulang kali.
    if (await wasNotified(payload.tag)) {
      return { ...EMPTY, kind, title: payload.title, skipped: true };
    }
    const subs = await listSubscriptions();
    const target = audienceFor(kind, subs);
    if (target.length === 0) {
      await logDispatch(kind, payload, { panitia: 0, anggota: 0, sent: 0, failed: 0 });
      return { ...EMPTY, kind, title: payload.title };
    }
    const keys = await getVapidKeys();
    // Dikirim paralel dalam kelompok kecil agar tidak menahan aksi terlalu lama.
    let sent = 0;
    let failed = 0;
    const BATCH = 8;
    for (let i = 0; i < target.length; i += BATCH) {
      const group = target.slice(i, i + BATCH);
      const results = await Promise.all(
        group.map(async (s) => {
          const res = await sendWebPush({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, keys, 3600);
          if (res.gone) await removeSubscription(s.endpoint).catch(() => {});
          return res.ok;
        })
      );
      for (const ok of results) ok ? sent++ : failed++;
    }
    const counts = {
      panitia: target.filter((s) => s.role === "panitia").length,
      anggota: target.filter((s) => s.role !== "panitia").length,
      sent,
      failed,
    };
    await logDispatch(kind, payload, counts);
    return { ok: true, kind, title: payload.title, ...counts };
  } catch (e) {
    console.error("[notify] gagal mengirim aktivitas", kind, e);
    return { ...EMPTY, ok: false, kind, title: payload.title };
  }
}

// ---------- Riwayat pengiriman (untuk layar panitia) ----------

async function logDispatch(
  kind: ActivityKind,
  payload: ActivityPayload,
  c: { panitia: number; anggota: number; sent: number; failed: number }
): Promise<void> {
  const row = {
    kind,
    tag: payload.tag.slice(0, 120),
    title: payload.title.slice(0, 200),
    body: payload.body.slice(0, 300),
    panitia: c.panitia,
    anggota: c.anggota,
    sent: c.sent,
    failed: c.failed,
  };
  try {
    if (isSupabaseConfigured()) {
      const { error } = await getSupabase().from(TABLES.notify_log).insert(row);
      throwIfError(error, "logDispatch");
      return;
    }
    const { getDb } = await loadSqliteDb();
    getDb()
      .prepare("INSERT INTO notify_log (kind,tag,title,body,panitia,anggota,sent,failed) VALUES (?,?,?,?,?,?,?,?)")
      .run(row.kind, row.tag, row.title, row.body, row.panitia, row.anggota, row.sent, row.failed);
  } catch (e) {
    // Riwayat hanya pelengkap; kegagalannya tidak boleh mengganggu pengiriman.
    console.error("[notify] gagal mencatat riwayat", e);
  }
}

/**
 * Apakah kabar dengan tag ini sudah pernah benar-benar terkirim?
 * Hanya pengiriman yang sampai (sent > 0) yang dihitung, supaya kabar yang
 * gagal total masih bisa dikirim ulang saat ada perangkat berlangganan.
 */
async function wasNotified(tag: string): Promise<boolean> {
  try {
    if (isSupabaseConfigured()) {
      const { data, error } = await getSupabase()
        .from(TABLES.notify_log)
        .select("id")
        .eq("tag", tag)
        .gt("sent", 0)
        .limit(1);
      throwIfError(error, "wasNotified");
      return (data ?? []).length > 0;
    }
    const { getDb } = await loadSqliteDb();
    return !!getDb().prepare("SELECT 1 FROM notify_log WHERE tag = ? AND sent > 0 LIMIT 1").get(tag);
  } catch {
    // Bila riwayat tidak terbaca, lebih baik kirim daripada diam sama sekali.
    return false;
  }
}

/** Riwayat pengiriman terbaru untuk panitia (terbaru lebih dulu). */
export async function getNotifyLog(limit = 20): Promise<NotifyLogRow[]> {
  const n = Math.max(1, Math.min(100, Math.floor(limit)));
  try {
    if (isSupabaseConfigured()) {
      const { data, error } = await getSupabase().from(TABLES.notify_log).select("*").order("id", { ascending: false }).limit(n);
      throwIfError(error, "getNotifyLog");
      return (data ?? []) as NotifyLogRow[];
    }
    const { getDb } = await loadSqliteDb();
    return getDb().prepare("SELECT * FROM notify_log ORDER BY id DESC LIMIT ?").all(n) as unknown as NotifyLogRow[];
  } catch (e) {
    console.error("[notify] gagal membaca riwayat", e);
    return [];
  }
}

/** Jumlah perangkat berlangganan per peran — untuk kartu status di panitia. */
export async function countSubscribers(): Promise<{ panitia: number; anggota: number }> {
  try {
    const subs = await listSubscriptions();
    return {
      panitia: subs.filter((s) => s.role === "panitia").length,
      anggota: subs.filter((s) => s.role !== "panitia").length,
    };
  } catch {
    return { panitia: 0, anggota: 0 };
  }
}

/**
 * Kabar "item terpenuhi" hanya layak dikirim bila kebutuhan benar-benar sudah
 * terpenuhi menurut rumus status yang sama dengan halaman publik — bukan setiap
 * kali panitia mencentang satu penyerahan. Penanda `penuhi-<itemId>` membuat
 * kabarnya cuma sekali walau panitia menandai beberapa penyerahan berturut-turut.
 */
export async function notifyItemIfFulfilled(itemId: number): Promise<void> {
  try {
    const { getItemById, getEventById, getItemsWithStatus } = await import("./queries");
    const item = await getItemById(itemId);
    if (!item) return;
    const rows = await getItemsWithStatus(item.event_id, "public");
    const now = rows.find((r) => r.id === itemId);
    if (!now || now.status !== "fulfilled") return;
    const event = await getEventById(item.event_id);
    await dispatchActivity("fulfilled", {
      nickname: now.donors?.[0]?.name || "Anggota",
      itemName: item.name,
      qtyLabel: now.received_label || item.target_label || "",
      eventSlug: event?.slug,
      eventId: item.event_id,
      refId: item.id,
    });
  } catch (e) {
    console.error("[notify] gagal memeriksa item terpenuhi", e);
  }
}
