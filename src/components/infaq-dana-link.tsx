import Link from "next/link";
import { ArrowLeftRight, ChevronRight, HandCoins } from "lucide-react";
import { InfoHint } from "./info-hint";

/** Pintu masuk Infaq Dana — sengaja berbeda dari kartu Ikut Lelang. */
export function InfaqDanaLinkCard({
  href,
  title = "Ingin membantu dengan dana?",
  description = "Salurkan infaq melalui transfer bank dan konfirmasi dengan mudah.",
}: {
  href: string;
  title?: string;
  description?: string;
}) {
  return (
    <Link
      href={href}
      className="press card flex items-center gap-3 border border-amber-200/80 bg-amber-50 px-4 py-3.5 ring-amber-200/80 transition hover:bg-amber-100 hover:shadow-md active:scale-[0.99]"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
        <HandCoins className="h-5 w-5" strokeWidth={1.9} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-extrabold text-ink">{title}</span>
        <span className="mt-0.5 block text-[12px] leading-relaxed text-stone-500">{description}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-amber-700" />
    </Link>
  );
}

/** Penjelasan ringkas dua cara berbagi; rinciannya ada di balik ikon info. */
export function InfaqSeparationNote() {
  return (
    <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-[12px] leading-relaxed text-emerald-900">
      <ArrowLeftRight className="h-4 w-4 shrink-0 text-emerald-700" />
      <span className="min-w-0 flex-1">
        <b>Barang &amp; tenaga</b> lewat Lelang Kebaikan · <b>Uang</b> lewat Infaq Dana.
      </span>
      <InfoHint title="Dua Cara Berbagi">
        <p>
          <b>Lelang Kebaikan</b> untuk bantuan barang atau tenaga. <b>Infaq Dana</b> untuk
          berbagi dalam bentuk uang melalui transfer.
        </p>
        <p>Pilih cara yang paling memudahkan. Setiap kebaikan sama berarti.</p>
      </InfoHint>
    </div>
  );
}
