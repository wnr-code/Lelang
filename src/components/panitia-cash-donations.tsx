"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Ban,
  Check,
  CheckCircle2,
  ExternalLink,
  HandCoins,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
} from "lucide-react";
import { BottomSheet } from "@/components/bottom-sheet";
import { EmptyState } from "@/components/ui";
import { reportActionError } from "@/lib/action-error";
import { formatRupiah } from "@/lib/infaq-dana";
import { formatWIBDate } from "@/lib/event-time";
import {
  createCashDonationAction,
  restoreCashDonationAction,
  updateCashDonationAction,
  voidCashDonationAction,
} from "@/lib/actions";
import {
  CASH_DONATION_METHOD_LABEL,
  type CashDonationMethod,
  type EventRow,
} from "@/lib/types";
import type { CashDonationWithEvent } from "@/lib/queries";
import { PublicNameChoice } from "@/components/public-name-choice";
import { publicVisibilityOf, type PublicVisibility } from "@/lib/public-name";
import { cashScopeTitle, summarizeCashDonationsByMethod, type CashScope } from "@/lib/cash-recap";

type ActionResult = { ok: boolean; error?: string; message?: string };
type SheetState = { mode: "create" } | { mode: "edit"; row: CashDonationWithEvent } | null;

function useAction() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const router = useRouter();
  function run(fn: () => Promise<ActionResult>) {
    setError("");
    setMessage("");
    startTransition(async () => {
      try {
        const res = await fn();
        if (!res.ok) setError(res.error || "Terjadi kesalahan.");
        else {
          setMessage(res.message || "Tersimpan.");
          router.refresh();
        }
      } catch (e) {
        setError(reportActionError(e));
      }
    });
  }
  return { pending, error, message, run, setError };
}

