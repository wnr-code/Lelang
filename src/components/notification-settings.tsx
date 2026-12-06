"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, BellOff, BellRing, CalendarDays, ChevronRight, Info, Loader2, Megaphone, Send } from "lucide-react";
import { REMINDER_HOURS } from "@/lib/event-time";
import { NICKNAME_KEY } from "@/lib/member-prefs";
import { readPushStatus, enablePush, disablePush, sendTestPush, type PushStatus } from "@/lib/push-client";

/** Pengaturan satu sakelar untuk seluruh kabar di perangkat anggota ini. */
export function NotificationSettings() {
  const [status, setStatus] = useState<PushStatus>("loading");
  const [busy, setBusy] = useState(false);
  const [endpoint, setEndpoint] = useState("");
  const [msg, setMsg] = useState("");

  const nickname = () => {
    try { return localStorage.getItem(NICKNAME_KEY) || ""; } catch { return ""; }
  };

  const refresh = useCallback(async () => {
    const r = await readPushStatus();
    setStatus(r.status);
    setEndpoint(r.endpoint);
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const on = status === "on";
  const disabled = busy || status === "loading" || status === "unsupported";
  const statusLabel = status === "loading"
    ? "Memeriksa perangkat…"
    : on
      ? "Aktif di perangkat ini"
      : status === "unsupported"
        ? "Tidak didukung browser ini"
        : status === "denied"
          ? "Izin diblokir browser"
          : "Nonaktif";

  async function toggle() {
    if (disabled) return;
    setBusy(true);
    setMsg("");
    if (on) {
      await disablePush();
      setStatus("off");
      setEndpoint("");
      setMsg("Semua notifikasi dimatikan di perangkat ini.");
    } else {
      const r = await enablePush(nickname());
      if (r.ok) {
        setStatus("on");
        setEndpoint(r.endpoint || "");
        setMsg(`Alhamdulillah, notifikasi aktif. Kabar lelang langsung masuk ke layar HP, dan pengingat acara muncul ${REMINDER_HOURS} jam sebelum mulai.`);
      } else {
        setStatus(r.denied ? "denied" : "off");
        setMsg(r.error || "Gagal mengaktifkan notifikasi.");
      }
    }
    setBusy(false);
  }

  async function test() {
    setBusy(true);
    setMsg("");
    const r = await sendTestPush(endpoint);
    setMsg(r.ok ? "Notifikasi uji terkirim — cek layar Android Anda." : `Gagal: ${r.error || "coba lagi"}`);
    setBusy(false);
  }

  return (
    <section className="card overflow-hidden rounded-[24px]">
      <div className="flex items-start gap-3 border-b border-stone-100 px-4 py-4 sm:px-5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
          <Bell className="h-5 w-5" strokeWidth={1.9} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-extrabold text-ink">Notifikasi</h2>
          <p className="mt-1 text-xs leading-relaxed text-stone-500">
            Atur kabar penting yang masuk langsung ke perangkat ini.
          </p>
        </div>
      </div>

      <div className="px-4 py-4 sm:px-5 sm:py-5">
        <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-stone-400">Meliputi</p>
        <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Jenis notifikasi">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1.5 text-[10px] font-bold text-emerald-800">
            <BellRing className="h-3 w-3" /> Kabar lelang
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1.5 text-[10px] font-bold text-emerald-800">
            <CalendarDays className="h-3 w-3" /> Pengingat acara
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1.5 text-[10px] font-bold text-emerald-800">
            <Megaphone className="h-3 w-3" /> Info panitia
          </span>
          <span className="rounded-full bg-emerald-50 px-2.5 py-1.5 text-[10px] font-bold text-emerald-800">
            Pengajian rutin
          </span>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-stone-400">
          Pengingat acara dikirim {REMINDER_HOURS} jam sebelum mulai. Tidak perlu memasang aplikasi tambahan.
        </p>

        <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-emerald-100 bg-gradient-to-r from-emerald-50/80 to-white px-3.5 py-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${on ? "bg-emerald-600 text-white" : "bg-stone-100 text-stone-500"}`}>
              {on ? <BellRing className="h-5 w-5" /> : <BellOff className="h-5 w-5" />}
            </span>
            <div className="min-w-0">
              <p className="text-[13px] font-extrabold text-ink">Semua notifikasi</p>
              <p className={`mt-0.5 text-[11px] font-semibold ${on ? "text-emerald-700" : "text-stone-500"}`}>
                {statusLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label="Aktifkan atau nonaktifkan semua notifikasi"
            aria-busy={busy}
            onClick={toggle}
            disabled={disabled}
            className={`relative h-7 w-[52px] shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${on ? "bg-emerald-600" : "bg-stone-300"}`}
          >
            <span className={`absolute top-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-white shadow transition-all ${on ? "left-[26px]" : "left-0.5"}`}>
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />}
            </span>
          </button>
        </div>

        {status === "unsupported" && (
          <div role="status" className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11px] font-semibold leading-relaxed text-amber-800">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <p>Browser ini belum mendukung notifikasi push. Coba buka lewat Chrome Android dan izinkan notifikasi.</p>
          </div>
        )}
        {status === "denied" && (
          <div role="status" className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[11px] font-semibold leading-relaxed text-rose-700">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <p>Izin notifikasi diblokir. Izinkan dari Setelan situs browser, lalu muat ulang halaman.</p>
          </div>
        )}

        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {on && (
            <button
              type="button"
              onClick={test}
              disabled={busy}
              className="btn-secondary min-h-11 w-full rounded-xl px-4 py-2.5 text-[12px]"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Coba notifikasi
            </button>
          )}
          <Link
            href="/notifikasi"
            className={`inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-[12px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 ${on ? "bg-stone-50 text-stone-600 ring-1 ring-stone-200 hover:bg-stone-100" : "btn-secondary"}`}
          >
            Lihat semua notifikasi <ChevronRight className="h-4 w-4" />
          </Link>
        </div>

        {msg && (
          <p
            role="status"
            aria-live="polite"
            className={`mt-3 rounded-xl border px-3 py-2.5 text-[11px] font-semibold leading-relaxed ${msg.startsWith("Gagal") ? "border-rose-200 bg-rose-50 text-rose-700" : "border-emerald-100 bg-emerald-50 text-emerald-800"}`}
          >
            {msg}
          </p>
        )}
      </div>
    </section>
  );
}
