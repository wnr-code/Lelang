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
  summarizeCashDonationsByMethod,
  summarizeCashRecap,
} from "@/lib/cash-recap";
import {
  formatRupiah,
  INFAQ_BANK_ACCOUNTS,
  wibToday,
} from "@/lib/infaq-dana";
import { formatWIBDate, formatWIBDateTime } from "@/lib/event-time";
import { CashAllocationManager } from "@/components/panitia-cash-recap";
import { CashReallocationManager } from "@/components/panitia-cash-reallocation";
import { PrintButton } from "@/components/print-button";
import { CashRecapExcelButton } from "@/components/cash-recap-excel-button";
import { EmptyState } from "@/components/ui";
import {
  CASH_ALLOCATION_STATUS_LABEL,
  CASH_DONATION_METHOD_LABEL,
  CASH_REALLOCATION_STATUS_LABEL,
} from "@/lib/types";
import type { CashDonationWithEvent } from "@/lib/queries";
import type { CashAllocationReceipt, CashAllocationWithEvent, CashReallocationWithEvents } from "@/lib/types";
import type { CashRecapSummary, CashScope, CashScopeBalance } from "@/lib/cash-recap";

export const dynamic = "force-dynamic";
export const metadata = { title: "Rekap Bendahara — Infaq Dana" };

