"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

/** Salin nomor rekening tanpa membuat halaman Infaq Dana menjadi client penuh. */
export function CopyAccountButton({
  account,
  bankName,
}: {
  account: string;
  bankName: string;
}) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);

  async function copy() {
    setFailed(false);
    try {
      await navigator.clipboard.writeText(account);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setFailed(true);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={copy}
        className="press inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3.5 py-2 text-xs font-extrabold text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100"
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? "Tersalin" : `Salin rekening ${bankName}`}
      </button>
      {failed && (
        <span className="text-[11px] font-semibold text-amber-700">
          Tidak bisa menyalin otomatis. Tekan lama nomor rekening, lalu pilih Salin.
        </span>
      )}
    </span>
  );
}