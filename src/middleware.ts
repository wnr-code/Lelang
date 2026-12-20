import { NextRequest, NextResponse } from "next/server";
import { canonicalHostname, SITE_URL } from "@/lib/site";

const CANONICAL_SITE_HOSTNAME = new URL(SITE_URL).hostname;

/** Redirect host DNS bertitik ke hostname kanonis agar semua tautan tetap bersih. */
export function middleware(request: NextRequest) {
  const incomingHost = request.headers.get("host");
  let requestUrl: URL;
  try {
    requestUrl = incomingHost
      ? new URL(`${request.nextUrl.protocol}//${incomingHost}${request.nextUrl.pathname}${request.nextUrl.search}`)
      : request.nextUrl.clone();
  } catch {
    requestUrl = request.nextUrl.clone();
  }

  const canonicalHost = canonicalHostname(requestUrl.hostname);
  if (canonicalHost !== CANONICAL_SITE_HOSTNAME || canonicalHost === requestUrl.hostname) {
    return NextResponse.next();
  }

  requestUrl.hostname = canonicalHost;
  return NextResponse.redirect(requestUrl, 308);
}

export const config = {
  matcher: ["/:path*"],
};
