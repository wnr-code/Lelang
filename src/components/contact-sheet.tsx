"use client";

import { useState } from "react";
import Link from "next/link";
import { Contact, ChevronRight, ArrowUpRight, Users } from "lucide-react";
import { BottomSheet } from "@/components/bottom-sheet";
import { ContactDirectory } from "@/components/contact-directory";
import { MAJELIS_PUSAT, PENGURUS_KORWIL, PENGHUBUNG_WILAYAH, CONTACT_SECTION_TITLE } from "@/lib/contacts";

const TOTAL =
  1 + PENGURUS_KORWIL.length + PENGHUBUNG_WILAYAH.reduce((a, g) => a + g.contacts.length, 0);

/**
 * Pintu masuk Informasi & Narahubung di halaman Tentang.
 * Direktori tidak lagi ditumpuk di Tentang — cukup satu tombol, isinya muncul
 * dari bawah sebagai bottom sheet. Halaman penuh tetap tersedia di /narahubung.
 */
export function ContactSheet() {
  const [open, setOpen] = useState(false);
  return (
    <section className="mb-8">
      <h2 className="text-xs font-extrabold uppercase tracking-widest text-stone-400">{CONTACT_SECTION_TITLE}</h2>
      <button
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="press mt-3 flex w-full items-center gap-3 rounded-[24px] bg-white px-4 py-4 text-left shadow-[0_6px_20px_rgba(7,91,53,0.09)] ring-1 ring-emerald-900/5 hover:bg-emerald-50/60"
      >
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-800 to-emerald-600 text-white shadow-[0_6px_16px_-4px_rgba(7,91,53,0.5)]">
          <Contact className="h-6 w-6" strokeWidth={2} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-extrabold leading-tight text-ink">Hubungi Narahubung</span>
          <span className="mt-0.5 flex items-center gap-1 text-[12px] font-semibold text-stone-500">
            <Users className="h-3.5 w-3.5 text-emerald-600" />
            {TOTAL} kontak · Majelis Pusat, Pengurus &amp; Wilayah
          </span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-emerald-600" />
      </button>
      <p className="mt-2 text-[11px] leading-relaxed text-stone-400">
        Ketuk tombol untuk melihat daftar narahubung beserta tombol WhatsApp masing-masing.
      </p>

      <BottomSheet open={open} onClose={() => setOpen(false)} title={CONTACT_SECTION_TITLE}>
        <ContactDirectory embedded />
        <Link
          href="/narahubung"
          onClick={() => setOpen(false)}
          className="btn-secondary mt-4 w-full py-2.5 text-xs"
        >
          <ArrowUpRight className="h-4 w-4" /> Buka halaman Narahubung
        </Link>
      </BottomSheet>
    </section>
  );
}
