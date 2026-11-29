import { GavelLoader } from "@/components/gavel-loader";
import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return (
    <div className="w-full">
      <GavelLoader label="Menyiapkan data panitia…" />
      <PageSkeleton rows={4} bare />
    </div>
  );
}
