import "server-only";
import { getSupabase, isSupabaseConfigured, loadSqliteDb, TABLES, throwIfError } from "./supabase";

/** A visitor is a browser session seen within this window, not a verified person. */
export const ONLINE_VISITOR_TTL_MS = 90_000;
const SUPABASE_CLEANUP_INTERVAL_MS = 5 * 60_000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

let lastSupabaseCleanupAt = 0;

/** Record one anonymous browser session and return sessions seen in the last 90 seconds. */
export async function recordOnlineVisitor(visitorId: string, now = new Date()): Promise<number> {
  if (!UUID_PATTERN.test(visitorId)) throw new Error("ID sesi pengunjung tidak valid.");

  const nowIso = now.toISOString();
  const cutoff = new Date(now.getTime() - ONLINE_VISITOR_TTL_MS).toISOString();

  if (isSupabaseConfigured()) {
    const supabase = getSupabase();
    const { error: upsertError } = await supabase
      .from(TABLES.online_visitors)
      .upsert({ visitor_id: visitorId, last_seen: nowIso }, { onConflict: "visitor_id" });
    throwIfError(upsertError, "recordOnlineVisitor");

    if (now.getTime() - lastSupabaseCleanupAt >= SUPABASE_CLEANUP_INTERVAL_MS) {
      lastSupabaseCleanupAt = now.getTime();
      const { error: cleanupError } = await supabase
        .from(TABLES.online_visitors)
        .delete()
        .lt("last_seen", cutoff);
      throwIfError(cleanupError, "cleanupOnlineVisitors");
    }

    const { count, error } = await supabase
      .from(TABLES.online_visitors)
      .select("visitor_id", { count: "exact", head: true })
      .gte("last_seen", cutoff);
    throwIfError(error, "countOnlineVisitors");
    return count ?? 1;
  }

  const { getDb } = await loadSqliteDb();
  const db = getDb();
  db.prepare(
    `INSERT INTO online_visitors (visitor_id, last_seen) VALUES (?, ?)
     ON CONFLICT(visitor_id) DO UPDATE SET last_seen = excluded.last_seen`
  ).run(visitorId, nowIso);
  db.prepare("DELETE FROM online_visitors WHERE last_seen < ?").run(cutoff);
  const row = db.prepare("SELECT COUNT(*) AS count FROM online_visitors WHERE last_seen >= ?").get(cutoff) as
    | { count: number }
    | undefined;
  return Number(row?.count ?? 1);
}
