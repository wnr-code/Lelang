import Link from "next/link";
import { redirect } from "next/navigation";
import { Inbox, Recycle, Moon, ArrowRight, Bell, Lightbulb } from "lucide-react";
import { isPanitia } from "@/lib/auth";
import { getDashboardCounts, getActionQueue } from "@/lib/queries";
import { ROUTINE, nextMalamJumatKe4, formatRoutineDate } from "@/lib/routine";
import { SubmissionStatusChip } from "@/components/ui";
import { CronTrigger } from "@/components/cron-trigger";
import { getActiveEvents } from "@/lib/queries";
import { getRsvpSummary } from "@/lib/push";
import { eventStartsAt, formatEventTime } from "@/lib/event-time";
import { isProjectEvent } from "@/lib/event-type";
import { countSubscribers, getNotifyLog } from "@/lib/notify";
import { PanitiaPushPanel } from "@/components/panitia-push-panel";

export const dynamic = "force-dynamic";
export const metadata = { title: "Notifikasi" };

export default async function NotifikasiPage() {
  if (!(await isPanitia())) redirect("/panitia/login");
  const [counts, queue] = await Promise.all([getDashboardCounts(), getActionQueue()]);
  const nextRoutine = nextMalamJumatKe4();
  const activeEvents = (await getActiveEvents()).filter((ev) => !isProjectEvent(ev.event_type));
  const rsvps = await Promise.all(activeEvents.map(async (ev) => ({ ev, summary: await getRsvpSummary(ev.id) })));
  const [subs, notifyLog] = await Promise.all([countSubscribers(), getNotifyLog(12)]);

  return (
    <div>
      <div className="mb-6 flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
          <Bell className="h-5 w-5" />
        </span>
        <div>
          <h1 className="text-xl font-extrabold text-ink">Notifikasi</h1>
          <p className="text-sm text-stone-500">Hal yang perlu perhatian panitia.</p>
        </div>
      </div>

      <div className="space-y-3">
        <Link href="/panitia/pengajuan" className="card flex items-center gap-4 px-5 py-4 transition hover:shadow-md">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700"><Inbox className="h-5 w-5" /></span>
          <div className="flex-1">
            <p className="text-sm font-extrabold text-ink">{queue.active} pengajuan perlu ditinjau</p>
            <p className="text-xs text-stone-400">Pengajuan bantuan untuk acara dan proyek aktif.</p>
          </div>
          <ArrowRight className="h-4 w-4 text-stone-300" />
        </Link>

        {queue.archived > 0 && (
          <Link href="/panitia/pengajuan?arsip=1" className="card flex items-center gap-4 px-5 py-4 transition hover:shadow-md">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-stone-100 text-stone-500"><Inbox className="h-5 w-5" /></span>
            <div className="flex-1">
              <p className="text-sm font-extrabold text-ink">{queue.archived} pengajuan di kegiatan arsip</p>
              <p className="text-xs text-stone-400">Terpisah dari antrean aktif — buka bagian Arsip.</p>
            </div>
            <ArrowRight className="h-4 w-4 text-stone-300" />
          </Link>
        )}

        <Link href="/panitia/usulan" className="card flex items-center gap-4 px-5 py-4 transition hover:shadow-md">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600"><Lightbulb className="h-5 w-5" /></span>
          <div className="flex-1">
            <p className="text-sm font-extrabold text-ink">{counts.proposalsPending} usulan item menunggu persetujuan</p>
            <p className="text-xs text-stone-400">Tinjau & setujui usulan barang baru dari anggota.</p>
          </div>
          <ArrowRight className="h-4 w-4 text-stone-300" />
        </Link>

        <Link href="/panitia/laporan" className="card flex items-center gap-4 px-5 py-4 transition hover:shadow-md">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-700"><Recycle className="h-5 w-5" /></span>
          <div className="flex-1">
            <p className="text-sm font-extrabold text-ink">{counts.unresolvedSurplus} sisa barang belum diproses</p>
            <p className="text-xs text-stone-400">Tentukan keputusan sisa/berlebih.</p>
          </div>
          <ArrowRight className="h-4 w-4 text-stone-300" />
        </Link>

        <div className="card flex items-center gap-4 px-5 py-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700"><Moon className="h-5 w-5" /></span>
          <div className="flex-1">
            <p className="text-sm font-extrabold text-ink">Pengajian rutin: {formatRoutineDate(nextRoutine)}</p>
            <p className="text-xs text-stone-400">{ROUTINE.time} · {ROUTINE.place}</p>
          </div>
        </div>
      </div>

      <section className="mt-6">
        <h2 className="mb-3 text-xs font-extrabold uppercase tracking-widest text-stone-400">Kabar Lelang ke Layar HP</h2>
        <PanitiaPushPanel counts={subs} log={notifyLog} />
      </section>

      <div className="mt-6 space-y-4">
        <CronTrigger />
        {rsvps.length > 0 && (
          <section aria-labelledby="rsvp-events-title">
            <h2 id="rsvp-events-title" className="mb-3 text-xs font-extrabold uppercase tracking-widest text-stone-400">Konfirmasi Kehadiran Acara</h2>
            <div className="space-y-3">
              {rsvps.map(({ ev, summary }) => {
                const starts = eventStartsAt(ev);
                return (
                  <div key={ev.id} className="card px-5 py-4">
                    <p className="text-sm font-extrabold text-ink">{ev.title}</p>
                    <p className="text-xs text-stone-400">
                      {starts ? starts.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" }) : "Tanggal belum diatur"}
                      {ev.event_time ? ` · ${formatEventTime(ev.event_time)}` : ""}
                    </p>
                    <div className="mt-2 flex gap-2">
                      <span className="chip bg-emerald-100 text-emerald-800">Hadir: {summary.hadir}</span>
                      <span className="chip bg-stone-100 text-stone-600">Tidak: {summary.tidak}</span>
                    </div>
                    {summary.recent.length > 0 && (
                      <ul className="mt-2 space-y-1 text-xs text-stone-500">
                        {summary.recent.slice(0, 6).map((r) => (
                          <li key={r.id}>{r.nickname || "Anggota"} — <b className={r.answer === "hadir" ? "text-emerald-700" : "text-stone-500"}>{r.answer === "hadir" ? "Hadir" : "Tidak"}</b></li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {queue.rows.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-xs font-extrabold uppercase tracking-widest text-stone-400">Pengajuan Perlu Ditinjau</h2>
          <div className="space-y-2">
            {queue.rows.slice(0, 5).map((s) => (
              <div key={s.id} className="card flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-ink">{s.nickname} · {s.item_name}</p>
                  <p className="text-xs text-stone-400">{s.event_title}</p>
                </div>
                <SubmissionStatusChip status={s.status} />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
