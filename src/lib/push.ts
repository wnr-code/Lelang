// Langganan push, RSVP (Hadir/Tidak), dan pengingat otomatis 4 jam sebelum acara.
// Dua jalur: Supabase (produksi) & SQLite (preview lokal).
import { isSupabaseConfigured, getSupabase, loadSqliteDb, throwIfError, TABLES } from "./supabase";
import { getActiveEvents, getAllEvents } from "./queries";
import { eventStartsAt, eventThanksAt, reminderAt, formatEventTime, formatWIBDate, REMINDER_HOURS } from "./event-time";
import { isPlannedEventEndDatePassed, plannedEventEndDate, wibToday } from "./event-period";
import { isProjectEvent } from "./event-type";
import type { EventRow } from "./types";
import type { CigatasVoiceId } from "./cigatas-audio";
import { generateVapidKeys, sendWebPush, type VapidKeys, type PushSubscriptionData } from "./webpush";

export interface PushSubRow {
  id: number;
  endpoint: string;
  p256dh: string;
  auth: string;
  nickname: string;
  /**
   * Perangkat ini milik siapa. Ditentukan SERVER dari sesi panitia saat
   * berlangganan — bukan dari klaim browser — supaya orang tidak bisa
   * mengaku panitia untuk menerima notifikasi internal.
   */
  role: "anggota" | "panitia";
}

export interface RsvpRow {
  id: number;
  event_id: number;
  endpoint: string;
  nickname: string;
  answer: "hadir" | "tidak";
  created_at: string;
}

export interface ReminderPayload {
  type: "reminder" | "test" | "info" | "thanks";
  title: string;
  body: string;
  url: string;
  image?: string;
  tag: string;
  eventId?: number;
  /** Bila false, notifikasi acara tidak menampilkan tombol Hadir/Tidak (sudah konfirmasi). */
  askRsvp?: boolean;
  /** Klip suara generik; diputar di aplikasi saja setelah pengguna membuka push. */
  voiceId?: CigatasVoiceId;
  /** Hanya kabar yang benar-benar mendesak boleh melewati jam tenang. */
  urgent?: boolean;
}

export const EVENT_THANKS_TITLE = "🤲 Jazakumullahu Khairan!";
export const EVENT_THANKS_BODY = `Alhamdulillah, rangkaian acara telah terlaksana. Keluarga Besar Cigatas mengucapkan terima kasih kepada seluruh donatur, peserta Amal Lelang Kebaikan, dan semua pihak yang telah berpartisipasi melalui barang, dana, maupun tenaga.

Semoga setiap kebaikan menjadi amal jariyah, dilipatgandakan pahalanya, serta membawa keberkahan bagi kita semua.

Jazakumullahu Khairan Katsiran.`;

export const PROJECT_THANKS_BODY = `Alhamdulillah, proyek pembangunan telah dikonfirmasi selesai oleh panitia. Keluarga Besar Cigatas mengucapkan terima kasih kepada semua yang telah membantu melalui material, perlengkapan, konsumsi pekerja, tenaga, dan keahlian.

Semoga setiap kebaikan menjadi amal jariyah, dilipatgandakan pahalanya, serta membawa keberkahan bagi kita semua.

Jazakumullahu Khairan Katsiran.`;

/** Payload tetap generik: tidak pernah memuat nominal atau identitas donor. */
export function buildEventThanksPayload(event: { id: number; slug: string; event_type?: unknown }): ReminderPayload {
  const project = isProjectEvent(event.event_type);
  return {
    type: "thanks",
    title: EVENT_THANKS_TITLE,
    body: project ? PROJECT_THANKS_BODY : EVENT_THANKS_BODY,
    url: project ? `/arsip/${event.slug}` : `/kegiatan/${event.slug}`,
    image: "/images/hero-mosque.webp",
    tag: `${project ? "project" : "event"}-thanks-${event.id}`,
    eventId: event.id,
    askRsvp: false,
    voiceId: "thanks",
  };
}

/** Pengingat untuk panitia; tanggal lewat tidak mengubah status kegiatan. */
export function buildOverdueEventReminderPayload(
  event: Pick<EventRow, "id" | "title" | "event_type" | "event_date" | "end_date" | "cover_image">,
  reminderDate = wibToday(),
): ReminderPayload {
  const plannedEnd = plannedEventEndDate(event);
  const dateLabel = plannedEnd ? formatWIBDate(plannedEnd) : "tanggal yang tercatat";
  const body = isProjectEvent(event.event_type)
    ? `Tanggal akhir rencana ${dateLabel} telah lewat. Tinjau progres dan perpanjang tanggal bila proyek masih berjalan. Proyek hanya selesai setelah dikonfirmasi panitia.`
    : `Tanggal akhir rencana ${dateLabel} telah lewat. Tinjau kegiatan, perpanjang tanggal bila masih berlangsung, atau tandai selesai bila memang sudah selesai.`;
  return {
    type: "reminder",
    title: `⏳ ${event.title} — perlu ditinjau`,
    body,
    url: "/panitia/kegiatan",
    image: event.cover_image || "/images/hero-mosque.webp",
    tag: `event-overdue-${event.id}-${reminderDate}`,
    eventId: event.id,
    askRsvp: false,
    voiceId: "reminder",
  };
}

