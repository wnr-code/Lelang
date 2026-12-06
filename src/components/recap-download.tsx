"use client";

import { useState } from "react";
import { FileText, Download, Loader2, ShieldCheck, CheckCircle2 } from "lucide-react";
import { downloadFile } from "@/lib/client-download";
import { InfoHint } from "@/components/info-hint";
import { REPORT_SCOPE_LABEL, REPORT_SCOPE_DESC, type ReportScope } from "@/lib/item-status";

const SCOPES: ReportScope[] = ["all", "collected", "partial", "pending", "closed"];

/**
 * Unduh rekap publik ke PDF — tanpa login, seperti laporan di dashboard panitia.
 * Memakai endpoint /api/rekap/export yang hanya mengeluarkan data publik:
 * tanpa nomor WhatsApp, tanpa nominal uang, tanpa jejak audit internal.
 * Nama berkas mengikuti server (bertanggal WIB) supaya arsip tidak tertimpa.
 */
export function RecapDownload({ slug, eventTitle }: { slug: string; eventTitle: string }) {
  const [scope, setScope] = useState<ReportScope>("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  async function download() {
    if (busy) return;
    setBusy(true);
    setError("");
    setDone("");
    const res = await downloadFile(
      `/api/rekap/export?slug=${encodeURIComponent(slug)}&scope=${scope}`,
      `rekap-${slug}-${scope}.pdf`
    );
    if (res.ok) setDone(res.filename);
    else setError(res.error || "Gagal mengunduh PDF.");
    setBusy(false);
  }

  return (
    <section className="card mt-3 px-5 py-4">
      <div className="flex items-center gap-2">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-50 ring-1 ring-emerald-100">
          <FileText className="h-4 w-4 text-emerald-700" />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-1">
            <h2 className="text-sm font-extrabold text-ink">Unduh Rekap (PDF)</h2>
            <InfoHint title="Isi Berkas Rekap">
              <p>
                Rekap <b>{eventTitle}</b> memuat target, jumlah diterima, kekurangan, status, dan
                PJ tiap kebutuhan, lengkap dengan rincian donatur, penyerahan, dan kelebihan barang.
              </p>
            </InfoHint>
          </div>
          <p className="text-[11px] font-semibold text-stone-400">Bisa disimpan &amp; dibagikan ke jamaah</p>
        </div>
      </div>

      <p className="mt-3 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-stone-400">
        Isi laporan
        <InfoHint title="Pilihan Isi Laporan">
          <p><b>{REPORT_SCOPE_LABEL[scope]}:</b> {REPORT_SCOPE_DESC[scope]}</p>
          <p className="text-xs text-stone-400">
            Pilihan ini menentukan kebutuhan yang dicetak. Rincian donatur dan penyerahan mengikuti
            kebutuhan yang masuk pilihan tersebut.
          </p>
        </InfoHint>
      </p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {SCOPES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => { setScope(s); setDone(""); setError(""); }}
            disabled={busy}
            aria-pressed={scope === s}
            title={REPORT_SCOPE_DESC[s]}
            className={`rounded-full px-3 py-1.5 text-[12px] font-bold ring-1 transition active:scale-[0.96] disabled:opacity-50 ${
              scope === s ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-stone-500 ring-stone-200 hover:bg-emerald-50"
            }`}
          >
            {REPORT_SCOPE_LABEL[s]}
          </button>
        ))}
      </div>

      <button onClick={download} disabled={busy} className="btn-primary mt-3 w-full py-2.5 text-sm">
        {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Menyiapkan PDF…</> : <><Download className="h-4 w-4" /> Unduh PDF</>}
      </button>

      {error && (
        <p role="alert" className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-[12px] font-semibold text-rose-700 ring-1 ring-rose-100">
          {error}
        </p>
      )}
      {done && !error && (
        <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-[12px] font-semibold text-emerald-800 ring-1 ring-emerald-100">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 break-words">{done} siap. Bila tidak otomatis terunduh, periksa folder Unduhan perangkat Anda.</span>
        </p>
      )}

      <div className="mt-2.5 flex items-center gap-1.5 text-[11px] leading-relaxed text-stone-400">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
        <span>Tanpa login · waktu WIB · tanpa nomor WhatsApp dan nominal uang.</span>
        <InfoHint title="Privasi Berkas PDF">
          <p>
            PDF tidak memuat nomor WhatsApp anggota maupun nominal uang. Data yang dicetak adalah
            kebutuhan, penerimaan barang atau tenaga, donatur yang boleh ditampilkan, dan
            pemanfaatan kelebihan barang.
          </p>
          <p>Semua waktu ditulis dalam WIB.</p>
        </InfoHint>
      </div>
    </section>
  );
}
