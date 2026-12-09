"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Plus, Pencil, Trash2, X, Check, RotateCcw, Search, Users, PackageCheck,
  ArrowUpDown, SlidersHorizontal, Package, AlertTriangle, Loader2,
} from "lucide-react";
import { addItemAction, updateItemAction, deleteItemAction, toggleItemOpenAction } from "@/lib/actions";
import {
  ITEM_CATEGORY_LABEL, ITEM_CATEGORY_ORDER, TENAGA_EXAMPLES,
  type ItemWithStatus, type ItemCategory,
} from "@/lib/types";
import { PjLabel } from "@/components/pj-label";
import { ItemStatusChip, CommitBar, ProgressBar } from "@/components/ui";
import { fmtQty, itemPercents } from "@/lib/item-status";
import { parseTargetQty, guessUnit } from "@/lib/qty";
import { useAction } from "@/components/use-action";

type SortKey = "panitia" | "nama" | "belum" | "progres";
type FilterKey = "semua" | ItemCategory;

const SORT_LABEL: Record<SortKey, string> = {
  panitia: "Urutan panitia",
  nama: "Nama A–Z",
  belum: "Belum terpenuhi dulu",
  progres: "Progres terendah",
};

/**
 * Panel Kelola Kebutuhan: pencarian, filter kategori, pengurutan, progres ganda
 * (komitmen vs diterima fisik), dan aksi edit/tutup/hapus dengan konfirmasi aman.
 */
