"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Ticket, Trash2, ArrowRight, Lightbulb, Package, ShieldCheck } from "lucide-react";
import { loadReceipts, removeReceipt, clearReceipts, type Receipt } from "@/lib/receipts";

/**
 * Daftar resi milik anggota di perangkat ini.
 * Kode aslinya tersimpan permanen di server; daftar ini salinan agar tidak hilang
 * setelah kartu sukses ditutup.
 */
export function MyReceipts() {
  const [list, setList] = useState<Receipt[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setList(loadReceipts());
    setReady(true);
  }, []);

  if (!ready) return null;

  if (list.length === 0) {
    return (
      <section className="card mt-3 px-5 py-4">
        <p className="flex items-center gap-2 text-sm font-extrabold text-ink">
          <Ticket className="h-4 w-4 text-emerald-600" /> Resi Saya
        </p>
        <p className="mt-1.5 text-[12px] leading-relaxed text-stone-500">
          Belum ada resi tersimpan di perangkat ini. Setiap kali kamu mengajukan bantuan atau usulan,
          kodenya otomatis tersimpan di sini supaya bisa dilacak lagi kapan saja.
        </p>
      </section>
    );
  }

  return (
    <section className="card mt-3 px-5 py-4">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-extrabold text-ink">
          <Ticket className="h-4 w-4 text-emerald-600" /> Resi Saya
          <span className="chip bg-emerald-100 text-emerald-800">{list.length}</span>
        </p>
        <button
          onClick={() => { if (confirm("Hapus semua resi dari perangkat ini? Kode di server tetap aman dan bisa dilacak bila kamu masih menyimpannya.")) { clearReceipts(); setList([]); } }}
          className="text-[11px] font-bold text-stone-400 hover:text-rose-500"
        >
          Bersihkan
        </button>
      </div>

      <div className="mt-2.5 space-y-1.5">
        {list.map((r) => (
          <div key={r.code} className="flex items-center gap-2 rounded-xl bg-stone-50 px-3 py-2.5">
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${r.kind === "usulan" ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700"}`}>
              {r.kind === "usulan" ? <Lightbulb className="h-4 w-4" /> : <Package className="h-4 w-4" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="break-words text-[13px] font-extrabold leading-tight text-ink">{r.itemName}</p>
              <p className="font-mono text-[11.5px] font-bold tracking-wider text-emerald-700">{r.code}</p>
            </div>
            <Link
              href={`/lacak/${encodeURIComponent(r.code)}`}
              className="press inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1.5 text-[11.5px] font-bold text-white hover:bg-emerald-700"
            >
              Lacak <ArrowRight className="h-3 w-3" />
            </Link>
            <button
              onClick={() => { removeReceipt(r.code); setList(loadReceipts()); }}
              className="press shrink-0 rounded-full p-1.5 text-stone-400 hover:bg-rose-50 hover:text-rose-500"
              aria-label={`Hapus resi ${r.code} dari perangkat`}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      <p className="mt-2.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-stone-400">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
        Daftar ini hanya ada di perangkat ini. Kode aslinya tersimpan permanen di server panitia,
        jadi tetap bisa dilacak lewat kolom di atas meski daftar ini dibersihkan.
      </p>
    </section>
  );
}
