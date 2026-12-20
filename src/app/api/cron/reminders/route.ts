import { NextResponse } from "next/server";
import { sendDailyOverdueEventReminders, sendDueEventThanks, sendDueReminders, getCronSecret } from "@/lib/push";
import { isPanitia } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * Pemicu pengingat 4 jam sebelum acara, pengingat harian panitia untuk tanggal
 * rencana yang lewat, dan ucapan setelah tanggal akhir.
 * - Supabase pg_cron memanggil route ini dengan header x-cron-key = CRON_SECRET.
 * - Panitia bisa memicu manual lewat cookie sesi (tombol di halaman notifikasi).
 */
async function run(req: Request) {
  const key = req.headers.get("x-cron-key") || new URL(req.url).searchParams.get("key") || "";
  const expected = await getCronSecret();
  const viaCron = Boolean(expected) && key === expected;
  const viaPanitia = await isPanitia();
  if (!viaCron && !viaPanitia) {
    return NextResponse.json({ error: "Tidak diizinkan." }, { status: 401 });
  }
  try {
    const reminders = await sendDueReminders();
    const overdueReminders = await sendDailyOverdueEventReminders();
    const thanks = await sendDueEventThanks();
    // Field lama tetap di root agar tombol panitia pengingat tidak berubah.
    return NextResponse.json({ ok: true, ...reminders, reminders, overdueReminders, thanks, at: new Date().toISOString() });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Gagal mengirim pengingat." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  return run(req);
}
export async function GET(req: Request) {
  return run(req);
}
