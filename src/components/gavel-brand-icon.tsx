import Image from "next/image";

/** Ikon palu resmi Lelang Kebaikan Cigatas, dipakai agar simbol lelang konsisten. */
export function GavelBrandIcon({
  size = 32,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <Image
      src="/images/gavel.webp"
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      className={`shrink-0 object-contain ${className}`}
    />
  );
}
