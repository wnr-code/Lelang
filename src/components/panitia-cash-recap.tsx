"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Ban,
  Check,
  CheckCircle2,
  HandCoins,
  Loader2,
  PackageCheck,
  Pencil,
  Plus,
  RotateCcw,
  WalletCards,
} from "lucide-react";
import { BottomSheet } from "@/components/bottom-sheet";
import { EmptyState } from "@/components/ui";
import { useAction } from "@/components/use-action";
import { formatRupiah } from "@/lib/infaq-dana";
import { formatWIBDate } from "@/lib/event-time";
import { cashScopeTitle, type CashScope } from "@/lib/cash-recap";
import {
  createCashAllocationAction,
  setCashAllocationStatusAction,
  updateCashAllocationAction,
} from "@/lib/actions";
import {
  CASH_ALLOCATION_STATUS_LABEL,
  type CashAllocationReceipt,
  type CashAllocationStatus,
  type CashAllocationWithEvent,
  type EventRow,
} from "@/lib/types";
import type { CashRecapSummary } from "@/lib/cash-recap";

type SheetState = { mode: "create" } | { mode: "edit"; row: CashAllocationWithEvent } | null;

function statusTone(status: CashAllocationStatus) {
  if (status === "spent") return "bg-emerald-100 text-emerald-800";
  if (status === "void") return "bg-stone-100 text-stone-500";
  return "bg-amber-100 text-amber-800";
}

/**
 * Buku penggunaan/alokasi Infaq Dana untuk bendahara.
 *
 * Alokasi tidak menambah penerimaan. Penerimaan barang hasil pembelian tetap
 * berada di Barang & Patungan dan hanya ditautkan ke alokasi yang sudah dipakai.
 */
