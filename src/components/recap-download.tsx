"use client";

import { useState } from "react";
import { FileText, Download, Loader2, ShieldCheck } from "lucide-react";

type Scope = "all" | "collected" | "pending";

const SCOPES: Array<{ value: Scope; label: string }> = [
  { value: "all", label: "Semua" },
  { value: "collected", label: "Sudah Terkumpul" },
  { value: "pending", label: "Belum Terkumpul" },
];

/**
 * Unduh rekap publik ke PDF — tanpa login, seperti laporan di dashboard panitia.
 * Memakai endpoint /api/rekap/export yang hanya mengeluarkan data publik.
 */
export function RecapDownload({ slug, eventTitle }: { slug: string; eventTitle: string }) {
  const [scope, setScope] = useState<Scope>("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function download() {
    setBusy(true);
    setError("");
    setDone(false);
    try {
      const res = await fetch(`/api/rekap/export?slug=${encodeURIComponent(slug)}&scope=${scope}`);
      if (!res.ok) {
        let msg = "Gagal mengunduh PDF. Coba lagi sebentar.";
        try {
          const j = await res.json();
          if (j?.error) msg = String(j.error);
        } catch {}
        setError(msg);
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `rekap-${slug}-${scope}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      // Beri jeda agar unduhan mulai sebelum object URL dilepas (Safari/Android).
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setDone(true);
    } catch {
      setError("Koneksi bermasalah. Periksa internet lalu coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card mt-3 px-5 py-4">
      <div className="flex items-center gap-2">
        <FileText className="h-4 w-4 text-emerald-600" />
        <h2 className="text-sm font-extrabold text-ink">Unduh Rekap (PDF)</h2>
      </div>
      <p className="mt-1 text-[12px] leading-relaxed text-stone-500">
        Simpan atau bagikan rekap <b>{eventTitle}</b> sebagai PDF — berisi target, terkumpul, kekurangan, status,
        dan PJ (Penanggung Jawab) tiap kebutuhan.
      </p>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {SCOPES.map((s) => (
          <button
            key={s.value}
            onClick={() => { setScope(s.value); setDone(false); }}
            disabled={busy}
            className={`rounded-lg px-3 py-1.5 text-[12px] font-bold ring-1 transition ${
              scope === s.value ? "bg-emerald-600 text-white ring-emerald-600" : "bg-white text-stone-500 ring-stone-200 hover:bg-emerald-50"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <button onClick={download} disabled={busy} className="btn-primary mt-3 w-full py-2.5 text-sm">
        {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Menyiapkan PDF…</> : <><Download className="h-4 w-4" /> Unduh PDF</>}
      </button>

      {error && <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-[12px] font-semibold text-rose-600">{error}</p>}
      {done && !error && (
        <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-[12px] font-semibold text-emerald-800">
          PDF siap. Bila tidak otomatis terunduh, periksa folder Unduhan di perangkat Anda.
        </p>
      )}

      <p className="mt-2.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-stone-400">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
        Tanpa login. PDF tidak memuat nomor WhatsApp anggota maupun nominal uang.
      </p>
    </section>
  );
}
