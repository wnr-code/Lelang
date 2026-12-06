import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  CheckCircle2,
  HandCoins,
  Landmark,
  PackageCheck,
  ReceiptText,
  ShieldCheck,
  WalletCards,
} from "lucide-react";
import { isPanitia } from "@/lib/auth";
import {
  getAllEvents,
  getCashAllocations,
  getCashAllocationReceipts,
  getCashDonations,
  getCashReallocations,
} from "@/lib/queries";
import {
  cashScopeEventId,
  cashScopeTitle,
  filterCashByScope,
  filterReallocationsByScope,
  parseCashScope,
  summarizeCashByScope,
  summarizeCashRecap,
} from "@/lib/cash-recap";
import {
  formatRupiah,
  INFAQ_BANK_ACCOUNT,
  INFAQ_BANK_HOLDER,
  INFAQ_BANK_NAME,
  wibToday,
} from "@/lib/infaq-dana";
import { formatWIBDate } from "@/lib/event-time";
import { CashAllocationManager } from "@/components/panitia-cash-recap";
import { CashReallocationManager } from "@/components/panitia-cash-reallocation";
import { PrintButton } from "@/components/print-button";
import { EmptyState } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Rekap Bendahara — Infaq Dana" };

const FLOW = [
  {
    icon: Banknote,
    title: "1. Transfer & konfirmasi",
    body: "Warga transfer ke rekening Cigatas lalu mengonfirmasi lewat WhatsApp. Konfirmasi belum dianggap uang masuk.",
  },
  {
    icon: Landmark,
    title: "2. Cocokkan mutasi",
    body: "Bendahara memeriksa rekening. Catat Infaq Dana hanya setelah nominal, tanggal, dan pengirimnya cocok.",
  },
  {
    icon: WalletCards,
    title: "3. Realokasi & gunakan",
    body: "Infaq umum ke acara lewat realokasi resmi. Alokasi dan penggunaan bukan penerimaan baru.",
  },
  {
    icon: PackageCheck,
    title: "4. Terima barang",
    body: "Barang hasil pembelian diterima di Barang & Patungan lalu ditautkan ke alokasi. Nominal tidak disalin.",
  },
  {
    icon: ReceiptText,
    title: "5. Rekap & koreksi",
    body: "Rekap dibaca per kegiatan atau infaq umum. Salah catat dibatalkan dengan alasan, tidak dihapus.",
  },
];

