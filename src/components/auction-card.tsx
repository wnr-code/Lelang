import { Users, PackageCheck, Crown, CheckCircle2, Clock3 } from "lucide-react";
import { CommitBar } from "./ui";
import { ItemIcon } from "./item-icon";
import { PjLabel } from "./pj-label";
import { HelpForm } from "./help-form";
import { ItemNote } from "./item-note";
import { itemPercents } from "@/lib/item-status";
import { ITEM_STATUS_LABEL, type ItemStatus, type ItemWithStatus } from "@/lib/types";

const STATUS_STYLE: Record<ItemStatus, { chip: string; dot: string }> = {
  fulfilled: { chip: "bg-emerald-100 text-emerald-800", dot: "bg-emerald-500" },
  process: { chip: "bg-amber-100 text-amber-800", dot: "bg-amber-500" },
  open: { chip: "bg-sky-100 text-sky-800", dot: "bg-sky-500" },
  closed: { chip: "bg-stone-100 text-stone-600", dot: "bg-stone-400" },
};

/**
 * Kartu lelang ringkas untuk grid / carousel. Menampilkan:
 * - progres ganda (komitmen emas + diterima fisik hijau) agar tidak selalu 0%,
 * - NAMA semua donatur patungan (bukan hanya PJ),
 * - tombol "Ikut Lelang".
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
  // "closed" = ditutup panitia tanpa barang masuk, jadi tidak boleh disapu sebagai
  // terpenuhi: tombol bantu tetap muncul bila masih dibuka untuk kegiatan aktif.
  const terpenuhi = item.status === "fulfilled";
  const ditutup = item.status === "closed";
  const selesai = terpenuhi || ditutup;
  const hasTarget = item.target_qty != null && item.target_qty > 0;
  // Satu rumus persentase untuk kartu, papan, dan banner Lelang Live.
  const { committed: commitPct, received: recvPct } = itemPercents(item);
  const barMax = hasTarget ? (item.target_qty as number) : 1;
  const barCommitted = hasTarget ? item.committed_qty : item.donor_count > 0 ? 1 : 0;
  const barReceived = hasTarget ? item.received_qty : item.received_count > 0 ? 1 : 0;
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
      <p className="mt-0.5 truncate text-[11px] font-semibold text-stone-500">Target: {item.target_label}</p>

      {/* Catatan panitia: diketuk untuk membaca utuh (dulu tidak tampil sama sekali) */}
      {item.note?.trim() && (
        <ItemNote name={item.name} targetLabel={item.target_label} note={item.note} compact className="mt-1.5 self-start" />
      )}

      {/* Progres ganda: komitmen (emas) + diterima fisik (hijau) */}
      <div className="mt-2">
        <CommitBar committed={barCommitted} received={barReceived} max={barMax} />
        <div className="mt-1 flex items-center justify-between text-[10px] font-semibold">
          <span className="text-amber-600">Komitmen {commitPct}%</span>
          <span className="text-emerald-700">Diterima {recvPct}%</span>
        </div>
        {hasTarget ? (
          <p className="mt-0.5 text-[10px] text-stone-400">
            {item.committed_label || "0"} komitmen · {item.received_label || "0"} diterima
          </p>
        ) : (
          <p className="mt-0.5 text-[10px] text-stone-400">
            {item.donor_count} orang berkomitmen · {item.received_count} penyerahan diterima
          </p>
        )}
      </div>

      {/* Nama donatur patungan */}
      {item.donors.length > 0 ? (
        <div className="mt-2.5 rounded-xl bg-emerald-50/60 px-2.5 py-2 ring-1 ring-emerald-100">
          <p className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wide text-emerald-700">
            <Users className="h-3 w-3" />
            {item.donor_count > 1 ? `Patungan · ${item.donor_count} orang` : "Donatur"}
          </p>
          <ul className="mt-1 space-y-1">
            {item.donors.map((d, i) => (
              <li key={`${d.name}-${i}`} className="flex items-start gap-1 text-[11px] leading-tight">
                {d.received ? (
                  <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />
                ) : (
                  <Clock3 className="mt-0.5 h-3 w-3 shrink-0 text-amber-500" />
                )}
                <span className="min-w-0 flex-1">
                  <span className="font-bold text-ink">{d.name}</span>
                  {d.is_pic && <Crown className="ml-0.5 inline h-3 w-3 text-gold" aria-label="PJ (Penanggung Jawab)" />}
                  {d.qty_label && <span className="block text-[10px] font-semibold text-stone-400">{d.qty_label}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        !selesai && (
          <span className="chip mt-2.5 bg-amber-100 text-amber-800">
            <PjLabel prefix="Butuh" icon={false} iconClassName="h-3 w-3" />
          </span>
        )
      )}

      <div className="mt-auto pt-2.5">
        {isActive && !selesai ? (
          <HelpForm item={item} eventSlug={slug} panitiaWa={panitiaWa} compact />
        ) : terpenuhi ? (
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700">
            <PackageCheck className="h-4 w-4" /> Terpenuhi, terima kasih!
          </p>
        ) : ditutup ? (
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold text-stone-500">
            <Clock3 className="h-4 w-4" /> Ditutup panitia — belum ada yang diterima
          </p>
        ) : null}
      </div>
    </div>
  );
}
