"use client";

import { useMemo, useState } from "react";
import { Package, ShoppingBasket, HandHelping, Sparkles, UserRound, ChevronRight, LayoutGrid } from "lucide-react";
import { AuctionCard } from "./auction-card";
import { EmptyState } from "./ui";
import { PjLabel } from "./pj-label";
import { ProposalForm } from "./proposal-form";
import { auctionSort, countItemStatuses, filterItemsByStatus, type StatusFilter } from "@/lib/item-status";
import {
  ITEM_CATEGORY_LABEL,
  ITEM_CATEGORY_ORDER,
  ITEM_STATUS_LABEL,
  PROJECT_ITEM_CATEGORY_LABEL,
  PROJECT_ITEM_CATEGORY_ORDER,
  type ItemCategory,
  type ItemStatus,
  type ItemWithStatus,
} from "@/lib/types";
import { isProjectEvent, type EventType } from "@/lib/event-type";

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

const PROJECT_DESC: Record<ItemCategory, string> = {
  sembako: "Konsumsi untuk pekerja dan relawan yang membantu proyek.",
  barang: "Material dan perlengkapan yang diperlukan untuk menyelesaikan proyek ini.",
  tenaga: "Bantuan tenaga atau keahlian, seperti tukang bangunan dan pengangkut material.",
  lainnya: "Dukungan lain yang relevan dengan pembangunan atau renovasi ini.",
};

function categoryLabel(category: ItemCategory, isProject: boolean): string {
  return isProject ? PROJECT_ITEM_CATEGORY_LABEL[category] : ITEM_CATEGORY_LABEL[category];
}

function categoryDescription(category: ItemCategory, isProject: boolean): string {
  return isProject ? PROJECT_DESC[category] : DESC[category];
}

/** Saringan status — "Semua" selalu ada, plus tab barang yang sudah diterima. */
const STATUS_ORDER: ItemStatus[] = ["open", "process", "fulfilled", "closed"];
const STATUS_DOT: Record<ItemStatus, string> = {
  open: "bg-sky-500",
  process: "bg-amber-500",
  fulfilled: "bg-emerald-500",
  closed: "bg-stone-400",
};
const STATUS_NOTE: Record<ItemStatus, string> = {
  open: "Belum ada yang berkomitmen pada kebutuhan ini.",
  process: "Sudah ada komitmen, tetapi belum selesai diterima panitia.",
  fulfilled: "Barang/tenaganya sudah diterima panitia.",
  closed: "Ditutup panitia — belum ada yang diterima.",
};
const STATUS_EMPTY: Record<ItemStatus, { title: string; subtitle: string }> = {
  open: { title: "Tidak ada kebutuhan terbuka", subtitle: "Semua kebutuhan sudah ada yang menawarkan bantuan." },
  process: { title: "Belum ada yang dalam proses", subtitle: "Belum ada komitmen yang sedang berjalan." },
  fulfilled: { title: "Belum ada yang terpenuhi", subtitle: "Belum ada barang yang ditandai diterima panitia." },
  closed: { title: "Tidak ada yang ditutup", subtitle: "Tidak ada kebutuhan yang ditutup panitia." },
};

/**
 * Papan lelang publik: carousel "Butuh PJ" di atas (kebutuhan tanpa
 * penanggung jawab tampil paling depan), tombol ringkas "Usulkan Item" di
 * sampingnya, lalu saringan status (Semua / Dibuka / Dalam proses / Terpenuhi)
 * dan tab kategori dengan grid kartu ringkas 2 kolom — bukan list panjang.
 */
