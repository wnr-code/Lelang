import { NextResponse } from "next/server";
import { getCronSecret, sendAnnouncementPush } from "@/lib/push";
import { isPanitia } from "@/lib/auth";
import { getAnnouncements } from "@/lib/queries";

export const dynamic = "force-dynamic";

/**
 * Kirim notifikasi push untuk sebuah informasi.
 * - default: informasi terbaru; atau ?id=N untuk informasi tertentu.
 * - Auth: header x-cron-key / ?key=CRON_SECRET, atau cookie sesi panitia.
 * Dipakai otomatis saat panitia menerbitkan info; route ini untuk memicu ulang
 * (mis. info yang dimasukkan lewat seed/migrasi data).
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
    const idParam = new URL(req.url).searchParams.get("id");
    const all = await getAnnouncements();
    const ann = idParam ? all.find((a) => a.id === Number(idParam)) : all[0];
    if (!ann) return NextResponse.json({ error: "Informasi tidak ditemukan." }, { status: 404 });
    const urgent = new URL(req.url).searchParams.get("urgent") === "1";
    const res = await sendAnnouncementPush(ann, { urgent });
    return NextResponse.json({ ok: true, id: ann.id, title: ann.title, urgent, ...res, at: new Date().toISOString() });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Gagal mengirim notifikasi." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  return run(req);
}
export async function GET(req: Request) {
  return run(req);
}