const EVENT_THANK_RETRY_MS = 15 * 60_000;
const EVENT_THANK_LEASE_MS = 2 * 60_000;
const EVENT_THANK_BATCH_SIZE = 8;

const VAPID_SUBJECT = "mailto:panitia@lelang.cgs.my.id";

/** Rahasia pemicu cron: env CRON_SECRET, atau dibuat sekali di app_settings. */
export async function getCronSecret(): Promise<string> {
  if (process.env.CRON_SECRET) return process.env.CRON_SECRET;
  const randomHex = () => {
    const b = crypto.getRandomValues(new Uint8Array(24));
    return Array.from(b).map((x) => x.toString(16).padStart(2, "0")).join("");
  };
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { data, error } = await sb.from(TABLES.app_settings).select("value").eq("key", "cron_secret").maybeSingle();
    throwIfError(error, "getCronSecret");
    if (data?.value) return data.value as string;
    const secret = randomHex();
    const ins = await sb.from(TABLES.app_settings).upsert({ key: "cron_secret", value: secret });
    throwIfError(ins.error, "saveCronSecret");
    return secret;
  }
  const { getDb } = await loadSqliteDb();
  const db = getDb();
  const row = db.prepare("SELECT value FROM app_settings WHERE key = 'cron_secret'").get() as { value: string } | undefined;
  if (row) return row.value;
  const secret = randomHex();
  db.prepare("INSERT OR REPLACE INTO app_settings (key, value) VALUES ('cron_secret', ?)").run(secret);
  return secret;
}

/** Kunci VAPID: dari env bila ada, selain itu disimpan di tabel app_settings (dibuat sekali). */
export async function getVapidKeys(): Promise<VapidKeys> {
  const envPub = process.env.VAPID_PUBLIC_KEY;
  const envPriv = process.env.VAPID_PRIVATE_KEY;
  if (envPub && envPriv) {
    try {
      return { publicKey: envPub, privateKeyJwk: JSON.parse(envPriv) as JsonWebKey, subject: process.env.VAPID_SUBJECT || VAPID_SUBJECT };
    } catch {
      // fallthrough ke penyimpanan
    }
  }
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { data, error } = await sb.from(TABLES.app_settings).select("value").eq("key", "vapid").maybeSingle();
    throwIfError(error, "getVapidKeys");
    if (data?.value) return JSON.parse(data.value as string) as VapidKeys;
    const keys = await generateVapidKeys(VAPID_SUBJECT);
    const ins = await sb.from(TABLES.app_settings).upsert({ key: "vapid", value: JSON.stringify(keys) });
    throwIfError(ins.error, "saveVapidKeys");
    return keys;
  }
  const { getDb } = await loadSqliteDb();
  const db = getDb();
  const row = db.prepare("SELECT value FROM app_settings WHERE key = 'vapid'").get() as { value: string } | undefined;
  if (row) return JSON.parse(row.value) as VapidKeys;
  const keys = await generateVapidKeys(VAPID_SUBJECT);
  db.prepare("INSERT OR REPLACE INTO app_settings (key, value) VALUES ('vapid', ?)").run(JSON.stringify(keys));
  return keys;
}

export async function saveSubscription(
  sub: PushSubscriptionData,
  nickname: string,
  role: "anggota" | "panitia" = "anggota"
): Promise<void> {
  const clean = nickname.trim().slice(0, 80);
  const peran = role === "panitia" ? "panitia" : "anggota";
  if (isSupabaseConfigured()) {
    const { error } = await getSupabase().from(TABLES.push_subscriptions).upsert(
      { endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, nickname: clean, role: peran, last_seen: new Date().toISOString() },
      { onConflict: "endpoint" }
    );
    throwIfError(error, "saveSubscription");
    return;
  }
  const { getDb } = await loadSqliteDb();
  getDb()
    .prepare(
      `INSERT INTO push_subscriptions (endpoint,p256dh,auth,nickname,role,last_seen) VALUES (?,?,?,?,?,datetime('now'))
       ON CONFLICT(endpoint) DO UPDATE SET p256dh=excluded.p256dh, auth=excluded.auth, nickname=excluded.nickname, role=excluded.role, last_seen=datetime('now')`
    )
    .run(sub.endpoint, sub.keys.p256dh, sub.keys.auth, clean, peran);
}

export async function removeSubscription(endpoint: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const { error } = await getSupabase().from(TABLES.push_subscriptions).delete().eq("endpoint", endpoint);
    throwIfError(error, "removeSubscription");
    return;
  }
  const { getDb } = await loadSqliteDb();
  getDb().prepare("DELETE FROM push_subscriptions WHERE endpoint = ?").run(endpoint);
}