export function CashDonationManager({
  donations,
  events,
  selectedEventId,
  scope,
  today,
  summary,
}: {
  donations: CashDonationWithEvent[];
  events: EventRow[];
  selectedEventId: number | null;
  scope: CashScope;
  today: string;
  summary: { count: number; total: number; voidCount: number };
}) {
  const { pending, error, message, run, setError } = useAction();
  const [sheet, setSheet] = useState<SheetState>(null);
  const scopeTitle = cashScopeTitle(scope, events);
  const methodSummaries = summarizeCashDonationsByMethod(donations);
  const directCash = methodSummaries.find((row) => row.paymentMethod === "cash")!;
  const bankTransfer = methodSummaries.find((row) => row.paymentMethod === "transfer")!;

  return (
    <div className="space-y-4">
      <div className="rounded-[20px] bg-emerald-50 px-4 py-3.5 ring-1 ring-emerald-100">
        <p className="flex items-start gap-2 text-[12.5px] leading-relaxed text-emerald-900">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
          <span>
            <b>Buku ini terpisah dari lelang barang/tenaga.</b> Catat setelah uang tunai diterima langsung
            atau transfer terlihat di rekening. Nominal dan nama pemberi tidak ditampilkan publik dan
            tidak mengubah progres kebutuhan maupun jumlah donatur lelang.
            {scope === "all" && " Ringkasan semua kegiatan bukan saldo yang dapat dipakai; buka satu cakupan untuk membaca saldo."}
          </span>
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="card px-4 py-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-stone-400">Penerimaan sah</p>
          <p className="mt-1 text-xl font-extrabold text-emerald-800 tabular-nums">{formatRupiah(summary.total)}</p>
          <p className="mt-0.5 text-[11px] text-stone-400">{summary.count} catatan · hanya untuk panitia</p>
        </div>
        <div className="card px-4 py-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-stone-400">Tunai langsung</p>
          <p className="mt-1 text-xl font-extrabold text-ink tabular-nums">{formatRupiah(directCash.verifiedTotal)}</p>
          <p className="mt-0.5 text-[11px] text-stone-400">{directCash.verifiedCount} catatan terverifikasi</p>
        </div>
        <div className="card px-4 py-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-stone-400">Transfer</p>
          <p className="mt-1 text-xl font-extrabold text-ink tabular-nums">{formatRupiah(bankTransfer.verifiedTotal)}</p>
          <p className="mt-0.5 text-[11px] text-stone-400">{bankTransfer.verifiedCount} catatan terverifikasi</p>
        </div>
        <div className="card px-4 py-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-stone-400">Dibatalkan</p>
          <p className="mt-1 text-xl font-extrabold text-stone-500 tabular-nums">{summary.voidCount}</p>
          <p className="mt-0.5 text-[11px] text-stone-400">tidak ikut dihitung</p>
        </div>
      </div>

      <div className="card flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div>
          <p className="text-sm font-extrabold text-ink">{donations.length} catatan ditampilkan</p>
          <p className="mt-0.5 text-[12px] text-stone-500">
            {scopeTitle}
          </p>
        </div>
        <button
          onClick={() => {
            setError("");
            setSheet({ mode: "create" });
          }}
          className="btn-primary px-4 py-2.5 text-xs"
        >
          <Plus className="h-4 w-4" /> Catat Penerimaan
        </button>
      </div>

      <form method="get" className="card flex flex-wrap items-end gap-2.5 px-4 py-3.5">
        <label className="min-w-[190px] flex-1">
          <span className="label">Saring kegiatan</span>
          <select
            name="event"
            defaultValue={scope === "all" ? "all" : scope === "general" ? "general" : String(scope)}
            className="input py-2.5 text-sm"
          >
            <option value="all">Semua kegiatan & infaq umum</option>
            <option value="general">Infaq umum Cigatas</option>
            {events.map((e) => (
              <option key={e.id} value={e.id}>{e.title}</option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn-secondary px-4 py-2.5 text-xs">
          <Search className="h-4 w-4" /> Tampilkan
        </button>
        <Link
          href={`/infaq-dana${typeof scope === "number" ? `?kegiatan=${events.find((e) => e.id === scope)?.slug ?? ""}` : ""}`}
          target="_blank"
          className="btn-ghost px-2 py-2.5 text-xs text-emerald-700"
        >
          <ExternalLink className="h-3.5 w-3.5" /> Pratinjau publik
        </Link>
        <Link
          href={`/panitia/infaq-dana/rekap?event=${scope === "all" ? "all" : scope === "general" ? "general" : scope}`}
          className="btn-ghost px-2 py-2.5 text-xs text-emerald-700"
        >
          Rekap Bendahara
        </Link>
      </form>

      {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600">{error}</p>}
      {message && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">{message}</p>}

      {donations.length === 0 ? (
        <EmptyState
          icon={<HandCoins className="h-10 w-10" />}
          title="Belum ada catatan infaq dana"
          subtitle="Catat setelah uang tunai diterima langsung atau transfer masuk terlihat di rekening."
        />
      ) : (
        <div className="space-y-2.5">
          {donations.map((row) => {
            const voided = row.status === "void";
            return (
              <article key={row.id} className={`card px-4 py-4 ${voided ? "opacity-70" : ""}`}>
                <div className="flex items-start gap-3">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    voided ? "bg-stone-100 text-stone-400" : "bg-emerald-100 text-emerald-700"
                  }`}>
                    <HandCoins className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <p className="break-words text-sm font-extrabold text-ink">{row.donor_name}</p>
                      <span className={`chip ${
                        voided ? "bg-stone-100 text-stone-500" : "bg-emerald-100 text-emerald-800"
                      }`}>
                        {voided ? <Ban className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
                        {voided ? "Dibatalkan" : "Terverifikasi"}
                      </span>
                    </div>
                    <p className={`mt-0.5 text-lg font-extrabold tabular-nums ${voided ? "text-stone-400 line-through" : "text-emerald-800"}`}>
                      {formatRupiah(row.amount)}
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-stone-500">
                      {formatWIBDate(row.donated_on)} · {CASH_DONATION_METHOD_LABEL[row.payment_method]}
                      {row.payment_method === "transfer" && row.bank ? ` · ${row.bank}` : ""}
                      {row.payment_method === "transfer" && row.reference ? ` · Ref ${row.reference}` : ""}
                    </p>
                    <p className="mt-0.5 text-[11.5px] font-semibold text-stone-500">{row.event_title}</p>
                    {row.purpose && <p className="mt-1 text-[12px] leading-relaxed text-stone-600">Peruntukan: {row.purpose}</p>}
                    {row.note && <p className="mt-1 whitespace-pre-line text-[12px] leading-relaxed text-stone-500">Catatan: {row.note}</p>}
                    <p className="mt-1.5 text-[11px] text-stone-400">
                      Publik: {row.show_public ? (row.public_name || "Hamba Allah") : "tidak ditampilkan"}
                    </p>
                    {row.void_reason && (
                      <p className="mt-1.5 rounded-lg bg-stone-50 px-2.5 py-1.5 text-[11.5px] text-stone-500">
                        {voided ? "Alasan batal" : "Riwayat pembatalan"}: {row.void_reason}
                        {!voided && " · catatan telah diaktifkan kembali"}
                      </p>
                    )}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2 border-t border-stone-100 pt-3">
                  <button
                    onClick={() => {
                      setError("");
                      setSheet({ mode: "edit", row });
                    }}
                    className="btn-secondary px-3.5 py-2 text-xs"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </button>
                  {voided ? (
                    <button
                      disabled={pending}
                      onClick={() => run(() => restoreCashDonationAction(row.id))}
                      className="btn-ghost px-3.5 py-2 text-xs text-emerald-700"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Aktifkan lagi
                    </button>
                  ) : (
                    <button
                      disabled={pending}
                      onClick={() => {
                        const reason = window.prompt("Alasan pembatalan (catatan tetap tersimpan):", "Salah catat / ganda");
                        if (reason !== null) run(() => voidCashDonationAction(row.id, reason));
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

      <CashDonationSheet
        key={!sheet ? "closed" : sheet.mode === "edit" ? `edit-${sheet.row.id}` : "create"}
        sheet={sheet}
        events={events}
        selectedEventId={selectedEventId}
        today={today}
        onClose={() => setSheet(null)}
      />
    </div>
  );
}

function CashDonationSheet({
  sheet,
  events,
  selectedEventId,
  today,
  onClose,
}: {
  sheet: SheetState;
  events: EventRow[];
  selectedEventId: number | null;
  today: string;
  onClose: () => void;
}) {
  const { pending, error, run } = useAction();
  const editing = sheet?.mode === "edit" ? sheet.row : null;
  const [visibility, setVisibility] = useState<PublicVisibility>(
    editing ? publicVisibilityOf(editing.show_public, editing.public_name) : "named"
  );
  const [paymentMethod, setPaymentMethod] = useState<CashDonationMethod>(editing?.payment_method ?? "transfer");

  return (
    <BottomSheet
      open={!!sheet}
      onClose={onClose}
      title={editing ? "Edit Catatan Infaq Dana" : "Catat Penerimaan Infaq Dana"}
    >
      {sheet && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const formData = new FormData(e.currentTarget);
            if (editing) formData.set("id", String(editing.id));
            run(async () => {
              const r = editing
                ? await updateCashDonationAction(null, formData)
                : await createCashDonationAction(null, formData);
              if (r.ok) onClose();
              return r;
            });
          }}
          className="space-y-3"
        >
          <div className="rounded-xl bg-amber-50 px-3.5 py-3 text-[12px] leading-relaxed text-amber-900 ring-1 ring-amber-200">
            Tunai dicatat setelah diterima dan dihitung; transfer dicatat setelah cocok dengan mutasi
            rekening. Catatan ini <b>bukan</b> pengajuan lelang dan tidak menambah progres barang/tenaga.
          </div>

          <div>
            <label className="label" htmlFor="cash-donor">Nama pemberi (internal)</label>
            <input
              id="cash-donor"
              name="donor_name"
              required
              maxLength={120}
              defaultValue={editing?.donor_name ?? ""}
              placeholder="Nama pemberi / sesuai konfirmasi"
              className="input"
            />
            <p className="mt-1 text-[11px] text-stone-400">Hanya terlihat panitia. Tidak otomatis jadi nama publik.</p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="label" htmlFor="cash-amount">Nominal (Rp)</label>
              <input
                id="cash-amount"
                name="amount"
                required
                inputMode="numeric"
                defaultValue={editing?.amount ?? ""}
                placeholder="mis. 150000"
                className="input"
              />
            </div>
            <div>
              <label className="label" htmlFor="cash-date">Tanggal diterima</label>
              <input
                id="cash-date"
                name="donated_on"
                type="date"
                required
                defaultValue={editing?.donated_on ?? today}
                className="input"
              />
            </div>
          </div>
          <p className="-mt-1 text-[11px] text-stone-400">Boleh menulis 1.500.000. Nominal hanya untuk pembukuan panitia.</p>

          <div>
            <label className="label" htmlFor="cash-event">
              Kegiatan {editing ? "(cakupan terkunci)" : "(opsional)"}
            </label>
            {editing ? (
              <>
                <input type="hidden" name="event_id" value={editing.event_id ?? ""} />
                <div id="cash-event" className="input bg-stone-50 text-stone-600">
                  {editing.event_id == null ? "Infaq umum Cigatas" : editing.event_title}
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-stone-400">
                  Donasi tidak dipindah acara secara manual. Jika cakupan salah, batalkan dengan
                  alasan lalu buat catatan baru. Infaq umum ke acara memakai realokasi resmi.
                </p>
              </>
            ) : (
              <select
                id="cash-event"
                name="event_id"
                defaultValue={selectedEventId ?? ""}
                className="input"
              >
                <option value="">Infaq umum (tidak terikat kegiatan)</option>
                {events.map((e) => (
                  <option key={e.id} value={e.id}>{e.title}</option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label className="label" htmlFor="cash-payment-method">Cara penerimaan</label>
            <select
              id="cash-payment-method"
              name="payment_method"
              value={paymentMethod}
              onChange={(event) => setPaymentMethod(event.target.value as CashDonationMethod)}
              className="input"
            >
              <option value="transfer">Transfer bank</option>
              <option value="cash">Tunai langsung</option>
            </select>
          </div>

          {paymentMethod === "transfer" ? (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="label" htmlFor="cash-bank">Bank</label>
                <input id="cash-bank" name="bank" maxLength={40} defaultValue={editing?.bank || "BCA"} className="input" />
              </div>
              <div>
                <label className="label" htmlFor="cash-ref">No. referensi (opsional)</label>
                <input
                  id="cash-ref"
                  name="reference"
                  maxLength={120}
                  defaultValue={editing?.reference ?? ""}
                  placeholder="mis. 4 digit terakhir"
                  className="input"
                />
              </div>
            </div>
          ) : (
            <p className="text-[11px] leading-relaxed text-stone-400">
              Bank dan referensi tidak diperlukan untuk penerimaan tunai. Tambahkan keterangan di Catatan internal bila perlu.
            </p>
          )}

          <div>
            <label className="label" htmlFor="cash-purpose">Peruntukan (opsional)</label>
            <input
              id="cash-purpose"
              name="purpose"
              maxLength={180}
              defaultValue={editing?.purpose ?? ""}
              placeholder="mis. Dana umum / kebutuhan konsumsi"
              className="input"
            />
            <p className="mt-1 text-[11px] text-stone-400">Boleh tampil di catatan publik.</p>
          </div>

          <PublicNameChoice
            compact
            defaultValue={visibility}
            onChange={setVisibility}
            namedHint="Gunakan nama khusus di bawah. Kosong berarti Hamba Allah."
          />
          <div className={visibility === "named" ? "" : "hidden"}>
            <label className="label" htmlFor="cash-public">Nama yang tampil</label>
            <input
              id="cash-public"
              name="public_name"
              maxLength={120}
              defaultValue={editing?.public_name === "Hamba Allah" ? "" : editing?.public_name ?? ""}
              placeholder="mis. Keluarga Randegan"
              className="input"
            />
            <p className="mt-1 text-[11px] text-stone-400">
              Kosongkan untuk menampilkan &quot;Hamba Allah&quot;. Nominal tidak pernah tampil.
            </p>
          </div>

          <div>
            <label className="label" htmlFor="cash-note">Catatan internal (opsional)</label>
            <textarea
              id="cash-note"
              name="note"
              rows={3}
              maxLength={1500}
              defaultValue={editing?.note ?? ""}
              placeholder="mis. Diterima langsung oleh panitia; dialokasikan untuk konsumsi."
              className="input resize-y"
            />
            <p className="mt-1 text-[11px] text-stone-400">Tidak tampil publik.</p>
          </div>

          {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600">{error}</p>}
          <button type="submit" disabled={pending} className="btn-primary w-full py-3 text-sm">
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            {pending ? "Menyimpan..." : editing ? "Simpan Perubahan" : "Simpan sebagai Terverifikasi"}
          </button>
          <p className="text-center text-[11px] leading-relaxed text-stone-400">
            Bila salah catat, gunakan Batalkan — jangan dihapus agar jejak pembukuan tetap ada.
          </p>
        </form>
      )}
    </BottomSheet>
  );
}