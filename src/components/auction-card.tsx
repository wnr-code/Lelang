import { PackageCheck, Clock3 } from "lucide-react";
import { CommitBar, ItemStatusChip } from "./ui";
import { ItemIcon } from "./item-icon";
import { PjLabel } from "./pj-label";
import { HelpForm } from "./help-form";
import { ItemNote } from "./item-note";
import { DonorList } from "./donor-list";
import { itemPercents } from "@/lib/item-status";
import type { ItemWithStatus } from "@/lib/types";

/**
 * Kartu lelang ringkas untuk grid / carousel. Menampilkan:
 * - progres ganda (komitmen emas + diterima fisik hijau) agar tidak selalu 0%,
 * - SATU nama di kartu: penanggung jawab (PJ) kebutuhan itu, sisanya lewat
 *   "Lihat semua" — nama & jumlah tidak pernah dipotong,
 * - tombol "Ikut Lelang".
 *
 * Kerapian di HP: badge status, nama item, dan target ditulis UTUH, tidak
 * pernah dipotong. Baris yang sempit memakai flex-wrap supaya turun baris
 * alih-alih berdesakan.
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

  return (
    <div className={`card flex flex-col px-3 py-3 ${className}`}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <ItemIcon
          name={item.name}
          category={item.category}
          kind={item.kind}
          className="h-8 w-8 shrink-0 sm:h-10 sm:w-10"
          iconClassName="h-4 w-4 sm:h-5 sm:w-5"
        />
        <ItemStatusChip status={item.status} size="sm" className="ml-auto" />
      </div>

      <h3 className="mt-2.5 break-words text-[14px] font-extrabold leading-snug text-ink">{item.name}</h3>
      <p className="mt-0.5 break-words text-[11px] font-semibold leading-snug text-stone-500">Target: {item.target_label}</p>

      {/* Catatan panitia: diketuk untuk membaca utuh (dulu tidak tampil sama sekali) */}
      {item.note?.trim() && (
        <ItemNote name={item.name} targetLabel={item.target_label} note={item.note} compact className="mt-1.5 self-start" />
      )}

      {/* Progres ganda: komitmen (emas) + diterima fisik (hijau) */}
      <div className="mt-2">
        <CommitBar committed={barCommitted} received={barReceived} max={barMax} />
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] font-bold">
          <span className="inline-flex items-center gap-1 whitespace-nowrap text-amber-600">
            <span className="h-1.5 w-3 shrink-0 rounded-full bg-amber-300" aria-hidden="true" />
            Komitmen <span className="tabular-nums">{commitPct}%</span>
          </span>
          <span className="inline-flex items-center gap-1 whitespace-nowrap text-emerald-700">
            <span className="h-1.5 w-3 shrink-0 rounded-full bg-gradient-to-r from-emerald-700 to-emerald-500" aria-hidden="true" />
            Diterima <span className="tabular-nums">{recvPct}%</span>
          </span>
        </div>
        {hasTarget ? (
          <p className="mt-1 text-[10px] leading-snug text-stone-400">
            {item.committed_label || "0"} komitmen · {item.received_label || "0"} diterima
          </p>
        ) : (
          <p className="mt-1 text-[10px] leading-snug text-stone-400">
            {item.donor_count} orang berkomitmen · {item.received_count} penyerahan diterima
          </p>
        )}
      </div>

      {/* Nama donatur: cukup PJ di kartu, sisanya lewat "Lihat semua" */}
      {item.donors.length > 0 ? (
        <DonorList
          itemName={item.name}
          donors={item.donors}
          donorCount={item.donor_count}
          hiddenCount={item.hidden_donor_count}
          targetLabel={item.target_label}
          className="mt-2.5"
        />
      ) : item.donor_count > 0 ? (
        <span className="chip mt-2.5 self-start bg-emerald-50 text-emerald-700">
          {item.donor_count} orang membantu · nama tidak ditampilkan
        </span>
      ) : (
        !selesai && (
          <span className="chip mt-2.5 self-start bg-amber-100 text-amber-800">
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
