"use client";

import { useState } from "react";
import { ArrowLeftRight, Ban, Check, Loader2, Plus, WalletCards } from "lucide-react";
import { BottomSheet } from "@/components/bottom-sheet";
import { EmptyState } from "@/components/ui";
import { useAction } from "@/components/use-action";
import { formatRupiah } from "@/lib/infaq-dana";
import { formatWIBDate } from "@/lib/event-time";
import { cashScopeTitle, type CashScope } from "@/lib/cash-recap";
import {
  createCashReallocationAction,
  voidCashReallocationAction,
} from "@/lib/actions";
import {
  CASH_REALLOCATION_STATUS_LABEL,
  type CashReallocationWithEvents,
  type EventRow,
} from "@/lib/types";

type SheetState =
  | { mode: "create" }
  | { mode: "void"; row: CashReallocationWithEvents }
  | null;

/**
 * Realokasi resmi Infaq umum <-> satu acara.
 *
 * Tidak ada edit dan tidak ada hapus. Salah catat dibatalkan dengan alasan dan
 * nama pembatal, lalu dibuat catatan baru bila memang masih diperlukan.
 */
export function CashReallocationManager({
  reallocations,
  events,
  scope,
  today,
  returnableGeneralSupport,
}: {
  reallocations: CashReallocationWithEvents[];
  events: EventRow[];
  scope: CashScope;
  today: string;
  /** null = cakupan semua; server tetap memeriksa acara yang dipilih. */
  returnableGeneralSupport: number | null;
}) {
  const { error, run, isBusy, setError } = useAction();
  const [sheet, setSheet] = useState<SheetState>(null);
  const scopeTitle = cashScopeTitle(scope, events);

  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-100 px-4 py-3.5">
        <div className="flex items-start gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
            <ArrowLeftRight className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-sm font-extrabold text-ink">Realokasi Infaq Umum</h2>
            <p className="mt-0.5 max-w-xl text-[11.5px] leading-relaxed text-stone-500">
              Bukan donasi baru dan bukan pengeluaran. Dipakai bila infaq umum menunjang acara,
              atau untuk mengembalikan bantuan infaq umum yang belum terpakai. Donasi khusus
              acara tidak ikut dipindahkan; acara ke acara tidak diizinkan.
            </p>
          </div>
        </div>
        <button
          onClick={() => {
            setError("");
            setSheet({ mode: "create" });
          }}
          className="btn-secondary px-3.5 py-2 text-xs print:hidden"
        >
          <Plus className="h-3.5 w-3.5" /> Catat Realokasi
        </button>
      </div>

      <div className="bg-sky-50/70 px-4 py-2.5 text-[11.5px] leading-relaxed text-sky-900">
        Cakupan: <b>{scopeTitle}</b>. Pada cakupan tujuan tercatat sebagai <b>penerimaan realokasi</b>,
        bukan donasi baru; pada sumber menjadi realokasi keluar. Donasi asli dan penerimaan uang
        keseluruhan tidak berubah.
      </div>

      {error && <p className="mx-4 mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600">{error}</p>}

      {reallocations.length === 0 ? (
        <div className="p-4">
          <EmptyState
            icon={<WalletCards className="h-8 w-8" />}
            title="Belum ada realokasi pada cakupan ini"
            subtitle="Dana tetap berada pada cakupannya masing-masing sampai ada realokasi resmi."
          />
        </div>
      ) : (
        <div className="divide-y divide-stone-100">
          {reallocations.map((row) => {
            const voided = row.status === "void";
            return (
              <article key={row.id} className={`px-4 py-3.5 ${voided ? "opacity-70" : ""}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="break-words text-[13px] font-extrabold text-ink">
                        {row.from_event_title} <span className="text-stone-400">→</span> {row.to_event_title}
                      </p>
                      <span className={`chip ${voided ? "bg-stone-100 text-stone-500" : "bg-sky-100 text-sky-800"}`}>
                        {CASH_REALLOCATION_STATUS_LABEL[row.status]}
                      </span>
                    </div>
                    <p className={`mt-1 text-lg font-extrabold tabular-nums ${voided ? "text-stone-400 line-through" : "text-sky-800"}`}>
                      {formatRupiah(row.amount)}
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-stone-500">
                      {formatWIBDate(row.reallocated_on)} · dicatat oleh {row.recorded_by || "Panitia"}
                      {row.approved_by ? ` · disetujui oleh ${row.approved_by}` : ""}
                    </p>
                    {typeof scope === "number" && row.to_event_id === scope && (
                      <p className="mt-1 text-[11px] font-bold text-sky-700">
                        Penerimaan realokasi dari Infaq umum Cigatas — bukan donasi baru.
                      </p>
                    )}
                    <p className="mt-1 text-[12px] leading-relaxed text-stone-600">Alasan: {row.reason}</p>
                    {voided && (
                      <p className="mt-1.5 rounded-lg bg-stone-50 px-2.5 py-1.5 text-[11.5px] text-stone-500">
                        Dibatalkan oleh {row.voided_by || "Panitia"}
                        {row.void_reason ? `: ${row.void_reason}` : ""}
                      </p>
                    )}
                  </div>
                  {!voided && (
                    <button
                      onClick={() => {
                        setError("");
                        setSheet({ mode: "void", row });
                      }}
                      className="btn-ghost px-3 py-2 text-xs text-rose-600 print:hidden"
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

      <p className="border-t border-stone-100 px-4 py-3 text-[11px] leading-relaxed text-stone-400 print:hidden">
        Realokasi tidak diedit atau dihapus. Jika keliru, batalkan dengan alasan lalu buat catatan baru.
      </p>

      <CashReallocationSheet
        key={sheet?.mode === "void" ? `void-${sheet.row.id}` : "create"}
        sheet={sheet}
        events={events}
        scope={scope}
        today={today}
        returnableGeneralSupport={returnableGeneralSupport}
        onClose={() => setSheet(null)}
      />
    </section>
  );
}

function CashReallocationSheet({
  sheet,
  events,
  scope,
  today,
  returnableGeneralSupport,
  onClose,
}: {
  sheet: SheetState;
  events: EventRow[];
  scope: CashScope;
  today: string;
  returnableGeneralSupport: number | null;
  onClose: () => void;
}) {
  const { error, run, isBusy } = useAction();
  const [direction, setDirection] = useState<"to_event" | "to_general">("to_event");
  const fixedEventId = typeof scope === "number" ? scope : null;
  const showEventSelect = fixedEventId == null;

  if (sheet?.mode === "void") {
    const row = sheet.row;
    return (
      <BottomSheet open onClose={onClose} title="Batalkan Realokasi">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const formData = new FormData(e.currentTarget);
            run(async () => {
              const r = await voidCashReallocationAction(
                row.id,
                String(formData.get("reason") || ""),
                String(formData.get("actor") || "")
              );
              if (r.ok) onClose();
              return r;
            }, undefined, `void-reallocation-${row.id}`);
          }}
          className="space-y-3"
        >
          <div className="rounded-xl bg-amber-50 px-3.5 py-3 text-[12px] leading-relaxed text-amber-900 ring-1 ring-amber-200">
            {row.from_event_title} → {row.to_event_title} · <b>{formatRupiah(row.amount)}</b>.
            Catatan tetap tersimpan, tetapi tidak lagi dihitung dalam saldo.
          </div>
          <div>
            <label className="label" htmlFor="void-reallocation-reason">Alasan pembatalan</label>
            <textarea
              id="void-reallocation-reason"
              name="reason"
              required
              maxLength={300}
              rows={3}
              placeholder="mis. Salah nominal atau salah acara tujuan"
              className="input resize-y"
            />
          </div>
          <div>
            <label className="label" htmlFor="void-reallocation-actor">Nama pembatal</label>
            <input
              id="void-reallocation-actor"
              name="actor"
              required
              maxLength={120}
              placeholder="Nama yang bertanggung jawab"
              className="input"
            />
          </div>
          {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600">{error}</p>}
          <button type="submit" disabled={isBusy(`void-reallocation-${row.id}`)} className="btn-primary w-full py-3 text-sm">
            {isBusy(`void-reallocation-${row.id}`) ? <Loader2 className="h-4 w-4 animate-spin" /> : <Ban className="h-4 w-4" />}
            Batalkan Realokasi
          </button>
        </form>
      </BottomSheet>
    );
  }

  return (
    <BottomSheet open={!!sheet} onClose={onClose} title="Catat Realokasi Dana">
      {sheet && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const formData = new FormData(e.currentTarget);
            run(async () => {
              const r = await createCashReallocationAction(null, formData);
              if (r.ok) onClose();
              return r;
            }, undefined, "save-reallocation");
          }}
          className="space-y-3"
        >
          <div className="rounded-xl bg-sky-50 px-3.5 py-3 text-[12px] leading-relaxed text-sky-900 ring-1 ring-sky-200">
            Ini hanya memindahkan daya guna saldo. Donasi asli tidak berubah dan tidak ada uang
            masuk baru secara keseluruhan.
          </div>

          <div>
            <span className="label">Arah realokasi</span>
            <div className="grid gap-2 sm:grid-cols-2">
              {(["to_event", "to_general"] as const).map((value) => (
                <label
                  key={value}
                  className={`flex cursor-pointer items-start gap-2 rounded-xl px-3 py-2.5 text-[12px] font-bold ring-1 ${
                    direction === value
                      ? "bg-sky-50 text-sky-900 ring-sky-300"
                      : "bg-white text-stone-500 ring-stone-200"
                  }`}
                >
                  <input
                    type="radio"
                    name="direction"
                    value={value}
                    checked={direction === value}
                    onChange={() => setDirection(value)}
                    className="mt-0.5 h-4 w-4 accent-sky-700"
                  />
                  <span>
                    {value === "to_event" ? "Infaq umum → acara" : "Acara → infaq umum"}
                    <span className="mt-0.5 block text-[10.5px] font-normal text-stone-400">
                      {value === "to_event"
                        ? "Menambah dana tersedia pada acara tujuan."
                        : "Hanya mengembalikan bantuan umum yang belum terpakai."}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </div>

          {direction === "to_general" && (
            <div className="rounded-xl bg-amber-50 px-3.5 py-3 text-[12px] leading-relaxed text-amber-900 ring-1 ring-amber-200">
              Donasi yang sejak awal khusus acara tidak dapat ikut dipindahkan.{" "}
              {returnableGeneralSupport == null ? (
                "Batas mengikuti bantuan Infaq umum yang belum terpakai pada acara terpilih."
              ) : returnableGeneralSupport > 0 ? (
                <>Batas pengembalian saat ini: <b>{formatRupiah(returnableGeneralSupport)}</b>.</>
              ) : (
                <b>Belum ada bantuan Infaq umum yang dapat dikembalikan pada cakupan ini.</b>
              )}
            </div>
          )}

          {showEventSelect ? (
            <div>
              <label className="label" htmlFor="reallocation-event">Acara</label>
              <select id="reallocation-event" name="event_id" required defaultValue="" className="input">
                <option value="" disabled>Pilih acara</option>
                {events.map((event) => (
                  <option key={event.id} value={event.id}>{event.title}</option>
                ))}
              </select>
            </div>
          ) : (
            <input type="hidden" name="event_id" value={fixedEventId ?? ""} />
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="label" htmlFor="reallocation-amount">Nominal (Rp)</label>
              <input
                id="reallocation-amount"
                name="amount"
                required
                inputMode="numeric"
                placeholder="mis. 150000"
                className="input"
              />
            </div>
            <div>
              <label className="label" htmlFor="reallocation-date">Tanggal</label>
              <input
                id="reallocation-date"
                name="reallocated_on"
                type="date"
                required
                defaultValue={today}
                className="input"
              />
            </div>
          </div>

          <div>
            <label className="label" htmlFor="reallocation-reason">Alasan realokasi</label>
            <textarea
              id="reallocation-reason"
              name="reason"
              required
              maxLength={300}
              rows={3}
              placeholder="mis. Membantu kebutuhan konsumsi acara sesuai keputusan pengurus"
              className="input resize-y"
            />
          </div>

          <div>
            <label className="label" htmlFor="reallocation-recorder">Nama pencatat</label>
            <input
              id="reallocation-recorder"
              name="recorded_by"
              required
              maxLength={120}
              placeholder="Nama yang membuat catatan"
              className="input"
            />
          </div>

          <div>
            <label className="label" htmlFor="reallocation-approver">Nama penyetuju</label>
            <input
              id="reallocation-approver"
              name="approved_by"
              required
              maxLength={120}
              placeholder="Nama yang menyetujui realokasi"
              className="input"
            />
            <p className="mt-1 text-[11px] leading-relaxed text-stone-400">
              Selama memakai login panitia bersama, pencatat dan penyetuju boleh orang yang sama
              bila memang ia yang memeriksa dan memutuskan.
            </p>
          </div>

          <p className="text-[11.5px] leading-relaxed text-stone-400">
            Cakupan aktif: <b className="text-stone-600">{cashScopeTitle(scope, events)}</b>.
            Setelah tersimpan, catatan tidak diedit atau dihapus.
          </p>

          {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600">{error}</p>}
          <button type="submit" disabled={isBusy("save-reallocation")} className="btn-primary w-full py-3 text-sm">
            {isBusy("save-reallocation") ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            {isBusy("save-reallocation") ? "Menyimpan..." : "Simpan Realokasi"}
          </button>
        </form>
      )}
    </BottomSheet>
  );
}
