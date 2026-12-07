import { NextResponse } from "next/server";
import { sendTestPush } from "@/lib/push";
import { checkPublicDownload } from "@/lib/spam";

export const dynamic = "force-dynamic";

/**
 * Kirim notifikasi uji ke langganan milik pemanggil (endpoint dari browser sendiri).
 *
 * Endpoint ini publik, jadi dibatasi 10 kali per jam per IP. Tanpa batas, siapa pun
 * bisa memaksa Worker mengirim push berulang ke langganan yang ada (biaya CPU)
 * atau membanjiri perangkat orang lain bila endpoint-nya diketahui.
 */
const PUSH_TEST_LIMIT_PER_HOUR = 10;

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { endpoint?: string };
    if (!body.endpoint || typeof body.endpoint !== "string") {
      return NextResponse.json({ error: "Endpoint wajib diisi." }, { status: 400 });
    }
    const rate = await checkPublicDownload("push-test", PUSH_TEST_LIMIT_PER_HOUR);
    if (!rate.ok) {
      return NextResponse.json(
        { error: `Terlalu banyak percobaan uji notifikasi dari jaringan ini. Coba lagi nanti (maks. ${PUSH_TEST_LIMIT_PER_HOUR} per jam).` },
        { status: 429 },
      );
    }
    const res = await sendTestPush(body.endpoint.slice(0, 500));
    return NextResponse.json(res, { status: res.ok ? 200 : 502 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Gagal mengirim uji." }, { status: 500 });
  }
}
