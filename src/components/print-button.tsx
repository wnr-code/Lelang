"use client";

import { Printer } from "lucide-react";

/** Cetak rekap lewat dialog browser — tidak menambah dependensi atau layanan. */
export function PrintButton({ label = "Cetak / Simpan PDF" }: { label?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="btn-secondary px-4 py-2.5 text-xs print:hidden"
    >
      <Printer className="h-4 w-4" /> {label}
    </button>
  );
}