export async function listSubscriptions(role?: "anggota" | "panitia"): Promise<PushSubRow[]> {
  // Baris lama belum punya peran: dianggap anggota (paling aman, tidak bocor).
  const norm = (r: PushSubRow): PushSubRow => ({ ...r, role: r.role === "panitia" ? "panitia" : "anggota" });
  if (isSupabaseConfigured()) {
    let q = getSupabase().from(TABLES.push_subscriptions).select("*").order("id");
    if (role) q = q.eq("role", role);
    const { data, error } = await q;
    throwIfError(error, "listSubscriptions");
    return ((data ?? []) as PushSubRow[]).map(norm);
  }
  const { getDb } = await loadSqliteDb();
  const rows = (role
    ? getDb().prepare("SELECT * FROM push_subscriptions WHERE role = ? ORDER BY id").all(role)
    : getDb().prepare("SELECT * FROM push_subscriptions ORDER BY id").all()) as unknown as PushSubRow[];
  return rows.map(norm);
}

/** Kunci unik RSVP per perangkat: endpoint push, atau manual:nickname bila tanpa push. */
export function rsvpKey(endpoint: string | undefined, nickname: string): string {
  const clean = nickname.trim().slice(0, 80) || "Anggota";
  return (endpoint || `manual:${clean.toLowerCase()}`).slice(0, 500);
}

export async function recordRsvp(p: { eventId: number; endpoint?: string; nickname: string; answer: "hadir" | "tidak" }): Promise<void> {
  const nickname = p.nickname.trim().slice(0, 80) || "Anggota";
  const endpoint = rsvpKey(p.endpoint, p.nickname);
  if (isSupabaseConfigured()) {
    const { error } = await getSupabase().from(TABLES.event_rsvps).upsert(
      { event_id: p.eventId, endpoint, nickname, answer: p.answer, created_at: new Date().toISOString() },
      { onConflict: "event_id,endpoint" }
    );
    throwIfError(error, "recordRsvp");
    return;
  }
  const { getDb } = await loadSqliteDb();
  getDb()
    .prepare(
      `INSERT INTO event_rsvps (event_id,endpoint,nickname,answer) VALUES (?,?,?,?)
       ON CONFLICT(event_id,endpoint) DO UPDATE SET nickname=excluded.nickname, answer=excluded.answer, created_at=datetime('now')`
    )
    .run(p.eventId, endpoint, nickname, p.answer);
}

export async function getRsvpSummary(eventId: number): Promise<{ hadir: number; tidak: number; recent: RsvpRow[] }> {
  let rows: RsvpRow[];
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabase().from(TABLES.event_rsvps).select("*").eq("event_id", eventId).order("created_at", { ascending: false });
    throwIfError(error, "getRsvpSummary");
    rows = (data ?? []) as RsvpRow[];
  } else {
    const { getDb } = await loadSqliteDb();
    rows = getDb().prepare("SELECT * FROM event_rsvps WHERE event_id = ? ORDER BY created_at DESC").all(eventId) as unknown as RsvpRow[];
  }
  return {
    hadir: rows.filter((r) => r.answer === "hadir").length,
    tidak: rows.filter((r) => r.answer === "tidak").length,
    recent: rows.slice(0, 12),
  };
}

/** Jawaban RSVP perangkat ini untuk sebuah acara (null bila belum pernah konfirmasi). */
export async function getRsvpAnswer(eventId: number, endpoint: string | undefined, nickname: string): Promise<"hadir" | "tidak" | null> {
  const key = rsvpKey(endpoint, nickname);
  // Lookup by the same key recordRsvp writes, so a device restores its own answer.
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabase().from(TABLES.event_rsvps).select("answer").eq("event_id", eventId).eq("endpoint", key).maybeSingle();
    throwIfError(error, "getRsvpAnswer");
    return (data?.answer as "hadir" | "tidak") ?? null;
  }
  const { getDb } = await loadSqliteDb();
  const row = getDb().prepare("SELECT answer FROM event_rsvps WHERE event_id = ? AND endpoint = ?").get(eventId, key) as { answer: "hadir" | "tidak" } | undefined;
  return row?.answer ?? null;
}

async function alreadySent(eventId: number, endpoint: string): Promise<boolean> {
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabase().from(TABLES.push_reminders).select("id").eq("event_id", eventId).eq("endpoint", endpoint).maybeSingle();
    throwIfError(error, "alreadySent");
    return Boolean(data);
  }
  const { getDb } = await loadSqliteDb();
  return Boolean(getDb().prepare("SELECT id FROM push_reminders WHERE event_id = ? AND endpoint = ?").get(eventId, endpoint));
}

async function markSent(eventId: number, endpoint: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const { error } = await getSupabase().from(TABLES.push_reminders).upsert({ event_id: eventId, endpoint, sent_at: new Date().toISOString() }, { onConflict: "event_id,endpoint" });
    throwIfError(error, "markSent");
    return;
  }
  const { getDb } = await loadSqliteDb();
  getDb().prepare("INSERT OR IGNORE INTO push_reminders (event_id, endpoint) VALUES (?, ?)").run(eventId, endpoint);
}

