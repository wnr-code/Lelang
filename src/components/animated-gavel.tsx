import Image from "next/image";

/**
 * Grafis ketuk palu beranimasi — palu terangkat lalu mengetuk bantalan,
 * dengan kilatan "tok!" saat menyentuh. Animasi mati otomatis bila perangkat
 * memilih "kurangi animasi" (lihat globals.css).
 */
export function AnimatedGavel({
  size = 56,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center ${className}`}
      style={{ width: size, height: size }}
      aria-hidden
    >
      <Image
        src="/images/gavel.webp"
        alt=""
        width={220}
        height={220}
        className="animate-gavel h-full w-full object-contain drop-shadow-[0_4px_10px_rgba(7,91,53,0.25)]"
        priority
      />
      {/* Kilatan impact di area bantalan (kanan bawah). */}
      <span
        className="animate-gavel-spark pointer-events-none absolute rounded-full bg-gold/70 blur-[1px]"
        style={{ width: size * 0.22, height: size * 0.22, right: size * 0.1, bottom: size * 0.16 }}
      />
    </span>
  );
}
