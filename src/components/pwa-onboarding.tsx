"use client";

import { useCallback, useEffect, useState } from "react";
import { BellRing, BellOff, Check, ChevronRight, Download, Loader2, ShieldCheck, Sparkles, X } from "lucide-react";
import { AuctionIllustration, NotificationPreview } from "@/components/auction-illustration";
import { NICKNAME_KEY } from "@/lib/member-prefs";
import { enablePush, readPushStatus, type PushStatus } from "@/lib/push-client";
import {
  canInstall,
  isAndroid,
  isIOS,
  isStandalone,
  markOnboardingDone,
  onInstallAvailabilityChange,
  onboardingDone,
  onboardingSnoozed,
  promptInstall,
  snoozeOnboarding,
} from "@/lib/pwa-client";

/**
 * Onboarding khusus aplikasi terpasang (PWA).
 *
 * Alur: (1) kenalan papan lelang hidup → (2) contoh kabar yang akan diterima
 * → (3) aktifkan notifikasi. Langkah terakhir adalah gerbang: selama notifikasi
 * belum aktif, aplikasi belum dibuka, sesuai ketentuan panitia bahwa pengguna
 * PWA wajib menyalakan notifikasi.
 *
 * Jalan keluar yang jujur: bila browser tidak mendukung push atau izin sudah
 * diblokir permanen, ditampilkan cara memperbaikinya dan pilihan "nanti saja"
 * sampai sesi berikutnya — supaya anggota tidak terkunci di luar aplikasi.
 */