type EventOverdueReminderStatus = "sent" | "failed" | "gone";

/** Reservasi atomik agar dua pemanggilan cron tidak mengirim untuk hari WIB yang sama. */
async function claimOverdueEventReminder(
  eventId: number,
  endpoint: string,
  reminderDate: string,
  now: Date,
): Promise<boolean> {
  const attemptedAt = now.toISOString();
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabase().from(TABLES.event_overdue_reminders)
      .upsert(
        { event_id: eventId, endpoint, reminder_date: reminderDate, status: "sending", attempted_at: attemptedAt },
        { onConflict: "event_id,endpoint,reminder_date", ignoreDuplicates: true }
      )
      .select("event_id");
    throwIfError(error, "claimOverdueEventReminder");
    return Boolean(data?.length);
  }
  const { getDb } = await loadSqliteDb();
  const result = getDb().prepare(
    `INSERT OR IGNORE INTO event_overdue_reminders (event_id,endpoint,reminder_date,status,attempted_at)
     VALUES (?,?,?,'sending',?)`
  ).run(eventId, endpoint, reminderDate, attemptedAt);
  return Number(result.changes) > 0;
}

async function finishOverdueEventReminder(
  eventId: number,
  endpoint: string,
  reminderDate: string,
  status: EventOverdueReminderStatus,
  now: Date,
  errorMessage = "",
): Promise<void> {
  const sentAt = status === "sent" ? now.toISOString() : null;
  if (isSupabaseConfigured()) {
    const { error } = await getSupabase().from(TABLES.event_overdue_reminders)
      .update({ status, sent_at: sentAt, last_error: errorMessage })
      .eq("event_id", eventId)
      .eq("endpoint", endpoint)
      .eq("reminder_date", reminderDate)
      .eq("status", "sending");
    throwIfError(error, "finishOverdueEventReminder");
    return;
  }
  const { getDb } = await loadSqliteDb();
  getDb().prepare(
    `UPDATE event_overdue_reminders SET status=?, sent_at=?, last_error=?
     WHERE event_id=? AND endpoint=? AND reminder_date=? AND status='sending'`
  ).run(status, sentAt, errorMessage, eventId, endpoint, reminderDate);
}

/**
 * Pengingat harian kepada perangkat panitia untuk kegiatan aktif yang tanggal
 * akhir rencananya sudah lewat. Satu klaim per kegiatan, endpoint, dan hari WIB;
 * status kegiatan tidak pernah diubah otomatis.
 */
