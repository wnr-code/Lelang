"use client";

import { useMemo, useState } from "react";
import {
  Plus, UserCheck, PackageCheck, Trash2, Clock3, MessageCircle, RotateCcw, Users,
  Loader2, ChevronDown, Search, X, Info, SlidersHorizontal, AlertTriangle, Pencil, Unlink,
} from "lucide-react";
import { addFulfillmentAction, toggleReceivedAction, setPicAction, deleteFulfillmentAction, setFulfillmentQtyAction, unlinkCashAllocationAction } from "@/lib/actions";
import {
  ITEM_CATEGORY_LABEL,
  ITEM_STATUS_LABEL,
  type CashAllocationWithEvent,
  type ItemWithStatus,
  type FulfillmentWithContact,
} from "@/lib/types";
import { ItemStatusChip, CommitBar } from "@/components/ui";
import { fmtQty, fulfillmentQtyLabel, staleQtyLabel } from "@/lib/item-status";
import { waFollowUp, followUpMessage } from "@/lib/wa";
import { useAction } from "@/components/use-action";
import { PjLabel } from "@/components/pj-label";
import { DonorEditSheet, EditTrigger } from "@/components/donor-edit";
import { PublicNameChoice } from "@/components/public-name-choice";
import { formatRupiah } from "@/lib/infaq-dana";

type Filter = "semua" | "belum" | "cukup";

/**
 * Papan Barang & Patungan: ringkas di permukaan, lengkap bila dibuka.
 * Semua fungsi lama tetap ada (terima/batal, PJ, hapus, follow up WA,
 * tambah penyerahan bertahap) — hanya ditata ulang agar tidak menumpuk.
 */
