"use client";

import { useState } from "react";
import { FileSpreadsheet, Loader2 } from "lucide-react";
import { downloadFile } from "@/lib/client-download";

export function CashRecapExcelButton({ scope }: { scope: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  async function download() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    setError(false);
    const fallback = `rekap-infaq-dana-${scope}.xlsx`;
    const result = await downloadFile(
      `/api/panitia/infaq-dana/rekap/export?event=${encodeURIComponent(scope)}`,
      fallback
    );
    setMessage(result.ok
      ? `${result.filename} siap diunduh.`
      : result.error || "Gagal menyiapkan Excel. Coba lagi.");
    setError(!result.ok);
    setBusy(false);
  }

  return (
    <div className="flex flex-col items-start gap-1 print:hidden">
      <button
        type="button"
        onClick={download}
        disabled={busy}
        className="btn-secondary px-4 py-2.5 text-xs disabled:cursor-wait disabled:opacity-60"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}
        {busy ? "Menyiapkan Excel…" : "Unduh Excel"}
      </button>
      {message && (
        <p role={error ? "alert" : "status"} className={`max-w-[240px] text-[10px] leading-relaxed ${error ? "text-rose-600" : "text-emerald-700"}`}>
          {message}
        </p>
      )}
    </div>
  );
}
