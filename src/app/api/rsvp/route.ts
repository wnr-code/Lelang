import { NextResponse } from "next/server";
import { recordRsvp, getRsvpAnswer } from "@/lib/push";
import { getEventById } from "@/lib/queries";
import { isProjectEvent } from "@/lib/event-type";

export const dynamic = "force-dynamic";

/** Cek apakah perangkat ini sudah konfirmasi untuk sebuah acara (untuk menampilkan status, bukan tombol lagi). */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const eventId = Number(url.searchParams.get("eventId"));
    if (!Number.isFinite(eventId) || eventId <= 0) {
      return NextResponse.json({ error: "eventId wajib valid." }, { status: 400 });
    }
    const event = await getEventById(eventId);
    if (!event) return NextResponse.json({ error: "Kegiatan tidak ditemukan." }, { status: 404 });
    if (isProjectEvent(event.event_type)) return NextResponse.json({ ok: true, answer: null, rsvpAvailable: false });
    const endpoint = url.searchParams.get("endpoint") || "";
    const nickname = url.searchParams.get("nickname") || "";
    const answer = await getRsvpAnswer(eventId, endpoint, nickname);
    return NextResponse.json({ ok: true, answer, rsvpAvailable: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Gagal memuat konfirmasi." }, { status: 500 });
  }
}

/** Konfirmasi kehadiran dari tombol notifikasi (Hadir/Tidak) atau halaman acara. */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { eventId?: number; endpoint?: string; nickname?: string; answer?: string };
    const eventId = Number(body.eventId);
    const answer = body.answer === "hadir" ? "hadir" : body.answer === "tidak" ? "tidak" : null;
    if (!Number.isFinite(eventId) || eventId <= 0 || !answer) {
      return NextResponse.json({ error: "eventId dan answer (hadir/tidak) wajib valid." }, { status: 400 });
    }
    const ev = await getEventById(eventId);
    if (!ev) return NextResponse.json({ error: "Kegiatan tidak ditemukan." }, { status: 404 });
    if (isProjectEvent(ev.event_type)) {
      return NextResponse.json({ error: "Konfirmasi kehadiran hanya tersedia untuk acara, bukan proyek pembangunan." }, { status: 400 });
    }
    await recordRsvp({ eventId, endpoint: body.endpoint, nickname: String(body.nickname || ""), answer });
    return NextResponse.json({ ok: true, answer });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Gagal menyimpan konfirmasi." }, { status: 500 });
  }
}
