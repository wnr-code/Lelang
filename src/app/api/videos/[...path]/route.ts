import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { NextRequest } from "next/server";
import { parseVideoByteRange } from "@/lib/video-byte-range";

const MAX_VIDEO_SIZE = 32 * 1024 * 1024;

function assetFilename(segments: string[]): string | null {
  if (segments.length !== 1 || !segments[0] || segments[0].includes("\\") || segments[0] === "." || segments[0] === "..") {
    return null;
  }
  const filename = segments[0];
  return /^[a-zA-Z0-9][a-zA-Z0-9._-]*\.mp4$/i.test(filename) ? filename : null;
}

function isCloudflareWorker(): boolean {
  return typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";
}

async function loadVideo(filename: string): Promise<Uint8Array | null> {
  if (isCloudflareWorker()) {
    const { env } = getCloudflareContext();
    const source = await env.ASSETS?.fetch(
      new Request(`https://assets.local/videos/${encodeURIComponent(filename)}`),
    );
    if (!source?.ok) {
      await source?.body?.cancel();
      return null;
    }
    const contentLength = Number(source.headers.get("content-length"));
    if (Number.isFinite(contentLength) && contentLength > MAX_VIDEO_SIZE) {
      await source.body?.cancel();
      throw new Error("Tutorial video exceeds the supported asset size.");
    }
    const bytes = new Uint8Array(await source.arrayBuffer());
    return bytes.byteLength > 0 && bytes.byteLength <= MAX_VIDEO_SIZE ? bytes : null;
  }

  const [{ readFile, stat }, path] = await Promise.all([
    import("node:fs/promises"),
    import("node:path"),
  ]);
  const filenamePath = path.join(process.cwd(), ".open-next/assets/videos", filename);
  try {
    const info = await stat(filenamePath);
    if (!info.isFile() || info.size <= 0 || info.size > MAX_VIDEO_SIZE) return null;
    return await readFile(filenamePath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

function videoResponse(bytes: Uint8Array, request: NextRequest): Response {
  const totalSize = bytes.byteLength;
  const headers = new Headers({
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=3600",
    "Content-Type": "video/mp4",
  });
  const rangeHeader = request.method === "GET" ? request.headers.get("range") : null;
  if (rangeHeader) {
    const range = parseVideoByteRange(rangeHeader, totalSize);
    if (!range) {
      headers.set("Content-Range", `bytes */${totalSize}`);
      headers.set("Content-Length", "0");
      return new Response(null, { status: 416, headers });
    }
    headers.set("Content-Length", String(range.end - range.start + 1));
    headers.set("Content-Range", `bytes ${range.start}-${range.end}/${totalSize}`);
    return new Response(toArrayBuffer(bytes.subarray(range.start, range.end + 1)), { status: 206, headers });
  }

  headers.set("Content-Length", String(totalSize));
  return new Response(request.method === "HEAD" ? null : toArrayBuffer(bytes), { headers });
}

async function handle(request: NextRequest, segments: string[]): Promise<Response> {
  const filename = assetFilename(segments);
  if (!filename) return new Response("Not found", { status: 404 });
  const bytes = await loadVideo(filename);
  if (!bytes) return new Response("Not found", { status: 404 });
  return videoResponse(bytes, request);
}

export async function GET(request: NextRequest, context: { params: Promise<{ path: string[] }> }): Promise<Response> {
  const { path: segments } = await context.params;
  return handle(request, segments);
}

export async function HEAD(request: NextRequest, context: { params: Promise<{ path: string[] }> }): Promise<Response> {
  const { path: segments } = await context.params;
  return handle(request, segments);
}
