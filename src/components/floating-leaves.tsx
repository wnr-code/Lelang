type FloatingLeavesProps = {
  /** Ranting untuk hero luas, daun beterbangan untuk banner yang lebih ringkas. */
  variant?: "sprig" | "scatter";
  /** Hijau untuk latar terang; mint untuk banner hijau gelap. */
  tone?: "green" | "mint";
  className?: string;
};

function LeafShape({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M20.6 3.4C11.1 3.6 5.2 7.2 4.1 13.1c-.8 4.3 1.7 8.1 5.8 7.9 6.8-.3 10.7-7.2 10.7-17.6Z"
        fill="currentColor"
      />
      <path
        d="M3 22c2.5-5.8 6.4-10.2 12-14.4"
        fill="none"
        stroke="rgba(255,255,255,0.58)"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Ilustrasi daun hijau baru — inline SVG, tanpa aset gambar atau dependensi.
 * Animasi hanya transform/opacity dan otomatis berhenti saat reduced motion.
 */
export function FloatingLeaves({
  variant = "sprig",
  tone = "green",
  className = "",
}: FloatingLeavesProps) {
  const color = tone === "mint" ? "text-emerald-50/85" : "text-emerald-600/75";

  if (variant === "scatter") {
    return (
      <span
        className={`floating-leaves pointer-events-none absolute drop-shadow-[0_2px_2px_rgba(7,91,53,0.16)] ${color} ${className}`}
        aria-hidden="true"
      >
        <LeafShape className="leaf-sway absolute left-0 top-1 h-[58%] w-[58%] -rotate-12" />
        <LeafShape className="leaf-drift absolute bottom-0 right-0 h-[46%] w-[46%] rotate-[24deg]" />
        <LeafShape className="leaf-sway-slow absolute right-[4%] top-0 h-[32%] w-[32%] rotate-[58deg]" />
      </span>
    );
  }

  return (
    <span
      className={`floating-leaves pointer-events-none absolute drop-shadow-[0_2px_2px_rgba(7,91,53,0.16)] ${color} ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 120 120"
        className="leaf-sway h-full w-full overflow-visible"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d="M14 108C34 82 56 54 96 19"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          opacity="0.72"
        />
        <path
          d="M39 80C17 80 8 64 14 44c18-1 32 9 33 26 0 6-3 9-8 10Z"
          fill="currentColor"
          opacity="0.72"
        />
        <path
          d="M59 59C56 39 67 25 85 23c6 19 0 34-15 42-5 2-9 0-11-6Z"
          fill="currentColor"
          opacity="0.88"
        />
        <path
          d="M78 42c2-18 14-29 31-29 1 18-9 31-25 34-6 1-8-1-6-5Z"
          fill="currentColor"
        />
        <path
          d="M31 91c-12 0-20-7-21-17 12-2 22 3 26 13 2 4 0 6-5 4Z"
          fill="currentColor"
          opacity="0.55"
        />
      </svg>
      <LeafShape className="leaf-drift absolute -bottom-[2%] -left-[8%] h-[36%] w-[36%] rotate-[18deg]" />
    </span>
  );
}