export function EventItemsPanel({ eventId, items }: { eventId: number; items: ItemWithStatus[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterKey>("semua");
  const [sort, setSort] = useState<SortKey>("panitia");
  const [addPosition, setAddPosition] = useState<"top" | "bottom" | null>(null);

  const counts = useMemo(() => {
    const c: Record<FilterKey, number> = { semua: items.length, sembako: 0, barang: 0, tenaga: 0, lainnya: 0 };
    for (const i of items) c[i.category] = (c[i.category] ?? 0) + 1;
    return c;
  }, [items]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = items.filter((i) => {
      const matchQ = !q || i.name.toLowerCase().includes(q) || (i.note || "").toLowerCase().includes(q);
      const matchF = filter === "semua" || i.category === filter;
      return matchQ && matchF;
    });
    // Satu rumus dengan kartu publik & banner (dulu rumus ketiga di sini).
    const pct = (i: ItemWithStatus) => itemPercents(i).received;
    list = [...list].sort((a, b) => {
      if (sort === "nama") return a.name.localeCompare(b.name, "id");
      if (sort === "belum") return Number(a.status === "fulfilled") - Number(b.status === "fulfilled") || a.sort_order - b.sort_order;
      if (sort === "progres") return pct(a) - pct(b) || a.name.localeCompare(b.name, "id");
      return a.sort_order - b.sort_order || a.id - b.id;
    });
    return list;
  }, [items, query, filter, sort]);

  const fulfilled = items.filter((i) => i.status === "fulfilled").length;
  const closed = items.filter((i) => i.status === "closed").length;

  return (
    <div className="space-y-3">
      {addPosition === "top" ? (
        <AddItemForm eventId={eventId} onClose={() => setAddPosition(null)} />
      ) : addPosition === null ? (
        <AddItemButton onClick={() => setAddPosition("top")} />
      ) : null}

      {/* Ringkasan kegiatan */}
      <div className="card px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-extrabold uppercase tracking-widest text-stone-400">Ringkasan Kebutuhan</p>
          <span className="text-[12px] font-extrabold text-emerald-700">{fulfilled}/{items.length} terpenuhi</span>
        </div>
        <ProgressBar value={fulfilled} max={items.length} className="mt-2" />
        <div className={`mt-3 grid gap-2 text-center ${closed > 0 ? "grid-cols-4" : "grid-cols-3"}`}>
          <Stat label="Terpenuhi" value={fulfilled} tone="emerald" />
          <Stat label="Dalam proses" value={items.filter((i) => i.status === "process").length} tone="amber" />
          <Stat label="Dibuka" value={items.filter((i) => i.status === "open").length} tone="stone" />
          {/* Ditutup tanpa penerimaan — ditampilkan agar jumlah statistik = total item. */}
          {closed > 0 && <Stat label="Ditutup" value={closed} tone="stone" />}
        </div>
      </div>

      {/* Alat bantu: cari, filter, urutkan */}
      <div className="card px-4 py-3.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari kebutuhan… (mis. beras, parkir)"
            className="input py-2.5 pl-9 pr-9 text-sm"
            aria-label="Cari kebutuhan"
          />
          {query && (
            <button onClick={() => setQuery("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-stone-400 hover:bg-stone-100" aria-label="Bersihkan pencarian">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="no-scrollbar mt-2.5 flex gap-1.5 overflow-x-auto pb-0.5">
          {(["semua", ...ITEM_CATEGORY_ORDER] as FilterKey[]).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[12px] font-bold ring-1 transition ${
                filter === f ? "bg-emerald-600 text-white ring-emerald-600" : "bg-white text-stone-500 ring-stone-200 hover:bg-emerald-50"
              }`}
            >
              {f === "semua" ? "Semua" : ITEM_CATEGORY_LABEL[f]} <span className="opacity-70">{counts[f] ?? 0}</span>
            </button>
          ))}
        </div>

        <div className="mt-2.5 flex items-center gap-2">
          <ArrowUpDown className="h-3.5 w-3.5 shrink-0 text-stone-400" />
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            className="input py-1.5 text-[12px] font-bold"
            aria-label="Urutkan kebutuhan"
          >
            {(Object.keys(SORT_LABEL) as SortKey[]).map((k) => <option key={k} value={k}>{SORT_LABEL[k]}</option>)}
          </select>
          <span className="ml-auto shrink-0 text-[12px] font-bold text-stone-400">{visible.length} tampil</span>
        </div>
      </div>

      {/* Daftar kebutuhan */}
      <div className="space-y-2">
        {visible.map((item) => <ItemCard key={item.id} item={item} eventId={eventId} />)}
        {visible.length === 0 && (
          <div className="card px-5 py-8 text-center">
            <SlidersHorizontal className="mx-auto h-8 w-8 text-stone-300" />
            <p className="mt-2 text-sm font-bold text-ink">
              {items.length === 0 ? "Belum ada kebutuhan" : "Tidak ada yang cocok"}
            </p>
            <p className="mt-1 text-[12px] text-stone-400">
              {items.length === 0
                ? "Tambahkan barang/sembako atau kebutuhan tenaga lewat tombol di bawah."
                : "Coba ubah kata pencarian atau pilih kategori lain."}
            </p>
            {items.length > 0 && (
              <button onClick={() => { setQuery(""); setFilter("semua"); }} className="btn-secondary mt-3 px-4 py-2 text-xs">
                Tampilkan semua
              </button>
            )}
          </div>
        )}
      </div>

      {addPosition === "bottom" ? (
        <AddItemForm eventId={eventId} onClose={() => setAddPosition(null)} />
      ) : addPosition === null ? (
        <AddItemButton onClick={() => setAddPosition("bottom")} />
      ) : null}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone: "emerald" | "amber" | "stone" }) {
  const map = {
    emerald: "bg-emerald-50 text-emerald-800",
    amber: "bg-amber-50 text-amber-800",
    stone: "bg-stone-50 text-stone-600",
  }[tone];
  return (
    <div className={`rounded-xl px-2 py-2 ${map}`}>
      <p className="text-lg font-extrabold leading-none">{value}</p>
      <p className="mt-1 text-[11px] font-bold leading-tight opacity-80">{label}</p>
    </div>
  );
}

function ItemCard({ item, eventId }: { item: ItemWithStatus; eventId: number }) {
  const [editing, setEditing] = useState(false);
  const { error, run, isBusy } = useAction();
  const hasTarget = item.target_qty != null && item.target_qty > 0;
  const remaining = hasTarget ? Math.max(0, (item.target_qty as number) - item.received_qty) : null;

  function handleDelete() {
    const warns: string[] = [];
    if (item.delivery_count > 0) warns.push(`${item.delivery_count} catatan penyerahan`);
    if (item.submitted_count > 0) warns.push(`${item.submitted_count} pengajuan anggota`);
    const msg = warns.length
      ? `Hapus kebutuhan "${item.name}"?\n\nPERHATIAN: ${warns.join(" dan ")} pada item ini akan ikut terhapus permanen.\n\nJika ada catatan penyerahan tertaut ke Infaq Dana, lepas tautannya dengan alasan dari panel Barang terlebih dahulu.\n\nLanjutkan?`
      : `Hapus kebutuhan "${item.name}"?`;
    if (confirm(msg)) run(() => deleteItemAction(item.id), undefined, "del");
  }

  return (
    <div className="card px-4 py-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-extrabold leading-snug text-ink">{item.name}</p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <span className={`chip ${item.category === "tenaga" ? "bg-violet-100 text-violet-700" : item.category === "sembako" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
              {ITEM_CATEGORY_LABEL[item.category]}
            </span>
            <span className="text-[12px] font-bold text-stone-500">Target: {item.target_label}</span>
          </div>
        </div>
        <ItemStatusChip status={item.status} />
      </div>

      {/* Progres ganda: emas = komitmen, hijau = diterima fisik */}
      {hasTarget ? (
        <div className="mt-3">
          <CommitBar committed={item.committed_qty} received={item.received_qty} max={item.target_qty as number} />
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-bold">
            <span className="text-amber-600">Komitmen {fmtQty(item.committed_qty)}{item.unit ? ` ${item.unit}` : ""}</span>
            <span className="text-emerald-700">Diterima {item.received_label || "0"}</span>
            {remaining != null && remaining > 0 && (
              <span className="text-rose-500">Kurang {fmtQty(remaining)}{item.unit ? ` ${item.unit}` : ""}</span>
            )}
            {remaining === 0 && <span className="text-emerald-700">Sudah cukup</span>}
          </div>
        </div>
      ) : (
        <p className="mt-2 text-[12px] font-bold text-stone-500">
          Target tanpa angka · diterima {item.received_label || "0"}
        </p>
      )}

      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-stone-500">
        <span className="inline-flex items-center gap-1 font-bold">
          <Users className="h-3.5 w-3.5 text-emerald-600" /> {item.donor_count} donatur
        </span>
        <span>{item.submitted_count} pengajuan</span>
        <span>{item.approved_count} disetujui</span>
        {item.pic_name && <PjLabel name={item.pic_name} icon={false} className="font-bold text-emerald-700" />}
      </div>
      {item.note && <p className="mt-1.5 text-[12px] leading-relaxed text-stone-400">{item.note}</p>}

      {/* Aksi */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        <button onClick={() => setEditing((v) => !v)} className="btn-secondary px-2.5 py-1.5 text-[12px]" aria-expanded={editing}>
          <Pencil className="h-3.5 w-3.5" /> Edit
        </button>
        <button
          disabled={isBusy("toggle")}
          onClick={() => run(() => toggleItemOpenAction(item.id, !item.is_open), undefined, "toggle")}
          className="btn-ghost px-2.5 py-1.5 text-[12px]"
          title={item.is_open ? "Tandai terpenuhi & tutup dari lelang" : "Buka kembali agar bisa dilelang lagi"}
        >
          {isBusy("toggle") ? <><Loader2 className="h-3.5 w-3.5 animate-spin-smooth" /> Memproses…</> : item.is_open ? <><Check className="h-3.5 w-3.5 text-emerald-600" /> Tutup Kebutuhan</> : <><RotateCcw className="h-3.5 w-3.5" /> Buka Lagi</>}
        </button>
        <Link href={`/panitia/barang?event=${eventId}`} className="btn-ghost px-2.5 py-1.5 text-[12px]">
          <PackageCheck className="h-3.5 w-3.5" /> Donatur
        </Link>
        <button disabled={isBusy("del")} onClick={handleDelete} className="btn-ghost px-2.5 py-1.5 text-[12px] text-rose-500">
          {isBusy("del") ? <Loader2 className="h-3.5 w-3.5 animate-spin-smooth" /> : <Trash2 className="h-3.5 w-3.5" />} Hapus
        </button>
      </div>

      {item.is_open && item.status === "fulfilled" && (
        <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-[11px] font-semibold leading-relaxed text-emerald-800">
          <PackageCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Target sudah tercapai, tapi masih terbuka di lelang. Tekan “Tutup Kebutuhan” untuk menutupnya.
        </p>
      )}
      {!item.is_open && item.received_qty === 0 && (
        <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-[11px] font-semibold leading-relaxed text-amber-800">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Ditutup manual sebagai terpenuhi, meski belum ada barang diterima fisik.
        </p>
      )}

      {error && <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-[12px] font-semibold text-rose-600">{error}</p>}

      {editing && (
        <ItemForm
          mode="edit"
          initial={item}
          pending={isBusy("save")}
          onCancel={() => setEditing(false)}
          onSubmit={(fd) => { fd.set("id", String(item.id)); run(() => updateItemAction(null, fd), () => setEditing(false), "save"); }}
        />
      )}
    </div>
  );
}

/** Form tambah/edit kebutuhan dengan pratinjau target terbaca (mis. "1.000 Pcs" → 1000 Pcs). */
function ItemForm({
  mode, initial, pending, onSubmit, onCancel,
}: {
  mode: "add" | "edit";
  initial?: ItemWithStatus;
  pending: boolean;
  onSubmit: (fd: FormData) => void;
  onCancel: () => void;
}) {
  const [target, setTarget] = useState(initial?.target_label ?? "");
  const [unit, setUnit] = useState(initial?.unit ?? "");
  const [category, setCategory] = useState<ItemCategory>(initial?.category ?? "barang");
  const parsed = parseTargetQty(target);
  const effUnit = unit.trim() || guessUnit(target);
  const kindLocked = mode === "edit" && !!initial && (initial.delivery_count > 0 || initial.submitted_count > 0);
  const currentKindIsTenaga = initial?.kind === "tenaga";

  return (
    <form
      onSubmit={(e) => { e.preventDefault(); onSubmit(new FormData(e.currentTarget)); }}
      className={`mt-3 space-y-2.5 rounded-xl p-3 ring-1 ${mode === "add" ? "bg-emerald-50 ring-emerald-100" : "bg-stone-50 ring-stone-200"}`}
    >
      <div>
        <label className="label" htmlFor={`cat-${mode}-${initial?.id ?? "new"}`}>Kategori</label>
        <select id={`cat-${mode}-${initial?.id ?? "new"}`} name="category" value={category} onChange={(e) => setCategory(e.target.value as ItemCategory)} className="input py-2 text-xs">
          {ITEM_CATEGORY_ORDER.map((c) => (
            <option key={c} value={c} disabled={kindLocked && (c === "tenaga") !== currentKindIsTenaga}>{ITEM_CATEGORY_LABEL[c]}</option>
          ))}
        </select>
        {kindLocked && (
          <p className="mt-1 text-[11px] font-semibold leading-relaxed text-stone-500">
            Jenis barang/tenaga dikunci karena sudah ada pengajuan atau penyerahan; kategori lain pada jenis yang sama tetap bisa dipilih.
          </p>
        )}
      </div>
      <div>
        <label className="label" htmlFor={`name-${mode}-${initial?.id ?? "new"}`}>Nama kebutuhan</label>
        <input
          id={`name-${mode}-${initial?.id ?? "new"}`}
          name="name"
          defaultValue={initial?.name ?? ""}
          required
          maxLength={100}
          list={mode === "add" ? "contoh-kebutuhan" : undefined}
          className="input py-2 text-xs"
          placeholder={category === "tenaga" ? "mis. Juru Parkir" : "mis. Beras / Kopi"}
        />
        {mode === "add" && (
          <datalist id="contoh-kebutuhan">
            {TENAGA_EXAMPLES.map((t) => <option key={t} value={t} />)}
            <option value="Beras" /><option value="Gula Pasir" /><option value="Kopi Campur" /><option value="Mie Instan" />
            <option value="Air Mineral" /><option value="Snack Anak" /><option value="Tikar / Karpet" /><option value="Sound System & Mic" />
          </datalist>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="label" htmlFor={`target-${mode}-${initial?.id ?? "new"}`}>Target</label>
          <input
            id={`target-${mode}-${initial?.id ?? "new"}`}
            name="target_label"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            required
            maxLength={80}
            className="input py-2 text-xs"
            placeholder="mis. 40 Kg / 1.000 Pcs"
          />
        </div>
        <div>
          <label className="label" htmlFor={`unit-${mode}-${initial?.id ?? "new"}`}>Satuan</label>
          <input
            id={`unit-${mode}-${initial?.id ?? "new"}`}
            name="unit"
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            maxLength={30}
            className="input py-2 text-xs"
            placeholder="Kg / Dus / Orang"
          />
        </div>
      </div>
      <p className="rounded-lg bg-white/70 px-2.5 py-1.5 text-[11px] font-semibold leading-relaxed text-emerald-800">
        {parsed != null
          ? <>Target terbaca: <b>{fmtQty(parsed)}{effUnit ? ` ${effUnit}` : ""}</b> — dipakai untuk hitung progres & kekurangan.</>
          : <>Target tanpa angka (mis. “Secukupnya”) — progres dihitung dari status, bukan jumlah.</>}
      </p>
      <div>
        <label className="label" htmlFor={`note-${mode}-${initial?.id ?? "new"}`}>Catatan (opsional)</label>
        <textarea
          id={`note-${mode}-${initial?.id ?? "new"}`}
          name="note"
          defaultValue={initial?.note ?? ""}
          maxLength={1000}
          rows={2}
          className="input py-2 text-xs"
          placeholder="mis. ukuran / merek / jadwal"
        />
        <p className="mt-1 text-[11px] font-semibold text-stone-400">
          Tampil di kartu lelang sebagai chip <b>Catatan</b> yang bisa diketuk anggota.
        </p>
      </div>
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className="btn-primary flex-1 py-2 text-xs">
          {pending ? "Menyimpan..." : mode === "add" ? "Tambah Kebutuhan" : "Simpan Perubahan"}
        </button>
        <button type="button" onClick={onCancel} className="btn-ghost px-4 py-2 text-xs">Batal</button>
      </div>
    </form>
  );
}

function AddItemButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="btn-primary w-full py-3 text-sm">
      <Plus className="h-4 w-4" /> Tambah Kebutuhan
    </button>
  );
}

function AddItemForm({ eventId, onClose }: { eventId: number; onClose: () => void }) {
  const { error, run, isBusy } = useAction();

  return (
    <div className="card px-4 py-4">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-1.5 text-sm font-extrabold text-ink">
          <Package className="h-4 w-4 text-emerald-600" /> Kebutuhan Baru
        </p>
        <button type="button" onClick={onClose} className="btn-ghost px-2 py-1" aria-label="Tutup"><X className="h-4 w-4" /></button>
      </div>
      {error && <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-[12px] font-semibold text-rose-600">{error}</p>}
      <ItemForm
        mode="add"
        pending={isBusy("add")}
        onCancel={onClose}
        onSubmit={(fd) => { fd.set("event_id", String(eventId)); run(() => addItemAction(null, fd), onClose, "add"); }}
      />
    </div>
  );
}
