import Link from "next/link";
import { Users, PackageCheck, HandHeart, CalendarCheck, ChevronRight } from "lucide-react";
import type { PublicImpact } from "@/lib/public-impact";
import { InfoHint } from "./info-hint";

/**
 * Angka kebaikan bersama di beranda publik.
 *
 * Data ini sebelumnya hanya terlihat oleh panitia di dasbor. Tidak memuat nama,
 * nomor WhatsApp maupun jumlah uang — hanya jumlah, jadi aman untuk publik.
 * Sumbernya satu helper (tallyPublicImpact) yang memakai status item yang sama
 * dengan halaman kegiatan, supaya angka beranda tidak berbeda dengan Lelang Live.
 */
export function PublicImpactStrip({ impact, recapHref }: { impact: PublicImpact; recapHref: string }) {
  if (impact.items === 0) return null;

  const tiles = [
    { icon: Users, value: impact.donors, label: "Orang membantu", tile: "bg-emerald-50", ic: "text-emerald-700" },
    { icon: PackageCheck, value: impact.fulfilled, label: "Kebutuhan terpenuhi", tile: "bg-amber-50", ic: "text-amber-600" },
    { icon: HandHeart, value: impact.received, label: "Bantuan diterima", tile: "bg-emerald-50", ic: "text-emerald-700" },
    { icon: CalendarCheck, value: impact.events, label: "Kegiatan", tile: "bg-sky-50", ic: "text-sky-600" },
  ];

  return (
    <section className="mt-7 px-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <h2 className="text-[15px] font-extrabold text-ink">Kebaikan Bersama</h2>
          <InfoHint title="Tentang Angka Kebaikan Bersama">
            <p>
              Angka ini dihitung dari bantuan barang dan tenaga yang sudah diterima untuk{" "}
              <b>{impact.items} kebutuhan</b>. Satu orang yang membantu beberapa kebutuhan tetap
              dihitung satu orang.
            </p>
            <p>
              Angka ini bukan jumlah uang dan bukan peringkat orang yang paling banyak memberi.
              Infaq Dana tersedia di halaman tersendiri.
            </p>
          </InfoHint>
        </div>
        <Link href={recapHref} className="inline-flex items-center gap-0.5 text-[12px] font-bold text-emerald-700">
          Pilih rekap <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className={`rounded-[20px] ${t.tile} px-3 py-3.5 text-center ring-1 ring-emerald-900/5`}>
            <t.icon className={`mx-auto h-6 w-6 ${t.ic}`} strokeWidth={2} />
            <p className="mt-1.5 text-[24px] font-extrabold leading-tight text-ink tabular-nums">
              {t.value.toLocaleString("id-ID")}
            </p>
            <p className="text-[11px] font-bold text-ink/70">{t.label}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