export async function sendDailyOverdueEventReminders(
  now = new Date(),
): Promise<{ checked: number; sent: number; failed: number; events: string[] }> {
  const events = (await getActiveEvents()).filter((event) => isPlannedEventEndDatePassed(event, now));
  const subscriptions = await listSubscriptions("panitia");
  if (events.length === 0 || subscriptions.length === 0) {
    return { checked: events.length, sent: 0, failed: 0, events: [] };
  }

  const keys = await getVapidKeys();
  const reminderDate = wibToday(now);
  const sentEvents = new Set<string>();
  let sent = 0;
  let failed = 0;

  for (const event of events) {
    const payload = buildOverdueEventReminderPayload(event, reminderDate);
    for (const subscription of subscriptions) {
      if (!await claimOverdueEventReminder(event.id, subscription.endpoint, reminderDate, now)) continue;
      const result = await sendWebPush(
        { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
        payload,
        keys,
      );
      if (result.gone) {
        await removeSubscription(subscription.endpoint).catch(() => {});
        await finishOverdueEventReminder(event.id, subscription.endpoint, reminderDate, "gone", now, `HTTP ${result.status}`);
        continue;
      }
      if (result.ok) {
        await finishOverdueEventReminder(event.id, subscription.endpoint, reminderDate, "sent", now);
        sent++;
        sentEvents.add(event.title);
        continue;
      }
      const error = result.error || (result.status ? `HTTP ${result.status}` : "Push provider tidak dapat dijangkau.");
      await finishOverdueEventReminder(event.id, subscription.endpoint, reminderDate, "failed", now, error);
      failed++;
    }
  }

  return { checked: events.length, sent, failed, events: [...sentEvents] };
}

/**
 * Kirim pengingat RSVP untuk acara aktif yang sudah masuk jendela
 * [mulai - 4 jam, mulai). Proyek pembangunan dikecualikan karena tidak memiliki
 * satu waktu mulai/RSVP. Dipanggil oleh cron tiap 15 menit dan idempoten.
 */
export async function sendDueReminders(now = new Date()): Promise<{ checked: number; sent: number; failed: number; events: string[] }> {
  const events = (await getActiveEvents()).filter((event) => !isProjectEvent(event.event_type));
  const subs = await listSubscriptions();
  const keys = await getVapidKeys();
  let sent = 0;
  let failed = 0;
  const touched: string[] = [];

  for (const ev of events) {
    const starts = eventStartsAt(ev);
    if (!starts) continue;
    const remind = reminderAt(starts);
    if (now < remind || now >= starts) continue;
    touched.push(ev.title);
    const baseBody = `Mulai pukul ${formatEventTime(ev.event_time) || "waktu setempat"}${ev.location ? ` di ${ev.location}` : ""}.`;
    for (const s of subs) {
      if (await alreadySent(ev.id, s.endpoint)) continue;
      // Sudah konfirmasi hadir/tidak? Jangan tanya lagi — kirim pengingat biasa tanpa tombol RSVP.
      const answered = await getRsvpAnswer(ev.id, s.endpoint, s.nickname);
      const payload: ReminderPayload = {
        type: "reminder",
        title: `⏰ ${ev.title} — ${REMINDER_HOURS} jam lagi`,
        body: answered ? `${baseBody} Konfirmasi Anda sudah tercatat (${answered === "hadir" ? "Hadir" : "Tidak"}).` : `${baseBody} Insya Allah hadir? Tekan Hadir atau Tidak.`,
        url: `/kegiatan/${ev.slug}`,
        image: ev.cover_image || "/images/hero-mosque.webp",
        tag: `acara-${ev.id}`,
        eventId: ev.id,
        askRsvp: !answered,
        voiceId: "reminder",
      };
      const res = await sendWebPush({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, keys);
      if (res.gone) {
        await removeSubscription(s.endpoint);
        continue;
      }
      if (res.ok) {
        await markSent(ev.id, s.endpoint);
        sent++;
      } else {
        failed++;
      }
    }
  }
  return { checked: events.length, sent, failed, events: touched };
}

type EventThankJobRow = {
  event_id: number;
  scheduled_for: string | null;
  status: "pending" | "sent" | "disabled";
  attempts: number;
};

type EventThankDeliveryRow = {
  event_id: number;
  endpoint: string;
  status: "pending" | "sending" | "sent" | "gone";
  attempts: number;
  next_attempt_at: string;
  lease_until: string | null;
};

async function ensureEventThankJob(eventId: number, scheduledFor: Date, now: Date): Promise<EventThankJobRow> {
  const dueAt = scheduledFor.toISOString();
  const nowIso = now.toISOString();
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { error: insertError } = await sb.from(TABLES.event_thank_jobs).upsert(
      { event_id: eventId, scheduled_for: dueAt, status: "pending" },
      { onConflict: "event_id", ignoreDuplicates: true }
    );
    throwIfError(insertError, "ensureEventThankJob(insert)");
    const { data, error } = await sb.from(TABLES.event_thank_jobs).select("event_id,scheduled_for,status,attempts").eq("event_id", eventId).maybeSingle();
    throwIfError(error, "ensureEventThankJob(read)");
    if (!data) throw new Error("Riwayat ucapan terima kasih tidak dapat dibuat.");
    if (data.status !== "sent") {
      const { error: updateError } = await sb.from(TABLES.event_thank_jobs)
        .update({ scheduled_for: dueAt, status: "pending", updated_at: nowIso })
        .eq("event_id", eventId)
        .neq("status", "sent");
      throwIfError(updateError, "ensureEventThankJob(update)");
      return { event_id: eventId, scheduled_for: dueAt, status: "pending", attempts: Number(data.attempts ?? 0) };
    }
    return { event_id: eventId, scheduled_for: data.scheduled_for == null ? null : String(data.scheduled_for), status: "sent", attempts: Number(data.attempts ?? 0) };
  }

  const { getDb } = await loadSqliteDb();
  const db = getDb();
  db.prepare("INSERT OR IGNORE INTO event_thank_jobs (event_id,scheduled_for,status) VALUES (?,?,'pending')").run(eventId, dueAt);
  const row = db.prepare("SELECT event_id,scheduled_for,status,attempts FROM event_thank_jobs WHERE event_id=?").get(eventId) as EventThankJobRow | undefined;
  if (!row) throw new Error("Riwayat ucapan terima kasih tidak dapat dibuat.");
  if (row.status !== "sent") {
    db.prepare("UPDATE event_thank_jobs SET scheduled_for=?, status='pending', updated_at=? WHERE event_id=? AND status!='sent'")
      .run(dueAt, nowIso, eventId);
    return { ...row, scheduled_for: dueAt, status: "pending" };
  }
  return row;
}

async function recordEventThankAttempt(job: EventThankJobRow, scheduledFor: Date, now: Date): Promise<void> {
  const nowIso = now.toISOString();
  const dueAt = scheduledFor.toISOString();
  if (isSupabaseConfigured()) {
    const { error } = await getSupabase().from(TABLES.event_thank_jobs)
      .update({ scheduled_for: dueAt, status: "pending", attempts: job.attempts + 1, last_attempt_at: nowIso, last_error: "", updated_at: nowIso })
      .eq("event_id", job.event_id)
      .eq("status", "pending");
    throwIfError(error, "recordEventThankAttempt");
    return;
  }
  const { getDb } = await loadSqliteDb();
  getDb().prepare("UPDATE event_thank_jobs SET scheduled_for=?, status='pending', attempts=attempts+1, last_attempt_at=?, last_error='', updated_at=? WHERE event_id=? AND status='pending'")
    .run(dueAt, nowIso, nowIso, job.event_id);
}

async function seedEventThankDeliveries(eventId: number, subscriptions: PushSubRow[], now: Date): Promise<void> {
  if (subscriptions.length === 0) return;
  const nowIso = now.toISOString();
  if (isSupabaseConfigured()) {
    const rows = subscriptions.map((sub) => ({ event_id: eventId, endpoint: sub.endpoint, status: "pending", next_attempt_at: nowIso }));
    const { error } = await getSupabase().from(TABLES.event_thank_deliveries)
      .upsert(rows, { onConflict: "event_id,endpoint", ignoreDuplicates: true });
    throwIfError(error, "seedEventThankDeliveries");
    return;
  }
  const { getDb } = await loadSqliteDb();
  const insert = getDb().prepare("INSERT OR IGNORE INTO event_thank_deliveries (event_id,endpoint,status,next_attempt_at) VALUES (?,?,'pending',?)");
  for (const sub of subscriptions) insert.run(eventId, sub.endpoint, nowIso);
}

async function claimableEventThankDeliveries(eventId: number, now: Date): Promise<EventThankDeliveryRow[]> {
  const nowIso = now.toISOString();
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const [pending, expired] = await Promise.all([
      sb.from(TABLES.event_thank_deliveries).select("event_id,endpoint,status,attempts,next_attempt_at,lease_until")
        .eq("event_id", eventId).eq("status", "pending").lte("next_attempt_at", nowIso),
      sb.from(TABLES.event_thank_deliveries).select("event_id,endpoint,status,attempts,next_attempt_at,lease_until")
        .eq("event_id", eventId).eq("status", "sending").lte("lease_until", nowIso),
    ]);
    throwIfError(pending.error, "claimableEventThankDeliveries(pending)");
    throwIfError(expired.error, "claimableEventThankDeliveries(expired)");
    return [...(pending.data ?? []), ...(expired.data ?? [])] as EventThankDeliveryRow[];
  }
  const { getDb } = await loadSqliteDb();
  return getDb().prepare(
    `SELECT event_id,endpoint,status,attempts,next_attempt_at,lease_until
     FROM event_thank_deliveries
     WHERE event_id=? AND (
       (status='pending' AND next_attempt_at<=?) OR
       (status='sending' AND lease_until IS NOT NULL AND lease_until<=?)
     ) ORDER BY endpoint`
  ).all(eventId, nowIso, nowIso) as unknown as EventThankDeliveryRow[];
}

