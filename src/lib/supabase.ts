import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Klien Supabase sisi-server (service-role key, melewati RLS).
 *
 * Aktif bila SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY diisi.
 * Skema ada di supabase/schema.sql + supabase/seed.sql (sudah diterapkan
 * ke proyek Supabase via connector).
 *
 * PENTING: service-role key hanya boleh dipakai di server (route handler,
 * server action, server component). Jangan pernah mengeksposnya ke klien.
 *
 * Opsi `accessToken` membuat supabase-js melewati inisialisasi auth client
 * (tidak ada localStorage/BroadcastChannel) sehingga aman & lean di Cloudflare
 * Worker. Key service-role dikirim sebagai apikey + Authorization Bearer.
 */

let cached: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function getSupabase(): SupabaseClient {
  if (cached) return cached;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      "Supabase belum dikonfigurasi. Isi SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di environment."
    );
  }
  cached = createClient(url, key, {
    accessToken: async () => key,
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { "x-application-name": "lelang-kebaikan-cigatas" } },
  });
  return cached;
}

/**
 * Muat modul SQLite hanya di luar Cloudflare Worker.
 * Di Worker, node:sqlite tidak tersedia — data harus dari Supabase.
 * Pesan error dibuat jelas agar mudah dibaca di Workers Logs.
 */
export async function loadSqliteDb(): Promise<typeof import("./db")> {
  if (typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers") {
    throw new Error(
      "Supabase belum dikonfigurasi di Worker: isi SUPABASE_SERVICE_ROLE_KEY (Secret) di " +
        "Cloudflare Dashboard → Worker lelang → Settings → Variables and Secrets, lalu deploy ulang. " +
        "Diagnosis: buka /api/health."
    );
  }
  return import("./db");
}

/** Lemparkan error PostgREST/Storage dengan pesan yang terbaca. */
export function throwIfError(error: { message: string } | null, context: string): void {
  if (error) throw new Error(`${context}: ${error.message}`);
}

/** Nama tabel publik di Supabase (sama dengan skema SQLite). */
export const TABLES = {
  events: "events",
  items: "items",
  submissions: "submissions",
  fulfillments: "fulfillments",
  surplus: "surplus",
  photos: "photos",
  push_subscriptions: "push_subscriptions",
  event_rsvps: "event_rsvps",
  push_reminders: "push_reminders",
  event_thank_jobs: "event_thank_jobs",
  event_thank_deliveries: "event_thank_deliveries",
  event_overdue_reminders: "event_overdue_reminders",
  app_settings: "app_settings",
  announcements: "announcements",
  item_proposals: "item_proposals",
  status_logs: "status_logs",
  notify_log: "notify_log",
  rate_limits: "rate_limits",
  online_visitors: "online_visitors",
  cash_donations: "cash_donations",
  cash_allocations: "cash_allocations",
  cash_reallocations: "cash_reallocations",
} as const;

/** Bucket Storage publik untuk foto kegiatan. */
export const PHOTO_BUCKET = "photos";
