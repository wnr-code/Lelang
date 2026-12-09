import { NextRequest, NextResponse } from "next/server";
import { recordOnlineVisitor } from "@/lib/online-visitors";

export const dynamic = "force-dynamic";

const COOKIE_NAME = "cigatas_live_visitor";
const COOKIE_MAX_AGE_SECONDS = 180;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== request.nextUrl.origin) {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 403, headers: NO_STORE });
  }

  const cookieId = request.cookies.get(COOKIE_NAME)?.value ?? "";
  const visitorId = UUID_PATTERN.test(cookieId) ? cookieId : crypto.randomUUID();

  try {
    const count = await recordOnlineVisitor(visitorId);
    const response = NextResponse.json({ count }, { headers: NO_STORE });
    response.cookies.set(COOKIE_NAME, visitorId, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: COOKIE_MAX_AGE_SECONDS,
    });
    return response;
  } catch {
    return NextResponse.json({ error: "Jumlah pengunjung aktif belum tersedia." }, { status: 503, headers: NO_STORE });
  }
}
