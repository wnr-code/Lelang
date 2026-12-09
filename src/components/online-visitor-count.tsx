"use client";

import { useEffect, useState } from "react";
import { Wifi, WifiOff } from "lucide-react";

const HEARTBEAT_INTERVAL_MS = 30_000;

type PresenceResponse = { count: number };

export function OnlineVisitorCount() {
  const [count, setCount] = useState<number | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let disposed = false;
    let inFlight = false;

    const heartbeat = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const response = await fetch("/api/presence", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        });
        if (!response.ok) throw new Error("Presence endpoint unavailable");
        const data = await response.json() as PresenceResponse;
        if (!Number.isSafeInteger(data.count) || data.count < 0) throw new Error("Invalid presence response");
        if (!disposed) {
          setCount(data.count);
          setUnavailable(false);
        }
      } catch {
        if (!disposed) {
          setCount(null);
          setUnavailable(true);
        }
      } finally {
        inFlight = false;
      }
    };

    void heartbeat();
    const interval = window.setInterval(() => void heartbeat(), HEARTBEAT_INTERVAL_MS);
    return () => {
      disposed = true;
      window.clearInterval(interval);
    };
  }, []);

  const label = count === null ? unavailable ? "Tidak tersedia" : "Menghitung…" : `${count.toLocaleString("id-ID")} online`;
  const accessibleLabel = count === null
    ? unavailable ? "Jumlah pengunjung aktif tidak tersedia" : "Menghitung pengunjung aktif"
    : `${count.toLocaleString("id-ID")} pengunjung online`;

  return (
    <span
      role="status"
      aria-live="polite"
      aria-label={accessibleLabel}
      title="Perkiraan sesi browser aktif dalam 90 detik terakhir; tidak menyimpan identitas pribadi."
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-extrabold ring-1 ${
        count !== null
          ? "bg-emerald-50 text-emerald-700 ring-emerald-600/15"
          : unavailable
            ? "bg-stone-100 text-stone-500 ring-stone-300/60"
            : "bg-emerald-50 text-emerald-700 ring-emerald-600/15"
      }`}
    >
      {unavailable ? <WifiOff className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" /> : <Wifi className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />}
      {label}
    </span>
  );
}
