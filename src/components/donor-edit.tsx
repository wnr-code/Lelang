"use client";

import { useState } from "react";
import { Loader2, Pencil, Save, Info, AlertTriangle } from "lucide-react";
import { BottomSheet } from "./bottom-sheet";
import { useAction } from "./use-action";
import { updateFulfillmentAction, updateSubmissionAction } from "@/lib/actions";
import { UNIT_OPTIONS, type FulfillmentWithContact, type ItemWithStatus } from "@/lib/types";
import { PUBLIC_VISIBILITY_LABEL, publicVisibilityOf } from "@/lib/public-name";

/**
 * Sunting data donatur atas nama donatur.
 *
 * Dibuka dari tombol "Edit" pada baris donatur (panel Barang & Patungan) atau
 * dari kartu pengajuan. Isi form muncul dari bawah supaya panel tetap ringkas.
 * Semua aturan sinkronisasi ditegakkan di server — form ini hanya mengirim data.
 */

function FieldLabel({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="text-[11.5px] font-bold uppercase tracking-wide text-stone-400">{children}</span>
      {hint && <span className="mt-0.5 block text-[11px] font-semibold normal-case text-stone-400">{hint}</span>}
    </label>
  );
}

function PublicVisibilitySummary({ showPublic, publicName }: { showPublic: boolean | number; publicName: string }) {
  const visibility = publicVisibilityOf(showPublic, publicName);
  return (
    <div className="rounded-xl bg-emerald-50/70 px-3 py-2.5 ring-1 ring-emerald-100">
      <p className="text-[11.5px] font-bold uppercase tracking-wide text-emerald-800">Nama pada catatan publik</p>
      <p className="mt-1 text-sm font-extrabold text-ink">{PUBLIC_VISIBILITY_LABEL[visibility]}</p>
      <p className="mt-0.5 text-[11px] leading-relaxed text-stone-500">
        Pilihan saat catatan dibuat tetap dipertahankan ketika nama diedit, agar izin tampil/tanpa nama tidak berubah tanpa sengaja.
      </p>
    </div>
  );
}

function SheetActions({ busy, onCancel, onSave }: { busy: boolean; onCancel: () => void; onSave: () => void }) {
  return (
    <div className="mt-4 flex gap-2">
      <button type="button" onClick={onSave} disabled={busy} className="btn-primary flex-1 justify-center py-2.5 text-sm">
        {busy ? <><Loader2 className="h-4 w-4 animate-spin-smooth" /> Menyimpan…</> : <><Save className="h-4 w-4" /> Simpan Perubahan</>}
      </button>
      <button type="button" onClick={onCancel} disabled={busy} className="btn-ghost px-4 py-2.5 text-sm">Batal</button>
    </div>
  );
}

