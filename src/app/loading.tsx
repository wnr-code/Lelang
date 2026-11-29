import { GavelLoader } from "@/components/gavel-loader";
import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4">
      <GavelLoader label="Menyiapkan papan kebaikan…" />
      <PageSkeleton rows={3} bare />
    </div>
  );
}
