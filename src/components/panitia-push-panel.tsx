"use client";

import { useCallback, useEffect, useState } from "react";
import { BellRing, BellOff, Loader2, Send, Smartphone, Users, ShieldCheck, Check, Minus } from "lucide-react";
import { enablePush, disablePush, readPushStatus, sendTestPush, type PushStatus } from "@/lib/push-client";
import type { NotifyLogRow } from "@/lib/notify-types";
import { ACTIVITY_ROWS } from "@/lib/notify-types";

/**
 * Panel notifikasi panitia: sakelar perangkat panitia, matriks sasaran
 * (aktivitas mana yang dikirim ke panitia/anggota), dan riwayat pengiriman.
 *
 * Peran perangkat tidak dikirim dari browser: server menandainya "panitia"
 * karena sesi login panitia aktif saat berlangganan.
 */
export function PanitiaPushPanel({
  counts,
  log,
}: {
  counts: { panitia: number; anggota: number };
  log: NotifyLogRow[];
}) {
  const [status, setStatus] = useState<PushStatus>("loading");
  const [endpoint, setEndpoint] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const refresh = useCallback(async () => {
    const r = await readPushStatus();
    setStatus(r.status);
    setEndpoint(r.endpoint);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const on = status === "on";

  async function toggle() {
    setBusy(true);
    setMsg("");
    if (on) {
      await disablePush();
      setStatus("off");
      setEndpoint("");
      setMsg("Notifikasi panitia dimatikan di perangkat ini.");
    } else {
      const r = await enablePush("Panitia");
      if (r.ok) {
        setStatus("on");
        setEndpoint(r.endpoint || "");
        setMsg("Perangkat ini terdaftar sebagai panitia. Kabar pengajuan item baru akan masuk ke sini.");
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
    setMsg(r.ok ? "Notifikasi uji terkirim — cek notifikasi browser atau perangkat ini." : `Gagal: ${r.error || "coba lagi"}`);
    setBusy(false);
  }

  return (
    <div className="space-y-3">
      <section className="card px-5 py-5">
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-ink">
          <BellRing className="h-4 w-4 text-emerald-700" /> Notifikasi di Perangkat Panitia
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-stone-500">
          Aktifkan Web Push pada browser atau PWA yang didukung perangkat ini untuk menerima kabar pengajuan item baru dan kesediaan anggota. Notifikasi memerlukan izin dan dapat dipengaruhi koneksi serta setelan browser/perangkat.
          Perangkat ini ditandai sebagai <b>panitia</b> oleh server selama Anda login.
        </p>

        <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-emerald-50/70 px-4 py-3.5 ring-1 ring-emerald-100">
          <div className="flex min-w-0 items-center gap-3">
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${on ? "bg-emerald-600 text-white" : "bg-stone-200 text-stone-500"}`}>
              {on ? <BellRing className="h-5 w-5" /> : <BellOff className="h-5 w-5" />}
            </span>
            <div className="min-w-0">
              <p className="text-[14px] font-extrabold text-ink">Kabar Lelang untuk Panitia</p>
              <p className="text-[12px] font-semibold text-stone-500">
                {status === "loading" ? "Memeriksa…" : on ? "Aktif di perangkat ini" : status === "unsupported" ? "Tidak didukung browser ini" : status === "denied" ? "Izin diblokir browser" : "Nonaktif"}
              </p>
            </div>
          </div>
          <button
            role="switch"
            aria-checked={on}
            aria-label="Aktifkan atau nonaktifkan notifikasi panitia di perangkat ini"
            onClick={toggle}
            disabled={busy || status === "loading" || status === "unsupported"}
            className={`relative h-7 w-[52px] shrink-0 rounded-full transition-colors disabled:opacity-50 ${on ? "bg-emerald-600" : "bg-stone-300"}`}
          >
            <span className={`absolute top-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-white shadow transition-all ${on ? "left-[26px]" : "left-0.5"}`}>
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />}
            </span>
          </button>
        </div>

        {status === "denied" && (
          <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-[13px] font-semibold text-rose-700">
            Izin notifikasi diblokir. Buka Setelan situs → Notifikasi → Izinkan, lalu muat ulang halaman.
          </p>
        )}
        {on && (
          <>
            <button onClick={test} disabled={busy} className="btn-secondary mt-3 px-4 py-2 text-[13px]">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Kirim Notifikasi Uji
            </button>
            <p className="mt-1 text-[10px] leading-relaxed text-stone-400">Uji dibatasi 10 kali per jam dari alamat IP/jaringan yang sama.</p>
          </>
        )}
        {msg && <p className="mt-3 text-[13px] font-semibold leading-relaxed text-emerald-700">{msg}</p>}

        <div className="mt-4 grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-stone-50 px-3.5 py-3 ring-1 ring-stone-100">
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-stone-400">
              <ShieldCheck className="h-3.5 w-3.5" /> Panitia
            </p>
            <p className="mt-0.5 text-lg font-extrabold text-ink">{counts.panitia} perangkat</p>
          </div>
          <div className="rounded-2xl bg-stone-50 px-3.5 py-3 ring-1 ring-stone-100">
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-stone-400">
              <Users className="h-3.5 w-3.5" /> Anggota
            </p>
            <p className="mt-0.5 text-lg font-extrabold text-ink">{counts.anggota} perangkat</p>
          </div>
        </div>
      </section>

      <section className="card px-5 py-5">
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-ink">
          <Smartphone className="h-4 w-4 text-emerald-700" /> Siapa Menerima Apa
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-stone-500">
          Aturan ini dijalankan otomatis oleh server setiap ada aktivitas. Nomor WhatsApp dan nominal uang tidak pernah ikut dikirim.
        </p>
        <div className="mt-3 overflow-hidden rounded-2xl ring-1 ring-stone-100">
          <table className="w-full text-left text-[12.5px]">
            <thead className="bg-stone-50 text-[11px] font-extrabold uppercase tracking-wide text-stone-500">
              <tr>
                <th className="px-3 py-2">Aktivitas</th>
                <th className="px-2 py-2 text-center">Panitia</th>
                <th className="px-2 py-2 text-center">Anggota</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {ACTIVITY_ROWS.map((r) => (
                <tr key={r.kind}>
                  <td className="px-3 py-2.5 font-bold text-ink">{r.label}</td>
                  <td className="px-2 py-2.5 text-center"><YesNo yes={r.panitia} /></td>
                  <td className="px-2 py-2.5 text-center"><YesNo yes={r.anggota} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card px-5 py-5">
        <h2 className="text-sm font-extrabold text-ink">Riwayat Kabar Terkirim</h2>
        {log.length === 0 ? (
          <p className="mt-2 text-xs leading-relaxed text-stone-500">
            Belum ada kabar yang dikirim. Kabar muncul di sini begitu ada anggota ikut lelang atau mengajukan item.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {log.map((r) => (
              <li key={r.id} className="rounded-2xl bg-stone-50 px-3.5 py-2.5 ring-1 ring-stone-100">
                <p className="text-[13px] font-extrabold leading-snug text-ink">{r.title}</p>
                <p className="mt-0.5 text-[11.5px] font-semibold leading-snug text-stone-500">{r.body}</p>
                <p className="mt-1 text-[11px] font-bold text-stone-400">
                  Terkirim {r.sent} perangkat · panitia {r.panitia} · anggota {r.anggota}
                  {r.failed > 0 ? ` · gagal ${r.failed}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function YesNo({ yes }: { yes: boolean }) {
  return yes ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-extrabold text-emerald-800">
      <Check className="h-3 w-3" strokeWidth={3} /> Ya
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-extrabold text-stone-500">
      <Minus className="h-3 w-3" strokeWidth={3} /> Tidak
    </span>
  );
}
