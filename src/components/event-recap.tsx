import Image from "next/image";
import { Recycle, Camera, PackageCheck, Heart, Users } from "lucide-react";
import { EmptyState } from "@/components/ui";
import { PjLabel } from "@/components/pj-label";
import {
  PROJECT_ITEM_CATEGORY_LABEL,
  SURPLUS_DECISION_LABEL,
  SURPLUS_CONDITION_LABEL,
  type ItemWithStatus,
  type SurplusRow,
  type PhotoRow,
} from "@/lib/types";
import { ItemNoteText } from "./item-note";
import { receivedDisplay } from "@/lib/item-status";

/**
 * Body rekap publik bersama (dipakai halaman /arsip/[slug] dan /rekap/[slug]).
 * Hanya data publik: kebutuhan, target, terkumpul, PJ, sisa barang, dokumentasi.
 * Tidak memuat nomor WA anggota maupun nominal uang.
 */
export function EventRecapBody({
  items,
  surplus,
  photos,
  project = false,
}: {
  items: ItemWithStatus[];
  surplus: SurplusRow[];
  photos: PhotoRow[];
  project?: boolean;
}) {
  return (
    <>
      {/* Kebutuhan & penanggung jawab */}
      <section className="mt-6">
        <h2 className="mb-3 text-xs font-extrabold uppercase tracking-widest text-stone-400">{project ? "Kebutuhan Proyek & Dukungan" : "Kebutuhan & Patungan"}</h2>
        <div className="card divide-y divide-stone-100">
          {items.map((item) => (
            <div key={item.id} className="px-5 py-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  {project && <span className="mb-1 inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">{PROJECT_ITEM_CATEGORY_LABEL[item.category]}</span>}
                  <p className="text-sm font-extrabold text-ink">{item.name}</p>
                  <p className="text-xs text-stone-400">
                    Target {item.target_label}
                    {/* Sama dengan PDF: penyerahan tanpa angka ditulis apa adanya, bukan "0". */}
                    {item.received_count > 0 && <> · diterima {receivedDisplay(item).text}</>}
                  </p>
                  <ItemNoteText note={item.note} />
                </div>
                {item.status === "fulfilled" ? (
                  <span className="chip shrink-0 bg-emerald-100 text-emerald-800"><PackageCheck className="h-3 w-3" /> Terpenuhi</span>
                ) : item.status === "process" ? (
                  <span className="chip shrink-0 bg-amber-100 text-amber-800">Dalam proses</span>
                ) : item.status === "closed" ? (
                  <span className="chip shrink-0 bg-stone-100 text-stone-600">Ditutup</span>
                ) : (
                  <span className="chip shrink-0 bg-sky-100 text-sky-800">Dibuka</span>
                )}
              </div>
              {(item.donor_count > 1 || item.pic_name) && (
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                  {item.donor_count > 1 && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                      <Users className="h-3.5 w-3.5" /> Patungan · {item.donor_count} orang
                    </span>
                  )}
                  {item.pic_name && (
                    <PjLabel name={item.pic_name} className="text-xs font-bold text-emerald-700" />
                  )}
                </div>
              )}
            </div>
          ))}
          {items.length === 0 && <div className="px-5 py-6 text-center text-xs text-stone-400">{project ? "Tidak ada data kebutuhan proyek." : "Tidak ada data kebutuhan."}</div>}
        </div>
      </section>

      {/* Sisa barang */}
      <section className="mt-6">
        <h2 className="mb-3 text-xs font-extrabold uppercase tracking-widest text-stone-400">{project ? "Sisa Material & Perlengkapan" : "Kelebihan Barang & Pemanfaatannya"}</h2>
        {surplus.length === 0 ? (
          <EmptyState icon={<Recycle className="h-8 w-8" />} title={project ? "Tidak ada sisa material" : "Tidak ada sisa barang"} subtitle={project ? "Material dan perlengkapan yang tercatat sudah tersalurkan." : "Semua barang tersalurkan dengan baik."} />
        ) : (
          <div className="space-y-3">
            {surplus.map((s) => (
              <div key={s.id} className="card px-5 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-extrabold text-ink">{s.item_name}</p>
                    <p className="text-xs text-stone-400">{s.qty_label || "Jumlah tidak dicatat"} · {SURPLUS_CONDITION_LABEL[s.condition]}</p>
                  </div>
                  <span className="chip shrink-0 bg-amber-100 text-amber-800">{SURPLUS_DECISION_LABEL[s.decision]}</span>
                </div>
                {s.decision_note && <p className="mt-2 text-xs leading-relaxed text-stone-500">{s.decision_note}</p>}
                {s.outcome && (
                  <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold leading-relaxed text-emerald-800">
                    Hasil: {s.outcome}
                  </p>
                )}
                {s.pic_name && (
                  <PjLabel name={s.pic_name} className="mt-2 text-xs font-bold text-stone-500" />
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Dokumentasi */}
      <section className="mt-6">
        <h2 className="mb-3 text-xs font-extrabold uppercase tracking-widest text-stone-400">{project ? "Dokumentasi Proyek" : "Dokumentasi Kegiatan"}</h2>
        {photos.length === 0 ? (
          <EmptyState icon={<Camera className="h-8 w-8" />} title="Belum ada foto" subtitle="Dokumentasi akan tampil di sini." />
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {photos.map((p) => (
              <figure key={p.id} className="card overflow-hidden">
                <div className="flex aspect-[4/3] items-center justify-center bg-stone-100">
                  <Image src={p.file_path} alt={p.caption || "Dokumentasi kegiatan"} width={600} height={400} className="h-full w-full object-contain" />
                </div>
                {p.caption && <figcaption className="px-3 py-2 text-[12px] leading-snug text-stone-500">{p.caption}</figcaption>}
              </figure>
            ))}
          </div>
        )}
      </section>

      <div className="mt-8 rounded-2xl bg-emerald-600 px-5 py-5 text-center text-white">
        <Heart className="mx-auto h-6 w-6 fill-rose-300 text-rose-300" />
        <p className="mt-2 text-sm font-extrabold">{project ? "Terima kasih atas gotong royong proyek ini!" : "Terima kasih, orang-orang baik Cigatas!"}</p>
        <p className="mt-1 text-xs text-emerald-100">{project ? "Material, perlengkapan, konsumsi pekerja, tenaga, dan keahlian yang diberikan menjadi bagian dari ikhtiar bersama." : "Kebaikan yang tercatat tidak akan hilang — ia menjadi pelajaran untuk kegiatan berikutnya."}</p>
      </div>
    </>
  );
}