/** Claim per event+endpoint dengan compare-and-set agar cron bertumpuk tidak mengirim ganda. */
async function claimEventThankDelivery(delivery: EventThankDeliveryRow, now: Date): Promise<boolean> {
  const nowIso = now.toISOString();
  const leaseUntil = new Date(now.getTime() + EVENT_THANK_LEASE_MS).toISOString();
  if (isSupabaseConfigured()) {
    let query = getSupabase().from(TABLES.event_thank_deliveries)
      .update({ status: "sending", attempts: Number(delivery.attempts ?? 0) + 1, last_attempt_at: nowIso, lease_until: leaseUntil, updated_at: nowIso })
      .eq("event_id", delivery.event_id)
      .eq("endpoint", delivery.endpoint);
    query = delivery.status === "pending"
      ? query.eq("status", "pending").lte("next_attempt_at", nowIso)
      : query.eq("status", "sending").lte("lease_until", nowIso);
    const { data, error } = await query.select("event_id");
    throwIfError(error, "claimEventThankDelivery");
    return Boolean(data?.length);
  }
  const { getDb } = await loadSqliteDb();
  const db = getDb();
  const result = delivery.status === "pending"
    ? db.prepare("UPDATE event_thank_deliveries SET status='sending', attempts=attempts+1, last_attempt_at=?, lease_until=?, updated_at=? WHERE event_id=? AND endpoint=? AND status='pending' AND next_attempt_at<=?")
      .run(nowIso, leaseUntil, nowIso, delivery.event_id, delivery.endpoint, nowIso)
    : db.prepare("UPDATE event_thank_deliveries SET status='sending', attempts=attempts+1, last_attempt_at=?, lease_until=?, updated_at=? WHERE event_id=? AND endpoint=? AND status='sending' AND lease_until<=?")
      .run(nowIso, leaseUntil, nowIso, delivery.event_id, delivery.endpoint, nowIso);
  return Number(result.changes) > 0;
}

