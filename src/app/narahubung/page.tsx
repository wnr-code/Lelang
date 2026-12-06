import Link from "next/link";
import { ArrowLeft, Contact } from "lucide-react";
import { PublicFooter } from "@/components/ui";
import { PublicHeader } from "@/components/public-header";
import { ContactDirectory } from "@/components/contact-directory";
import { CONTACT_SECTION_TITLE } from "@/lib/contacts";
import { OrganicWaveDivider, ORGANIC_WAVE_COLORS } from "@/components/organic-wave-divider";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Narahubung",
  description:
    "Daftar narahubung Lelang Kebaikan Cigatas: Majelis Pusat Qurrotul Ain, Pengurus Korwil, dan penghubung wilayah Ciamis, Garut, serta Tasik Cineam.",
};

/**
 * Halaman Narahubung tersendiri (dipisah dari Tentang).
 * Di Tentang hanya ada tombol yang membuka bottom sheet; halaman ini versi lengkapnya.
 */
export default function NarahubungPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-10">
        <Link href="/tentang" className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-stone-400 hover:text-emerald-700">
          <ArrowLeft className="h-3.5 w-3.5" /> Tentang
        </Link>

        <section className="card mt-3 overflow-hidden">
          <div className="banner-grad text-white">
            <div className="px-5 pb-2 pt-5">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-emerald-100">
                <Contact className="h-3.5 w-3.5" /> {CONTACT_SECTION_TITLE}
              </p>
              <h1 className="mt-1 text-2xl font-extrabold">Narahubung Cigatas</h1>
              <p className="mt-1.5 text-[13px] leading-relaxed text-emerald-50">
                Majelis Pusat Qurrotul Ain, Pengurus Korwil Cigatas, dan penghubung tiap wilayah.
                Setiap narahubung punya tombol WhatsApp sendiri.
              </p>
            </div>
            <OrganicWaveDivider
              variant="calm"
              size="sm"
              color={ORGANIC_WAVE_COLORS.page}
            />
          </div>
        </section>

        <div className="mt-6">
          <ContactDirectory />
        </div>
      </main>
      <PublicFooter contact={false} />
    </div>
  );
}
