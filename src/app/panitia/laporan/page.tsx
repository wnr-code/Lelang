import Link from "next/link";
import { redirect } from "next/navigation";
import { Recycle, ExternalLink, Info, AlertTriangle } from "lucide-react";
import { isPanitia } from "@/lib/auth";
import { getAllEvents, getItemsWithStatus, getSurplus, getPhotos, getFulfillmentsForEvent } from "@/lib/queries";
import { getAuditTrail, getDetachedAudit, detachedForEvent } from "@/lib/audit";
import { AuditTrailPanel } from "@/components/audit-trail";
import { SurplusSection, PhotoSection } from "@/components/panitia-surplus";
import { ExportPanel } from "@/components/panitia-export";
import { EmptyState, ItemStatusChip } from "@/components/ui";
import { PjLabel, PJ_LEGEND } from "@/components/pj-label";
import { SURPLUS_DECISION_LABEL } from "@/lib/types";
import { receivedDisplay, summarizeAuction } from "@/lib/item-status";
import { unitConflict } from "@/lib/qty";
import { formatWIBDate } from "@/lib/event-time";

export const dynamic = "force-dynamic";

export default async function LaporanPage({ searchParams }: { searchParams: Promise<{ event?: string }> }) {
  if (!(await isPanitia())) redirect("/panitia/login");
  const sp = await searchParams;
  const events = await getAllEvents();
  const selectedId = sp.event ? Number(sp.event) : (events.find((e) => e.status === "active")?.id ?? events[0]?.id);
  const selected = events.find((e) => e.id === selectedId);

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-xl font-extrabold text-ink">Laporan & Sisa Barang</h1>
        <p className="mt-0.5 text-sm text-stone-500">Rekap, rincian donatur, sisa barang, dokumentasi, dan jejak audit.</p>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-amber-50 px-4 py-3 ring-1 ring-amber-100">
        <p className="min-w-[220px] flex-1 text-[12px] leading-relaxed text-amber-900">
          <b>Laporan ini khusus barang/tenaga.</b> Infaq Dana tidak dijumlahkan ke sini agar tidak
          tercampur. Buku uang dan catatan publiknya ada di halaman terpisah.
        </p>
        <Link href="/panitia/infaq-dana" className="btn-secondary px-3.5 py-2 text-xs">
          Buka Infaq Dana
        </Link>
      </div>

      <div className="mb-4 flex flex-wrap gap-1.5">
        {events.map((ev) => (
          <Link
            key={ev.id}
            href={`/panitia/laporan?event=${ev.id}`}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold ring-1 transition ${selectedId === ev.id ? "bg-emerald-600 text-white ring-emerald-600" : "bg-white text-stone-500 ring-stone-200 hover:bg-emerald-50"}`}
          >
            {ev.title}
          </Link>
        ))}
      </div>

      {!selected ? (
        <EmptyState icon={<Recycle className="h-10 w-10" />} title="Belum ada kegiatan" subtitle="Buat kegiatan dulu di menu Kelola Kegiatan." />
      ) : (
        <LaporanView eventId={selected.id} eventSlug={selected.slug} eventTitle={selected.title} />
      )}
    </div>
  );
}

async function LaporanView({ eventId, eventSlug, eventTitle }: { eventId: number; eventSlug: string; eventTitle: string }) {
  const [items, surplus, photos, fulfillments, audit, detached] = await Promise.all([
    getItemsWithStatus(eventId),
    getSurplus(eventId),
    getPhotos(eventId),
    getFulfillmentsForEvent(eventId),
    getAuditTrail(eventId, 120),
    getDetachedAudit(20),
  ]);

  const totalReceived = fulfillments.filter((f) => f.received === 1).length;
  const resolved = surplus.filter((s) => s.outcome).length;
  const stats = summarizeAuction(items);
  const manual = fulfillments.filter((f) => f.submission_id == null).length;
  const konflik = items.filter((i) => unitConflict(i.target_label, i.unit));
  const tanpaAngka = items.filter((i) => (i.received_unnumbered ?? 0) > 0);

  return (
    <div className="space-y-8">
      {/* Rekap */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xs font-extrabold uppercase tracking-widest text-stone-400">Rekap Pemenuhan — {eventTitle}</h2>
          <a href={`/rekap/${eventSlug}`} target="_blank" className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline">
            <ExternalLink className="h-3.5 w-3.5" /> Pratinjau publik
          </a>
        </div>
        <p className="mb-1.5 text-[11px] font-semibold text-stone-400">{PJ_LEGEND}</p>
        <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <MiniStat label="Terpenuhi" value={`${stats.fulfilled}/${stats.total}`} tone="emerald" />
          <MiniStat label="Dalam proses" value={String(stats.process)} tone="amber" />
          <MiniStat label="Donatur" value={`${stats.donors} orang`} />
          <MiniStat label="Kesediaan" value={`${stats.commitments} catatan`} />
        </div>
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-stone-100 text-[12px] font-extrabold uppercase tracking-wide text-stone-400">
                <th className="px-4 py-3">Barang</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">Diterima</th>
                <th className="px-4 py-3">Serah</th>
                <th className="px-4 py-3"><PjLabel icon={false} /></th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-50">
              {items.map((i) => {
                const rec = receivedDisplay(i);
                return (
                  <tr key={i.id}>
                    <td className="px-4 py-3 font-bold text-ink">{i.name}</td>
                    <td className="px-4 py-3 text-stone-500">{i.target_label}</td>
                    <td className={`px-4 py-3 ${rec.unnumbered > 0 ? "font-semibold text-amber-700" : "text-stone-500"}`}>{rec.text}</td>
                    <td className="px-4 py-3 text-stone-500">{i.received_count}/{i.delivery_count}</td>
                    <td className="px-4 py-3 text-stone-500">{i.pic_name || "—"}</td>
                    <td className="px-4 py-3">
                      <ItemStatusChip status={i.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-stone-400">
          <b>Serah</b> = catatan penyerahan yang sudah diterima dibanding total catatan. Angka di tabel ini sama dengan
          kartu publik dan isi PDF/Excel.
        </p>
        <div className="mt-3 grid grid-cols-3 gap-3">
          <MiniStat label="Barang diterima" value={`${totalReceived} catatan`} />
          <MiniStat label="Sisa tercatat" value={`${surplus.length} barang`} />
          <MiniStat label="Sisa diproses" value={`${resolved}/${surplus.length}`} />
        </div>

        {(konflik.length > 0 || tanpaAngka.length > 0 || manual > 0) && (
          <div className="mt-3 space-y-2">
            {manual > 0 && (
              <NoteLine icon={<Info className="h-3.5 w-3.5" />} tone="emerald">
                {manual} catatan donatur dicatat langsung panitia (tanpa pengajuan anggota) — sudah ikut terhitung pada kolom Diterima dan jumlah donatur.
              </NoteLine>
            )}
            {tanpaAngka.length > 0 && (
              <NoteLine icon={<Info className="h-3.5 w-3.5" />} tone="amber">
                {tanpaAngka.length} kebutuhan diterima tanpa angka jumlah: {tanpaAngka.map((i) => i.name).join(", ")}. Ditampilkan sebagai &quot;tanpa angka&quot;, bukan nol.
              </NoteLine>
            )}
            {konflik.length > 0 && (
              <NoteLine icon={<AlertTriangle className="h-3.5 w-3.5" />} tone="rose">
                Satuan berbeda dengan target tertulis: {konflik.map((i) => `${i.name} ("${i.unit}" vs "${i.target_label}")`).join("; ")}. Perbaiki satuan di menu Barang bila perlu — laporan tidak mengubah data.
              </NoteLine>
            )}
          </div>
        )}
      </section>

      <ExportPanel eventId={eventId} eventSlug={eventSlug} />

      <SurplusSection eventId={eventId} items={items} surplus={surplus} />
      <PhotoSection eventId={eventId} photos={photos} />

      <AuditTrailPanel rows={audit} detached={detachedForEvent(detached, items.map((i) => i.name))} />
    </div>
  );
}

function MiniStat({ label, value, tone = "ink" }: { label: string; value: string; tone?: "ink" | "emerald" | "amber" }) {
  const color = tone === "emerald" ? "text-emerald-700" : tone === "amber" ? "text-amber-700" : "text-ink";
  return (
    <div className="card px-4 py-3">
      <p className={`text-sm font-extrabold ${color}`}>{value}</p>
      <p className="text-[12px] font-semibold text-stone-400">{label}</p>
    </div>
  );
}

/** Catatan kejujuran data di bawah tabel — bukan galat, tapi perlu dibaca. */
function NoteLine({ icon, tone, children }: { icon: React.ReactNode; tone: "emerald" | "amber" | "rose"; children: React.ReactNode }) {
  const styles = {
    emerald: "bg-emerald-50 text-emerald-900 ring-emerald-100",
    amber: "bg-amber-50 text-amber-900 ring-amber-100",
    rose: "bg-rose-50 text-rose-800 ring-rose-100",
  }[tone];
  return (
    <p className={`flex items-start gap-1.5 rounded-xl px-3 py-2 text-[11.5px] leading-relaxed ring-1 ${styles}`}>
      <span className="mt-0.5 shrink-0">{icon}</span>
      <span className="min-w-0">{children}</span>
    </p>
  );
}