export function CashAllocationManager({
  allocations,
  events,
  selectedEventId,
  scope,
  receipts,
  summary,
  today,
}: {
  allocations: CashAllocationWithEvent[];
  events: EventRow[];
  /** null = infaq umum; untuk cakupan "all" dipakai hanya sebagai nilai awal. */
  selectedEventId: number | null;
  /** all = bendahara boleh memilih kegiatan saat mencatat. */
  scope: CashScope;
  receipts: CashAllocationReceipt[];
  summary: CashRecapSummary;
  today: string;
}) {
  const selectedEventTitle = cashScopeTitle(scope, events);
  const { error, run, isBusy, setError } = useAction();
  const [sheet, setSheet] = useState<SheetState>(null);

  const operational = scope !== "all";

  return (
    <section className="space-y-3">
      {operational ? (
        <>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <Stat label="Dana tersedia" value={formatRupiah(summary.availableTotal)} tone="emerald" />
            <Stat label="Dialokasikan" value={formatRupiah(summary.allocatedTotal)} tone="amber" />
            <Stat label="Sudah digunakan" value={formatRupiah(summary.spentTotal)} tone="ink" />
            <Stat
              label="Belum dialokasikan"
              value={formatRupiah(summary.unallocatedBalance)}
              tone={summary.overAllocated ? "rose" : "emerald"}
            />
          </div>
          <p className="rounded-xl bg-stone-50 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-stone-500 ring-1 ring-stone-200">
            Penerimaan tunai/transfer terverifikasi {formatRupiah(summary.incomeTotal)}
            {(summary.reallocatedInTotal > 0 || summary.reallocatedOutTotal > 0) && (
              <> · penerimaan realokasi {formatRupiah(summary.reallocatedInTotal)} · realokasi keluar {formatRupiah(summary.reallocatedOutTotal)}</>
            )}
            . Saldo kas setelah penggunaan: <b className="text-ink">{formatRupiah(summary.cashBalance)}</b>.
            {" "}Nilai ini masih termasuk dana yang dialokasikan. {summary.overAllocated && (
              <b className="text-rose-600"> Alokasi melebihi dana tersedia pada cakupan ini — periksa kembali.</b>
            )}
          </p>
        </>
      ) : (
        <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-amber-900 ring-1 ring-amber-200">
          <b>Saldo operasional tidak digabung.</b> Pilih satu acara atau Infaq umum Cigatas untuk
          melihat dana tersedia dan saldo. Tabel di atas tetap menampilkan keadaan setiap cakupan
          secara terpisah.
        </p>
      )}

      <div className="card flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
        <div>
          <p className="text-sm font-extrabold text-ink">Penggunaan Dana</p>
          <p className="mt-0.5 text-[12px] text-stone-500">
            {selectedEventTitle} · {allocations.length} catatan
          </p>
        </div>
        <button
          onClick={() => {
            setError("");
            setSheet({ mode: "create" });
          }}
          className="btn-primary px-4 py-2.5 text-xs print:hidden"
        >
          <Plus className="h-4 w-4" /> Catat Penggunaan
        </button>
      </div>

      {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600">{error}</p>}

      {allocations.length === 0 ? (
        <EmptyState
          icon={<WalletCards className="h-10 w-10" />}
          title="Belum ada penggunaan dana"
          subtitle="Catat saat dana disisihkan atau sudah digunakan untuk keperluan kegiatan."
        />
      ) : (
        <div className="space-y-2.5">
          {allocations.map((row) => {
            const linked = receipts.filter((r) => r.allocation_id === row.id);
            return (
              <article key={row.id} className={`card px-4 py-4 ${row.status === "void" ? "opacity-70" : ""}`}>
                <div className="flex items-start gap-3">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${statusTone(row.status)}`}>
                    <HandCoins className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <p className="break-words text-sm font-extrabold text-ink">{row.purpose}</p>
                      <span className={`chip ${statusTone(row.status)}`}>
                        {CASH_ALLOCATION_STATUS_LABEL[row.status]}
                      </span>
                    </div>
                    <p className={`mt-0.5 text-lg font-extrabold tabular-nums ${row.status === "void" ? "text-stone-400 line-through" : "text-emerald-800"}`}>
                      {formatRupiah(row.amount)}
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-stone-500">
                      Alokasi {formatWIBDate(row.allocated_on)}
                      {row.spent_on ? ` · digunakan ${formatWIBDate(row.spent_on)}` : ""}
                      {row.recipient ? ` · ${row.recipient}` : ""}
                    </p>
                    {row.note && <p className="mt-1 whitespace-pre-line text-[12px] leading-relaxed text-stone-500">Catatan: {row.note}</p>}
                    {row.void_reason && (
                      <p className="mt-1.5 rounded-lg bg-stone-50 px-2.5 py-1.5 text-[11.5px] text-stone-500">
                        {row.status === "void" ? "Alasan batal" : "Riwayat pembatalan"}: {row.void_reason}
                        {row.status !== "void" && " · catatan telah diaktifkan kembali"}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-3 rounded-xl bg-emerald-50/70 px-3 py-2.5 ring-1 ring-emerald-100">
                  <p className="flex items-center gap-1.5 text-[11.5px] font-extrabold text-emerald-900">
                    <PackageCheck className="h-3.5 w-3.5" /> Penerimaan barang terkait
                  </p>
                  {linked.length === 0 ? (
                    <p className="mt-1 text-[11.5px] leading-relaxed text-stone-500">
                      Belum ditautkan. Catat barang di Barang &amp; Patungan, lalu pilih alokasi ini sebagai sumber barang.
                    </p>
                  ) : (
                    <ul className="mt-1.5 space-y-1">
                      {linked.map((r) => (
                        <li key={r.fulfillment_id} className="text-[11.5px] leading-relaxed text-stone-600">
                          <b className="text-ink">{r.item_name}</b> · {r.qty_label || "tanpa keterangan jumlah"} ·{" "}
                          {r.received ? `diterima ${r.received_at ? formatWIBDate(r.received_at) : ""}` : "belum diterima"}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap gap-2 border-t border-stone-100 pt-3 print:hidden">
                  {row.status !== "void" && (
                    <button
                      onClick={() => {
                        setError("");
                        setSheet({ mode: "edit", row });
                      }}
                      className="btn-secondary px-3.5 py-2 text-xs"
                    >
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </button>
                  )}
                  {row.status === "allocated" && (
                    <button
                      disabled={isBusy(`spent-${row.id}`)}
                      onClick={() => run(() => setCashAllocationStatusAction(row.id, "spent", "", today), undefined, `spent-${row.id}`)}
                      className="btn-ghost px-3.5 py-2 text-xs text-emerald-700"
                    >
                      {isBusy(`spent-${row.id}`) ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                      Tandai digunakan
                    </button>
                  )}
                  {row.status === "spent" && (
                    <button
                      disabled={isBusy(`allocated-${row.id}`)}
                      onClick={() => run(() => setCashAllocationStatusAction(row.id, "allocated"), undefined, `allocated-${row.id}`)}
                      className="btn-ghost px-3.5 py-2 text-xs text-amber-700"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Kembalikan ke alokasi
                    </button>
                  )}
                  {row.status === "void" ? (
                    <button
                      disabled={isBusy(`restore-${row.id}`)}
                      onClick={() => run(() => setCashAllocationStatusAction(row.id, "allocated"), undefined, `restore-${row.id}`)}
                      className="btn-ghost px-3.5 py-2 text-xs text-emerald-700"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Aktifkan lagi
                    </button>
                  ) : (
                    <button
                      disabled={isBusy(`void-${row.id}`)}
                      onClick={() => {
                        const reason = window.prompt("Alasan pembatalan (catatan tetap tersimpan):", "Salah catat / ganda");
                        if (reason !== null) run(() => setCashAllocationStatusAction(row.id, "void", reason), undefined, `void-${row.id}`);
                      }}
                      className="btn-ghost px-3.5 py-2 text-xs text-rose-600"
                    >
                      <Ban className="h-3.5 w-3.5" /> Batalkan
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <p className="text-[11.5px] leading-relaxed text-stone-400">
        Barang hasil pembelian tidak menambah penerimaan uang. Tautkan penerimaan fisiknya melalui{" "}
        <Link href={`/panitia/barang${selectedEventId ? `?event=${selectedEventId}` : ""}`} className="font-bold text-emerald-700 underline">
          Barang &amp; Patungan
        </Link>{" "}agar rekap bendahara dan rekap kegiatan tetap tersambung.
      </p>

      <CashAllocationSheet
        key={sheet?.mode === "edit" ? `edit-${sheet.row.id}` : "create"}
        sheet={sheet}
        events={events}
        scope={scope}
        selectedEventId={selectedEventId}
        today={today}
        onClose={() => setSheet(null)}
      />
    </section>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone: "emerald" | "amber" | "ink" | "rose" }) {
  const color = {
    emerald: "text-emerald-800",
    amber: "text-amber-700",
    ink: "text-ink",
    rose: "text-rose-600",
  }[tone];
  return (
    <div className="card px-3.5 py-3">
      <p className="text-[10.5px] font-bold uppercase tracking-wide text-stone-400">{label}</p>
      <p className={`mt-1 text-[16px] font-extrabold tabular-nums ${color}`}>{value}</p>
    </div>
  );
}

function CashAllocationSheet({
  sheet,
  events,
  scope,
  selectedEventId,
  today,
  onClose,
}: {
  sheet: SheetState;
  events: EventRow[];
  scope: CashScope;
  selectedEventId: number | null;
  today: string;
  onClose: () => void;
}) {
  const editing = sheet?.mode === "edit" ? sheet.row : null;
  const showEventSelect = scope === "all" && !editing;
  const fixedEventId = editing
    ? editing.event_id
    : scope === "general"
      ? null
      : typeof scope === "number"
        ? scope
        : selectedEventId;
  const { error, run, isBusy } = useAction();
  const [status, setStatus] = useState<"allocated" | "spent">(editing?.status === "spent" ? "spent" : "allocated");

  return (
    <BottomSheet open={!!sheet} onClose={onClose} title={editing ? "Edit Penggunaan Dana" : "Catat Penggunaan Dana"}>
      {sheet && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const formData = new FormData(e.currentTarget);
            if (editing) formData.set("id", String(editing.id));
            run(async () => {
              const r = editing
                ? await updateCashAllocationAction(null, formData)
                : await createCashAllocationAction(null, formData);
              if (r.ok) onClose();
              return r;
            }, undefined, "save-allocation");
          }}
          className="space-y-3"
        >
          <div className="rounded-xl bg-amber-50 px-3.5 py-3 text-[12px] leading-relaxed text-amber-900 ring-1 ring-amber-200">
            Ini buku uang keluar, bukan penerimaan baru. Barang yang dibeli tetap dicatat terpisah di
            Barang &amp; Patungan lalu ditautkan ke catatan ini.
          </div>

          {showEventSelect ? (
            <div>
              <label className="label" htmlFor="allocation-event">Dana untuk</label>
              <select
                id="allocation-event"
                name="event_id"
                defaultValue=""
                className="input"
              >
                <option value="">Infaq umum Cigatas</option>
                {events.map((event) => (
                  <option key={event.id} value={event.id}>{event.title}</option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-stone-400">
                Pilih kegiatan yang dananya digunakan agar saldo tidak tercampur.
              </p>
            </div>
          ) : (
            <input type="hidden" name="event_id" value={fixedEventId ?? ""} />
          )}

          {editing && (
            <div>
              <span className="label">Cakupan penggunaan (terkunci)</span>
              <div className="input bg-stone-50 text-stone-600">
                {editing.event_id == null ? "Infaq umum Cigatas" : editing.event_title}
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-stone-400">
                Cakupan tidak dipindah manual. Jika salah, batalkan dengan alasan lalu buat catatan
                baru. Infaq umum ke acara memakai realokasi resmi.
              </p>
            </div>
          )}
          <input type="hidden" name="status" value={status} />

          <div>
            <label className="label" htmlFor="allocation-purpose">Keperluan</label>
            <input
              id="allocation-purpose"
              name="purpose"
              required
              maxLength={180}
              defaultValue={editing?.purpose ?? ""}
              placeholder="mis. Belanja konsumsi kegiatan"
              className="input"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="label" htmlFor="allocation-amount">Nominal (Rp)</label>
              <input
                id="allocation-amount"
                name="amount"
                required
                inputMode="numeric"
                defaultValue={editing?.amount ?? ""}
                placeholder="mis. 150000"
                className="input"
              />
            </div>
            <div>
              <label className="label" htmlFor="allocation-date">Tanggal alokasi</label>
              <input
                id="allocation-date"
                name="allocated_on"
                type="date"
                required
                defaultValue={editing?.allocated_on ?? today}
                className="input"
              />
            </div>
          </div>

          <div>
            <span className="label">Keadaan dana</span>
            <div className="grid grid-cols-2 gap-2">
              {(["allocated", "spent"] as const).map((value) => (
                <label key={value} className={`flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2.5 text-[12px] font-bold ring-1 ${
                  status === value ? "bg-emerald-50 text-emerald-800 ring-emerald-300" : "bg-white text-stone-500 ring-stone-200"
                }`}>
                  <input
                    type="radio"
                    name="status_choice"
                    value={value}
                    checked={status === value}
                    onChange={() => setStatus(value)}
                    className="h-4 w-4 accent-emerald-700"
                  />
                  {value === "spent" ? "Sudah digunakan" : "Baru dialokasikan"}
                </label>
              ))}
            </div>
          </div>

          {status === "spent" && (
            <div>
              <label className="label" htmlFor="allocation-spent">Tanggal digunakan</label>
              <input
                id="allocation-spent"
                name="spent_on"
                type="date"
                defaultValue={editing?.spent_on ?? editing?.allocated_on ?? today}
                className="input"
              />
            </div>
          )}

          <div>
            <label className="label" htmlFor="allocation-recipient">Penerima / toko (opsional)</label>
            <input
              id="allocation-recipient"
              name="recipient"
              maxLength={120}
              defaultValue={editing?.recipient ?? ""}
              placeholder="mis. Toko Berkah / panitia konsumsi"
              className="input"
            />
          </div>

          <div>
            <label className="label" htmlFor="allocation-note">Catatan internal (opsional)</label>
            <textarea
              id="allocation-note"
              name="note"
              rows={3}
              maxLength={1500}
              defaultValue={editing?.note ?? ""}
              placeholder="Rincian penggunaan, nomor nota, atau keterangan lain untuk bendahara."
              className="input resize-y"
            />
          </div>

          <p className="text-[11.5px] text-stone-400">
            Cakupan: <b className="text-stone-600">{cashScopeTitle(scope, events)}</b>.
            Tautan penerimaan barang diatur dari Barang &amp; Patungan.
          </p>

          {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600">{error}</p>}
          <button type="submit" disabled={isBusy("save-allocation")} className="btn-primary w-full py-3 text-sm">
            {isBusy("save-allocation") ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            {isBusy("save-allocation") ? "Menyimpan..." : editing ? "Simpan Perubahan" : "Simpan Penggunaan"}
          </button>
          <p className="text-center text-[11px] leading-relaxed text-stone-400">
            Bila salah catat, gunakan Batalkan — jangan dihapus agar jejak pembukuan tetap ada.
          </p>
        </form>
      )}
    </BottomSheet>
  );
}
