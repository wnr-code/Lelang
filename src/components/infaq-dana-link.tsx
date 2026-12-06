import Link from "next/link";
import { ArrowLeftRight, ChevronRight, HandCoins } from "lucide-react";

/** Pintu masuk jalur uang manual — sengaja berbeda dari kartu Ikut Lelang. */
export function InfaqDanaLinkCard({
  href,
  title = "Ingin membantu dengan dana?",
  description = "Infaq Dana melalui transfer manual, dicatat terpisah dari lelang barang & tenaga.",
}: {
  href: string;
  title?: string;
  description?: string;
}) {
  return (
    <Link
      href={href}
      className="press card flex items-center gap-3 px-4 py-3.5 transition hover:shadow-md active:scale-[0.99]"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
        <HandCoins className="h-5 w-5" strokeWidth={1.9} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-extrabold text-ink">{title}</span>
        <span className="mt-0.5 block text-[12px] leading-relaxed text-stone-500">{description}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-emerald-700" />
    </Link>
  );
}

/** Penanda pemisah di halaman lelang agar tidak dianggap nominal/penawaran. */
export function InfaqSeparationNote() {
  return (
    <p className="flex items-start gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-[12px] leading-relaxed text-emerald-900">
      <ArrowLeftRight className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
      <span>
        <b>Lelang</b> untuk komitmen barang/tenaga. <b>Infaq Dana</b> untuk transfer uang manual.
        Keduanya dicatat terpisah dan tidak saling menambah progres.
      </span>
    </p>
  );
}