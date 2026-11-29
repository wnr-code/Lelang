"use client";

import { useState } from "react";
import Link from "next/link";
import { Contact, ChevronRight, Users, ArrowUpRight } from "lucide-react";
import { BottomSheet } from "@/components/bottom-sheet";
import { ContactDirectory } from "@/components/contact-directory";
import { PENGURUS_KORWIL, PENGHUBUNG_WILAYAH, CONTACT_SECTION_TITLE } from "@/lib/contacts";

export const CONTACT_TOTAL =
  1 + PENGURUS_KORWIL.length + PENGHUBUNG_WILAYAH.reduce((a, g) => a + g.contacts.length, 0);

/**
 * Seksi "Informasi & Narahubung" di atas footer: judul + tombol. Isi daftar
 * kontak muncul dari bawah ke atas sebagai bottom sheet, jadi halaman tidak
 * bertambah panjang.
 *
 * Anti-dobel: halaman yang sudah punya pintu Narahubung sendiri (/tentang punya
 * ContactSheet, /narahubung punya direktori penuh) mematikan tombol ini lewat
 * `PublicFooter contact={false}`. Penentuan dilakukan di server sehingga tidak
 * ada kedipan tombol ganda saat hidrasi.
 */
export function FooterContact() {
  const [open, setOpen] = useState(false);

  return (
    <section aria-labelledby="narahubung-footer-title">
      <h2
        id="narahubung-footer-title"
        className="mb-2.5 text-center text-[11.5px] font-extrabold uppercase tracking-widest text-stone-400"
      >
        {CONTACT_SECTION_TITLE}
      </h2>
      <button
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="press flex w-full items-center gap-3 rounded-[22px] bg-white px-4 py-3.5 text-left shadow-[0_6px_20px_rgba(7,91,53,0.09)] ring-1 ring-emerald-900/5 transition hover:bg-emerald-50/60"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-800 to-emerald-600 text-white shadow-[0_6px_16px_-4px_rgba(7,91,53,0.5)]">
          <Contact className="h-5 w-5" strokeWidth={2} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14.5px] font-extrabold leading-tight text-ink">Hubungi Narahubung</span>
          <span className="mt-0.5 flex items-center gap-1 text-[11.5px] font-semibold text-stone-500">
            <Users className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            {CONTACT_TOTAL} kontak · Majelis Pusat, Pengurus &amp; Wilayah
          </span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-emerald-600" />
      </button>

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
