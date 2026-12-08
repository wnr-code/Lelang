import { Building2 } from "lucide-react";
import { AnimatedGavel } from "./animated-gavel";

/** Judul kebutuhan — konteks proyek dibedakan dari agenda lelang acara. */
export function LelangTitle({
  subtitle,
  project = false,
}: {
  subtitle?: string;
  project?: boolean;
}) {
  const title = project ? "Kebutuhan Proyek" : "Lelang Kebaikan";
  const description = subtitle ?? (project
    ? "Pilih material, perlengkapan, konsumsi pekerja, atau tenaga/keahlian yang ingin dibantu."
    : "Pilih kebutuhan, tawarkan bantuan — panitia yang menetapkan, atau Anda yang mengajukan item.");

  return (
    <div className="flex items-center gap-3">
      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white shadow-[0_6px_18px_rgba(7,91,53,0.10)] ring-1 ring-emerald-900/5">
        {project ? <Building2 className="h-9 w-9 text-emerald-700" strokeWidth={1.8} /> : <AnimatedGavel size={44} />}
      </span>
      <div className="min-w-0">
        <h2 className="text-[22px] font-extrabold leading-tight tracking-tight text-emerald-800">{title}</h2>
        <p className="mt-0.5 text-[13px] leading-snug text-stone-500">{description}</p>
      </div>
    </div>
  );
}
