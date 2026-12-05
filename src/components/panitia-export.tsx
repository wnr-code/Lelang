"use client";

import { useState } from "react";
import { FileSpreadsheet, FileText, Download, Loader2, ShieldCheck, CheckCircle2, Info } from "lucide-react";
import { downloadFile } from "@/lib/client-download";
import { REPORT_SCOPE_LABEL, REPORT_SCOPE_DESC, type ReportScope } from "@/lib/item-status";

const SCOPES: ReportScope[] = ["all", "collected", "partial", "pending", "closed"];

/**
 * Panel unduh laporan panitia.
 *
 * Cakupan memakai sumber yang sama dengan PDF/Excel (item-status), jadi tombol
 * dan isi berkas tidak mungkin berbeda. Unduhan lewat fetch + blob: halaman
 * tidak berpindah, ada spinner, dan galat (sesi habis, data kosong) terbaca.
 */
export function ExportPanel({ eventId, eventSlug }: { eventId: number; eventSlug?: string }) {
  const [scope, setScope] = useState<ReportScope>("all");
  const [busy, setBusy] = useState<"" | "pdf" | "xlsx">("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  async function download(format: "pdf" | "xlsx") {
    if (busy) return;
    setBusy(format);
    setError("");
    setDone("");
    const url = `/api/export?event=${eventId}&scope=${scope}&format=${format}`;
    const res = await downloadFile(url, `laporan-${eventSlug || eventId}-${scope}.${format}`);
    if (res.ok) setDone(res.filename);
    else setError(res.error || "Gagal mengunduh laporan.");
    setBusy("");
  }

  return (
    <section className="card px-5 py-4">
      <div className="flex items-center gap-2">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-50 ring-1 ring-emerald-100">
          <Download className="h-4 w-4 text-emerald-700" />
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-extrabold text-ink">Unduh Laporan</h2>
          <p className="text-[11px] font-semibold text-stone-400">PDF untuk dibagikan · Excel untuk diolah</p>
        </div>
      </div>

      <p className="mt-3 text-[11px] font-extrabold uppercase tracking-wide text-stone-400">Cakupan data</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {SCOPES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => { setScope(s); setDone(""); setError(""); }}
            disabled={busy !== ""}
            aria-pressed={scope === s}
            title={REPORT_SCOPE_DESC[s]}
            className={`rounded-full px-3 py-1.5 text-[12px] font-bold ring-1 transition active:scale-[0.96] disabled:opacity-50 ${
              scope === s
                ? "bg-emerald-700 text-white ring-emerald-700"
                : "bg-white text-stone-500 ring-stone-200 hover:bg-emerald-50"
            }`}
          >
            {REPORT_SCOPE_LABEL[s]}
          </button>
        ))}
      </div>
      <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-emerald-50/70 px-3 py-2 text-[11px] leading-relaxed text-emerald-900 ring-1 ring-emerald-100">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
        <span>{REPORT_SCOPE_DESC[scope]}</span>
      </p>

      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button onClick={() => download("pdf")} disabled={busy !== ""} className="btn-primary px-4 py-2.5 text-[13px]">
          {busy === "pdf" ? <><Loader2 className="h-4 w-4 animate-spin" /> Menyiapkan PDF…</> : <><FileText className="h-4 w-4" /> Unduh PDF</>}
        </button>
        <button onClick={() => download("xlsx")} disabled={busy !== ""} className="btn-secondary px-4 py-2.5 text-[13px]">
          {busy === "xlsx" ? <><Loader2 className="h-4 w-4 animate-spin" /> Menyiapkan Excel…</> : <><FileSpreadsheet className="h-4 w-4" /> Unduh Excel</>}
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-2.5 rounded-xl bg-rose-50 px-3 py-2 text-[12px] font-semibold text-rose-700 ring-1 ring-rose-100">
          {error}
        </p>
      )}
      {done && !error && (
        <p className="mt-2.5 flex items-start gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-[12px] font-semibold text-emerald-800 ring-1 ring-emerald-100">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 break-words">
            {done} siap. Bila tidak otomatis terunduh, periksa folder Unduhan perangkat Anda.
          </span>
        </p>
      )}

      <div className="mt-3 space-y-1 border-t border-stone-100 pt-2.5 text-[11px] leading-relaxed text-stone-400">
        <p>Isi berkas: rekap kebutuhan, rincian donatur &amp; penyerahan, kelebihan barang, dokumentasi, dan jejak audit.</p>
        <p className="flex items-start gap-1.5">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
          Semua waktu dalam WIB. Tanpa nomor WhatsApp anggota maupun nominal uang.
        </p>
      </div>
    </section>
  );
}