async function finishEventThankDelivery(
  eventId: number,
  endpoint: string,
  status: "pending" | "sent" | "gone",
  now: Date,
  error = "",
): Promise<void> {
  const nowIso = now.toISOString();
  const nextAttemptAt = new Date(now.getTime() + EVENT_THANK_RETRY_MS).toISOString();
  const patch = {
    status,
    lease_until: null,
    last_error: error,
    next_attempt_at: status === "pending" ? nextAttemptAt : nowIso,
    sent_at: status === "sent" ? nowIso : null,
    updated_at: nowIso,
  };
  if (isSupabaseConfigured()) {
    const { error: updateError } = await getSupabase().from(TABLES.event_thank_deliveries)
      .update(patch).eq("event_id", eventId).eq("endpoint", endpoint).eq("status", "sending");
    throwIfError(updateError, "finishEventThankDelivery");
    return;
  }
  const { getDb } = await loadSqliteDb();
  getDb().prepare(
    `UPDATE event_thank_deliveries SET status=?, lease_until=NULL, last_error=?,
       next_attempt_at=?, sent_at=?, updated_at=?
     WHERE event_id=? AND endpoint=? AND status='sending'`
  ).run(status, error, status === "pending" ? nextAttemptAt : nowIso, status === "sent" ? nowIso : null, nowIso, eventId, endpoint);
}

async function refreshEventThankJob(eventId: number, now: Date): Promise<void> {
  let states: Array<{ status: EventThankDeliveryRow["status"] }>;
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabase().from(TABLES.event_thank_deliveries).select("status").eq("event_id", eventId);
    throwIfError(error, "refreshEventThankJob(read)");
    states = (data ?? []) as Array<{ status: EventThankDeliveryRow["status"] }>;
  } else {
    const { getDb } = await loadSqliteDb();
    states = getDb().prepare("SELECT status FROM event_thank_deliveries WHERE event_id=?").all(eventId) as unknown as Array<{ status: EventThankDeliveryRow["status"] }>;
  }
  const outstanding = states.some((row) => row.status === "pending" || row.status === "sending");
  const sentCount = states.filter((row) => row.status === "sent").length;
  const failedCount = states.filter((row) => row.status === "pending" || row.status === "gone").length;
  const nowIso = now.toISOString();
  const patch = {
    status: outstanding ? "pending" : "sent",
    sent_count: sentCount,
    failed_count: failedCount,
    completed_at: outstanding ? null : nowIso,
    last_error: failedCount ? `${failedCount} langganan belum menerima ucapan.` : "",
    updated_at: nowIso,
  };
  if (isSupabaseConfigured()) {
    const { error } = await getSupabase().from(TABLES.event_thank_jobs).update(patch)
      .eq("event_id", eventId).neq("status", "disabled");
    throwIfError(error, "refreshEventThankJob(update)");
    return;
  }
  const { getDb } = await loadSqliteDb();
  getDb().prepare(
    `UPDATE event_thank_jobs SET status=?, sent_count=?, failed_count=?, completed_at=?,
       last_error=?, updated_at=? WHERE event_id=? AND status!='disabled'`
  ).run(patch.status, sentCount, failedCount, patch.completed_at, patch.last_error, nowIso, eventId);
}

/**
 * Kirim ucapan satu kali per acara dan endpoint pada tengah malam WIB setelah tanggal akhir.
 * Kegagalan sementara dijadwalkan ulang 15 menit kemudian; catatan terkirim tidak diulang.
 */