export function GoodsBoard({
  eventId, eventTitle, rows, cashAllocations = [],
}: {
  eventId: number;
  eventTitle: string;
  rows: Array<{ item: ItemWithStatus; fulfillments: FulfillmentWithContact[] }>;
  /** Alokasi Infaq Dana yang sudah digunakan — bisa ditautkan ke penerimaan. */
  cashAllocations?: CashAllocationWithEvent[];
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("semua");
  const [showHelp, setShowHelp] = useState(false);

  const counts = useMemo(() => ({
    semua: rows.length,
    belum: rows.filter((r) => r.fulfillments.some((f) => f.received !== 1)).length,
    cukup: rows.filter((r) => r.item.status === "fulfilled").length,
  }), [rows]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(({ item, fulfillments }) => {
      if (q && !item.name.toLowerCase().includes(q) && !fulfillments.some((f) => f.person_name.toLowerCase().includes(q))) return false;
      if (filter === "belum") return fulfillments.some((f) => f.received !== 1);
      if (filter === "cukup") return item.status === "fulfilled";
      return true;
    });
  }, [rows, query, filter]);

  const totalPending = rows.reduce((a, r) => a + r.fulfillments.filter((f) => f.received !== 1).length, 0);

  return (
    <div className="space-y-3">
      {/* Alat bantu ringkas */}
      <div className="card px-4 py-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari barang atau nama donatur…"
            className="input py-2.5 pl-9 pr-9 text-sm"
            aria-label="Cari barang atau donatur"
          />
          {query && (
            <button onClick={() => setQuery("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-stone-400 hover:bg-stone-100" aria-label="Bersihkan pencarian">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {([["semua", "Semua item"], ["belum", "Ada penyerahan menunggu"], ["cukup", "Sudah cukup"]] as Array<[Filter, string]>).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setFilter(k)}
              className={`rounded-full px-3 py-1.5 text-[12px] font-bold ring-1 transition ${
                filter === k ? "bg-emerald-600 text-white ring-emerald-600" : "bg-white text-stone-500 ring-stone-200 hover:bg-emerald-50"
              }`}
            >
              {label} <span className="opacity-70">{counts[k]}</span>
            </button>
          ))}
          <button
            onClick={() => setShowHelp((v) => !v)}
            className="ml-auto flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[12px] font-bold text-emerald-700 hover:bg-emerald-50"
            aria-expanded={showHelp}
          >
            <Info className="h-3.5 w-3.5" /> Panduan
          </button>
        </div>
        {totalPending > 0 && (
          <p className="mt-2 text-[12px] font-bold text-amber-700">
            {totalPending} penyerahan menunggu ditandai diterima.
          </p>
        )}
        {showHelp && (
          <div className="mt-2 space-y-1.5 rounded-xl bg-emerald-50 px-3 py-2.5 text-[11.5px] font-semibold leading-relaxed text-emerald-800">
            <p>• Satu item bisa dipenuhi banyak orang (patungan). Semua donatur tetap tercatat.</p>
            <p>• Penyerahan boleh bertahap — donatur yang sama boleh dicatat lagi untuk tiap penyerahan.</p>
            <p>• Buka “Rincian &amp; penyerahan” pada item untuk melihat daftar orang dan aksinya.</p>
            <p>• Filter “Ada penyerahan menunggu” hanya menampilkan item dengan catatan yang belum diterima; item tanpa donatur tetap ada di “Semua item”.</p>
            <p>• Tandai diterima satu per satu. PJ (Penanggung Jawab) hanya penghubung, bukan pembatas jumlah donatur.</p>
            <p>• Emas = komitmen (janji), hijau = sudah diterima fisik. Janji ≠ diterima.</p>
          </div>
        )}
      </div>

      {visible.map(({ item, fulfillments }) => (
        <GoodsItemCard
          key={item.id}
          item={item}
          fulfillments={fulfillments}
          eventTitle={eventTitle}
          eventId={eventId}
          cashAllocations={cashAllocations}
          siblingItems={rows.filter((r) => r.item.kind === item.kind).map((r) => ({ id: r.item.id, name: r.item.name, unit: r.item.unit }))}
        />
      ))}

      {visible.length === 0 && (
        <div className="card px-5 py-8 text-center">
          <SlidersHorizontal className="mx-auto h-8 w-8 text-stone-300" />
          <p className="mt-2 text-sm font-bold text-ink">Tidak ada yang cocok</p>
          <p className="mt-1 text-[12px] text-stone-400">Coba ubah kata pencarian atau pilih filter lain.</p>
          <button onClick={() => { setQuery(""); setFilter("semua"); }} className="btn-secondary mt-3 px-4 py-2 text-xs">
            Tampilkan semua
          </button>
        </div>
      )}
    </div>
  );
}

export function GoodsItemCard({
  item, fulfillments, eventTitle, siblingItems = [], cashAllocations = [],
}: {
  item: ItemWithStatus;
  fulfillments: FulfillmentWithContact[];
  eventTitle?: string;
  eventId?: number;
  /** Kebutuhan lain satu kegiatan — dipakai sebagai tujuan pindah donatur. */
  siblingItems?: Array<{ id: number; name: string; unit: string }>;
  cashAllocations?: CashAllocationWithEvent[];
}) {
  const [adding, setAdding] = useState(false);
  const [detail, setDetail] = useState(false);
  // Catatan donatur yang sedang disunting (bottom sheet).
  const [editFor, setEditFor] = useState<FulfillmentWithContact | null>(null);
  // Baris yang sedang diisi jumlah nyatanya (lihat peringatan tanpa angka).
  const [qtyFor, setQtyFor] = useState<number | null>(null);
  const [qtyInput, setQtyInput] = useState("");
  const { error, run, isBusy } = useAction();

  const receivedCount = fulfillments.filter((f) => f.received === 1).length;
  const pendingCount = fulfillments.length - receivedCount;
  // Orang unik vs jumlah penyerahan: satu orang boleh menyerahkan bertahap.
  const peopleCount = new Set(fulfillments.map((f) => f.person_name.trim().toLowerCase())).size;
  const hasTarget = item.target_qty != null && item.target_qty > 0;
  const remaining = hasTarget ? Math.max(0, (item.target_qty as number) - item.received_qty) : null;
  // Sudah diterima tapi jumlahnya belum dicatat: progres tidak bisa bergerak.
  const tanpaAngka = hasTarget ? fulfillments.filter((f) => f.received === 1 && f.qty == null).length : 0;
  const sorted = [...fulfillments].sort(
    (a, b) => (a.received === 1 ? 1 : 0) - (b.received === 1 ? 1 : 0) || b.is_pic - a.is_pic || a.id - b.id
  );

  return (
    <div className="card px-4 py-3.5">
      {/* Judul + status: satu baris padat */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[15px] font-extrabold leading-snug text-ink">{item.name}</h3>
          <p className="mt-0.5 text-[12px] font-semibold text-stone-500">
            Target <b className="text-ink">{item.target_label}</b>
            <span className="text-stone-300"> · </span>
            {ITEM_CATEGORY_LABEL[item.category]}
          </p>
        </div>
        <ItemStatusChip status={item.status} />
      </div>

      {/* Progres ganda: emas komitmen, hijau diterima — tidak lagi tampak 0% saat sudah ada janji */}
      {hasTarget && (
        <div className="mt-2.5">
          <CommitBar committed={item.committed_qty} received={item.received_qty} max={item.target_qty as number} />
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-bold">
            <span className="text-amber-600">Komitmen {fmtQty(item.committed_qty)}{item.unit ? ` ${item.unit}` : ""}</span>
            <span className="text-emerald-700">Diterima {item.received_label || "0"}</span>
            {remaining != null && remaining > 0 && <span className="text-rose-500">Kurang {fmtQty(remaining)}{item.unit ? ` ${item.unit}` : ""}</span>}
            {remaining === 0 && <span className="text-emerald-700">Cukup</span>}
          </div>
        </div>
      )}

      {/* Ringkasan satu baris + buka rincian */}
      <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px]">
        <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
          <Users className="h-3.5 w-3.5" /> {peopleCount} donatur
        </span>
        {fulfillments.length > peopleCount && (
          <span className="font-semibold text-stone-400">{fulfillments.length} penyerahan</span>
        )}
        {pendingCount > 0 && (
          <span className="inline-flex items-center gap-1 font-bold text-amber-700">
            <Clock3 className="h-3.5 w-3.5" /> {pendingCount} menunggu
          </span>
        )}
        {tanpaAngka > 0 && (
          <span className="font-bold text-rose-600">{tanpaAngka} diterima tanpa jumlah</span>
        )}
        {receivedCount > 0 && (
          <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
            <PackageCheck className="h-3.5 w-3.5" /> {receivedCount} diterima
          </span>
        )}
        {fulfillments.length === 0 && <span className="font-semibold text-stone-400">Belum ada penyerahan</span>}
        <button
          onClick={() => setDetail((v) => !v)}
          aria-expanded={detail}
          aria-controls={`penyerahan-${item.id}`}
          className="ml-auto inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11.5px] font-bold text-stone-500 hover:bg-stone-100"
        >
          {detail ? "Tutup rincian" : `Rincian & penyerahan (${fulfillments.length})`}
          <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-300 ${detail ? "rotate-180" : ""}`} />
        </button>
      </div>

      {/* Rincian lengkap — tetap ada, hanya tidak menumpuk di permukaan */}
      {detail && (
        <dl className="animate-fade-in mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-xl bg-stone-50 px-3.5 py-3 text-[12px]">
          <Field label="Jumlah target" value={item.target_label} />
          <Field label="Satuan" value={item.unit || "—"} />
          <Field label="Patungan" value={`${peopleCount} donatur · ${fulfillments.length} penyerahan`} strong />
          <Field label="Jumlah pengajuan" value={`${item.submitted_count} pengajuan`} />
          <Field label="Jumlah disetujui" value={`${item.approved_count}${item.approved_qty > 0 ? ` (${fmtQty(item.approved_qty)}${item.unit ? " " + item.unit : ""})` : ""}`} />
          <Field label="Diterima fisik" value={item.received_label || "0"} strong />
          <Field label="PJ" hint="Penanggung Jawab" value={item.pic_name || "Belum ditetapkan"} />
          <Field label="Tanggal penerimaan" value={item.received_at ? shortDateTime(item.received_at) : "Belum diterima"} />
          <Field label="Status" value={ITEM_STATUS_LABEL[item.status]} />
        </dl>
      )}

      {/* Daftar donatur dan semua aksi per penyerahan dibuka hanya saat diminta. */}
      <div id={`penyerahan-${item.id}`} hidden={!detail} className="mt-2.5 space-y-1.5">
        {tanpaAngka > 0 && (
          <p className="flex items-start gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-[11.5px] font-bold leading-relaxed text-amber-800 ring-1 ring-amber-200">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {tanpaAngka} penyerahan sudah diterima tapi jumlahnya belum dicatat, jadi progres belum bergerak. Ketuk "Isi jumlah" untuk mencatat angka nyatanya.
          </p>
        )}
        {fulfillments.length === 0 && (
          <p className="rounded-xl bg-stone-50 px-3 py-2.5 text-[12px] text-stone-400">
            Belum ada kesediaan tercatat. Setujui pengajuan anggota atau tambah manual di bawah.
          </p>
        )}
        {sorted.map((f) => {
          const received = f.received === 1;
          const qtyText = fulfillmentQtyLabel(f, item.unit);
          const labelLama = staleQtyLabel(f, item.unit);
          const waMsg = followUpMessage({ name: f.person_name, itemName: item.name, qty: qtyText, eventTitle, purpose: "penyerahan" });
          return (
            <div
              key={f.id}
              className={`rounded-xl border-l-[3px] px-3 py-2 ${received ? "border-emerald-500 bg-emerald-50/70" : "border-amber-400 bg-amber-50/50"}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-1.5 text-[13.5px] font-extrabold leading-tight text-ink">
                    {f.person_name}
                    {f.is_pic === 1 && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        <UserCheck className="h-2.5 w-2.5" /> PJ
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 text-[12px] font-semibold text-stone-500">
                    {qtyText || "Jumlah tidak dicatat"}
                    {labelLama && <span className="font-normal text-stone-400"> (semula ditulis: {labelLama})</span>}
                    {f.note ? <span className="font-normal text-stone-400"> · {f.note}</span> : null}
                    {f.cash_allocation_id ? (
                      <span className="font-normal text-emerald-600">
                        {" "}· Dari Infaq Dana
                        {(() => {
                          const a = cashAllocations.find((x) => x.id === f.cash_allocation_id);
                          return a ? ` (${a.purpose || formatRupiah(a.amount)})` : "";
                        })()}
                      </span>
                    ) : null}
                  </p>
                  <p className={`mt-0.5 text-[11px] font-bold ${received ? "text-emerald-700" : "text-amber-700"}`}>
                    {received ? `Diterima ${shortDateTime(f.received_at ?? f.created_at)}` : "Belum diterima"}
                    {f.track_code && (
                      <span className="ml-1.5 font-mono text-[10.5px] font-semibold tracking-wider text-stone-400" title="Resi lacak donatur — bisa diberikan bila donatur kehilangan kodenya">
                        {f.track_code}
                      </span>
                    )}
                  </p>
                </div>
                <span className={`mt-0.5 h-2.5 w-2.5 shrink-0 rounded-full ${received ? "bg-emerald-500" : "bg-amber-400"}`} aria-hidden="true" />
              </div>

              {/* Aksi: satu baris, ikon + label singkat */}
              <div className="mt-1.5 flex flex-wrap items-center gap-1">
                <button
                  disabled={isBusy(`recv-${f.id}`)}
                  onClick={() => run(() => toggleReceivedAction(f.id, !received), undefined, `recv-${f.id}`)}
                  className={`press inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11.5px] font-bold ${
                    received ? "bg-white text-stone-500 ring-1 ring-stone-200 hover:bg-stone-50" : "bg-emerald-600 text-white hover:bg-emerald-700"
                  }`}
                  title={received ? "Batalkan tanda diterima" : "Tandai barang sudah diterima fisik"}
                >
                  {isBusy(`recv-${f.id}`) ? (
                    <><Loader2 className="h-3.5 w-3.5 animate-spin-smooth" /> Memproses…</>
                  ) : received ? (
                    <><RotateCcw className="h-3.5 w-3.5" /> Batal</>
                  ) : (
                    <><PackageCheck className="h-3.5 w-3.5" /> Tandai Diterima</>
                  )}
                </button>
                {received && f.qty == null && (
                  <button
                    disabled={isBusy(`qty-${f.id}`)}
                    onClick={() => { setQtyFor(qtyFor === f.id ? null : f.id); setQtyInput(""); }}
                    className={`press inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11.5px] font-bold ${
                      hasTarget ? "bg-amber-500 text-white hover:bg-amber-600" : "bg-white text-stone-500 ring-1 ring-stone-200 hover:bg-stone-50"
                    }`}
                    title="Catat jumlah nyata yang diterima agar progres bertambah"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Isi jumlah
                  </button>
                )}
                {f.contact && (
                  <a
                    href={waFollowUp(f.contact, waMsg)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="press inline-flex items-center gap-1 rounded-full bg-[#25D366]/12 px-2.5 py-1.5 text-[11.5px] font-bold text-emerald-700 ring-1 ring-[#25D366]/30 hover:bg-[#25D366]/20"
                    title={`Follow up WhatsApp ${f.contact}`}
                  >
                    <MessageCircle className="h-3.5 w-3.5" /> WA
                  </a>
                )}
                <EditTrigger onClick={() => setEditFor(f)} />
                {f.cash_allocation_id && (
                  <button
                    disabled={isBusy(`unlink-${f.id}`)}
                    onClick={() => {
                      const reason = window.prompt(
                        "Alasan melepas tautan Infaq Dana (status uang tidak berubah):",
                        "Salah tautan alokasi"
                      );
                      if (reason !== null) {
                        run(() => unlinkCashAllocationAction(f.id, reason), undefined, `unlink-${f.id}`);
                      }
                    }}
                    className="press inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-[11.5px] font-bold text-amber-700 hover:bg-amber-50"
                    title="Lepas tautan alokasi sebelum mengubah atau membatalkan status penggunaan dana"
                  >
                    {isBusy(`unlink-${f.id}`) ? <Loader2 className="h-3.5 w-3.5 animate-spin-smooth" /> : <Unlink className="h-3.5 w-3.5" />}
                    Lepas dana
                  </button>
                )}
                {f.is_pic !== 1 && (
                  <button
                    disabled={isBusy(`pic-${f.id}`)}
                    onClick={() => run(() => setPicAction(item.id, f.id), undefined, `pic-${f.id}`)}
                    className="press inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-[11.5px] font-bold text-stone-500 hover:bg-emerald-50 hover:text-emerald-700"
                    title="Jadikan PJ / Penanggung Jawab (donatur lain tetap tercatat)"
                  >
                    {isBusy(`pic-${f.id}`) ? <Loader2 className="h-3.5 w-3.5 animate-spin-smooth" /> : <UserCheck className="h-3.5 w-3.5" />} PJ
                  </button>
                )}
                <button
                  disabled={isBusy(`del-${f.id}`)}
                  onClick={() => {
                    if (f.cash_allocation_id) {
                      window.alert("Catatan ini tertaut ke Infaq Dana. Lepas tautan dengan alasan terlebih dahulu; catatan penggunaan uang tetap tersimpan.");
                      return;
                    }
                    if (confirm(`Hapus catatan ${f.person_name}?`)) run(() => deleteFulfillmentAction(f.id), undefined, `del-${f.id}`);
                  }}
                  className="press ml-auto inline-flex items-center rounded-full px-2 py-1.5 text-rose-400 hover:bg-rose-50"
                  aria-label={`Hapus catatan ${f.person_name}`}
                >
                  {isBusy(`del-${f.id}`) ? <Loader2 className="h-3.5 w-3.5 animate-spin-smooth" /> : <Trash2 className="h-3.5 w-3.5" />}
                </button>
              </div>

              {qtyFor === f.id && (
                <div className="mt-2 flex items-center gap-1.5 rounded-lg bg-white px-2 py-2 ring-1 ring-stone-200">
                  <input
                    value={qtyInput}
                    onChange={(e) => setQtyInput(e.target.value)}
                    inputMode="decimal"
                    placeholder={item.unit ? `Jumlah nyata (${item.unit})` : "Jumlah nyata"}
                    aria-label={`Jumlah nyata diterima dari ${f.person_name}`}
                    className="min-w-0 flex-1 rounded-lg bg-stone-50 px-2.5 py-1.5 text-[12px] font-bold text-ink ring-1 ring-stone-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    disabled={isBusy(`qty-${f.id}`) || !qtyInput.trim()}
                    onClick={() => run(async () => {
                      const r = await setFulfillmentQtyAction(f.id, qtyInput);
                      if (r.ok) { setQtyFor(null); setQtyInput(""); }
                      return r;
                    }, undefined, `qty-${f.id}`)}
                    className="press shrink-0 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11.5px] font-bold text-white disabled:opacity-50"
                  >
                    {isBusy(`qty-${f.id}`) ? <Loader2 className="h-3.5 w-3.5 animate-spin-smooth" /> : "Simpan"}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {error && <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-[12px] font-semibold text-rose-600">{error}</p>}

      {/* Tambah donatur / penyerahan bertahap */}
      {adding ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            fd.set("item_id", String(item.id));
            run(() => addFulfillmentAction(null, fd), () => setAdding(false), "add");
          }}
          className="mt-2.5 grid grid-cols-2 gap-2 rounded-xl bg-emerald-50 p-3 ring-1 ring-emerald-100"
        >
          <input name="person_name" required maxLength={80} className="input col-span-2 py-2 text-xs" placeholder="Nama Ikhwan/Akhwat" />
          <input name="qty" type="number" min="0.0000001" step="any" className="input py-2 text-xs" placeholder={`Jumlah${item.unit ? ` (${item.unit})` : ""}`} />
          <input name="qty_label" maxLength={80} className="input py-2 text-xs" placeholder="Atau label (mis. 2 karung)" />
          <input name="note" maxLength={1000} className="input col-span-2 py-2 text-xs" placeholder="Catatan / tgl penyerahan (mis. diantar 10 Des)" />
          <div className="col-span-2">
            <label className="mb-1 block text-[11px] font-bold text-emerald-800" htmlFor={`allocation-${item.id}`}>
              Barang dari Infaq Dana? (opsional)
            </label>
            <select id={`allocation-${item.id}`} name="cash_allocation_id" defaultValue="" className="input py-2 text-xs">
              <option value="">Bukan — bantuan barang/tenaga langsung</option>
              {cashAllocations.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.purpose || "Penggunaan dana"} · {formatRupiah(a.amount)}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[10.5px] leading-relaxed text-emerald-700">
              Hanya alokasi yang sudah digunakan pada kegiatan ini. Uang dan barang tidak dihitung dua kali.
            </p>
          </div>
          <div className="col-span-2">
            <PublicNameChoice compact />
          </div>
          <p className="col-span-2 -mb-1 text-[11px] leading-relaxed text-emerald-700">
            Penyerahan bertahap: catat tiap batch terpisah. Donatur yang sama boleh ditambah lagi.
          </p>
          <button type="submit" disabled={isBusy("add")} className="btn-primary py-2 text-xs">
            {isBusy("add") ? <><Loader2 className="h-3.5 w-3.5 animate-spin-smooth" /> Menyimpan…</> : "Tambah"}
          </button>
          <button type="button" onClick={() => setAdding(false)} className="btn-ghost py-2 text-xs">Batal</button>
        </form>
      ) : (
        <button onClick={() => setAdding(true)} className="btn-secondary mt-2.5 w-full py-2 text-xs">
          <Plus className="h-3.5 w-3.5" /> Tambah Donatur / Penyerahan
        </button>
      )}

      {editFor && (
        <DonorEditSheet
          key={editFor.id}
          open={editFor != null}
          onClose={() => setEditFor(null)}
          fulfillment={editFor}
          item={item}
          items={siblingItems.length > 0 ? siblingItems : [{ id: item.id, name: item.name, unit: item.unit }]}
        />
      )}
    </div>
  );
}

function Field({ label, value, strong = false, hint }: { label: string; value: string; strong?: boolean; hint?: string }) {
  const [showHint, setShowHint] = useState(false);
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-bold uppercase tracking-wide text-stone-400">
        {hint ? (
          <button
            type="button"
            onClick={() => setShowHint((v) => !v)}
            title={hint}
            aria-expanded={showHint}
            aria-label={`${label} — ${hint}. Ketuk untuk melihat keterangan.`}
            className="cursor-help uppercase underline decoration-dotted decoration-from-font underline-offset-2"
          >
            {label}
          </button>
        ) : label}
        {hint && showHint && <span className="ml-1 font-semibold normal-case tracking-normal text-stone-400">({hint})</span>}
      </dt>
      <dd className={strong ? "font-extrabold text-emerald-700" : "font-semibold text-ink"}>{value}</dd>
    </div>
  );
}

function shortDateTime(s: string): string {
  const d = new Date(s.includes("T") ? s : s.replace(" ", "T") + "Z");
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) +
    " " + d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}
