"use client";

import { useMemo, useState } from "react";
import { History, UserRound, ShieldCheck, Bot, ChevronDown, FileWarning } from "lucide-react";
import { formatWIBDateTime } from "@/lib/event-time";
import type { AuditRow, StatusEntity } from "@/lib/types";

import { AUDIT_ENTITY_LABEL, AUDIT_STATUS_LABEL } from "@/lib/types";

function statusTone(status: string): string {
  if (["approved", "done", "received", "published"].includes(status)) return "bg-emerald-100 text-emerald-800";
  if (["rejected", "deleted", "purged", "unreceived"].includes(status)) return "bg-rose-100 text-rose-700";
  if (["pending", "needs_confirmation", "disunting", "edited", "pic"].includes(status)) return "bg-amber-100 text-amber-800";
  return "bg-stone-100 text-stone-600";
}

const ACTOR_LABEL: Record<AuditRow["actor"], string> = {
  panitia: "Panitia",
  anggota: "Anggota",
  sistem: "Sistem",
};

/**
 * Jejak audit panitia: siapa mengubah apa dan kapan (selalu WIB).
 *
 * Sebelumnya status_logs hanya tersimpan di basis data tanpa pintu di layar,
 * sehingga panitia tidak bisa menelusuri perubahan. Panel ini read-only —
 * tidak ada tombol ubah/hapus, supaya jejaknya tetap bisa dipercaya.
 */
export function AuditTrailPanel({
  rows,
  detached = [],
  pageSize = 12,
}: {
  rows: AuditRow[];
  /** Catatan yang datanya sudah dihapus — tetap ditampilkan, tidak disembunyikan. */
  detached?: AuditRow[];
  pageSize?: number;
}) {
  const [filter, setFilter] = useState<"all" | StatusEntity>("all");
  const [shown, setShown] = useState(pageSize);

  const filtered = useMemo(
    () => (filter === "all" ? rows : rows.filter((r) => r.entity_type === filter)),
    [rows, filter]
  );
  const counts = useMemo(() => {
    const m: Record<string, number> = { all: rows.length, submission: 0, proposal: 0, fulfillment: 0 };
    for (const r of rows) m[r.entity_type] = (m[r.entity_type] ?? 0) + 1;
    return m;
  }, [rows]);

  const tabs: Array<{ key: "all" | StatusEntity; label: string }> = [
    { key: "all", label: "Semua" },
    { key: "submission", label: "Pengajuan" },
    { key: "fulfillment", label: "Donatur" },
    { key: "proposal", label: "Usulan" },
  ];

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-widest text-stone-400">
          <History className="h-3.5 w-3.5" /> Jejak Audit
        </h2>
        <span className="text-[11px] font-semibold text-stone-400">Waktu WIB · terbaru lebih dulu</span>
      </div>

      <div className="card px-4 py-3.5">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => { setFilter(t.key); setShown(pageSize); }}
              aria-pressed={filter === t.key}
              className={`rounded-full px-3 py-1.5 text-[12px] font-bold ring-1 transition active:scale-[0.96] ${
                filter === t.key ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-stone-500 ring-stone-200 hover:bg-emerald-50"
              }`}
            >
              {t.label}
              <span className={`ml-1.5 text-[11px] ${filter === t.key ? "text-emerald-100" : "text-stone-400"}`}>{counts[t.key] ?? 0}</span>
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <p className="mt-3 rounded-xl bg-stone-50 px-3 py-3 text-[12px] font-semibold text-stone-500">
            Belum ada catatan untuk saringan ini.
          </p>
        ) : (
          <ol className="mt-3 space-y-2">
            {filtered.slice(0, shown).map((r) => (
              <AuditItem key={r.id} row={r} />
            ))}
          </ol>
        )}

        {filtered.length > shown && (
          <button
            type="button"
            onClick={() => setShown((n) => n + pageSize)}
            className="btn-secondary mt-3 w-full py-2 text-[12px]"
          >
            <ChevronDown className="h-4 w-4" /> Lihat {Math.min(pageSize, filtered.length - shown)} lagi
            <span className="text-stone-400">({filtered.length - shown} tersisa)</span>
          </button>
        )}
      </div>

      {detached.length > 0 && (
        <div className="card mt-3 px-4 py-3.5">
          <p className="flex items-start gap-1.5 text-[12px] font-extrabold text-stone-600">
            <FileWarning className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            Data sudah dihapus ({detached.length})
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-stone-400">
            Catatan ini tetap disimpan walau datanya dihapus, supaya penghapusan bisa ditelusuri.
          </p>
          <ol className="mt-2.5 space-y-2">
            {detached.slice(0, 6).map((r) => (
              <AuditItem key={`d-${r.id}`} row={r} />
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

function AuditItem({ row }: { row: AuditRow }) {
  const ActorIcon = row.actor === "panitia" ? ShieldCheck : row.actor === "anggota" ? UserRound : Bot;
  const label = AUDIT_STATUS_LABEL[row.status] ?? row.status;
  return (
    <li className="rounded-xl bg-stone-50/80 px-3 py-2.5 ring-1 ring-stone-100">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className={`chip shrink-0 whitespace-nowrap ${statusTone(row.status)}`}>{label}</span>
        <span className="chip shrink-0 whitespace-nowrap bg-white text-stone-500 ring-1 ring-stone-200">
          {AUDIT_ENTITY_LABEL[row.entity_type] ?? row.entity_type}
        </span>
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-stone-500">
          <ActorIcon className="h-3 w-3" /> {ACTOR_LABEL[row.actor] ?? row.actor}
        </span>
        <span className="ml-auto text-[11px] font-semibold text-stone-400">{formatWIBDateTime(row.created_at)}</span>
      </div>
      {(row.item_name || row.subject) && (
        <p className="mt-1.5 break-words text-[12.5px] font-bold leading-snug text-ink">
          {row.item_name || "—"}
          {row.subject && <span className="font-semibold text-stone-500"> · {row.subject}</span>}
        </p>
      )}
      {row.note && <p className="mt-1 break-words text-[11.5px] leading-relaxed text-stone-500">{row.note}</p>}
    </li>
  );
}
