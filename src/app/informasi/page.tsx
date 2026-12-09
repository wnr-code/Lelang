import Link from "next/link";
import Image from "next/image";
import { Moon, Clock3, MapPin, Mic, CalendarDays, ChevronDown, ChevronRight, Megaphone, Archive, Building2 } from "lucide-react";
import { PublicFooter, formatDate, relativeTime } from "@/components/ui";
import { AnnouncementBody } from "@/components/announcement-body";
import { PublicHeader } from "@/components/public-header";
import { getActiveEvents, getArchivedEvents, getAnnouncements } from "@/lib/queries";
import { ROUTINE, nextMalamJumatKe4, formatRoutineDate } from "@/lib/routine";
import { eventTypeLabel, groupPublicEvents, PUBLIC_EVENT_GROUP_META, type PublicEventGroup } from "@/lib/event-type";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Informasi & Agenda Kegiatan",
  description: "Pengumuman, agenda acara, proyek pembangunan, dan jadwal pengajian rutin Korwil Cigatas.",
};

export default async function InformasiPage() {
  const events = await getActiveEvents();
  const archived = await getArchivedEvents();
  const announcements = await getAnnouncements();
  const nextRoutine = nextMalamJumatKe4();
  const activeGroups = groupPublicEvents(events);
  const archivedGroups = groupPublicEvents(archived);
  const groupOrder: PublicEventGroup[] = ["events", "projects"];

  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-5">
        <div className="mb-5 flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
            <Megaphone className="h-6 w-6" strokeWidth={1.9} />
          </span>
          <div>
            <h1 className="text-xl font-extrabold text-ink">Informasi Kegiatan</h1>
            <p className="text-xs text-stone-500">Pengumuman, agenda acara, dan proyek pembangunan Cigatas.</p>
          </div>
        </div>

        {/* Informasi terbaru dari panitia (halaman khusus kelola informasi) */}
        {announcements.length > 0 && (
          <section className="mb-6">
            <h2 className="mb-3 flex items-center gap-2 text-[15px] font-extrabold text-ink">
              <Megaphone className="h-4 w-4 text-emerald-700" /> Informasi Terbaru
            </h2>
            <div className="space-y-3">
              {announcements.map((a) => (
                <details key={a.id} className="card group overflow-hidden">
                  <summary className="flex cursor-pointer list-none items-center gap-3 px-3.5 py-3.5 transition hover:bg-emerald-50/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600 [&::-webkit-details-marker]:hidden">
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-emerald-100 text-emerald-700 ring-1 ring-emerald-900/10">
                      {a.image_path ? (
                        <Image src={a.image_path} alt="" width={112} height={112} className="h-full w-full object-cover" />
                      ) : (
                        <Megaphone className="h-6 w-6" strokeWidth={1.9} />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate text-sm font-extrabold text-ink">{a.title || "Informasi"}</span>
                        <span className="shrink-0 text-[11px] font-semibold text-stone-400">{relativeTime(a.updated_at || a.created_at)}</span>
                      </span>
                      <span className="mt-1 line-clamp-2 whitespace-pre-line text-[12px] leading-relaxed text-stone-500 group-open:hidden">{a.body}</span>
                      <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-700">
                        <span className="group-open:hidden">Lihat detail</span>
                        <span className="hidden group-open:inline">Tutup detail</span>
                      </span>
                    </span>
                    <ChevronDown className="h-4 w-4 shrink-0 text-emerald-700 transition-transform group-open:rotate-180" aria-hidden="true" />
                  </summary>
                  <div className="border-t border-stone-100">
                    {a.image_path && (
                      <div className="flex aspect-[16/9] items-center justify-center bg-stone-100">
                        <Image src={a.image_path} alt={a.title || "Ilustrasi informasi"} width={1200} height={675} className="h-full w-full object-contain" />
                      </div>
                    )}
                    <AnnouncementBody body={a.body} className={`px-4 py-4 text-sm leading-relaxed text-stone-700 ${a.image_path ? "border-t border-stone-100" : ""}`} />
                  </div>
                </details>
              ))}
            </div>
          </section>
        )}

        {/* Pengajian rutin */}
        <section className="card overflow-hidden">
          <div className="banner-grad flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-white">
            <span className="inline-flex items-center gap-2 text-sm font-extrabold">
              <Moon className="h-4 w-4 text-gold" /> Pengajian Rutin
            </span>
            <span className="chip bg-white/20 text-white">{ROUTINE.freq}</span>
          </div>
          <div className="px-5 py-5">
            <Image
              src={ROUTINE.poster}
              alt="Ilustrasi suasana pengajian rutin malam Jumat di masjid"
              width={1200}
              height={675}
              className="aspect-[16/9] w-full rounded-2xl object-cover ring-1 ring-emerald-900/10"
            />
            <div className="mt-4">
              <h2 className="text-lg font-extrabold text-ink">{ROUTINE.title}</h2>
              <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-800">
                <CalendarDays className="h-3.5 w-3.5" /> Berikutnya: {formatRoutineDate(nextRoutine)}
              </p>
              <ul className="mt-3 space-y-2 text-sm text-stone-600">
                <li className="flex items-start gap-2"><Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />{ROUTINE.time}</li>
                <li className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />{ROUTINE.place}</li>
                <li className="flex items-start gap-2">
                  <Mic className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{ROUTINE.speaker}<span className="block text-xs text-stone-400">{ROUTINE.speakerRole}</span></span>
                </li>
              </ul>
              <p className="mt-3 text-xs font-bold text-emerald-700">{ROUTINE.hashtag} · Terbuka untuk anggota Cigatas</p>
            </div>
          </div>
        </section>

        {/* Agenda acara dan proyek memakai kelompok terpisah. */}
        {events.length === 0 ? (
          <section className="mt-7"><div className="card px-5 py-6 text-center text-sm text-stone-500">Belum ada acara atau proyek aktif saat ini.</div></section>
        ) : (
          <div className="mt-7 space-y-6">
            {groupOrder.map((groupKey) => {
              const groupEvents = activeGroups[groupKey];
              if (groupEvents.length === 0) return null;
              const isProjectGroup = groupKey === "projects";
              return (
                <section key={groupKey} aria-labelledby={`agenda-${groupKey}`}>
                  <div className="mb-3">
                    <h2 id={`agenda-${groupKey}`} className="text-[15px] font-extrabold text-ink">{PUBLIC_EVENT_GROUP_META[groupKey].title}</h2>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-stone-400">{PUBLIC_EVENT_GROUP_META[groupKey].description}</p>
                  </div>
                  <div className="space-y-2.5">
                    {groupEvents.map((ev) => (
                      <Link key={ev.id} href={`/kegiatan/${ev.slug}`} className="card flex items-center gap-3 px-4 py-3.5 transition hover:shadow-md">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                          {isProjectGroup ? <Building2 className="h-5 w-5" /> : <CalendarDays className="h-5 w-5" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-extrabold text-ink">{ev.title}</p>
                          <p className="text-[12px] text-stone-500">{isProjectGroup ? "Rencana pengerjaan " : ""}{formatDate(ev.event_date)}{ev.end_date && ev.end_date !== ev.event_date ? ` – ${formatDate(ev.end_date)}` : ""}{!isProjectGroup && ev.location ? ` · ${ev.location}` : ""}</p>
                          <p className="mt-0.5 text-[11px] text-stone-400">{eventTypeLabel(ev.event_type)} · diumumkan {relativeTime(ev.created_at)}</p>
                        </div>
                        <span className="chip shrink-0 bg-emerald-100 text-emerald-800">{isProjectGroup ? "Proyek aktif" : "Aktif"}</span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-stone-300" />
                      </Link>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}

        {/* Riwayat acara dan proyek juga dikelompokkan terpisah. */}
        <section className="mt-7">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[15px] font-extrabold text-ink">Riwayat Kebaikan</h2>
            <Link href="/arsip" className="inline-flex items-center gap-0.5 text-[12px] font-bold text-emerald-700">
              Semua arsip <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {archived.length === 0 ? (
            <div className="card px-5 py-5 text-center text-sm text-stone-500">Belum ada arsip acara atau proyek.</div>
          ) : (
            <div className="space-y-5">
              {groupOrder.map((groupKey) => {
                const groupEvents = archivedGroups[groupKey].slice(0, 4);
                if (groupEvents.length === 0) return null;
                const isProjectGroup = groupKey === "projects";
                return (
                  <section key={groupKey} aria-label={PUBLIC_EVENT_GROUP_META[groupKey].title}>
                    <h3 className="mb-2 text-[13px] font-extrabold text-ink">{isProjectGroup ? "Proyek Pembangunan Selesai" : `${PUBLIC_EVENT_GROUP_META[groupKey].title} Terdahulu`}</h3>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {groupEvents.map((ev) => (
                        <Link key={ev.id} href={`/arsip/${ev.slug}`} className="card flex items-center gap-3 px-4 py-3.5 transition hover:shadow-md">
                          {isProjectGroup ? <Building2 className="h-4 w-4 shrink-0 text-emerald-700" /> : <Archive className="h-4 w-4 shrink-0 text-stone-400" />}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-bold text-ink">{ev.title}</p>
                            <p className="text-[12px] text-stone-400">{formatDate(ev.event_date)} · {eventTypeLabel(ev.event_type)}</p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
