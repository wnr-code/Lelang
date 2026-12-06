import { NextRequest, NextResponse } from "next/server";
import { isPanitia } from "@/lib/auth";
import {
  getAllEvents,
  getCashAllocationReceipts,
  getCashAllocations,
  getCashDonations,
  getCashReallocations,
} from "@/lib/queries";
import {
  cashScopeTitle,
  filterCashByScope,
  filterReallocationsByScope,
  summarizeCashByScope,
  summarizeCashRecap,
  type CashScope,
} from "@/lib/cash-recap";
import { cashRecapExcelFileName, generateCashRecapExcel } from "@/lib/cash-recap-export";
import { wibToday } from "@/lib/infaq-dana";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!(await isPanitia())) {
    return NextResponse.json({ error: "Sesi panitia berakhir. Silakan login kembali." }, { status: 401 });
  }

  const rawScope = req.nextUrl.searchParams.get("event") ?? "all";
  let scope: CashScope;
  if (rawScope === "all") scope = "all";
  else if (rawScope === "general") scope = "general";
  else if (/^[1-9]\d*$/.test(rawScope) && Number.isSafeInteger(Number(rawScope))) scope = Number(rawScope);
  else return NextResponse.json({ error: "Cakupan rekap tidak valid." }, { status: 400 });

  try {
    const [events, allDonations, allAllocations, allReceipts, allReallocations] = await Promise.all([
      getAllEvents(),
      getCashDonations(),
      getCashAllocations(),
      getCashAllocationReceipts(),
      getCashReallocations(),
    ]);
    if (typeof scope === "number" && !events.some((event) => event.id === scope)) {
      return NextResponse.json({ error: "Kegiatan tidak ditemukan." }, { status: 404 });
    }

    const donations = filterCashByScope(allDonations, scope);
    const allocations = filterCashByScope(allAllocations, scope);
    const receipts = filterCashByScope(allReceipts, scope);
    const reallocations = filterReallocationsByScope(allReallocations, scope);
    const summary = summarizeCashRecap(donations, allocations, reallocations, scope);
    const balances = scope === "all"
      ? summarizeCashByScope(allDonations, allAllocations, events, allReallocations)
      : [];
    const title = cashScopeTitle(scope, events);
    const buffer = await generateCashRecapExcel({
      scope,
      scopeTitle: title,
      summary,
      balances,
      donations,
      reallocations,
      allocations,
      receipts,
      generatedAt: new Date(),
    });
    const filename = cashRecapExcelFileName(title, wibToday());

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("[cash-recap-export] gagal menyiapkan Excel", error);
    return NextResponse.json({ error: "Gagal menyiapkan Excel rekap. Coba lagi sebentar." }, { status: 500 });
  }
}
