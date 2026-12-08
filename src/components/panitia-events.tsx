"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Pencil, Trash2, X, Check, ChevronDown, ChevronUp, Globe, EyeOff, Archive, RotateCcw, Link2, ClipboardList, Ban } from "lucide-react";
import { createEventAction, updateEventAction, setEventStatusAction } from "@/lib/actions";
import type { EventRow, ItemWithStatus } from "@/lib/types";
import { formatEventTime } from "@/lib/event-time";
import { EVENT_TYPE_OPTIONS, eventTypeLabel } from "@/lib/event-type";
import { formatDate } from "@/components/ui";
import { EventDangerZone } from "@/components/event-danger-zone";
import { reportActionError } from "@/lib/action-error";

function useAction() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const router = useRouter();
  function run(fn: () => Promise<{ ok: boolean; error?: string }>) {
    setError("");
    startTransition(async () => {
      try {
        const res = await fn();
        if (!res.ok) setError(res.error || "Terjadi kesalahan.");
        else router.refresh();
      } catch (e) {
        setError(reportActionError(e));
      }
    });
  }
  return { pending, error, run, setError };
}

export function CreateEventForm() {
  const [open, setOpen] = useState(false);
  const { pending, error, run } = useAction();

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="btn-primary">
        <Plus className="h-4 w-4" /> Buat Kegiatan Baru
      </button>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        run(() => createEventAction(null, fd).then((r) => { if (r.ok) setOpen(false); return r; }));
      }}
      className="card space-y-3 px-5 py-5"
    >
      <div className="flex items-center justify-between">
        <p className="text-sm font-extrabold text-ink">Kegiatan Baru</p>
        <button type="button" onClick={() => setOpen(false)} className="btn-ghost px-2 py-1"><X className="h-4 w-4" /></button>
      </div>
      <div>
        <label className="label">Nama kegiatan</label>
        <input name="title" required maxLength={150} placeholder="mis. Persiapan Acara Cigatas" className="input" />
      </div>
      <div>
        <label className="label">Jenis kegiatan</label>
        <select name="event_type" defaultValue="pengajian" className="input">
          {EVENT_TYPE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </div>
      <div>
        <label className="label">Deskripsi</label>
        <textarea name="description" maxLength={4000} rows={2} placeholder="Ajakan singkat untuk anggota" className="input resize-none" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label">Tanggal mulai</label>
          <input name="event_date" type="date" className="input" />
        </div>
        <div>
          <label className="label">Tanggal akhir</label>
          <input name="end_date" type="date" className="input" />
        </div>
        <div>
          <label className="label">Jam mulai (WIB)</label>
          <input name="event_time" type="time" defaultValue="19:00" className="input" />
        </div>
        <div>
          <label className="label">Lokasi</label>
          <input name="location" maxLength={150} placeholder="mis. Balai Warga" className="input" />
        </div>
      </div>
      <p className="text-[12px] leading-relaxed text-stone-400">Pengingat memakai tanggal dan jam mulai. Untuk kegiatan biasa, ucapan dikirim tengah malam WIB setelah tanggal akhir (kosong memakai tanggal mulai). Untuk Pembangunan/Renovasi, tanggal akhir hanya perkiraan; ucapan menunggu konfirmasi selesai dari panitia.</p>
      <label className="flex items-start gap-2 text-xs font-semibold text-stone-600">
        <input type="hidden" name="auto_thanks" value="off" />
        <input type="checkbox" name="auto_thanks" value="on" defaultChecked className="mt-0.5 accent-emerald-700" />
        <span>Aktifkan ucapan terima kasih otomatis</span>
      </label>
      {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600">{error}</p>}
      <button type="submit" disabled={pending} className="btn-primary w-full">{pending ? "Menyimpan..." : "Simpan sebagai Draft"}</button>
      <p className="text-[12px] text-stone-400">Draft belum terlihat publik. Aktifkan setelah kebutuhan siap.</p>
    </form>
  );
}

