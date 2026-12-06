import { redirect } from "next/navigation";
import { HandCoins, Info } from "lucide-react";
import { isPanitia } from "@/lib/auth";
import { getAllEvents, getCashDonations, getCashDonationSummary } from "@/lib/queries";
import { CashDonationManager } from "@/components/panitia-cash-donations";
import { wibToday } from "@/lib/infaq-dana";
import { cashScopeEventId, parseCashScope } from "@/lib/cash-recap";

export const dynamic = "force-dynamic";
export const metadata = { title: "Infaq Dana — Panitia" };

export default async function PanitiaInfaqDanaPage({
  searchParams,
}: {
  searchParams: Promise<{ event?: string }>;
}) {
  if (!(await isPanitia())) redirect("/panitia/login");
  const sp = await searchParams;
  const scope = parseCashScope(sp.event);
  const scopeEventId = cashScopeEventId(scope);
  const selectedEventId = typeof scope === "number" ? scope : null;
  const [events, donations, summary] = await Promise.all([
    getAllEvents(),
    getCashDonations(scopeEventId),
    getCashDonationSummary(scopeEventId),
  ]);

  return (
    <div>
      <div className="mb-5 flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
          <HandCoins className="h-6 w-6" strokeWidth={1.9} />
        </span>
        <div>
          <h1 className="text-xl font-extrabold text-ink">Infaq Dana</h1>
          <p className="text-xs text-stone-500">Pencatatan tunai langsung atau transfer — terpisah dari lelang barang/tenaga.</p>
        </div>
      </div>

      <div className="mb-4 flex items-start gap-2 rounded-xl bg-white px-4 py-3 text-[12px] leading-relaxed text-stone-500 ring-1 ring-emerald-900/5">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
        <p>
          Jika dana dipakai membeli barang, catat penggunaan di <b>Rekap Bendahara</b>, lalu catat barang
          yang diterima di <b>Barang &amp; Patungan</b> dan tautkan ke alokasi dananya. Jangan menambah
          nominal ke pengajuan barang/tenaga dan jangan menghitung uang serta barang sebagai dua penerimaan.
        </p>
      </div>

      <CashDonationManager
        donations={donations}
        events={events}
        selectedEventId={selectedEventId}
        scope={scope}
        today={wibToday()}
        summary={summary}
      />
    </div>
  );
}