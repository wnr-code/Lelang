import "server-only";
// Kunci samaran untuk menghitung ORANG unik tanpa mengirim nama asli ke browser.
//
// Nama publik bisa "Hamba Allah" atau disembunyikan, tetapi statistik tetap
// harus menghitung setiap orang sekali. Kuncinya memakai HMAC rahasia server,
// bukan nama yang bisa dibaca dari HTML/props. Komponen publik hanya menerima
// teks nama yang sudah disaring dan kunci samaran ini.
import crypto from "node:crypto";

let fallbackSecret = "";

function secret(): string {
  const fromEnv = process.env.SESSION_SECRET?.trim();
  if (fromEnv) return fromEnv;
  // Preview lokal: stabil selama proses hidup, tetap bukan nama terbaca.
  if (!fallbackSecret) fallbackSecret = crypto.randomBytes(32).toString("hex");
  return fallbackSecret;
}

export function publicContributorKey(name: string): string {
  const normalized = String(name ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  return crypto.createHmac("sha256", secret()).update(normalized).digest("base64url").slice(0, 24);
}
