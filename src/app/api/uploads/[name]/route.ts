import { NextRequest, NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase";

// Di mode Supabase, foto disimpan di Supabase Storage dan diakses lewat URL
// publik langsung (photos.file_path), sehingga route lokal ini tidak dipakai.
// Route ini hanya melayani foto unggahan lokal pada mode SQLite (preview).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  // Tolak "." / ".." / nama tanpa huruf-digit: pola lama mengizinkan ".." sehingga
  // path.join menunjuk ke folder dan readFileSync melempar EISDIR (500, bukan 404).
  if (!/^[a-zA-Z0-9._-]+$/.test(name) || !/[a-zA-Z0-9]/.test(name)) {
    return new NextResponse("Not found", { status: 404 });
  }
  if (isSupabaseConfigured()) return new NextResponse("Not found", { status: 404 });

  const fs = await import("node:fs");
  const path = await import("node:path");
  const filePath = path.join(process.cwd(), "data", "uploads", name);
  if (!fs.existsSync(filePath)) return new NextResponse("Not found", { status: 404 });
  const buf = fs.readFileSync(filePath);
  // Fallback simpan-asli bisa berformat selain WebP — deteksi dari ekstensi.
  const ext = name.split(".").pop()?.toLowerCase() || "webp";
  const mime: Record<string, string> = {
    webp: "image/webp", jpg: "image/jpeg", jpeg: "image/jpeg",
    png: "image/png", gif: "image/gif", bmp: "image/bmp",
  };
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": mime[ext] || "image/webp",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
