import { UserCheck, Users, PackageCheck, UserRound } from "lucide-react";
import { ProgressBar } from "./ui";
import { ItemIcon } from "./item-icon";
import { HelpForm } from "./help-form";
import { fmtQty } from "@/lib/item-status";
import { ITEM_STATUS_LABEL, type ItemStatus, type ItemWithStatus } from "@/lib/types";

const STATUS_STYLE: Record<ItemStatus, { chip: string; dot: string }> = {
  fulfilled: { chip: "bg-emerald-100 text-emerald-800", dot: "bg-emerald-500" },
  process: { chip: "bg-amber-100 text-amber-800", dot: "bg-amber-500" },
  open: { chip: "bg-sky-100 text-sky-800", dot: "bg-sky-500" },
};

/**
 * Kartu lelang ringkas untuk grid / carousel (bukan list panjang ke bawah).
 * Ikon mewakili benda, progres terlihat, dan kebutuhan tanpa koordinator
 * ditandai jelas agar segera dibantu.
 */
export function AuctionCard({
  item,
  isActive,
  slug,
  panitiaWa = "",
  className = "",
}: {
  item: ItemWithStatus;
  isActive: boolean;
  slug: string;
  panitiaWa?: string;
  className?: string;
}) {
  const fulfilled = item.status === "fulfilled";
  const hasTarget = item.target_qty != null;
  const pct = hasTarget && item.target_qty! > 0 ? Math.min(100, Math.round((item.received_qty / item.target_qty!) * 100)) : 0;
  const st = STATUS_STYLE[item.status];

  return (
    <div className={`card flex flex-col px-3 py-3 ${className}`}>
      <div className="flex items-center gap-2">
        <ItemIcon name={item.name} category={item.category} kind={item.kind} className="h-10 w-10" iconClassName="h-5 w-5" />
        <span className={`chip ml-auto min-w-0 ${st.chip}`}>
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${st.dot}`} />
          <span className="truncate">{ITEM_STATUS_LABEL[item.status]}</span>
        </span>
      </div>

      <h3 className="mt-2.5 line-clamp-2 text-[14px] font-extrabold leading-snug text-ink">{item.name}</h3>
      <p className="mt-0.5 truncate text-[11px] font-semibold text-stone-500">{item.target_label}</p>

      {/* Progres perkembangan per item */}
      {hasTarget && (
        <div className="mt-2">
          <ProgressBar value={item.received_qty} max={item.target_qty!} />
          <p className="mt-1 text-[10px] font-semibold text-stone-400">
            {item.received_qty > 0 ? `${fmtQty(item.received_qty)} / ${item.target_label}` : "Belum terkumpul"} · {pct}%
          </p>
        </div>
      )}

      {/* Koordinator / patungan / belum ada koordinator */}
      <div className="mt-2 flex flex-wrap items-center gap-1">
        {item.donor_count > 1 && (
          <span className="chip bg-emerald-50 text-emerald-700">
            <Users className="h-3 w-3" /> {item.donor_count} patungan
          </span>
        )}
        {item.pic_name ? (
          <span className="chip min-w-0 max-w-full bg-emerald-50 text-emerald-700">
            <UserCheck className="h-3 w-3 shrink-0" /> <span className="truncate">{item.pic_name}</span>
          </span>
        ) : (
          !fulfilled && (
            <span className="chip bg-amber-100 text-amber-800">
              <UserRound className="h-3 w-3" /> Butuh koordinator
            </span>
          )
        )}
      </div>

      <div className="mt-auto pt-2.5">
        {isActive && !fulfilled ? (
          <HelpForm item={item} eventSlug={slug} panitiaWa={panitiaWa} compact />
        ) : fulfilled ? (
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700">
            <PackageCheck className="h-4 w-4" /> Terpenuhi, terima kasih!
          </p>
        ) : null}
      </div>
    </div>
  );
}
