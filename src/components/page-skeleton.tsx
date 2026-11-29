/** Kerangka halaman saat data diambil — supaya perpindahan menu terasa langsung. */
export function PageSkeleton({ rows = 4, bare = false }: { rows?: number; bare?: boolean }) {
  return (
    <div className={bare ? "" : "mx-auto w-full max-w-3xl px-4 py-5"} aria-busy="true" aria-label="Memuat isi halaman">
      {!bare && (
        <>
          <div className="h-7 w-2/5 animate-pulse rounded-full bg-emerald-100" />
          <div className="mt-2 h-4 w-3/5 animate-pulse rounded-full bg-stone-100" />
          <div className="mt-5 h-24 animate-pulse rounded-[20px] bg-white ring-1 ring-emerald-900/5" />
        </>
      )}
      <div className={bare ? "space-y-2.5" : "mt-3 space-y-2.5"}>
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-20 animate-pulse rounded-[20px] bg-white ring-1 ring-emerald-900/5" style={{ animationDelay: `${i * 90}ms` }} />
        ))}
      </div>
    </div>
  );
}
