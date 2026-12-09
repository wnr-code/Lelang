import { ExternalLink, Wifi } from "lucide-react";
import { FooterContact } from "@/components/footer-contact";

/** Sponsor resmi: aplikasi QuranKu di Google Play. */
export const SPONSOR_NAME = "QuranKu — Al-Quran Digital";
export const SPONSOR_URL = "https://play.google.com/store/apps/details?id=id.cgs.quranku";
export const FOOTER_TAGLINE = "Ulah Tinggal Angger";
export const FOOTER_TITLE = "Lelang Kebaikan Bersama";
export const FOOTER_YEAR = 2026;
/** Tagar pada baris terakhir footer, berdampingan dengan tautan sponsor. */
export const FOOTER_HASHTAG = "#TongEureunNgaji";

/**
 * Footer ringkas satu blok: tagline, kredit, lalu tagar #TongEureunNgaji
 * berdampingan dengan tautan sponsor.
 *
 * Menggantikan footer lama (kartu kaligrafi besar + grafis daun beranimasi +
 * baris tautan). Tautan navigasi tidak hilang fungsinya: Tentang, Narahubung,
 * Arsip, Lacak Bantuan, dan Panitia semuanya masih punya pintu masuk sendiri
 * di beranda, Tentang, dan Informasi.
 *
 * `pb-24` menyisakan ruang untuk navigasi melayang di HP agar teks tidak
 * tertutup; di layar lebar cukup `sm:pb-8`.
 *
 * `contact={false}` mematikan tombol Narahubung pada halaman yang sudah punya
 * pintunya sendiri, supaya tidak pernah ada dua pintu Narahubung sekaligus.
 */
export function SiteFooter({ contact = true }: { contact?: boolean } = {}) {
  return (
    <footer className="mt-10 pb-24 sm:pb-8">
      <div className="mx-auto max-w-3xl px-4">
        {contact && (
          <div className="mb-5">
            <FooterContact />
          </div>
        )}
        <div className="border-t border-emerald-900/10 pt-5 text-center">
          <p className="text-[13px] font-extrabold leading-snug text-emerald-800">
            {FOOTER_TAGLINE}
            <span className="mx-1.5 font-normal text-emerald-700/40">—</span>
            {FOOTER_TITLE}
          </p>

          <p className="mt-1.5 flex flex-wrap items-center justify-center gap-2 text-[11.5px] font-semibold">
            <span className="text-stone-400">Powered by Cigatas © {FOOTER_YEAR}</span>
            <span
              role="status"
              aria-label="Status layanan: online"
              className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-extrabold text-emerald-700 ring-1 ring-emerald-600/15"
            >
              <Wifi className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              Online
            </span>
          </p>

          <p className="mt-3 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-[11.5px] text-stone-400">
            <span className="font-bold text-emerald-700/80">{FOOTER_HASHTAG}</span>
            <a
              href={SPONSOR_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="press inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 font-bold text-emerald-700 ring-1 ring-emerald-600/15 transition hover:bg-emerald-100"
              title={`${SPONSOR_NAME} di Google Play`}
            >
              {SPONSOR_NAME}
              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
