import { NextRequest, NextResponse } from "next/server";
import { buildPublicExportData, generatePdf, exportFileName, EXPORT_SCOPES } from "@/lib/export";
import { checkPublicDownload, bumpRate } from "@/lib/spam";
import type { ExportScope } from "@/lib/export";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Unduh rekap pemenuhan untuk publik — TANPA login, PDF saja.
 * Hanya data publik (target, terkumpul, kekurangan, status, PJ).
 * Tidak pernah memuat nomor WhatsApp anggota maupun nominal uang.
 * Kegiatan draft ditolak agar tidak bocor sebelum dipublikasikan.
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const slug = String(sp.get("slug") || "").trim().slice(0, 160);
  const scope = (sp.get("scope") || "all") as ExportScope;

  if (!slug) return NextResponse.json({ error: "Kegiatan tidak valid." }, { status: 400 });
  if (!EXPORT_SCOPES.includes(scope)) {
    return NextResponse.json({ error: "Pilihan data tidak valid." }, { status: 400 });
  }

  const rate = await checkPublicDownload("rekap-pdf", 20);
  if (!rate.ok) return NextResponse.json({ error: rate.error }, { status: 429 });

  const data = await buildPublicExportData(slug, scope);
  if (!data) return NextResponse.json({ error: "Rekap tidak tersedia untuk kegiatan ini." }, { status: 404 });

  try {
    const buf = await generatePdf(data);
    await bumpRate(rate.key);
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${exportFileName(data, "pdf")}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    console.error("[rekap-export] gagal membuat PDF", e);
    return NextResponse.json({ error: "Gagal membuat PDF rekap. Coba lagi sebentar." }, { status: 500 });
  }
}