export function AuctionBoard({
  items,
  isActive,
  slug,
  panitiaWa = "",
  eventId,
  eventType = "lainnya",
}: {
  items: ItemWithStatus[];
  isActive: boolean;
  slug: string;
  panitiaWa?: string;
  /** Bila ada & kegiatan aktif, tombol usulan item ringkas ditampilkan. */
  eventId?: number;
  eventType?: EventType;
}) {
  const isProject = isProjectEvent(eventType);
  const categoryOrder = isProject ? PROJECT_ITEM_CATEGORY_ORDER : ITEM_CATEGORY_ORDER;
  const [status, setStatus] = useState<StatusFilter>("all");

  const statusCounts = useMemo(() => countItemStatuses(items), [items]);
  const filtered = useMemo(() => filterItemsByStatus(items, status), [items, status]);

  const groups = useMemo(() => {
    const map = new Map<ItemCategory, ItemWithStatus[]>();
    for (const c of categoryOrder) map.set(c, []);
    for (const it of filtered) (map.get(it.category) ?? map.get("lainnya")!).push(it);
    for (const [c, list] of map) map.set(c, auctionSort(list));
    return map;
  }, [filtered, categoryOrder]);

  const available = categoryOrder.filter((c) => (groups.get(c)?.length ?? 0) > 0);
  const [active, setActive] = useState<ItemCategory>(available[0] ?? "barang");
  // Kategori yang sedang dipilih bisa kosong setelah saringan status berubah →
  // jatuh ke kategori pertama yang ada, bukan menampilkan panel kosong.
  const activeCat = available.includes(active) ? active : available[0] ?? active;
  const shown = groups.get(activeCat) ?? [];

  // Kebutuhan tanpa PJ & belum terpenuhi → sorotan paling atas.
  const needCoordinator = useMemo(
    () => auctionSort(items.filter((i) => !i.pic_name && i.status !== "fulfilled" && i.status !== "closed")),
    [items]
  );

  if (items.length === 0) {
    return (
      <EmptyState
        title={isProject ? "Belum ada kebutuhan proyek" : "Belum ada kebutuhan"}
        subtitle={isProject ? "Panitia sedang menyiapkan kategori material, perlengkapan, konsumsi pekerja, dan tenaga/keahlian." : "Panitia sedang menyiapkan daftar kebutuhan untuk kegiatan ini."}
      />
    );
  }

  const showButuh = isActive && needCoordinator.length > 0;
  const usulkan = isActive && eventId ? <ProposalForm eventId={eventId} panitiaWa={panitiaWa} compact /> : null;

  // "Ditutup" hanya muncul bila memang ada; status utama selalu terlihat agar
  // anggota tahu ke mana mencari barang yang sudah diterima.
  const statusTabs: { key: StatusFilter; label: string; count: number }[] = [
    { key: "all", label: "Semua", count: items.length },
    ...STATUS_ORDER.filter((s) => s !== "closed" || statusCounts.closed > 0).map((s) => ({
      key: s as StatusFilter,
      label: ITEM_STATUS_LABEL[s],
      count: statusCounts[s],
    })),
  ];

  return (
    <div>
      {/* Judul sorotan + tombol usulan ringkas (satu baris, tidak ramai) */}
      {(showButuh || usulkan) && (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
          {showButuh && (
            <h3 className="flex items-center gap-1.5 text-[15px] font-extrabold text-ink">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                <UserRound className="h-3.5 w-3.5" />
              </span>
              <PjLabel prefix="Butuh" icon={false} />
            </h3>
          )}
          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            {showButuh && <span className="chip bg-amber-100 text-amber-800">{needCoordinator.length} item</span>}
            {usulkan}
          </div>
        </div>
      )}

      {/* Carousel sorotan: belum ada PJ (Penanggung Jawab) */}
      {showButuh && (
        <section className="mb-5">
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

      {/* Saringan status: Semua + yang sudah diterima (Terpenuhi) */}
      <div role="tablist" aria-label="Status kebutuhan" className="no-scrollbar -mx-1 mb-2.5 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {statusTabs.map((t) => {
          const on = t.key === status;
          return (
            <button
              key={t.key}
              role="tab"
              type="button"
              aria-selected={on}
              onClick={() => setStatus(t.key)}
              className={`press flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[12px] font-extrabold transition active:scale-[0.97] ${
                on ? "bg-emerald-700 text-white shadow-[0_4px_12px_-4px_rgba(7,91,53,0.5)]" : "bg-white text-stone-600 ring-1 ring-stone-200 hover:bg-emerald-50"
              }`}
            >
              {t.key === "all" ? (
                <LayoutGrid className={`h-3.5 w-3.5 ${on ? "text-gold" : "text-emerald-600"}`} />
              ) : (
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${STATUS_DOT[t.key as ItemStatus]}`} />
              )}
              {t.label}
              <span className={`rounded-full px-1.5 text-[11px] font-extrabold tabular-nums ${on ? "bg-white/20 text-white" : "bg-stone-100 text-stone-500"}`}>
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title={STATUS_EMPTY[status as ItemStatus]?.title ?? "Belum ada kebutuhan"}
          subtitle={STATUS_EMPTY[status as ItemStatus]?.subtitle ?? "Coba pilih status lain."}
        />
      ) : (
        <>
          {/* Tab kategori */}
          <div role="tablist" aria-label="Kategori kebutuhan" className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {available.map((c) => {
              const Icon = ICONS[c];
              const list = groups.get(c)!;
              // Yang masih butuh bantuan (dibuka + dalam proses), bukan flag is_open:
              // item terpenuhi tetap is_open=1, sehingga dulu tertulis "7/7 tersedia"
              // padahal sebagian sudah terpenuhi/ditutup panitia.
              const butuh = list.filter((i) => i.status === "open" || i.status === "process").length;
              const isActiveTab = c === activeCat;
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
                  {categoryLabel(c, isProject)}
                  <span className={`rounded-full px-1.5 py-0.5 text-[12px] font-extrabold tabular-nums ${isActiveTab ? "bg-white/20 text-white" : "bg-emerald-100 text-emerald-800"}`}>
                    {status === "all" ? `${butuh}/${list.length}` : list.length}
                  </span>
                </button>
              );
            })}
          </div>

          <p className="mt-3 text-[13px] leading-relaxed text-stone-500">{categoryDescription(activeCat, isProject)}</p>
          {status !== "all" && (
            <p className="mt-1 flex items-center gap-1.5 text-[12px] font-bold text-emerald-700">
              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${STATUS_DOT[status as ItemStatus]}`} />
              {ITEM_STATUS_LABEL[status as ItemStatus]} — {STATUS_NOTE[status as ItemStatus]}
            </p>
          )}

          {/* Grid kartu ringkas 2 kolom — bukan list ke bawah */}
          <div role="tabpanel" className="mt-3 grid grid-cols-2 gap-3">
            {shown.map((it) => (
              <AuctionCard key={it.id} item={it} isActive={isActive} slug={slug} panitiaWa={panitiaWa} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