export function PwaOnboarding() {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [status, setStatus] = useState<PushStatus>("loading");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [nama, setNama] = useState("");
  const [installable, setInstallable] = useState(false);
  const [installed, setInstalled] = useState(false);

  const refresh = useCallback(async () => {
    const r = await readPushStatus();
    setStatus(r.status);
    return r.status;
  }, []);

  useEffect(() => {
    const standalone = isStandalone();
    setInstalled(standalone);
    setInstallable(canInstall());
    try {
      setNama(localStorage.getItem(NICKNAME_KEY) || "");
    } catch {}
    // Pratinjau: panitia bisa membuka /?onboarding=1 untuk melihat alurnya
    // tanpa harus memasang aplikasi lebih dulu.
    let pratinjau = false;
    try {
      pratinjau = new URLSearchParams(window.location.search).get("onboarding") === "1";
    } catch {}
    if (pratinjau) {
      setOpen(true);
      refresh();
      return onInstallAvailabilityChange(() => setInstallable(canInstall()));
    }
    // Gerbang hanya untuk aplikasi terpasang; di tab browser cukup ajakan pasang.
    if (standalone && !onboardingSnoozed()) {
      const done = onboardingDone();
      refresh().then((st) => {
        if (!done) {
          setOpen(true);
          return;
        }
        // Sudah pernah menyiapkan aplikasi, tapi notifikasi mati lagi (dicabut
        // lewat setelan browser/HP): tampilkan langkah aktivasi saja, bukan
        // perkenalan ulang. Perangkat tanpa dukungan push tidak dikunci.
        if (st === "off" || st === "denied") {
          setStep(2);
          setOpen(true);
        }
      });
    }
    return onInstallAvailabilityChange(() => setInstallable(canInstall()));
  }, [refresh]);

  // Kunci gulir latar selama gerbang terbuka, dan tandai untuk pembaca layar.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  async function activate() {
    setBusy(true);
    setMsg("");
    const clean = nama.trim().slice(0, 80);
    if (clean) {
      try {
        localStorage.setItem(NICKNAME_KEY, clean);
      } catch {}
    }
    const r = await enablePush(clean);
    if (r.ok) {
      setStatus("on");
      markOnboardingDone();
      setStep(3);
    } else {
      setStatus(r.denied ? "denied" : "off");
      setMsg(r.error || "Gagal mengaktifkan notifikasi. Coba lagi.");
    }
    setBusy(false);
  }

  async function install() {
    setBusy(true);
    const outcome = await promptInstall();
    if (outcome === "accepted") {
      setInstalled(true);
      setInstallable(false);
    }
    setBusy(false);
  }

  function later() {
    snoozeOnboarding();
    setOpen(false);
  }

  function finish() {
    markOnboardingDone();
    setOpen(false);
  }

  // Ajakan pasang untuk pengunjung yang masih membuka lewat tab browser.
  if (!open) {
    if (installed || !installable) return null;
    return <InstallNudge onInstall={install} busy={busy} />;
  }

  // Pertama kali: wajib aktif, tidak ada tombol lewati. Bila dulu sudah pernah
  // aktif lalu mati lagi, boleh ditunda agar anggota tidak terkunci di luar app.
  const blocked = status === "denied" || status === "unsupported";
  const bolehTunda = blocked || onboardingDone();

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-emerald-950/60 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Penyiapan aplikasi Lelang Kebaikan"
    >
      <div className="animate-fade-up flex max-h-[94dvh] w-full max-w-md flex-col overflow-y-auto rounded-t-[28px] bg-cream px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 shadow-2xl sm:rounded-[28px] sm:pb-5">
        {/* Titik langkah */}
        <div className="mb-4 flex items-center justify-center gap-1.5" aria-hidden>
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className={`h-1.5 rounded-full transition-all ${i === step ? "w-6 bg-emerald-600" : i < step ? "w-1.5 bg-emerald-400" : "w-1.5 bg-stone-300"}`}
            />
          ))}
        </div>

        {step === 0 && (
          <div className="animate-fade-in">
            <AuctionIllustration />
            <h2 className="mt-4 text-center text-[20px] font-extrabold leading-tight text-ink">
              Lelang Kebaikan, kini di layar utama HP Anda
            </h2>
            <p className="mt-2 text-center text-[13.5px] leading-relaxed text-stone-600">
              Bukan lelang uang. Setiap kebutuhan kegiatan dibuka, lalu anggota menawarkan bantuan — barang, sembako,
              atau tenaga. Siapa cepat menawarkan, dia yang tercatat membantu.
            </p>
            <ul className="mt-4 space-y-2">
              <Point icon={<Sparkles className="h-4 w-4" />} text="Papan kebutuhan bergerak langsung, tanpa muat ulang." />
              <Point icon={<BellRing className="h-4 w-4" />} text="Kabar lelang masuk ke layar HP walau aplikasi ditutup." />
              <Point icon={<ShieldCheck className="h-4 w-4" />} text="Nomor WA & nominal uang tidak pernah ikut dalam notifikasi." />
            </ul>
            <button onClick={() => setStep(1)} className="btn-primary mt-5 w-full justify-center py-3 text-[15px]">
              Lanjut <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {step === 1 && (
          <div className="animate-fade-in">
            <h2 className="text-center text-[19px] font-extrabold leading-tight text-ink">Kabar seperti ini yang akan masuk</h2>
            <p className="mt-1.5 text-center text-[13px] leading-relaxed text-stone-600">
              Setiap ada yang ikut lelang, langsung terlihat di layar HP Anda — lengkap dengan jam dan tanggalnya.
            </p>
            <div className="mt-4 space-y-2.5 rounded-[22px] bg-gradient-to-b from-emerald-800 to-emerald-950 p-3.5">
              <NotificationPreview />
              <NotificationPreview
                title="🎉 Air Mineral 10 Dus Terpenuhi!"
                body="Alhamdulillah, kebutuhan sudah diterima panitia. 19:41:07 · Sabtu, 5 Desember 2026"
                delay="0.25s"
              />
              <div className="flex items-center gap-1.5 px-1 pt-0.5 text-[11px] font-bold text-emerald-100/80">
                <span className="animate-dot h-1.5 w-1.5 rounded-full bg-gold" />
                <span className="animate-dot h-1.5 w-1.5 rounded-full bg-gold" style={{ animationDelay: "0.15s" }} />
                <span className="animate-dot h-1.5 w-1.5 rounded-full bg-gold" style={{ animationDelay: "0.3s" }} />
                <span className="ml-1">kabar berikutnya menyusul…</span>
              </div>
            </div>
            <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-[12.5px] font-semibold leading-relaxed text-emerald-800">
              Usulan item baru hanya masuk ke panitia. Anggota menerima kabar ikut lelang, item disetujui, dan item terpenuhi.
            </p>
            <div className="mt-5 flex gap-2">
              <button onClick={() => setStep(0)} className="btn-secondary px-4 py-3 text-[14px]">
                Kembali
              </button>
              <button onClick={() => setStep(2)} className="btn-primary flex-1 justify-center py-3 text-[15px]">
                Aktifkan Notifikasi <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="animate-fade-in">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-lg">
              <BellRing className="h-7 w-7" />
            </div>
            <h2 className="mt-3 text-center text-[19px] font-extrabold leading-tight text-ink">Wajib: nyalakan notifikasi</h2>
            <p className="mt-1.5 text-center text-[13px] leading-relaxed text-stone-600">
              Agar tidak ketinggalan kabar lelang, notifikasi perlu aktif di perangkat ini. Tekan tombol di bawah, lalu
              pilih <strong>Izinkan</strong> pada dialog browser.
            </p>

            <label className="label mt-4" htmlFor="onb-nama">
              Nama Anda (untuk kabar lelang)
            </label>
            <input
              id="onb-nama"
              className="input"
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              placeholder="Contoh: Aep Saepuloh"
              maxLength={80}
              autoComplete="name"
            />

            {status === "unsupported" && (
              <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[12.5px] font-semibold leading-relaxed text-amber-800">
                Browser ini belum mendukung notifikasi push. Buka aplikasi lewat Chrome terbaru di Android, lalu coba lagi.
              </p>
            )}
            {status === "denied" && (
              <div className="mt-3 rounded-xl bg-rose-50 px-3 py-2.5 text-[12.5px] font-semibold leading-relaxed text-rose-700">
                <p className="flex items-center gap-1.5 font-extrabold">
                  <BellOff className="h-4 w-4" /> Izin masih diblokir
                </p>
                <ol className="mt-1.5 list-decimal space-y-0.5 pl-4">
                  <li>Ketuk ikon gembok/setelan di samping alamat situs.</li>
                  <li>Pilih Notifikasi → Izinkan.</li>
                  <li>Muat ulang aplikasi, lalu tekan tombol ini lagi.</li>
                </ol>
              </div>
            )}
            {msg && <p className="mt-3 text-[12.5px] font-semibold leading-relaxed text-rose-700">{msg}</p>}

            <button
              onClick={activate}
              disabled={busy || status === "unsupported"}
              className="btn-primary mt-4 w-full justify-center py-3.5 text-[15px] disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellRing className="h-4 w-4" />}
              {status === "denied" ? "Coba Aktifkan Lagi" : "Izinkan Notifikasi"}
            </button>
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <button onClick={() => setStep(1)} className="text-[13px] font-bold text-stone-500 hover:underline">
                Kembali
              </button>
              {bolehTunda && (
                <button onClick={later} className="text-[13px] font-bold text-stone-500 hover:underline">
                  Nanti saja, buka aplikasi
                </button>
              )}
            </div>
            <p className="mt-3 text-center text-[11.5px] leading-relaxed text-stone-400">
              Notifikasi bisa dimatikan kapan saja lewat menu Pengaturan. Kami tidak mengirim nomor WA atau nominal uang.
            </p>
          </div>
        )}

        {step === 3 && (
          <div className="animate-fade-in text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg">
              <Check className="h-8 w-8" strokeWidth={3} />
            </div>
            <h2 className="mt-3 text-[20px] font-extrabold leading-tight text-ink">Alhamdulillah, notifikasi aktif!</h2>
            <p className="mt-2 text-[13.5px] leading-relaxed text-stone-600">
              Mulai sekarang setiap ada yang ikut lelang, item disetujui, dan item terpenuhi akan langsung muncul di layar
              HP Anda. Selamat berlelang kebaikan.
            </p>
            <div className="mt-4">
              <AuctionIllustration compact />
            </div>
            <button onClick={finish} className="btn-primary mt-5 w-full justify-center py-3.5 text-[15px]">
              Mulai Lelang Kebaikan
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function Point({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <li className="flex items-start gap-2.5 rounded-2xl bg-white px-3.5 py-2.5 ring-1 ring-emerald-900/5">
      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">{icon}</span>
      <span className="text-[13px] font-semibold leading-relaxed text-stone-700">{text}</span>
    </li>
  );
}

/** Ajakan pasang aplikasi untuk pengunjung yang masih di tab browser. */
function InstallNudge({ onInstall, busy }: { onInstall: () => void; busy: boolean }) {
  const [dismissed, setDismissed] = useState(false);
  const [ios, setIos] = useState(false);
  const [android, setAndroid] = useState(false);

  useEffect(() => {
    setIos(isIOS());
    setAndroid(isAndroid());
    try {
      setDismissed(localStorage.getItem("cigatas.install.dismissed") === "1");
    } catch {}
  }, []);

  if (dismissed) return null;

  function dismiss() {
    try {
      localStorage.setItem("cigatas.install.dismissed", "1");
    } catch {}
    setDismissed(true);
  }

  return (
    <div className="fixed inset-x-3 bottom-[calc(5.2rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-md">
      <div className="animate-nav-in flex items-center gap-3 rounded-2xl bg-emerald-800 px-3.5 py-3 text-white shadow-xl ring-1 ring-white/10">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15">
          <Download className="h-4.5 w-4.5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-extrabold leading-tight">Pasang aplikasi Cigatas</p>
          <p className="text-[11.5px] font-semibold leading-tight text-emerald-100/85">
            {ios ? "Ketuk Bagikan → Tambahkan ke Layar Utama." : android ? "Agar kabar lelang masuk ke layar HP." : "Lebih cepat & bisa menerima kabar lelang."}
          </p>
        </div>
        {!ios && (
          <button onClick={onInstall} disabled={busy} className="shrink-0 rounded-xl bg-gold px-3 py-2 text-[12.5px] font-extrabold text-emerald-950 disabled:opacity-60">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Pasang"}
          </button>
        )}
        <button onClick={dismiss} aria-label="Tutup ajakan pasang" className="shrink-0 rounded-lg p-1 text-emerald-100/70 hover:bg-white/10">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