export default async function RekapBendaharaPage({
  searchParams,
}: {
  searchParams: Promise<{ event?: string }>;
}) {
  if (!(await isPanitia())) redirect("/panitia/login");
  const sp = await searchParams;
  const scope = parseCashScope(sp.event);
  const scopeEventId = cashScopeEventId(scope);
  const [events, allDonations, allAllocations, allReceipts, allReallocations] = await Promise.all([
    getAllEvents(),
    getCashDonations(),
    getCashAllocations(),
    getCashAllocationReceipts(),
    getCashReallocations(),
  ]);

  const donations = filterCashByScope(allDonations, scope);
  const allocations = filterCashByScope(allAllocations, scope);
  const receipts = filterCashByScope(allReceipts, scope);
  const reallocations = filterReallocationsByScope(allReallocations, scope);
  const summary = summarizeCashRecap(donations, allocations, reallocations, scope);
  const balances = summarizeCashByScope(allDonations, allAllocations, events, allReallocations);
  const title = cashScopeTitle(scope, events);
  const selectedEventId = typeof scope === "number" ? scope : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
            <ReceiptText className="h-6 w-6" strokeWidth={1.9} />
          </span>
          <div>
            <h1 className="text-xl font-extrabold text-ink">Rekap Bendahara</h1>
            <p className="mt-0.5 text-xs leading-relaxed text-stone-500">
              Tanggung jawab <b>Jono Sujono, Bendahara Cigatas</b> · diakses melalui login panitia bersama
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <PrintButton />
          <Link href="/panitia/infaq-dana" className="btn-ghost px-3 py-2.5 text-xs print:hidden">
            <ArrowLeft className="h-4 w-4" /> Buku Transfer
          </Link>
        </div>
      </div>

      <div className="rounded-[20px] bg-emerald-50 px-4 py-3.5 ring-1 ring-emerald-100">
        <p className="flex items-start gap-2 text-[12.5px] leading-relaxed text-emerald-900">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
          <span>
            <b>Uang masuk, uang digunakan, dan barang diterima adalah tiga catatan berbeda.</b>
            {" "}Rekening <b>{INFAQ_BANK_NAME} {INFAQ_BANK_ACCOUNT} a.n. {INFAQ_BANK_HOLDER}</b>.
            {" "}Barang hasil pembelian tidak menambah penerimaan; nominalnya tetap hanya pada buku
            penggunaan dana.
          </span>
        </p>
      </div>

      <section className="print:hidden">
        <h2 className="mb-2 text-[11px] font-extrabold uppercase tracking-widest text-stone-400">
          Alur Pertanggungjawaban
        </h2>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {FLOW.map(({ icon: Icon, title: flowTitle, body }) => (
            <article key={flowTitle} className="card px-3.5 py-3">
              <Icon className="h-4 w-4 text-emerald-700" />
              <p className="mt-2 text-[12px] font-extrabold leading-snug text-ink">{flowTitle}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-stone-500">{body}</p>
            </article>
          ))}
        </div>
      </section>

      <form method="get" className="card flex flex-wrap items-end gap-2.5 px-4 py-3.5 print:hidden">
        <label className="min-w-[220px] flex-1">
          <span className="label">Cakupan rekap</span>
          <select name="event" defaultValue={scope === "all" ? "all" : scope === "general" ? "general" : String(scope)} className="input py-2.5 text-sm">
            <option value="all">Semua kegiatan & infaq umum</option>
            <option value="general">Infaq umum Cigatas</option>
            {events.map((event) => (
              <option key={event.id} value={event.id}>{event.title}</option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn-secondary px-4 py-2.5 text-xs">
          Tampilkan <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </form>

      <div className="card px-4 py-3.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-stone-400">Cakupan aktif</p>
            <p className="mt-0.5 text-base font-extrabold text-ink">{title}</p>
          </div>
          <p className="text-[11px] text-stone-400">
            {donations.length} catatan masuk · {allocations.length} penggunaan · {reallocations.length} realokasi
          </p>
        </div>
      </div>

      {scope === "all" ? (
        <>
          <div className="rounded-[20px] bg-amber-50 px-4 py-3.5 ring-1 ring-amber-200">
            <p className="text-[12.5px] leading-relaxed text-amber-900">
              <b>Saldo operasional tidak digabung.</b> Ini ringkasan seluruh catatan dan saldo
              masing-masing cakupan. Pilih satu acara atau <b>Infaq umum Cigatas</b> untuk membaca
              rincian, mencatat realokasi, dan menggunakan dana. Surplus satu acara tidak dipakai
              menutupi kekurangan acara lain.
            </p>
          </div>

          <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <OverviewStat
              label="Dana masuk terverifikasi"
              value={formatRupiah(summary.incomeTotal)}
              note={`${summary.incomeCount} donasi · bukan saldo`}
            />
            <OverviewStat
              label="Cakupan tercatat"
              value={String(balances.length)}
              note="acara dan infaq umum"
            />
            <OverviewStat
              label="Catatan realokasi"
              value={String(allReallocations.length)}
              note="termasuk yang dibatalkan"
            />
            <OverviewStat
              label="Perlu diperiksa"
              value={String(balances.filter((row) => row.summary.overAllocated).length)}
              note="cakupan tidak seimbang"
              tone={balances.some((row) => row.summary.overAllocated) ? "rose" : "emerald"}
            />
          </section>

          {balances.length > 0 ? (
            <section className="card overflow-hidden">
              <div className="border-b border-stone-100 px-4 py-3">
                <h2 className="text-sm font-extrabold text-ink">Saldo per Kegiatan</h2>
                <p className="mt-0.5 text-[11.5px] leading-relaxed text-stone-500">
                  Dana setiap acara dan infaq umum dibaca terpisah. Pilih nama cakupan untuk membuka
                  rincian dan saldo operasionalnya.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-[12px]">
                  <thead className="bg-stone-50 text-[10.5px] uppercase tracking-wide text-stone-400">
                    <tr>
                      <th className="px-4 py-2.5">Cakupan</th>
                      <th className="px-3 py-2.5 text-right">Dana tersedia</th>
                      <th className="px-3 py-2.5 text-right">Dialokasikan</th>
                      <th className="px-3 py-2.5 text-right">Digunakan</th>
                      <th className="px-3 py-2.5 text-right">Belum dialokasikan</th>
                      <th className="px-4 py-2.5">Keadaan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {balances.map((row) => (
                      <tr key={row.eventId ?? "umum"} className="align-top">
                        <td className="px-4 py-3">
                          <Link
                            href={`/panitia/infaq-dana/rekap?event=${row.eventId ?? "general"}`}
                            className="font-extrabold text-emerald-800 hover:underline"
                          >
                            {row.title}
                          </Link>
                          <span className="mt-0.5 block text-[10.5px] text-stone-400">
                            {row.donationCount} donasi · {row.allocationCount} penggunaan · {row.reallocationCount} realokasi
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right font-bold tabular-nums text-ink">
                          {formatRupiah(row.summary.availableTotal)}
                          {(row.summary.reallocatedInTotal > 0 || row.summary.reallocatedOutTotal > 0) && (
                            <span className="mt-0.5 block text-[10px] font-normal text-stone-400">
                              penerimaan realokasi +{formatRupiah(row.summary.reallocatedInTotal)} / keluar -{formatRupiah(row.summary.reallocatedOutTotal)}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-stone-600">{formatRupiah(row.summary.allocatedTotal)}</td>
                        <td className="px-3 py-3 text-right tabular-nums text-stone-600">{formatRupiah(row.summary.spentTotal)}</td>
                        <td className={`px-3 py-3 text-right font-bold tabular-nums ${row.summary.unallocatedBalance < 0 ? "text-rose-600" : "text-emerald-800"}`}>
                          {formatRupiah(row.summary.unallocatedBalance)}
                        </td>
                        <td className="px-4 py-3">
                          {row.summary.overAllocated ? (
                            <span className="chip bg-rose-100 text-rose-700">Perlu diperiksa</span>
                          ) : (
                            <span className="chip bg-emerald-100 text-emerald-800"><CheckCircle2 className="h-3 w-3" /> Seimbang</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : (
            <EmptyState
              icon={<WalletCards className="h-10 w-10" />}
              title="Belum ada catatan keuangan"
              subtitle="Pilih satu acara atau Infaq umum Cigatas pada cakupan rekap untuk mulai mencatat."
            />
          )}
        </>
      ) : (
        <>
          <section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-ink">Uang Masuk (Donasi)</h2>
                <p className="mt-0.5 text-[11px] text-stone-400">
                  Hanya transfer terverifikasi; penerimaan realokasi dicatat terpisah.
                </p>
              </div>
              <span className="text-[11px] text-stone-400">{formatRupiah(summary.incomeTotal)} terverifikasi</span>
            </div>
            {donations.length === 0 ? (
              <EmptyState
                icon={<HandCoins className="h-9 w-9" />}
                title="Belum ada transfer pada cakupan ini"
                subtitle="Catat setelah transfer terlihat di rekening Cigatas."
              />
            ) : (
              <div className="card divide-y divide-stone-100">
                {donations.map((row) => (
                  <div key={row.id} className="flex items-start gap-3 px-4 py-3">
                    <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                      row.status === "void" ? "bg-stone-100 text-stone-400" : "bg-emerald-100 text-emerald-700"
                    }`}>
                      <HandCoins className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                        <p className="text-[13px] font-extrabold text-ink">{row.donor_name}</p>
                        <p className={`font-extrabold tabular-nums ${row.status === "void" ? "text-stone-400 line-through" : "text-emerald-800"}`}>
                          {formatRupiah(row.amount)}
                        </p>
                      </div>
                      <p className="mt-0.5 text-[11.5px] text-stone-500">
                        {formatWIBDate(row.donated_on)} · {row.event_title} · {row.bank}
                        {row.reference ? ` · Ref ${row.reference}` : ""}
                      </p>
                      {row.purpose && <p className="mt-0.5 text-[11.5px] text-stone-500">Peruntukan: {row.purpose}</p>}
                      {row.status === "void" ? (
                        <p className="mt-1 text-[11px] font-semibold text-rose-600">
                          Dibatalkan{row.void_reason ? `: ${row.void_reason}` : ""} — tidak dihitung.
                        </p>
                      ) : row.void_reason ? (
                        <p className="mt-1 rounded-lg bg-stone-50 px-2.5 py-1.5 text-[11px] text-stone-500">
                          Riwayat pembatalan: {row.void_reason} · telah diaktifkan kembali.
                        </p>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <CashReallocationManager
            reallocations={reallocations}
            events={events}
            scope={scope}
            today={wibToday()}
            returnableGeneralSupport={typeof scope === "number" ? summary.returnableGeneralSupportTotal : null}
          />

          <CashAllocationManager
            allocations={allocations}
            events={events}
            selectedEventId={selectedEventId}
            scope={scope}
            receipts={receipts}
            summary={summary}
            today={wibToday()}
          />
        </>
      )}

      <p className="text-[11px] leading-relaxed text-stone-400">
        Rekap ini untuk panitia. Publik hanya melihat nama yang diizinkan setelah dana terverifikasi,
        tanpa nominal, nama rekening, referensi, atau catatan internal. Uang masuk, realokasi,
        penggunaan, dan penerimaan barang adalah catatan yang berbeda.
        {scopeEventId === undefined && " Ringkasan semua acara tidak dipakai untuk menutup saldo antar-acara."}
      </p>
    </div>
  );
}

function OverviewStat({
  label,
  value,
  note,
  tone = "ink",
}: {
  label: string;
  value: string;
  note: string;
  tone?: "ink" | "emerald" | "rose";
}) {
  const color = tone === "rose" ? "text-rose-600" : tone === "emerald" ? "text-emerald-800" : "text-ink";
  return (
    <div className="card px-3.5 py-3">
      <p className="text-[10.5px] font-bold uppercase tracking-wide text-stone-400">{label}</p>
      <p className={`mt-1 text-[17px] font-extrabold tabular-nums ${color}`}>{value}</p>
      <p className="mt-0.5 text-[10.5px] leading-snug text-stone-400">{note}</p>
    </div>
  );
}
