import Link from "next/link";
import { Quote, Sparkles } from "lucide-react";
import { InfoHint } from "./info-hint";
import {
  HIKAM_PRINCIPLES,
  LELANG_KEBAIKAN_BERSAMA,
  LELANG_KEBAIKAN_TAGLINE,
  type HikmahMessage,
} from "@/lib/hikam";

/** Kartu pengingat harian. Bukan peringkat, bukan pula ajang pengakuan. */
export function HikmahCard({ message, showConcept = true }: { message: HikmahMessage; showConcept?: boolean }) {
  return (
    <article className="relative overflow-hidden rounded-[22px] bg-gradient-to-br from-emerald-900 to-emerald-700 px-5 py-5 text-white shadow-md shadow-emerald-900/15">
      <Quote className="pointer-events-none absolute -right-2 -top-3 h-24 w-24 text-white/10" strokeWidth={1.4} />
      <div className="relative">
        {showConcept && (
          <p className="text-[10.5px] font-extrabold uppercase tracking-[0.18em] text-emerald-100/80">
            {LELANG_KEBAIKAN_BERSAMA} · {LELANG_KEBAIKAN_TAGLINE}
          </p>
        )}
        <h3 className="mt-2 text-lg font-extrabold leading-snug">{message.title}</h3>
        <div className="mt-2">
          <InfoHint title={message.title} label="Baca pengingat" variant="chip" tone="white">
            <p className="text-stone-600">{message.body}</p>
            <p className="flex items-start gap-1.5 rounded-xl bg-emerald-50 px-3 py-2.5 text-emerald-900">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
              {message.reminder}
            </p>
          </InfoHint>
        </div>
        <p className="mt-3 flex items-start gap-1.5 border-t border-white/15 pt-3 text-[11.5px] font-semibold leading-relaxed text-emerald-100">
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" />
          {message.reminder}
        </p>
        <p className="mt-2 text-[10.5px] leading-relaxed text-emerald-100/70">
          Pengingat Cigatas yang terinspirasi Ilmu Hikam — bukan kutipan kitab dan bukan atribusi
          kepada ulama tertentu.
        </p>
      </div>
    </article>
  );
}

/** Lima prinsip + cara menerapkannya. Dipakai di beranda dan Tentang. */
export function HikamPrinciples({ compact = false }: { compact?: boolean }) {
  return (
    <div className={compact ? "grid grid-cols-5 gap-1.5" : "grid gap-2.5 sm:grid-cols-2"}>
      {HIKAM_PRINCIPLES.map((p) =>
        compact ? (
          <Link
            key={p.name}
            href="/tentang#hikam"
            className="rounded-xl bg-emerald-50 px-1.5 py-2 text-center text-[10.5px] font-extrabold text-emerald-800 ring-1 ring-emerald-100"
            title={`${p.name}: ${p.meaning}`}
          >
            {p.name}
          </Link>
        ) : (
          <article key={p.name} className="card px-4 py-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-extrabold text-emerald-800">{p.name}</p>
              <InfoHint title={p.name} label="Penerapan" variant="chip">
                <p>{p.meaning}</p>
                <p className="rounded-xl bg-emerald-50 px-3.5 py-3 text-emerald-900">{p.practice}</p>
              </InfoHint>
            </div>
            <p className="mt-1 text-[12px] leading-relaxed text-stone-600">{p.meaning}</p>
          </article>
        )
      )}
    </div>
  );
}
