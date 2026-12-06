import type { CSSProperties } from "react";

/** Warna permukaan section tujuan agar gelombang menyatu, bukan tampak seperti garis pemisah. */
export const ORGANIC_WAVE_COLORS = {
  page: "#f7fcf8",
  white: "#ffffff",
  mint: "#e7f7e9",
  cream: "#fff9ea",
} as const;

export type OrganicWaveVariant = "calm" | "flow" | "dune" | "hero";
type WaveSize = "sm" | "md" | "lg";

type WaveShape = {
  /** Bidang utama mengikuti warna background section setelah banner. */
  main: string;
  /** Lapisan mint tipis di atas kurva utama agar transisi tampak bertingkat lembut. */
  veil: string;
};

/** Kurva Bézier organik yang tetap proporsional pada layar ponsel maupun desktop. */
const WAVE_SHAPES: Record<OrganicWaveVariant, WaveShape> = {
  calm: {
    main: "M0 52 C170 52 230 30 360 28 C490 26 545 48 675 56 C805 64 885 56 1015 44 C1145 32 1230 24 1350 30 C1390 32 1420 38 1440 42 L1440 96 L0 96 Z",
    veil: "M0 40 C170 40 230 18 360 16 C490 14 545 36 675 44 C805 52 885 44 1015 32 C1145 20 1230 12 1350 18 C1390 20 1420 26 1440 30 L1440 96 L0 96 Z",
  },
  flow: {
    main: "M0 58 C120 58 180 20 300 18 C420 16 480 58 600 70 C720 82 780 56 900 34 C1020 12 1110 20 1210 48 C1300 73 1370 68 1440 36 L1440 96 L0 96 Z",
    veil: "M0 46 C120 46 180 8 300 6 C420 4 480 46 600 58 C720 70 780 44 900 22 C1020 2 1110 8 1210 36 C1300 61 1370 56 1440 24 L1440 96 L0 96 Z",
  },
  dune: {
    main: "M0 64 C150 64 215 28 340 20 C465 12 510 50 630 64 C750 78 820 66 945 44 C1070 22 1145 24 1260 50 C1350 72 1405 60 1440 38 L1440 96 L0 96 Z",
    veil: "M0 52 C150 52 215 16 340 8 C465 0 510 38 630 52 C750 66 820 54 945 32 C1070 10 1145 12 1260 38 C1350 60 1405 48 1440 26 L1440 96 L0 96 Z",
  },
  hero: {
    main: "M0 54 C120 54 150 22 270 22 C390 22 438 58 560 68 C682 78 744 42 860 38 C976 34 1020 65 1140 66 C1260 67 1340 38 1440 32 L1440 96 L0 96 Z",
    veil: "M0 40 C120 40 150 8 270 8 C390 8 438 44 560 54 C682 64 744 28 860 24 C976 20 1020 51 1140 52 C1260 53 1340 24 1440 18 L1440 96 L0 96 Z",
  },
};

// Divider tetap rendah agar transisi organik tidak berubah menjadi ruang kosong.
const HEIGHT: Record<WaveSize, string> = {
  sm: "h-7 sm:h-8",
  md: "h-8 sm:h-9",
  lg: "h-12 sm:h-14",
};

/**
 * Reusable SVG wave untuk batas bawah hero/banner. Fill utama memakai warna
 * section tujuan, sementara kurva Bézier memberi transisi lembut tanpa aset raster.
 */
export function OrganicWaveDivider({
  variant = "flow",
  size = "md",
  color = ORGANIC_WAVE_COLORS.page,
  accent,
  className = "",
  style,
}: {
  variant?: OrganicWaveVariant;
  size?: WaveSize;
  /** Warna background section setelah hero/banner. */
  color?: string;
  /** Warna lapisan dekoratif tipis di atas gelombang utama. */
  accent?: string;
  className?: string;
  style?: CSSProperties;
}) {
  const shape = WAVE_SHAPES[variant];
  return (
    <svg
      viewBox="0 0 1440 96"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      role="presentation"
      className={`organic-wave block w-full max-w-full ${HEIGHT[size]} ${className}`}
      style={{ marginBottom: -1, ...style }}
    >
      {accent ? <path d={shape.veil} fill={accent} /> : null}
      <path d={shape.main} fill={color} />
    </svg>
  );
}
