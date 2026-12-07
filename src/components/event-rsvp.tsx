"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, XCircle, Loader2, CalendarCheck2, Pencil } from "lucide-react";
import { REMINDER_HOURS } from "@/lib/event-time";
import { readPushStatus } from "@/lib/push-client";
import { isCigatasQuietTime, readCigatasAudioPreferences } from "@/lib/cigatas-audio-preferences";

/**
 * Konfirmasi kehadiran sekali-jawab: begitu perangkat ini menjawab Hadir/Tidak,
 * jawabannya disimpan (localStorage + server) dan kartu berubah menjadi status,
 * bukan tombol yang muncul berulang setiap kali halaman dibuka.
 *
 * Komponen ini juga menjalankan pengingat lokal cadangan (tanpa UI) bila halaman
 * terbuka saat jendela pengingat tiba — tanpa tombol RSVP bila sudah konfirmasi.
 * Semua kontrol notifikasi (aktif/nonaktif/uji) terpusat di halaman Pengaturan.
 */
const answerKey = (eventId: number) => `cigatas.rsvp_${eventId}`;

export function EventRsvp({
  eventId,
  eventTitle,
  eventSlug,
  startsAt,
}: {
  eventId: number;
  eventTitle: string;
  eventSlug?: string;
  startsAt?: string | null;
}) {
  const [answer, setAnswer] = useState<"hadir" | "tidak" | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [endpoint, setEndpoint] = useState("");
  const [msg, setMsg] = useState("");

  const nickname = () => {
    try { return localStorage.getItem("cigatas.nickname") || ""; } catch { return ""; }
  };

  /* Pulihkan jawaban: server sumber kebenaran, localStorage cadangan offline. */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let cached: "hadir" | "tidak" | null = null;
      try {
        const v = localStorage.getItem(answerKey(eventId));
        if (v === "hadir" || v === "tidak") cached = v;
      } catch {}
      const r = await readPushStatus();
      if (cancelled) return;
      setEndpoint(r.endpoint);
      try {
        const res = await fetch(`/api/rsvp?eventId=${eventId}&endpoint=${encodeURIComponent(r.endpoint)}&nickname=${encodeURIComponent(nickname())}`);
        const data = await res.json();
        if (cancelled) return;
        if (data.answer === "hadir" || data.answer === "tidak") {
          setAnswer(data.answer);
          try { localStorage.setItem(answerKey(eventId), data.answer); } catch {}
        } else if (cached) {
          setAnswer(cached);
        }
      } catch {
        if (!cancelled && cached) setAnswer(cached);
      }
      if (!cancelled) setLoaded(true);
    })();
    return () => { cancelled = true; };
  }, [eventId]);

  /* Pengingat lokal cadangan (cron tetap sumber utama). Tanpa UI; hormati jawaban. */
  useEffect(() => {
    if (!loaded || !endpoint || !startsAt) return;
    const start = new Date(startsAt).getTime();
    const remind = start - REMINDER_HOURS * 3600_000;
    const now = Date.now();
    if (now >= start) return;
    const key = `cigatas.local_reminder_${eventId}`;
    const fire = async () => {
      try {
        if (localStorage.getItem(key)) return;
        localStorage.setItem(key, String(Date.now()));
        const reg = await navigator.serviceWorker.ready;
        const ask = !answer;
        const audioPreferences = readCigatasAudioPreferences();
        const silent = !audioPreferences.pushSound || isCigatasQuietTime(audioPreferences);
        await reg.showNotification(`⏰ ${eventTitle} — ${REMINDER_HOURS} jam lagi`, {
          body: ask ? "Insya Allah hadir? Tekan Hadir atau Tidak." : "Konfirmasi Anda sudah tercatat. Sampai jumpa di lokasi.",
          silent,
          icon: "/icon-192.png",
          badge: "/icon-192.png",
          tag: `acara-${eventId}`,
          requireInteraction: true,
          data: { url: eventSlug ? `/kegiatan/${eventSlug}` : "/notifikasi", eventId, type: "reminder", askRsvp: ask, voiceId: "reminder" },
          actions: ask
            ? [{ action: "hadir", title: "✅ Hadir" }, { action: "tidak", title: "🙏 Tidak" }]
            : [{ action: "buka", title: "Buka" }],
        } as NotificationOptions);
      } catch {}
    };
    if (now >= remind) { fire(); return; }
    const id = setTimeout(fire, Math.min(remind - now, 2_147_483_647));
    return () => clearTimeout(id);
  }, [loaded, endpoint, startsAt, eventId, eventTitle, eventSlug, answer]);

  async function rsvp(a: "hadir" | "tidak") {
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch("/api/rsvp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId, endpoint, nickname: nickname(), answer: a }),
      });
      if (res.ok) {
        setAnswer(a);
        setEditing(false);
        try { localStorage.setItem(answerKey(eventId), a); } catch {}
        setMsg(a === "hadir" ? "Alhamdulillah, konfirmasi hadir tercatat. Jazakumullah khairan." : "Konfirmasi tercatat. Semoga bisa ikut di kegiatan berikutnya.");
      } else {
        setMsg("Gagal menyimpan konfirmasi. Coba lagi.");
      }
    } catch {
      setMsg("Gagal menyimpan konfirmasi. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  if (!loaded) {
    return (
      <div className="card px-5 py-4">
        <p className="flex items-center gap-2 text-[13px] font-semibold text-stone-400">
          <Loader2 className="h-4 w-4 animate-spin" /> Memuat konfirmasi kehadiran…
        </p>
      </div>
    );
  }

  /* Sudah menjawab → tampilkan status ringkas, bukan tombol berulang. */
  if (answer && !editing) {
    return (
      <div className="card px-5 py-4">
        <div className="flex items-center gap-3">
          <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${answer === "hadir" ? "bg-emerald-100 text-emerald-700" : "bg-stone-100 text-stone-500"}`}>
            {answer === "hadir" ? <CalendarCheck2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-extrabold text-ink">Konfirmasi kehadiran — {eventTitle}</p>
            <p className={`text-[13px] font-bold ${answer === "hadir" ? "text-emerald-700" : "text-stone-500"}`}>
              {answer === "hadir" ? "Anda konfirmasi HADIR ✓" : "Anda konfirmasi TIDAK hadir"} · tercatat
            </p>
          </div>
          <button onClick={() => { setEditing(true); setMsg(""); }} className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[12px] font-bold text-stone-400 transition hover:bg-stone-100 hover:text-emerald-700">
            <Pencil className="h-3.5 w-3.5" /> Ubah
          </button>
        </div>
        {msg && <p className="mt-3 text-[13px] font-semibold leading-relaxed text-emerald-700">{msg}</p>}
      </div>
    );
  }

  /* Belum menjawab (atau sedang mengubah) → tombol sekali-jawab. */
  return (
    <div className="card px-5 py-4">
      <p className="text-[13px] font-extrabold text-emerald-800">Konfirmasi kehadiran — {eventTitle}</p>
      <p className="mt-0.5 text-[12px] leading-relaxed text-stone-500">Cukup sekali — jawaban Anda tersimpan dan tidak ditanyakan lagi.</p>
      <div className="mt-2 flex gap-2">
        <button
          onClick={() => rsvp("hadir")}
          disabled={busy}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2.5 text-[14px] font-extrabold text-emerald-800 ring-1 ring-emerald-200 transition hover:bg-emerald-100 active:scale-[0.98] disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} Hadir
        </button>
        <button
          onClick={() => rsvp("tidak")}
          disabled={busy}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2.5 text-[14px] font-extrabold text-stone-600 ring-1 ring-stone-200 transition hover:bg-stone-100 active:scale-[0.98] disabled:opacity-60"
        >
          <XCircle className="h-4 w-4" /> Tidak
        </button>
      </div>
      {editing && (
        <button onClick={() => { setEditing(false); setMsg(""); }} className="mt-2 text-[12px] font-bold text-stone-400 hover:text-emerald-700">
          Batal
        </button>
      )}
      {msg && <p className="mt-3 text-[13px] font-semibold leading-relaxed text-emerald-700">{msg}</p>}
    </div>
  );
}
