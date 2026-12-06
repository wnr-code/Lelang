import type { CSSProperties } from "react";

/** Warna permukaan section tujuan agar gelombang tidak terlihat seperti potongan. */
export const ORGANIC_WAVE_COLORS = {
  page: "#f7fcf8",
  white: "#ffffff",
  mint: "#e7f7e9",
  cream: "#fff9ea",
} as const;

export type OrganicWaveVariant = "calm" | "flow" | "dune";
type WaveSize = "sm" | "md" | "lg";

type WaveShape = {
  /** Gelombang utama; fill mengikuti background section berikutnya. */
  main: string;
  /** Lapisan tipis di belakangnya agar transisi tidak terasa seperti satu garis. */
  veil: string;
};

/**
 * Tiga bentuk kurva organik. Semua memakai cubic Bézier sehingga tidak ada
 * sudut tajam; proporsi tinggi/lebar dijaga oleh viewBox yang sama.
 */
const WAVE_SHAPES: Record<OrganicWaveVariant, WaveShape> = {
  calm: {
    main: "M0 62 C180 24 320 86 520 64 C720 42 860 18 1060 40 C1220 58 1320 76 1440 48 L1440 96 L0 96 Z",
    veil: "M0 46 C200 78 330 24 540 38 C760 54 870 88 1080 66 C1240 48 1330 28 1440 36 L1440 96 L0 96 Z",
  },
  flow: {
    main: "M0 40 C170 82 330 84 500 54 C680 22 790 16 960 42 C1130 70 1270 76 1440 34 L1440 96 L0 96 Z",
    veil: "M0 28 C160 34 280 88 480 72 C700 54 820 18 1010 30 C1190 42 1300 88 1440 62 L1440 96 L0 96 Z",
  },
  dune: {
    main: "M0 70 C210 18 380 20 570 56 C770 94 900 82 1080 44 C1230 14 1330 26 1440 54 L1440 96 L0 96 Z",
    veil: "M0 52 C180 8 350 30 520 28 C740 26 880 94 1090 76 C1240 62 1320 18 1440 28 L1440 96 L0 96 Z",
  },
};

const HEIGHT: Record<WaveSize, string> = {
  sm: "h-9 sm:h-11",
  md: "h-12 sm:h-14",
  lg: "h-14 sm:h-20",
};

/**
 * Organic SVG Wave Divider — satu komponen untuk seluruh transisi hero/banner.
 *
 * Komponen ini murni SVG + CSS, tanpa gambar atau library tambahan. Letakkan
 * sebagai elemen terakhir di dalam hero/banner; area di atas kurva mempertahankan
 * warna hero, sedangkan area di bawah kurva memakai warna section tujuan.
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
  /** Warna lapisan lembut opsional di atas gelombang utama. */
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