export function EventCard({ event, items, plannedEndPassed = false }: { event: EventRow; items: ItemWithStatus[]; plannedEndPassed?: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const { pending, error, run } = useAction();
  const fulfilled = items.filter((i) => i.status === "fulfilled").length;

  const statusChip = {
    draft: <span className="chip bg-stone-100 text-stone-500"><EyeOff className="h-3 w-3" /> Draft</span>,
    active: <span className="chip bg-emerald-100 text-emerald-800"><Globe className="h-3 w-3" /> Aktif</span>,
    completed: <span className="chip bg-sky-100 text-sky-800"><Archive className="h-3 w-3" /> Selesai</span>,
    archived: <span className="chip bg-stone-100 text-stone-600"><Archive className="h-3 w-3" /> Arsip</span>,
    cancelled: <span className="chip bg-rose-100 text-rose-700"><Ban className="h-3 w-3" /> Dibatalkan</span>,
  }[event.status];

  return (
    <div className="card overflow-hidden">
      <div className="px-5 py-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-extrabold text-ink">{event.title}</h3>
              <span className="chip bg-amber-50 text-amber-800">{eventTypeLabel(event.event_type)}</span>
              {statusChip}
            </div>
            <p className="mt-0.5 text-xs text-stone-400">{formatDate(event.event_date)}{event.end_date && event.end_date !== event.event_date ? ` – ${formatDate(event.end_date)}` : ""}{formatEventTime(event.event_time) ? ` · ${formatEventTime(event.event_time)}` : ""}{event.location ? ` · ${event.location}` : ""}</p>
          </div>
          <button onClick={() => setExpanded(!expanded)} className="btn-ghost shrink-0 px-2 py-1" aria-label="Detail">
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>
        <p className="mt-2 text-xs font-bold text-stone-500">{fulfilled}/{items.length} item terpenuhi{event.status === "draft" ? " · belum dipublikasikan" : ` · /kegiatan/${event.slug}`}</p>

        {plannedEndPassed && (
          <div role="status" className="mt-3 rounded-xl bg-amber-50 px-3 py-2.5 text-[12px] leading-relaxed text-amber-900 ring-1 ring-amber-200">
            <p className="font-extrabold">Tanggal akhir rencana sudah lewat</p>
            <p className="mt-0.5">Kegiatan tetap Aktif sampai panitia mengubah statusnya. Jika kegiatan masih berjalan, perbarui tanggal akhir; jika sudah selesai, gunakan tombol Tandai Selesai → Arsip.</p>
          </div>
        )}

        <div className="mt-3 flex flex-wrap gap-2">
          {event.status === "draft" && (
            <button disabled={pending} onClick={() => run(() => setEventStatusAction(event.id, "active"))} className="btn-primary px-3 py-1.5 text-xs">
              <Globe className="h-3.5 w-3.5" /> Aktifkan
            </button>
          )}
          {event.status === "active" && (
            <>
              <button
                disabled={pending}
                onClick={() => {
                  if (event.event_type === "pembangunan" && !window.confirm("Konfirmasi proyek pembangunan ini benar-benar selesai? Setelah dikonfirmasi, kegiatan masuk arsip dan ucapan otomatis dijadwalkan setelah tengah malam WIB berikutnya.")) return;
                  run(() => setEventStatusAction(event.id, "completed"));
                }}
                className="btn-secondary px-3 py-1.5 text-xs"
              >
                <Archive className="h-3.5 w-3.5" /> {event.event_type === "pembangunan" ? "Konfirmasi Proyek Selesai → Arsip" : "Tandai Selesai → Arsip"}
              </button>
              <button
                disabled={pending}
                onClick={() => { if (window.confirm("Batalkan kegiatan ini? Pengingat dan ucapan otomatis tidak akan dikirim.")) run(() => setEventStatusAction(event.id, "cancelled")); }}
                className="btn-danger px-3 py-1.5 text-xs"
              >
                <Ban className="h-3.5 w-3.5" /> Batalkan Acara
              </button>
            </>
          )}
          {(event.status === "completed" || event.status === "archived" || event.status === "cancelled") && (
            <button disabled={pending} onClick={() => run(() => setEventStatusAction(event.id, "active"))} className="btn-ghost px-3 py-1.5 text-xs">
              <RotateCcw className="h-3.5 w-3.5" /> Aktifkan Lagi
            </button>
          )}
          <button onClick={() => setEditing(!editing)} className="btn-ghost px-3 py-1.5 text-xs">
            <Pencil className="h-3.5 w-3.5" /> Edit
          </button>
          {event.status === "draft" ? (
            <span
              className="btn-ghost cursor-not-allowed px-3 py-1.5 text-xs opacity-50"
              title="Kegiatan masih draft — aktifkan dulu agar link publik bisa dibuka."
            >
              <Link2 className="h-3.5 w-3.5" /> Link Publik (draft)
            </span>
          ) : (
            <>
              <a href={`/kegiatan/${event.slug}`} target="_blank" rel="noopener noreferrer" className="btn-ghost px-3 py-1.5 text-xs">
                <Link2 className="h-3.5 w-3.5" /> Link Publik
              </a>
              <a href={`/rekap/${event.slug}`} target="_blank" rel="noopener noreferrer" className="btn-ghost px-3 py-1.5 text-xs">
                <ClipboardList className="h-3.5 w-3.5" /> Rekap
              </a>
            </>
          )}
          <button
            disabled={pending}
            onClick={() => setDeleting((v) => !v)}
            className="btn-danger px-3 py-1.5 text-xs"
            aria-expanded={deleting}
          >
            <Trash2 className="h-3.5 w-3.5" /> Hapus
          </button>
        </div>
        {error && <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600">{error}</p>}
        {deleting && (
          <div className="mt-3">
            <EventDangerZone event={event} onClose={() => setDeleting(false)} />
          </div>
        )}
      </div>

      {editing && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            fd.set("id", String(event.id));
            run(() => updateEventAction(null, fd).then((r) => { if (r.ok) setEditing(false); return r; }));
          }}
          className="space-y-3 border-t border-stone-100 bg-stone-50 px-5 py-4"
        >
          <div>
            <label className="label">Nama kegiatan</label>
            <input name="title" defaultValue={event.title} required maxLength={150} className="input" />
          </div>
          <div>
            <label className="label">Jenis kegiatan</label>
            <select name="event_type" defaultValue={event.event_type} className="input">
              {EVENT_TYPE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Deskripsi</label>
            <textarea name="description" defaultValue={event.description} maxLength={4000} rows={2} className="input resize-none" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Tanggal mulai</label>
              <input name="event_date" type="date" defaultValue={event.event_date || ""} className="input" />
            </div>
            <div>
              <label className="label">Tanggal akhir</label>
              <input name="end_date" type="date" defaultValue={event.end_date || ""} className="input" />
            </div>
            <div>
              <label className="label">Jam mulai (WIB)</label>
              <input name="event_time" type="time" defaultValue={event.event_time || ""} className="input" />
            </div>
            <div>
              <label className="label">Lokasi</label>
              <input name="location" defaultValue={event.location} maxLength={150} className="input" />
            </div>
          </div>
          <p className="text-[12px] leading-relaxed text-stone-400">Untuk Pembangunan/Renovasi, tanggal akhir hanya perkiraan; ucapan otomatis menunggu panitia mengonfirmasi proyek benar-benar selesai.</p>
          <label className="flex items-start gap-2 text-xs font-semibold text-stone-600">
            <input type="hidden" name="auto_thanks" value="off" />
            <input type="checkbox" name="auto_thanks" value="on" defaultChecked={event.auto_thanks !== 0} className="mt-0.5 accent-emerald-700" />
            <span>Aktifkan ucapan terima kasih otomatis</span>
          </label>
          <div className="flex gap-2">
            <button type="submit" disabled={pending} className="btn-primary px-4 py-2 text-xs"><Check className="h-3.5 w-3.5" /> Simpan</button>
            <button type="button" onClick={() => setEditing(false)} className="btn-ghost px-4 py-2 text-xs">Batal</button>
          </div>
        </form>
      )}

      {expanded && (
        <div className="border-t border-stone-100 px-5 py-4">
          <p className="mb-2 text-xs font-extrabold uppercase tracking-widest text-stone-400">Ringkasan Kebutuhan</p>
          <div className="flex flex-wrap gap-1.5">
            {items.slice(0, 8).map((item) => (
              <span key={item.id} className="chip bg-stone-50 text-stone-600 ring-1 ring-stone-100">
                {item.name} · {item.target_label}
              </span>
            ))}
            {items.length > 8 && <span className="chip bg-stone-50 text-stone-400">+{items.length - 8} lainnya</span>}
            {items.length === 0 && <span className="text-xs text-stone-400">Belum ada kebutuhan.</span>}
          </div>
          <a href={`/panitia/kebutuhan?event=${event.id}`} className="btn-secondary mt-3 w-full py-2 text-xs">
            Kelola Kebutuhan Kegiatan Ini
          </a>
        </div>
      )}
    </div>
  );
}
