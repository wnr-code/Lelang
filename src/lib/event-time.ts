// Waktu acara dalam WIB (UTC+7). Tanggal disimpan "YYYY-MM-DD", jam "HH:MM".
import type { EventRow } from "./types";

export const WIB_OFFSET = "+07:00";
/** Pengingat dikirim 4 jam sebelum acara dimulai. */
export const REMINDER_HOURS = 4;

/** Gabungkan tanggal + jam acara menjadi waktu absolut (WIB). */
export function eventStartsAt(ev: Pick<EventRow, "event_date" | "event_time">): Date | null {
  if (!ev.event_date) return null;
  const time = ev.event_time && /^\d{2}:\d{2}$/.test(ev.event_time) ? ev.event_time : "00:00";
  const d = new Date(`${ev.event_date}T${time}:00${WIB_OFFSET}`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function reminderAt(startsAt: Date): Date {
  return new Date(startsAt.getTime() - REMINDER_HOURS * 3600_000);
}

/**
 * Target pemenuhan kebutuhan: H-2 — dua hari SEBELUM acara.
 *
 * Dulu keliru H+2 (dua hari setelah acara), sehingga barang ditargetkan datang
 * sesudah acaranya selesai. Kebutuhan harus siap sebelum acara dimulai, jadi
 * targetnya dimajukan, dan batas kerasnya adalah hari acara itu sendiri.
 */
export const FULFILLMENT_LEAD_DAYS = 2;
export const FULFILLMENT_DEADLINE_LABEL = "H-2";

/** Awal hari acara dalam WIB, atau null bila tanggal kosong/rusak. */
function eventDayStart(eventDate: string | null): Date | null {
  if (!eventDate) return null;
  const d = new Date(`${String(eventDate).slice(0, 10)}T00:00:00${WIB_OFFSET}`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Tanggal target pemenuhan (H-2) dalam WIB, atau null bila tanggal acara kosong. */
export function fulfillmentDeadline(eventDate: string | null): Date | null {
  const d = eventDayStart(eventDate);
  if (!d) return null;
  return new Date(d.getTime() - FULFILLMENT_LEAD_DAYS * 86_400_000);
}

/**
 * Batas keras pemenuhan = awal hari acara. Lewat dari ini barang sudah tidak
 * bisa dipakai untuk acara tersebut, jadi panitia perlu tahu apa adanya.
 */
export function fulfillmentCutoff(eventDate: string | null): Date | null {
  return eventDayStart(eventDate);
}

export type DeadlinePhase = "tepat-waktu" | "lewat-target" | "hari-acara" | "lewat-acara";

/**
 * Posisi hari ini terhadap target H-2 dan hari acara. Dipakai untuk memberi
 * peringatan yang jujur di panel panitia, bukan sekadar menampilkan tanggal.
 */
export function deadlinePhase(eventDate: string | null, now: Date = new Date()): DeadlinePhase | null {
  const target = fulfillmentDeadline(eventDate);
  const cutoff = fulfillmentCutoff(eventDate);
  if (!target || !cutoff) return null;
  const t = now.getTime();
  if (t >= cutoff.getTime() + 86_400_000) return "lewat-acara";
  if (t >= cutoff.getTime()) return "hari-acara";
  if (t >= target.getTime()) return "lewat-target";
  return "tepat-waktu";
}

/** Format tanggal WIB jadi "25 Desember 2026" (stabil terhadap zona waktu server). */
export function formatDeadlineWIB(d: Date): string {
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });
}

/** "19.30 WIB" */
export function formatEventTime(time: string | null): string {
  if (!time || !/^\d{2}:\d{2}$/.test(time)) return "";
  return `${time.replace(":", ".")} WIB`;
}

export type Countdown = { days: number; hours: number; minutes: number; seconds: number; past: boolean };

export function countdownParts(target: Date, now = new Date()): Countdown {
  const diff = target.getTime() - now.getTime();
  const abs = Math.max(0, diff);
  return {
    days: Math.floor(abs / 86_400_000),
    hours: Math.floor((abs % 86_400_000) / 3_600_000),
    minutes: Math.floor((abs % 3_600_000) / 60_000),
    seconds: Math.floor((abs % 60_000) / 1000),
    past: diff <= 0,
  };
}

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Label singkat: "3 hari lagi", "5 jam lagi", "sedang berlangsung". */
export function countdownLabel(target: Date, now = new Date()): string {
  const c = countdownParts(target, now);
  if (c.past) return "sudah dimulai";
  if (c.days > 0) return `${c.days} hari ${c.hours} jam lagi`;
  if (c.hours > 0) return `${c.hours} jam ${c.minutes} menit lagi`;
  if (c.minutes > 0) return `${c.minutes} menit lagi`;
  return "sebentar lagi";
}

/**
 * Baca timestamp aplikasi jadi waktu absolut.
 *
 * Bentuk penyimpanan: "YYYY-MM-DD HH:MM:SS" dalam UTC (SQLite & hasil normTs
 * Supabase), atau ISO berzona. Tanggal saja ("YYYY-MM-DD") dibaca sebagai awal
 * hari WIB — bukan UTC — supaya tidak mundur sehari saat ditampilkan.
 */
export function parseAppTimestamp(v: string | null | undefined): Date | null {
  const raw = String(v ?? "").trim();
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return new Date(`${raw}T00:00:00${WIB_OFFSET}`);
  const tanpaZona = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?(\.\d+)?$/.test(raw);
  const d = new Date(tanpaZona ? `${raw.replace(" ", "T")}Z` : raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "5 Desember 2026" / "5 Des 2026" dalam WIB. "-" bila kosong/rusak. */
export function formatWIBDate(v: string | null | undefined, short = false): string {
  const d = parseAppTimestamp(v);
  if (!d) return "-";
  return d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: short ? "short" : "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
}

/** "5 Desember 2026 pukul 20.13 WIB" — selalu WIB, apa pun zona server. */
export function formatWIBDateTime(v: string | Date | null | undefined): string {
  const d = v instanceof Date ? v : parseAppTimestamp(v);
  if (!d) return "-";
  return `${d.toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jakarta" })} WIB`;
}

/** "2026-12-05" menurut WIB — untuk nama berkas arsip. */
export function wibDateKey(v: string | Date | null | undefined): string {
  const d = v instanceof Date ? v : parseAppTimestamp(v);
  if (!d) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
  return parts;
}

/**
 * Jam notifikasi "19:20:02" dalam WIB (detik ikut, sesuai contoh layar Android).
 * Berbeda dari formatEventTime yang hanya jam:menit untuk jadwal acara.
 */
export function formatWIBClock(v: string | Date | null | undefined, withSeconds = true): string {
  const d = v instanceof Date ? v : parseAppTimestamp(v);
  if (!d) return "-";
  // Locale id-ID memisahkan jam dengan titik ("19.20.02"); layar notifikasi
  // Android memakai titik dua, jadi diseragamkan ke "19:20:02".
  return d
    .toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      ...(withSeconds ? { second: "2-digit" } : {}),
      hour12: false,
      timeZone: "Asia/Jakarta",
    })
    .replace(/\./g, ":");
}

/** "Sabtu, 5 Desember 2026" dalam WIB — nama hari ikut, untuk baris notifikasi. */
export function formatWIBDayDate(v: string | Date | null | undefined): string {
  const d = v instanceof Date ? v : parseAppTimestamp(v);
  if (!d) return "-";
  return d.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
}

/** Baris waktu notifikasi: "19:20:02 · Sabtu, 5 Desember 2026" (selalu WIB). */
export function formatWIBStamp(v: string | Date | null | undefined): string {
  const d = v instanceof Date ? v : parseAppTimestamp(v);
  if (!d) return "-";
  return `${formatWIBClock(d)} · ${formatWIBDayDate(d)}`;
}
