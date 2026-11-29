"use client";

import { useMemo, useState } from "react";
import { Package, ShoppingBasket, HandHelping, Sparkles, UserRound, ChevronRight } from "lucide-react";
import { AuctionCard } from "./auction-card";
import { EmptyState } from "./ui";
import { PjLabel } from "./pj-label";
import { auctionSort } from "@/lib/item-status";
import { ITEM_CATEGORY_LABEL, ITEM_CATEGORY_ORDER, type ItemCategory, type ItemWithStatus } from "@/lib/types";

const ICONS: Record<ItemCategory, React.ComponentType<{ className?: string }>> = {
  sembako: ShoppingBasket,
  barang: Package,
  tenaga: HandHelping,
  lainnya: Sparkles,
};

const DESC: Record<ItemCategory, string> = {
  sembako: "Bahan pokok & konsumsi jamaah: beras, gula, kopi, mie, air mineral, dan snack.",
  barang: "Perlengkapan acara: tikar, sound system, kantong, dan kebutuhan lain yang bisa dipinjam atau diinfaqkan.",
  tenaga: "Bantuan waktu & tenaga: juru parkir, masak, bongkar-angkut, kebersihan, penerima tamu, dokumentasi. Sebutkan waktu ketersediaan Anda.",
  lainnya: "Bantuan lain yang bermanfaat, sesuai arahan panitia.",
};

/**
 * Papan lelang publik: carousel "Butuh PJ" di atas (kebutuhan tanpa
 * penanggung jawab tampil paling depan), lalu tab kategori dengan grid kartu
 * ringkas 2 kolom — bukan sekadar list panjang ke bawah.
 */
export function AuctionBoard({
  items,
  isActive,
  slug,
  panitiaWa = "",
}: {
  items: ItemWithStatus[];
  isActive: boolean;
  slug: string;
  panitiaWa?: string;
}) {
  const groups = useMemo(() => {
    const map = new Map<ItemCategory, ItemWithStatus[]>();
    for (const c of ITEM_CATEGORY_ORDER) map.set(c, []);
    for (const it of items) (map.get(it.category) ?? map.get("lainnya")!).push(it);
    for (const [c, list] of map) map.set(c, auctionSort(list));
    return map;
  }, [items]);

  const available = ITEM_CATEGORY_ORDER.filter((c) => (groups.get(c)?.length ?? 0) > 0);
  const [active, setActive] = useState<ItemCategory>(available[0] ?? "barang");
  const shown = groups.get(active) ?? [];

  // Kebutuhan tanpa PJ & belum terpenuhi → sorotan paling atas.
  const needCoordinator = useMemo(
    () => auctionSort(items.filter((i) => !i.pic_name && i.status !== "fulfilled" && i.status !== "closed")),
    [items]
  );

  if (items.length === 0) {
    return <EmptyState title="Belum ada kebutuhan" subtitle="Panitia sedang menyiapkan daftar kebutuhan untuk kegiatan ini." />;
  }

  return (
    <div>
      {/* Carousel sorotan: belum ada PJ (Penanggung Jawab) */}
      {isActive && needCoordinator.length > 0 && (
        <section className="mb-5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-[15px] font-extrabold text-ink">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                <UserRound className="h-3.5 w-3.5" />
              </span>
              <PjLabel prefix="Butuh" icon={false} />
            </h3>
            <span className="chip bg-amber-100 text-amber-800">{needCoordinator.length} item</span>
          </div>
          <p className="mb-2.5 flex items-center gap-1 text-[12px] font-semibold text-stone-400">
            Geser ke samping <ChevronRight className="h-3.5 w-3.5" /> bantu jadi PJ pertama.
          </p>
          <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1">
            {needCoordinator.map((it) => (
              <AuctionCard
                key={it.id}
                item={it}
                isActive={isActive}
                slug={slug}
                panitiaWa={panitiaWa}
                className="w-[190px] shrink-0 snap-start"
              />
            ))}
          </div>
        </section>
      )}

      {/* Tab kategori */}
      <div role="tablist" aria-label="Kategori kebutuhan" className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {available.map((c) => {
          const Icon = ICONS[c];
          const list = groups.get(c)!;
          // Yang masih butuh bantuan (dibuka + dalam proses), bukan flag is_open:
          // item terpenuhi tetap is_open=1, sehingga dulu tertulis "7/7 tersedia"
          // padahal sebagian sudah terpenuhi/ditutup panitia.
          const butuh = list.filter((i) => i.status === "open" || i.status === "process").length;
          const isActiveTab = c === active;
          return (
            <button
              key={c}
              role="tab"
              type="button"
              aria-selected={isActiveTab}
              onClick={() => setActive(c)}
              className={`flex shrink-0 items-center gap-2 rounded-2xl px-3.5 py-2.5 text-[14px] font-extrabold transition active:scale-[0.98] ${
                isActiveTab
                  ? "bg-gradient-to-br from-emerald-700 to-emerald-800 text-white shadow-[0_6px_16px_rgba(7,91,53,0.25)]"
                  : "bg-white text-emerald-800 ring-1 ring-emerald-900/10 hover:bg-emerald-50"
              }`}
            >
              <Icon className={`h-4 w-4 ${isActiveTab ? "text-gold" : "text-emerald-600"}`} />
              {ITEM_CATEGORY_LABEL[c]}
              <span className={`rounded-full px-1.5 py-0.5 text-[12px] font-extrabold ${isActiveTab ? "bg-white/20 text-white" : "bg-emerald-100 text-emerald-800"}`}>
                {butuh}/{list.length}
              </span>
            </button>
          );
        })}
      </div>

      <p className="mt-3 text-[13px] leading-relaxed text-stone-500">{DESC[active]}</p>

      {/* Grid kartu ringkas 2 kolom — bukan list ke bawah */}
      <div role="tabpanel" className="mt-3 grid grid-cols-2 gap-3">
        {shown.map((it) => (
          <AuctionCard key={it.id} item={it} isActive={isActive} slug={slug} panitiaWa={panitiaWa} />
        ))}
      </div>
    </div>
  );
}