const FLOW = [
  {
    icon: Banknote,
    title: "1. Penerimaan tunai / transfer",
    body: "Dana dapat diserahkan langsung secara tunai atau ditransfer ke rekening Cigatas. Konfirmasi saja belum dianggap uang masuk.",
  },
  {
    icon: Landmark,
    title: "2. Verifikasi penerimaan",
    body: "Cocokkan transfer dengan mutasi rekening; pastikan tunai sudah diterima dan dihitung. Catat hanya dana yang benar-benar masuk.",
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
    <>
      <div className="cash-recap-screen space-y-4">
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
            <CashRecapExcelButton scope={scope === "all" ? "all" : scope === "general" ? "general" : String(scope)} />
            <PrintButton />
            <Link href="/panitia/infaq-dana" className="btn-ghost px-3 py-2.5 text-xs print:hidden">
              <ArrowLeft className="h-4 w-4" /> Buku Infaq Dana
            </Link>
          </div>
        </div>

        <div className="rounded-[20px] bg-emerald-50 px-4 py-3.5 ring-1 ring-emerald-100">
          <p className="flex items-start gap-2 text-[12.5px] leading-relaxed text-emerald-900">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <span>
              <b>Uang masuk, uang digunakan, dan barang diterima adalah tiga catatan berbeda.</b>
              {" "}Rekening {INFAQ_BANK_ACCOUNTS.map((account, index) => (
                <span key={account.name}>
                  {index > 0 ? ", " : ""}
                  <b>{account.name} {account.number} a.n. {account.holder}</b>
                </span>
              ))}.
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
                note={`${summary.incomeCount} penerimaan · bukan saldo`}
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
                  <h2 className="text-sm font-extrabold text-ink">Uang Masuk (Penerimaan)</h2>
                  <p className="mt-0.5 text-[11px] text-stone-400">
                    Tunai langsung dan transfer yang terverifikasi; realokasi dicatat terpisah.
                  </p>
                </div>
                <span className="text-[11px] text-stone-400">{formatRupiah(summary.incomeTotal)} terverifikasi</span>
              </div>
              {donations.length === 0 ? (
                <EmptyState
                  icon={<HandCoins className="h-9 w-9" />}
                  title="Belum ada penerimaan pada cakupan ini"
                  subtitle="Catat setelah uang tunai diterima langsung atau transfer terlihat di rekening Cigatas."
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
                          {formatWIBDate(row.donated_on)} · {row.event_title} · {CASH_DONATION_METHOD_LABEL[row.payment_method]}
                          {row.payment_method === "transfer" && row.bank ? ` · ${row.bank}` : ""}
                          {row.payment_method === "transfer" && row.reference ? ` · Ref ${row.reference}` : ""}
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
      <CashRecapPrintReport
        title={title}
        scope={scope}
        summary={summary}
        balances={balances}
        donations={donations}
        reallocations={reallocations}
        allocations={allocations}
        receipts={receipts}
      />
    </>
  );
}

function CashRecapPrintReport({
  title,
  scope,
  summary,
  balances,
  donations,
  reallocations,
  allocations,
  receipts,
}: {
  title: string;
  scope: CashScope;
  summary: CashRecapSummary;
  balances: CashScopeBalance[];
  donations: CashDonationWithEvent[];
  reallocations: CashReallocationWithEvents[];
  allocations: CashAllocationWithEvent[];
  receipts: CashAllocationReceipt[];
}) {
  const allocationById = new Map(allocations.map((row) => [row.id, row]));
  const summaryRows = scope === "all"
    ? balances.map((row) => [
        row.title,
        String(row.summary.incomeCount),
        String(row.summary.incomeVoidCount),
        formatRupiah(row.summary.incomeTotal),
        formatRupiah(row.summary.reallocatedInTotal),
        formatRupiah(row.summary.reallocatedOutTotal),
        formatRupiah(row.summary.availableTotal),
        formatRupiah(row.summary.allocatedTotal),
        formatRupiah(row.summary.spentTotal),
        formatRupiah(row.summary.unallocatedBalance),
        formatRupiah(row.summary.cashBalance),
        row.summary.overAllocated ? "Perlu diperiksa" : "Seimbang",
      ])
    : [
        ["Penerimaan terverifikasi", String(summary.incomeCount), formatRupiah(summary.incomeTotal)],
        ["Penerimaan dibatalkan", String(summary.incomeVoidCount), "Tidak dihitung dalam saldo"],
        ["Penerimaan realokasi", "—", formatRupiah(summary.reallocatedInTotal)],
        ["Realokasi keluar", "—", formatRupiah(summary.reallocatedOutTotal)],
        ["Dana tersedia", "—", formatRupiah(summary.availableTotal)],
        ["Dialokasikan", "—", formatRupiah(summary.allocatedTotal)],
        ["Sudah digunakan", "—", formatRupiah(summary.spentTotal)],
        ["Belum dialokasikan", "—", formatRupiah(summary.unallocatedBalance)],
        ["Saldo kas setelah penggunaan", "—", formatRupiah(summary.cashBalance)],
      ];
  const donationRows = donations.map((row) => [
    formatWIBDate(row.donated_on),
    row.donor_name,
    row.event_title,
    row.payment_method === "cash"
      ? CASH_DONATION_METHOD_LABEL.cash
      : `${CASH_DONATION_METHOD_LABEL.transfer}${row.bank ? ` · ${row.bank}` : ""}`,
    row.reference || "—",
    row.purpose || "—",
    formatRupiah(row.amount),
    `${row.public_name || "Hamba Allah"} · ${row.show_public ? "tampil" : "tidak ditampilkan"}`,
    row.status === "verified" ? (row.void_reason ? `Aktif kembali · ${row.void_reason}` : "Terverifikasi") : `Dibatalkan${row.void_reason ? ` · ${row.void_reason}` : ""}`,
    row.note || "—",
  ]);
  const donationMethodRows = scope === "all"
    ? balances.flatMap((balance) =>
        summarizeCashDonationsByMethod(donations.filter((row) => row.event_id === balance.eventId)).map((method) => [
          balance.title,
          CASH_DONATION_METHOD_LABEL[method.paymentMethod],
          String(method.verifiedCount),
          formatRupiah(method.verifiedTotal),
          String(method.voidCount),
          formatRupiah(method.voidTotal),
        ])
      )
    : summarizeCashDonationsByMethod(donations).map((method) => [
        title,
        CASH_DONATION_METHOD_LABEL[method.paymentMethod],
        String(method.verifiedCount),
        formatRupiah(method.verifiedTotal),
        String(method.voidCount),
        formatRupiah(method.voidTotal),
      ]);
  const reallocationRows = reallocations.map((row) => [
    formatWIBDate(row.reallocated_on),
    row.from_event_title,
    row.to_event_title,
    formatRupiah(row.amount),
    row.reason,
    `Dicatat: ${row.recorded_by || "—"} · Disetujui: ${row.approved_by || "—"}`,
    CASH_REALLOCATION_STATUS_LABEL[row.status],
    row.void_reason ? `${row.void_reason}${row.voided_by ? ` · ${row.voided_by}` : ""}${row.voided_at ? ` · ${formatWIBDate(row.voided_at)}` : ""}` : "—",
  ]);
  const allocationRows = allocations.map((row) => [
    formatWIBDate(row.allocated_on),
    formatWIBDate(row.spent_on),
    row.event_title,
    row.purpose,
    formatRupiah(row.amount),
    CASH_ALLOCATION_STATUS_LABEL[row.status],
    row.recipient || "—",
    row.note || "—",
    row.void_reason ? `${row.status === "void" ? "Alasan batal" : "Riwayat batal"}: ${row.void_reason}` : "—",
  ]);
  const receiptRows = receipts.map((row) => {
    const allocation = allocationById.get(row.allocation_id);
    return [
      allocation?.event_title ?? "Kegiatan tidak ditemukan",
      allocation?.purpose ?? "—",
      row.item_name,
      row.person_name || "—",
      row.qty_label || "Tanpa rincian jumlah",
      row.received ? "Sudah diterima" : "Belum diterima",
      formatWIBDate(row.received_at),
    ];
  });

  return (
    <section className="cash-recap-print" aria-label="Laporan cetak Infaq Dana">
      <div className="cash-print-header">
        <p className="cash-print-kicker">LELANG KEBAIKAN CIGATAS · REKAP BENDAHARA</p>
        <h1>Rekap Infaq Dana</h1>
        <p>Cakupan: <b>{title}</b> · Dicetak {formatWIBDateTime(new Date())}</p>
        <p>Semua tanggal dan waktu menggunakan WIB. Saldo antar-kegiatan tidak digabung.</p>
      </div>

      {scope === "all" ? (
        <CashRecapPrintTable
          title="Ringkasan per cakupan · saldo tidak digabung"
          headers={["Cakupan", "Penerimaan sah (#)", "Batal (#)", "Dana masuk", "Realokasi masuk", "Realokasi keluar", "Dana tersedia", "Dialokasikan", "Digunakan", "Belum dialokasikan", "Saldo kas", "Keadaan"]}
          rows={summaryRows}
          emptyText="Belum ada catatan keuangan."
        />
      ) : (
        <CashRecapPrintTable
          title="Ringkasan cakupan"
          headers={["Rincian", "Jumlah", "Keterangan"]}
          rows={summaryRows}
        />
      )}

      <CashRecapPrintTable
        title="Uang masuk menurut cara penerimaan"
        headers={["Cakupan", "Cara diterima", "Sah (#)", "Sah (Rp)", "Batal (#)", "Batal (Rp)"]}
        rows={donationMethodRows}
      />
      <CashRecapPrintTable
        title={`Uang masuk · ${donations.length} catatan`}
        headers={["Tanggal", "Nama pemberi", "Cakupan", "Cara diterima / bank", "Referensi", "Peruntukan", "Nominal", "Nama tampilan / izin", "Status / riwayat", "Catatan internal"]}
        rows={donationRows}
      />
      <CashRecapPrintTable
        title={`Realokasi · ${reallocations.length} catatan`}
        headers={["Tanggal", "Dari", "Ke", "Nominal", "Alasan", "Pencatat / penyetuju", "Status", "Riwayat batal"]}
        rows={reallocationRows}
      />
      <CashRecapPrintTable
        title={`Penggunaan dana · ${allocations.length} catatan`}
        headers={["Tanggal alokasi", "Tanggal digunakan", "Cakupan", "Keperluan", "Nominal", "Status", "Penerima / toko", "Catatan internal", "Riwayat batal"]}
        rows={allocationRows}
      />
      <CashRecapPrintTable
        title={`Barang terkait · ${receipts.length} catatan`}
        headers={["Cakupan", "Keperluan alokasi", "Barang", "Nama penerima", "Jumlah / keterangan", "Status", "Tanggal diterima"]}
        rows={receiptRows}
      />
      <p className="cash-print-footnote">
        Dokumen panitia berisi rincian internal. Jaga kerahasiaan nama pemberi, nominal, referensi, dan catatan; bagikan hanya kepada pihak berwenang.
      </p>
    </section>
  );
}

function CashRecapPrintTable({
  title,
  headers,
  rows,
  emptyText = "Tidak ada catatan.",
}: {
  title: string;
  headers: string[];
  rows: Array<Array<string | number>>;
  emptyText?: string;
}) {
  return (
    <section className="cash-print-section">
      <h2>{title}</h2>
      <table>
        <thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr></thead>
        <tbody>
          {rows.length > 0 ? rows.map((row, index) => (
            <tr key={`${title}-${index}`}>
              {row.map((value, cellIndex) => <td key={cellIndex}>{value}</td>)}
            </tr>
          )) : (
            <tr><td colSpan={headers.length}>{emptyText}</td></tr>
          )}
        </tbody>
      </table>
    </section>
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
