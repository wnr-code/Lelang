import Image from "next/image";
import { Crown, MapPin, UserRound } from "lucide-react";
import {
  MAJELIS_PUSAT, PENGURUS_KORWIL, PENGHUBUNG_WILAYAH, contactWaLink, CONTACT_SECTION_TITLE, type Contact,
} from "@/lib/contacts";
import { OrganicWaveDivider, ORGANIC_WAVE_COLORS } from "./organic-wave-divider";

/** Ikon resmi WhatsApp (glyph), mewarisi warna lewat currentColor. */
function WhatsAppIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 448 512" fill="currentColor" className={className} aria-hidden="true" focusable="false">
      <path d="M380.9 97.1C339 55.1 283.2 32 223.9 32c-122.4 0-222 99.6-222 222 0 39.1 10.2 77.3 29.6 111L0 480l117.7-30.9c32.4 17.7 68.9 27 106.1 27h.1c122.3 0 224.1-99.6 224.1-222 0-59.3-25.2-115-67.1-157zm-157 341.6c-33.2 0-65.7-8.9-94-25.7l-6.7-4-69.8 18.3L72 359.2l-4.4-7c-18.5-29.4-28.2-63.3-28.2-98.2 0-101.7 82.8-184.5 184.6-184.5 49.3 0 95.6 19.2 130.4 54.1 34.8 34.9 56.2 81.2 56.1 130.5 0 101.8-84.9 184.6-186.6 184.6zm101.2-138.2c-5.5-2.8-32.8-16.2-37.9-18-5.1-1.9-8.8-2.8-12.5 2.8-3.7 5.6-14.3 18-17.6 21.8-3.2 3.7-6.5 4.2-12 1.4-32.6-16.3-54-29.1-75.5-66-5.7-9.8 5.7-9.1 16.3-30.3 1.8-3.7.9-6.9-.5-9.7-1.4-2.8-12.5-30.1-17.1-41.2-4.5-10.8-9.1-9.3-12.5-9.5-3.2-.2-6.9-.2-10.6-.2-3.7 0-9.7 1.4-14.8 6.9-5.1 5.6-19.4 19-19.4 46.3 0 27.3 19.9 53.7 22.6 57.4 2.8 3.7 39.1 59.7 94.8 83.8 35.2 15.2 49 16.5 66.6 13.9 10.7-1.6 32.8-13.4 37.4-26.4 4.6-13 4.6-24.1 3.2-26.4-1.3-2.5-5-3.9-10.5-6.6z" />
    </svg>
  );
}

/** Tombol ikon WhatsApp — satu per narahubung, langsung ke nomornya sendiri. */
function WaButton({ contact, light = false }: { contact: Contact; light?: boolean }) {
  const href = contactWaLink(contact.wa);
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Hubungi ${contact.name} via WhatsApp`}
      title={`Chat WhatsApp ${contact.name}`}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full shadow-sm transition active:scale-95 ${
        light ? "bg-white text-[#25D366] hover:bg-emerald-50" : "bg-[#25D366] text-white hover:brightness-105"
      }`}
    >
      <WhatsAppIcon className="h-[22px] w-[22px]" />
    </a>
  );
}

function ContactRow({ contact, showRole = false }: { contact: Contact; showRole?: boolean }) {
  return (
    <div className="flex items-center gap-3 py-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
        <UserRound className="h-5 w-5" strokeWidth={1.9} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-extrabold leading-tight text-ink">{contact.name}</p>
        <p className="text-[12px] leading-snug text-stone-500">
          {showRole && contact.role ? <span className="font-bold text-emerald-700">{contact.role} · </span> : null}
          {contact.wa}
        </p>
      </div>
      <WaButton contact={contact} />
    </div>
  );
}

function SubHeading({ children }: { children: React.ReactNode }) {
  return <h3 className="mb-2 mt-5 text-[12px] font-extrabold uppercase tracking-widest text-stone-400">{children}</h3>;
}

/**
 * Informasi & Narahubung — direktori kontak pengurus & penghubung wilayah.
 * Statis (tanpa database); tiap tombol WhatsApp menuju nomor orangnya sendiri.
 */
export function ContactDirectory({ embedded = false }: { embedded?: boolean } = {}) {
  return (
    <section className={embedded ? "" : "mb-8"}>
      {!embedded && (
        <h2 className="text-xs font-extrabold uppercase tracking-widest text-stone-400">{CONTACT_SECTION_TITLE}</h2>
      )}
      <p className="mt-2 text-xs leading-relaxed text-stone-500">
        Untuk pertanyaan, informasi, maupun koordinasi terkait kegiatan dan bantuan Lelang Kebaikan Cigatas,
        silakan menghubungi narahubung berikut sesuai kebutuhan dan wilayah masing-masing.
      </p>

      {/* A. Majelis Pusat Qurrotul Ain — tampilan khusus */}
      <div className="card mt-3 overflow-hidden ring-1 ring-gold/40">
        <div className="banner-grad text-white">
          <div className="px-5 pb-1 pt-4">
            <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-widest text-emerald-100">
              <Crown className="h-3.5 w-3.5 text-gold" /> Majelis Pusat Qurrotul Ain
            </p>
            <div className="mt-3 flex items-center gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/95 ring-2 ring-gold/50">
                <Image src="/images/logo-qurrotul-ain-merah-putih.png" alt="Logo Qurrotul Ain" width={48} height={48} className="h-11 w-11 object-contain" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[17px] font-extrabold leading-tight">{MAJELIS_PUSAT.name}</p>
                <p className="text-[12px] font-semibold text-emerald-100">{MAJELIS_PUSAT.wa}</p>
              </div>
              <WaButton contact={MAJELIS_PUSAT} light />
            </div>
          </div>
          <OrganicWaveDivider
            variant="flow"
            size="sm"
            color={embedded ? ORGANIC_WAVE_COLORS.white : ORGANIC_WAVE_COLORS.page}
          />
        </div>
      </div>

      {/* B. Pengurus Korwil Cigatas */}
      <SubHeading>Pengurus Korwil Cigatas</SubHeading>
      <div className="card divide-y divide-stone-100 px-5">
        {PENGURUS_KORWIL.map((c) => (
          <ContactRow key={c.name} contact={c} showRole />
        ))}
      </div>

      {/* C. Penghubung Wilayah — pemisah visual per wilayah */}
      <SubHeading>Penghubung Wilayah</SubHeading>
      <div className="space-y-3">
        {PENGHUBUNG_WILAYAH.map((g) => (
          <div key={g.region} className="card px-5 py-4">
            <p className="flex items-center gap-1.5 text-[13px] font-extrabold uppercase tracking-wide text-emerald-800">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                <MapPin className="h-3.5 w-3.5" />
              </span>
              {g.region}
            </p>
            <div className="mt-1 divide-y divide-stone-100">
              {g.contacts.map((c) => (
                <ContactRow key={c.name} contact={c} />
              ))}
            </div>
          </div>
        ))}
      </div>

      <p className="mt-3 text-[11px] leading-relaxed text-stone-400">
        Ketuk ikon WhatsApp untuk langsung menghubungi narahubung yang bersangkutan.
      </p>
    </section>
  );
}