export async function sendDueEventThanks(now = new Date()): Promise<{ checked: number; sent: number; failed: number; events: string[] }> {
  const allEvents = await getAllEvents();
  const candidates = allEvents.filter((event) =>
    (event.status === "active" || event.status === "completed") && event.auto_thanks !== 0
  );
  let checked = 0;
  let sent = 0;
  let failed = 0;
  const touched: string[] = [];
  let subscriptions: PushSubRow[] | null = null;
  let keys: VapidKeys | null = null;

  for (const event of candidates) {
    const scheduledFor = eventThanksAt(event);
    if (!scheduledFor || now.getTime() < scheduledFor.getTime()) continue;
    checked++;

    const job = await ensureEventThankJob(event.id, scheduledFor, now);
    if (job.status === "sent") continue;
    await recordEventThankAttempt(job, scheduledFor, now);
    touched.push(event.title);

    subscriptions ??= await listSubscriptions();
    if (subscriptions.length > 0) {
      await seedEventThankDeliveries(event.id, subscriptions, now);
      keys ??= await getVapidKeys();
      const payload = buildEventThanksPayload(event);
      const claimable = await claimableEventThankDeliveries(event.id, now);
      for (let i = 0; i < claimable.length; i += EVENT_THANK_BATCH_SIZE) {
        const batch = claimable.slice(i, i + EVENT_THANK_BATCH_SIZE);
        const results = await Promise.all(batch.map(async (delivery) => {
          if (!await claimEventThankDelivery(delivery, now)) return { sent: 0, failed: 0 };
          const sub = subscriptions!.find((candidate) => candidate.endpoint === delivery.endpoint);
          if (!sub) {
            await finishEventThankDelivery(event.id, delivery.endpoint, "gone", now, "Langganan tidak lagi tersedia.");
            return { sent: 0, failed: 0 };
          }
          const result = await sendWebPush({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, keys!);
          if (result.gone) {
            await removeSubscription(sub.endpoint).catch(() => {});
            await finishEventThankDelivery(event.id, sub.endpoint, "gone", now, `HTTP ${result.status}`);
            return { sent: 0, failed: 0 };
          }
          if (result.ok) {
            await finishEventThankDelivery(event.id, sub.endpoint, "sent", now);
            return { sent: 1, failed: 0 };
          }
          const error = result.status ? `HTTP ${result.status}` : "Push provider tidak dapat dijangkau.";
          await finishEventThankDelivery(event.id, sub.endpoint, "pending", now, error);
          return { sent: 0, failed: 1 };
        }));
        for (const result of results) {
          sent += result.sent;
          failed += result.failed;
        }
      }
    }
    await refreshEventThankJob(event.id, now);
  }
  return { checked, sent, failed, events: touched };
}

/**
 * Notifikasi push ke SEMUA pelanggan saat informasi/pengumuman baru diterbitkan.
 * Tanpa eventId → tombol "Buka" (bukan Hadir/Tidak), menuju halaman Informasi.
 * Best-effort: pelanggan yang sudah tidak valid (gone) dibersihkan.
 */
export async function sendAnnouncementPush(
  ann: { id: number; title: string; body: string; image_path?: string },
  options: { urgent?: boolean } = {},
): Promise<{ sent: number; failed: number }> {
  const urgent = options.urgent === true;
  const subs = await listSubscriptions();
  if (subs.length === 0) return { sent: 0, failed: 0 };
  const keys = await getVapidKeys();
  const payload: ReminderPayload = {
    type: "info",
    title: `📢 ${ann.title || "Informasi Baru Cigatas"}`,
    body: ann.body.replace(/\s+/g, " ").trim().slice(0, 180),
    url: "/informasi",
    image: ann.image_path || "/images/hero-mosque.webp",
    tag: `info-${ann.id}`,
    voiceId: urgent ? "important-announcement" : "information",
    ...(urgent ? { urgent: true } : {}),
  };
  let sent = 0;
  let failed = 0;
  for (const s of subs) {
    const res = await sendWebPush({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, keys);
    if (res.gone) {
      await removeSubscription(s.endpoint);
      continue;
    }
    if (res.ok) sent++;
    else failed++;
  }
  return { sent, failed };
}

/** Isi push Infaq Dana publik: tanpa nama donor, nominal, atau data internal. */
export function buildInfaqDonationPayload(): ReminderPayload {
  return {
    type: "info",
    title: "🌿 Kabar Infaq Dana",
    body: "Ada ucapan terima kasih baru di halaman Infaq Dana. Jumlah infaq tetap dirahasiakan.",
    url: "/infaq-dana",
    image: "/images/hero-mosque.webp",
    tag: "infaq-dana",
  };
}

/** Kirim kabar Infaq Dana yang boleh ditampilkan publik ke semua pelanggan push. */
export async function sendInfaqDonationPush(): Promise<{ sent: number; failed: number }> {
  const subs = await listSubscriptions();
  if (subs.length === 0) return { sent: 0, failed: 0 };
  const keys = await getVapidKeys();
  const payload = buildInfaqDonationPayload();
  let sent = 0;
  let failed = 0;
  const batchSize = 8;
  for (let i = 0; i < subs.length; i += batchSize) {
    const group = subs.slice(i, i + batchSize);
    const results = await Promise.all(
      group.map(async (s) => {
        const res = await sendWebPush({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, keys, 3600);
        if (res.gone) await removeSubscription(s.endpoint).catch(() => {});
        return res;
      })
    );
    for (const res of results) {
      if (res.ok) sent++;
      else if (!res.gone) failed++;
    }
  }
  return { sent, failed };
}

/** Uji kirim push ke satu langganan (tombol "Coba notifikasi" di pengaturan). */
export async function sendTestPush(endpoint: string): Promise<{ ok: boolean; status: number; error?: string }> {
  const subs = await listSubscriptions();
  const s = subs.find((x) => x.endpoint === endpoint);
  if (!s) return { ok: false, status: 404, error: "Langganan tidak ditemukan." };
  const keys = await getVapidKeys();
  const payload: ReminderPayload = {
    type: "test",
    title: "🔔 Uji Notifikasi Cigatas",
    body: "Alhamdulillah, notifikasi muncul di layar Anda. Pengingat acara akan datang 4 jam sebelum mulai, dengan tombol Hadir / Tidak.",
    url: "/notifikasi",
    image: "/images/gavel.webp",
    tag: "uji-cigatas",
  };
  const res = await sendWebPush({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, keys, 120);
  if (res.gone) await removeSubscription(endpoint);
  return { ok: res.ok, status: res.status, error: res.error };
}
