"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Pencil, Trash2, Megaphone, Check, Loader2, ExternalLink } from "lucide-react";
import { createAnnouncementAction, updateAnnouncementAction, deleteAnnouncementAction } from "@/lib/actions";
import type { AnnouncementRow } from "@/lib/types";
import { relativeTime } from "@/components/ui";
import { BottomSheet } from "@/components/bottom-sheet";
import { reportActionError } from "@/lib/action-error";
import { compressImageForUpload, MAX_UPLOAD_BYTES } from "@/lib/client-image";

function useAction() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const router = useRouter();
  function run(fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) {
    setError(""); setMessage("");
    startTransition(async () => {
      try {
        const res = await fn();
        if (!res.ok) setError(res.error || "Terjadi kesalahan.");
        else { setMessage(res.message || ""); router.refresh(); }
      } catch (e) {
        setError(reportActionError(e));
      }
    });
  }
  return { pending, error, message, run };
}

type SheetState = { mode: "create" } | { mode: "edit"; row: AnnouncementRow } | null;

/**
 * Kelola Informasi & Pengumuman — halaman khusus, terpisah dari CRUD lelang.
 * Buat / Edit / Hapus dengan tombol yang selalu terlihat (ramah HP Android).
 */
export function InformationManager({ announcements }: { announcements: AnnouncementRow[] }) {
  const { pending, error, message, run } = useAction();
  const [sheet, setSheet] = useState<SheetState>(null);

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="min-w-0">
          <p className="text-sm font-extrabold text-ink">{announcements.length} informasi tersimpan</p>
          <p className="mt-0.5 text-[12px] text-stone-500">Semua langsung tampil di beranda & halaman Informasi publik.</p>
        </div>
        <button onClick={() => setSheet({ mode: "create" })} className="btn-primary px-4 py-2.5 text-xs">
          <Plus className="h-4 w-4" /> Buat Informasi
        </button>
      </div>

      {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600">{error}</p>}
      {message && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">{message}</p>}

      {announcements.length === 0 ? (
        <div className="card flex flex-col items-center gap-2 px-6 py-10 text-center">
          <Megaphone className="h-9 w-9 text-stone-300" />
          <p className="text-sm font-bold text-stone-600">Belum ada informasi</p>
          <p className="max-w-xs text-xs text-stone-400">Klik &quot;Buat Informasi&quot; untuk menulis pengumuman pertama bagi anggota.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {announcements.map((a) => (
            <div key={a.id} className="card px-5 py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-ink">{a.title || "Informasi"}</p>
                  <p className="mt-0.5 text-[11px] text-stone-400">Diperbarui {relativeTime(a.updated_at || a.created_at)}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    onClick={() => setSheet({ mode: "edit", row: a })}
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 transition hover:bg-emerald-100"
                    aria-label="Edit informasi"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    disabled={pending}
                    onClick={() => { if (confirm("Hapus informasi ini dari publik?")) run(() => deleteAnnouncementAction(a.id)); }}
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-50 text-rose-500 ring-1 ring-rose-200 transition hover:bg-rose-100"
                    aria-label="Hapus informasi"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <p className="mt-2 whitespace-pre-line text-[13px] leading-relaxed text-stone-600">{a.body}</p>
            </div>
          ))}
        </div>
      )}

      <a href="/informasi" target="_blank" className="btn-ghost px-0 text-xs text-emerald-700">
        <ExternalLink className="h-3.5 w-3.5" /> Pratinjau halaman Informasi publik
      </a>

      <InfoSheet sheet={sheet} onClose={() => setSheet(null)} />
    </div>
  );
}

/** Bottom sheet tulis/edit informasi (gaya Android). */
function InfoSheet({ sheet, onClose }: { sheet: SheetState; onClose: () => void }) {
  const { pending, error, run } = useAction();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState("");
  const [removeImage, setRemoveImage] = useState(false);
  const [urgent, setUrgent] = useState(false);

  useEffect(() => {
    if (!sheet) return;
    if (sheet.mode === "edit") { setTitle(sheet.row.title); setBody(sheet.row.body); }
    else { setTitle(""); setBody(""); }
    setImageFile(null); setImagePreview(""); setRemoveImage(false); setUrgent(false);
  }, [sheet]);

  const editing = sheet?.mode === "edit";
  const currentImage = sheet?.mode === "edit" ? sheet.row.image_path : "";
  const previewSrc = imagePreview || (!removeImage ? currentImage : "");

  return (
    <BottomSheet open={!!sheet} onClose={onClose} title={editing ? "Edit Informasi" : "Buat Informasi"}>
      {sheet && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData();
            fd.set("title", title);
            fd.set("body", body);
            if (sheet.mode === "edit") fd.set("id", String(sheet.row.id));
            else fd.set("urgent", urgent ? "1" : "0");
            run(async () => {
              if (imageFile) {
                const compressed = await compressImageForUpload(imageFile);
                if (compressed.size > MAX_UPLOAD_BYTES) {
                  return { ok: false as const, error: "Gambar masih lebih dari 5 MB setelah dikompres. Pilih gambar lebih kecil." };
                }
                fd.set("photo", compressed, compressed.name);
                fd.set("client_compressed", compressed !== imageFile ? "1" : "0");
              } else if (removeImage) {
                fd.set("remove_image", "1");
              }
              const r = sheet.mode === "edit"
                ? await updateAnnouncementAction(null, fd)
                : await createAnnouncementAction(null, fd);
              if (r.ok) onClose();
              return r;
            });
          }}
          className="space-y-3"
        >
          <div>
            <label className="label">Judul (opsional)</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              className="input py-2.5 text-sm"
              placeholder="mis. Rajaban & Haul Ummi"
            />
          </div>
          <div>
            <label className="label">Isi informasi</label>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={1000}
              rows={5}
              required
              className="input resize-y py-2.5 text-sm leading-relaxed"
              placeholder="Tulis pengumuman untuk anggota… (tampil di beranda & halaman Informasi publik)"
            />
            <p className="mt-1 text-right text-[11px] text-stone-400">{body.length}/1000</p>
          </div>
          {!editing && (
            <label className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11px] text-amber-900">
              <input
                type="checkbox"
                checked={urgent}
                onChange={(event) => setUrgent(event.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-amber-700"
              />
              <span>
                <span className="block font-extrabold">Pemberitahuan mendesak</span>
                <span className="mt-0.5 block leading-relaxed">Gunakan hanya bila perlu. Push dapat melewati jam tenang dan memakai voice pemberitahuan penting.</span>
              </span>
            </label>
          )}
          <div>
            <label className="label">Gambar ilustrasi (opsional)</label>
            {previewSrc && (
              <div className="mb-2 flex aspect-[16/9] items-center justify-center overflow-hidden rounded-xl bg-stone-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={previewSrc} alt="Pratinjau gambar informasi" className="h-full w-full object-contain" />
              </div>
            )}
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setImageFile(f);
                setImagePreview(f ? URL.createObjectURL(f) : "");
                setRemoveImage(false);
              }}
              className="block w-full text-xs text-stone-500 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-600 file:px-4 file:py-2 file:text-xs file:font-bold file:text-white hover:file:bg-emerald-700"
            />
            {editing && currentImage && !imageFile && (
              <label className="mt-1.5 flex items-center gap-2 text-[12px] text-stone-500">
                <input type="checkbox" checked={removeImage} onChange={(e) => setRemoveImage(e.target.checked)} /> Hapus gambar saat ini
              </label>
            )}
            <p className="mt-1 text-[11px] text-stone-400">Maks 5 MB, dikompres otomatis. Tampil di atas isi informasi.</p>
          </div>
          {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600">{error}</p>}
          <button type="submit" disabled={pending} className="btn-primary w-full py-3 text-sm">
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            {pending ? "Menyimpan..." : editing ? "Simpan Perubahan" : "Terbitkan Informasi"}
          </button>
          <p className="text-center text-[11px] text-stone-400">Terbit ke publik + notifikasi.</p>
        </form>
      )}
    </BottomSheet>
  );
}
