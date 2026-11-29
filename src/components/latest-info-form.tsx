"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2 } from "lucide-react";
import { setLatestInfoAction } from "@/lib/actions";
import { reportActionError } from "@/lib/action-error";
import { LATEST_INFO_MAX } from "@/lib/latest-info";

/** Tulis informasi/pengumuman terbaru yang langsung tampil ke publik (beranda & Informasi). */
export function LatestInfoForm({ initial }: { initial: string }) {
  const [text, setText] = useState(initial);
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const router = useRouter();

  function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg(""); setError("");
    const fd = new FormData();
    fd.set("text", text);
    startTransition(async () => {
      try {
        const r = await setLatestInfoAction(null, fd);
        if (r.ok) { setMsg(r.message || "Tersimpan."); router.refresh(); }
        else setError(r.error);
      } catch (e) {
        setError(reportActionError(e));
      }
    });
  }

  return (
    <form onSubmit={save} className="space-y-2.5">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={LATEST_INFO_MAX}
        rows={4}
        className="input resize-y py-2.5 text-sm leading-relaxed"
        placeholder="Tulis informasi / pengumuman terbaru untuk anggota… (tampil di beranda & halaman Informasi publik)"
      />
      <div className="flex items-center justify-between text-[11px] text-stone-400">
        <span>{text.length}/{LATEST_INFO_MAX}</span>
        <span>Kosongkan lalu simpan untuk menyembunyikan.</span>
      </div>
      {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600">{error}</p>}
      {msg && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">{msg}</p>}
      <button type="submit" disabled={pending} className="btn-primary w-full py-2.5 text-xs">
        {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
        {pending ? "Menyimpan..." : "Simpan & Tampilkan ke Publik"}
      </button>
    </form>
  );
}
