"use client";

import { useState } from "react";
import { Send, Loader2 } from "lucide-react";

/** Tombol panitia: kirim pengingat yang sudah jatuh tempo sekarang (tanpa menunggu cron). */
export function CronTrigger() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function run() {
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch("/api/cron/reminders", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        const messages = [];
        if (data.sent > 0) messages.push(`Terkirim ${data.sent} pengingat untuk: ${data.events.join(", ")}.`);
        if (data.overdueReminders?.sent > 0) messages.push(`Terkirim ${data.overdueReminders.sent} pengingat tanggal akhir kepada panitia untuk: ${data.overdueReminders.events.join(", ")}.`);
        if (data.thanks?.sent > 0) messages.push(`Terkirim ${data.thanks.sent} ucapan terima kasih untuk: ${data.thanks.events.join(", ")}.`);
        if (data.overdueReminders?.failed > 0) messages.push(`${data.overdueReminders.failed} pengingat panitia gagal dikirim.`);
        setMsg(messages.join(" ") || "Belum ada notifikasi jatuh tempo, atau semua langganan sudah menerima notifikasi.");
      } else {
        setMsg(data.error || "Gagal mengirim pengingat.");
      }
    } catch {
      setMsg("Gagal menghubungi server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card px-5 py-4">
      <p className="text-sm font-extrabold text-ink">Pengingat Push Acara & Panitia</p>
      <p className="mt-1 text-xs leading-relaxed text-stone-500">
        Cron mengirim pengingat 4 jam sebelum acara, ucapan setelah tanggal akhir, dan pengingat harian kepada panitia untuk kegiatan aktif yang tanggal akhirnya lewat. Tombol ini menjalankan pemeriksaan sekarang.
      </p>
      <button onClick={run} disabled={busy} className="btn-primary mt-3 px-4 py-2 text-[14px]">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Kirim Pengingat Sekarang
      </button>
      {msg && <p className="mt-2 text-xs font-semibold text-emerald-700">{msg}</p>}
    </div>
  );
}
