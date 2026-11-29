import { Zap } from "lucide-react";
import { AnimatedGavel } from "@/components/animated-gavel";

/** Nama loader yang tampil ke pengguna. Satu sumber teks untuk semua tempat. */
export const LOADER_NAME = "Palu Kebaikan";

/**
 * Loader grafis "Palu Kebaikan" — palu mengetuk bantalan, kilat emas menyambar
 * tepat saat benturan, disertai gelombang denyut. Dipakai saat halaman/aksi memuat.
 *
 * Semua animasi memakai siklus 2,4s yang sama dengan ketukan palu, jadi kilat
 * selalu terasa "pas" dengan tok-nya. Otomatis berhenti bila perangkat memilih
 * "kurangi animasi" (aturan global di globals.css).
 */
export function GavelLoader({
  label = "Menyiapkan data kebaikan…",
  size = 76,
  compact = false,
}: {
  label?: string;
  size?: number;
  compact?: boolean;
}) {
  const box = size * 1.7;
  return (
    <div
      className={`flex flex-col items-center justify-center ${compact ? "gap-1.5 py-4" : "gap-2.5 py-10"}`}
      role="status"
      aria-live="polite"
      aria-label="Memuat"
    >
      <span className="relative inline-flex items-center justify-center" style={{ width: box, height: box }} aria-hidden="true">
        {/* Gelombang kebaikan menyebar dari bantalan */}
        <span className="animate-ikhlas-ring absolute inset-0 rounded-full bg-emerald-300/35" />
        <span className="animate-ikhlas-ring absolute inset-[14%] rounded-full bg-gold/25" style={{ animationDelay: "0.12s" }} />
        <AnimatedGavel size={size} />
        {/* Kilat emas menyambar saat palu mengetuk */}
        <Zap
          className="animate-ikhlas-bolt absolute fill-gold text-gold drop-shadow-[0_0_8px_rgba(232,184,63,0.9)]"
          style={{ width: size * 0.42, height: size * 0.42, right: size * 0.02, bottom: size * 0.3 }}
          strokeWidth={2.2}
        />
        <Zap
          className="animate-ikhlas-bolt absolute fill-gold text-gold"
          style={{ width: size * 0.24, height: size * 0.24, left: size * 0.06, top: size * 0.24, animationDelay: "0.08s" }}
          strokeWidth={2.2}
        />
      </span>
      <p className={`animate-ikhlas-glow font-extrabold tracking-wide text-emerald-800 ${compact ? "text-[12px]" : "text-[14px]"}`}>
        {LOADER_NAME}
      </p>
      {!compact && <p className="text-[12px] font-semibold text-stone-400">{label}</p>}
    </div>
  );
}

/** Versi ringkas untuk dipakai di dalam kartu/tombol saat menunggu. */
export function GavelLoaderInline({ label = "Memproses…" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <AnimatedGavel size={20} />
      <Zap className="animate-ikhlas-bolt h-3.5 w-3.5 fill-gold text-gold" strokeWidth={2.4} aria-hidden="true" />
      <span className="text-[12px] font-bold">{label}</span>
    </span>
  );
}