/** Edit satu catatan donatur: nama, jumlah, keterangan, catatan, kontak, pindah kebutuhan. */
export function DonorEditSheet({
  open, onClose, fulfillment, item, items,
}: {
  open: boolean;
  onClose: () => void;
  fulfillment: FulfillmentWithContact;
  item: ItemWithStatus;
  /** Kebutuhan lain pada kegiatan yang sama — tujuan pindah. */
  items: Array<{ id: number; name: string; unit: string }>;
}) {
  const f = fulfillment;
  const received = f.received === 1;
  const hasSubmission = f.submission_id != null;
  const { error, run, isBusy } = useAction();
  const [form, setForm] = useState({
    person_name: f.person_name,
    qty: f.qty == null ? "" : String(f.qty),
    qty_label: f.qty_label,
    note: f.note,
    contact: f.contact,
    item_id: String(f.item_id),
  });
  const selectedItem = items.find((i) => i.id === Number(form.item_id)) ?? item;
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((s) => ({ ...s, [k]: e.target.value }));

  function save() {
    const fd = new FormData();
    fd.set("id", String(f.id));
    for (const [k, v] of Object.entries(form)) fd.set(k, v);
    run(() => updateFulfillmentAction(null, fd), onClose, "save");
  }

  return (
    <BottomSheet open={open} onClose={onClose} title={`Edit Penyerahan — ${item.name}`}>
      <p className="text-[12px] leading-relaxed text-stone-500">
        Ini mengedit catatan penyerahan panitia, bukan pengajuan awal. Perubahan nama/jumlah dicatat di riwayat.
      </p>
      <div className="mt-3">
        <PublicVisibilitySummary showPublic={f.show_public} publicName={f.public_name} />
      </div>

      {received ? (
        <p className="mt-2.5 flex items-start gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-[11.5px] font-bold leading-relaxed text-emerald-800 ring-1 ring-emerald-200">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Sudah diterima fisik. Jumlah di sini adalah jumlah terverifikasi dan langsung mengubah progres; janji awal tidak ditimpa.
        </p>
      ) : (
        <p className="mt-2.5 flex items-start gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-[11.5px] font-bold leading-relaxed text-amber-800 ring-1 ring-amber-200">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Belum diterima fisik. Menyimpan tidak menandai penerimaan; bila terhubung ke pengajuan, nama/jumlah masih satu kesediaan dan ikut diselaraskan.
        </p>
      )}
      {f.is_pic === 1 && (
        <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-[11.5px] font-bold leading-relaxed text-amber-800 ring-1 ring-amber-200">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Donatur ini PJ. Bila dipindah ke kebutuhan lain, status PJ dilepas agar kebutuhan tujuan tidak punya dua PJ.
        </p>
      )}

      <div className="mt-3 space-y-3">
        <div>
          <FieldLabel>Nama donatur</FieldLabel>
          <input value={form.person_name} onChange={set("person_name")} maxLength={80} className="input mt-1 py-2.5 text-sm" placeholder="Nama Ikhwan/Akhwat" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <FieldLabel>{received ? "Jumlah diterima" : "Jumlah kesediaan"}</FieldLabel>
            <input value={form.qty} onChange={set("qty")} inputMode="decimal" className="input mt-1 py-2.5 text-sm" placeholder={selectedItem.unit ? `Angka (${selectedItem.unit})` : "Angka"} />
          </div>
          <div>
            <FieldLabel>Keterangan jumlah</FieldLabel>
            <input value={form.qty_label} onChange={set("qty_label")} maxLength={80} className="input mt-1 py-2.5 text-sm" placeholder="mis. 1 Pak Esse" />
          </div>
        </div>
        <p className="-mt-1 text-[11px] leading-relaxed text-stone-400">
          Boleh tanpa angka bila keterangannya jelas (mis. &quot;Team Randegan&quot;, &quot;Secukupnya&quot;). Bila keterangan kosong, jumlah yang dipakai.
        </p>
        <div>
          <FieldLabel>Kebutuhan</FieldLabel>
          <select value={form.item_id} onChange={set("item_id")} className="input mt-1 py-2.5 text-sm">
            {items.map((i) => (
              <option key={i.id} value={i.id}>{i.name}{i.unit ? ` · ${i.unit}` : ""}</option>
            ))}
          </select>
          {selectedItem.id !== item.id && (
            <p className="mt-1 text-[11px] font-semibold leading-relaxed text-amber-700">
              Satuan acuan berubah ke {selectedItem.unit || "tanpa satuan"}; angka tidak dikonversi otomatis. Periksa kembali jumlah dan keterangannya.
            </p>
          )}
        </div>
        <div className="rounded-xl bg-stone-50 px-3 py-2.5">
          <FieldLabel>Barang dari Infaq Dana?</FieldLabel>
          <p className="mt-1 text-sm font-bold text-ink">
            {f.cash_allocation_id ? "Ya — tertaut ke alokasi" : "Tidak — bantuan langsung"}
          </p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-stone-500">
            Ini status tautan yang sudah tercatat. Edit ini tidak mengubah buku uang; bila tautannya keliru, gunakan aksi “Lepas dana” pada kartu.
          </p>
        </div>
        {hasSubmission ? (
          <div>
            <FieldLabel hint="Hanya untuk panitia — boleh kosong bila belum diketahui.">Nomor WhatsApp</FieldLabel>
            <input value={form.contact} onChange={set("contact")} maxLength={80} inputMode="tel" className="input mt-1 py-2.5 text-sm" placeholder="0812xxxx" />
          </div>
        ) : (
          <p className="rounded-xl bg-stone-50 px-3 py-2 text-[11px] leading-relaxed text-stone-500">
            Catatan ini ditambahkan manual, tidak terhubung ke pengajuan anggota; karena itu nomor WhatsApp tidak tersedia di sini.
          </p>
        )}
        <div>
          <FieldLabel>Catatan panitia</FieldLabel>
          <textarea value={form.note} onChange={set("note")} maxLength={1000} rows={3} className="input mt-1 resize-none py-2.5 text-sm" placeholder="mis. diantar 10 Des, dititipkan di masjid" />
        </div>
      </div>

      {error && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-[12px] font-semibold text-rose-600">{error}</p>}
      <SheetActions busy={isBusy("save")} onCancel={onClose} onSave={save} />
    </BottomSheet>
  );
}

/** Edit pengajuan anggota atas nama donatur. */
export function SubmissionEditSheet({
  open, onClose, sub,
}: {
  open: boolean;
  onClose: () => void;
  sub: {
    id: number; nickname: string; qty: number | null; qty_label: string; unit: string;
    availability: string; message: string; contact: string; item_name: string; item_kind?: string;
    public_name?: string; show_public?: number; status: string;
  };
}) {
  const isTenaga = sub.item_kind === "tenaga";
  const alreadyReceived = sub.status === "done";
  const { error, run, isBusy } = useAction();
  const [form, setForm] = useState({
    nickname: sub.nickname,
    qty: sub.qty == null ? "" : String(sub.qty),
    qty_label: sub.qty_label,
    unit: sub.unit,
    availability: sub.availability,
    message: sub.message,
    contact: sub.contact,
  });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((s) => ({ ...s, [k]: e.target.value }));

  function save() {
    const fd = new FormData();
    fd.set("id", String(sub.id));
    for (const [k, v] of Object.entries(form)) fd.set(k, v);
    run(() => updateSubmissionAction(null, fd), onClose, "save");
  }

  return (
    <BottomSheet open={open} onClose={onClose} title={`Edit Pengajuan — ${sub.item_name}`}>
      <p className="text-[12px] leading-relaxed text-stone-500">
        Ini mengedit kesediaan awal anggota. Kolom tambahan hanya muncul bila relevan (misalnya waktu untuk bantuan tenaga).
      </p>
      <div className="mt-3">
        <PublicVisibilitySummary showPublic={sub.show_public ?? 1} publicName={sub.public_name ?? sub.nickname} />
      </div>
      {alreadyReceived ? (
        <p className="mt-2.5 flex items-start gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-[11.5px] font-bold leading-relaxed text-emerald-800 ring-1 ring-emerald-200">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Sudah diterima fisik. Di sini hanya jumlah janji awal yang berubah — jumlah terverifikasi di panel Barang &amp; Patungan tetap.
        </p>
      ) : (
        <p className="mt-2.5 flex items-start gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-[11.5px] font-bold leading-relaxed text-amber-800 ring-1 ring-amber-200">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Mengubah kesediaan tidak berarti bantuan sudah diterima. Tandai penerimaan secara terpisah di panel Barang &amp; Patungan.
        </p>
      )}

      <div className="mt-3 space-y-3">
        <div>
          <FieldLabel>Nama donatur</FieldLabel>
          <input value={form.nickname} onChange={set("nickname")} maxLength={80} className="input mt-1 py-2.5 text-sm" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <FieldLabel>{alreadyReceived ? "Jumlah janji awal" : "Jumlah kesediaan"}</FieldLabel>
            <input value={form.qty} onChange={set("qty")} inputMode="decimal" className="input mt-1 py-2.5 text-sm" placeholder="Angka" />
          </div>
          <div>
            <FieldLabel>Satuan janji</FieldLabel>
            <input value={form.unit} onChange={set("unit")} maxLength={30} list="unit-edit-options" className="input mt-1 py-2.5 text-sm" placeholder="Kg / Dus / Pcs" />
            <datalist id="unit-edit-options">
              {UNIT_OPTIONS.map((u) => <option key={u} value={u} />)}
            </datalist>
          </div>
        </div>
        <div>
          <FieldLabel>Keterangan jumlah</FieldLabel>
          <input value={form.qty_label} onChange={set("qty_label")} maxLength={80} className="input mt-1 py-2.5 text-sm" placeholder="mis. 2 karung / Secukupnya" />
        </div>
        {isTenaga && (
          <div>
            <FieldLabel hint="Bantuan tenaga — waktu yang sudah ada jangan dikosongkan.">Waktu tersedia</FieldLabel>
            <input value={form.availability} onChange={set("availability")} maxLength={150} className="input mt-1 py-2.5 text-sm" placeholder="mis. Sabtu, 07.00–12.00 WIB" />
          </div>
        )}
        <div>
          <FieldLabel hint="Hanya untuk panitia — boleh kosong bila belum diketahui.">Nomor WhatsApp</FieldLabel>
          <input value={form.contact} onChange={set("contact")} maxLength={80} inputMode="tel" className="input mt-1 py-2.5 text-sm" placeholder="0812xxxx" />
        </div>
        <div>
          <FieldLabel>Pesan donatur</FieldLabel>
          <textarea value={form.message} onChange={set("message")} maxLength={2000} rows={3} className="input mt-1 resize-none py-2.5 text-sm" />
        </div>
      </div>

      {error && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-[12px] font-semibold text-rose-600">{error}</p>}
      <SheetActions busy={isBusy("save")} onCancel={onClose} onSave={save} />
    </BottomSheet>
  );
}

/** Tombol pemicu edit — dipakai di baris donatur maupun kartu pengajuan. */
export function EditTrigger({ onClick, label = "Edit" }: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="press inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11.5px] font-bold text-stone-500 hover:bg-emerald-50 hover:text-emerald-700"
      title="Sunting data donatur"
    >
      <Pencil className="h-3.5 w-3.5" /> {label}
    </button>
  );
}
