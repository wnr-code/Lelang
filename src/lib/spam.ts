// Proteksi spam untuk form publik TANPA akun: honeypot + jebakan waktu + rate limit.
// Berlaku untuk pengajuan infaq (submitHelp) dan usulan item baru (submitProposal).
import { isSupabaseConfigured, getSupabase, loadSqliteDb, throwIfError, TABLES } from "./supabase";

// Satu orang boleh ikut banyak item (patungan lintas kebutuhan), jadi batasnya
// dilonggarkan dari 8 → 20 per jam. Tetap cukup menahan bot.
export const MAX_PER_WINDOW = 20;
const WINDOW_MS = 60 * 60 * 1000; // 1 jam
const MIN_FILL_MS = 1200; // manusia butuh >1,2 detik mengisi form
const MAX_FORM_AGE_MS = 3 * 60 * 60 * 1000; // form kedaluwarsa setelah 3 jam

export type SpamResult = { ok: true; key: string } | { ok: false; error: string };

/** Ambil IP pemanggil bila tersedia (di belakang proxy Cloudflare). */
async function callerIp(): Promise<string> {
  try {
    const { headers } = await import("next/headers");
    const h = await headers();
    const trusted = h.get("cf-connecting-ip") || h.get("x-real-ip");
    if (trusted?.trim()) return trusted.trim();
    const forwarded = (h.get("x-forwarded-for") || "").split(",").map((part) => part.trim()).filter(Boolean);
    return forwarded[forwarded.length - 1] || "";
  } catch {
    return "";
  }
}

/**
 * Validasi anti-spam. `scope` membedakan pengajuan vs usulan.
 * Kunci rate limit: nomor WA (bila ada) atau IP, digabung scope.
 */
export async function checkSpam(formData: FormData, scope: string, contact: string): Promise<SpamResult> {
  // 1) Honeypot: field tersembunyi yang hanya diisi bot.
  const honeypot = String(formData.get("company") || formData.get("website") || "").trim();
  if (honeypot) return { ok: false, error: "Terdeteksi aktivitas otomatis. Pengajuan tidak diproses." };

  // 2) Jebakan waktu: form harus diisi wajar (tidak instan, tidak kedaluwarsa).
  const ts = Number(formData.get("_ts") || 0);
  if (!Number.isFinite(ts) || ts <= 0) {
    return { ok: false, error: "Form tidak valid. Muat ulang halaman lalu coba lagi." };
  }
  const elapsed = Date.now() - ts;
  if (elapsed < MIN_FILL_MS) return { ok: false, error: "Terlalu cepat. Mohon isi form dengan wajar lalu kirim lagi." };
  if (elapsed > MAX_FORM_AGE_MS) return { ok: false, error: "Form sudah kedaluwarsa. Muat ulang halaman lalu coba lagi." };

  // 3) Rate limit per kontak/IP.
  const digits = contact.replace(/\D/g, "");
  const ip = await callerIp();
  const key = `${scope}:${digits || ip || "anon"}`;
  const allowed = await consumeRateWindow(key, MAX_PER_WINDOW, WINDOW_MS);
  if (!allowed) {
    return { ok: false, error: `Terlalu banyak pengajuan dalam waktu dekat. Coba lagi nanti (maks. ${MAX_PER_WINDOW} per jam).` };
  }
  return { ok: true, key };
}

/**
 * Rate limit unduhan publik (mis. PDF rekap) per IP — mencegah pemakaian CPU berlebihan.
 * Lebih longgar dari form karena ini aksi baca, bukan tulis.
 */
export async function checkPublicDownload(scope: string, limit = 20): Promise<SpamResult> {
  const ip = await callerIp();
  const key = `${scope}:${ip || "anon"}`;
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new Error("Batas rate limit harus bilangan bulat positif.");
  }
  const allowed = await consumeRateWindow(key, limit, WINDOW_MS);
  if (!allowed) {
    return { ok: false, error: `Terlalu banyak unduhan dalam waktu dekat. Coba lagi nanti (maks. ${limit} per jam).` };
  }
  return { ok: true, key };
}

/**
 * Konsumsi satu slot secara atomik setelah validasi input. Percobaan tetap
 * dihitung bila penyimpanan berikutnya gagal; Supabase memakai RPC dengan
 * upsert terkunci, SQLite memakai BEGIN IMMEDIATE untuk menahan request serentak.
 */
async function consumeRateWindow(key: string, limit: number, windowMs: number): Promise<boolean> {
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabase().rpc("consume_rate_limit", {
      p_key: key,
      p_limit: limit,
      p_window_ms: windowMs,
    });
    throwIfError(error, "consumeRateWindow");
    if (typeof data !== "boolean") throw new Error("consume_rate_limit mengembalikan hasil tidak valid.");
    return data;
  }

  const { getDb } = await loadSqliteDb();
  const db = getDb();
  const now = Date.now();
  db.exec("BEGIN IMMEDIATE");
  try {
    const row = db.prepare("SELECT window_start, count FROM rate_limits WHERE key = ?").get(key) as
      | { window_start: string; count: number }
      | undefined;
    const start = row
      ? new Date(row.window_start.includes("T") ? row.window_start : row.window_start.replace(" ", "T") + "Z").getTime()
      : 0;
    const fresh = !row || !Number.isFinite(start) || now - start > windowMs;
    const count = fresh ? 0 : Number(row!.count);
    if (count >= limit) {
      db.exec("COMMIT");
      return false;
    }

    const windowStart = fresh ? new Date(now).toISOString().slice(0, 19).replace("T", " ") : row!.window_start;
    db.prepare(
      `INSERT INTO rate_limits (key, window_start, count) VALUES (?,?,?)
       ON CONFLICT(key) DO UPDATE SET window_start=excluded.window_start, count=excluded.count`
    ).run(key, windowStart, count + 1);
    db.exec("COMMIT");
    return true;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
