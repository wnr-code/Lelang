"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import {
  BellRing, BellOff, Check, ChevronRight, Download, Loader2, HandHeart, Search, PackageCheck, Sparkles, X,
} from "lucide-react";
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
 * Sambutan aplikasi terpasang (PWA) untuk pengguna umum.
 *
 * Alur: (1) sambutan & nilai aplikasi → (2) cara ikut lelang dalam tiga langkah
 * → (3) contoh kabar + ajakan menyalakan notifikasi → (4) siap berbagi.
 *
 * Notifikasi diperlukan agar kabar kebaikan sampai ke perangkat; selama izin
 * belum diberikan, aplikasi menampilkan langkah aktivasi. Bila browser tidak
 * mendukung atau izin diblokir, tersedia panduan perbaikan dan pilihan menunda
 * satu sesi supaya pengguna tidak terkunci di luar aplikasi.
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
    // Pratinjau: buka /?onboarding=1 untuk melihat alur sambutan tanpa memasang.
    let pratinjau = false;
    try {
      pratinjau = new URLSearchParams(window.location.search).get("onboarding") === "1";
    } catch {}
    if (pratinjau) {
      setOpen(true);
      refresh();
      return onInstallAvailabilityChange(() => setInstallable(canInstall()));
    }
    // Sambutan penuh hanya di aplikasi terpasang; di tab browser cukup ajakan pasang.
    if (standalone && !onboardingSnoozed()) {
      const done = onboardingDone();
      refresh().then((st) => {
        if (!done) {
          setOpen(true);
          return;
        }
        // Pernah aktif lalu izin dicabut: tampilkan langkah aktivasi saja.
        if (st === "off" || st === "denied") {
          setStep(2);
          setOpen(true);
        }
      });
    }
    return onInstallAvailabilityChange(() => setInstallable(canInstall()));
  }, [refresh]);

  // Kunci gulir latar selama sambutan terbuka.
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
      setMsg(r.error || "Notifikasi belum berhasil diaktifkan. Silakan coba lagi.");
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

  if (!open) {
    if (installed || !installable) return null;
    return <InstallNudge onInstall={install} busy={busy} />;
  }

  // Pertama kali: notifikasi perlu diaktifkan sebelum masuk. Bila dulu pernah
  // aktif lalu mati lagi, boleh ditunda agar pengguna tidak terkunci.
  const blocked = status === "denied" || status === "unsupported";
  const bolehTunda = blocked || onboardingDone();

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-emerald-950/60 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Selamat datang di Lelang Kebaikan Cigatas"
    >
      <div className="animate-fade-up flex max-h-[94dvh] w-full max-w-md flex-col overflow-y-auto rounded-t-[28px] bg-cream px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 shadow-2xl sm:rounded-[28px] sm:pb-5">
        <div className="mb-4 flex items-center justify-center gap-1.5" aria-hidden>
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className={`h-1.5 rounded-full transition-all ${i === step ? "w-6 bg-emerald-600" : i < step ? "w-1.5 bg-emerald-400" : "w-1.5 bg-stone-300"}`}
            />
          ))}
        </div>

        {/* ---------- 1. Sambutan ---------- */}
        {step === 0 && (
          <div className="animate-fade-in">
            <div className="mb-3 flex items-center justify-center gap-2.5">
              <Image src="/images/logo-cigatas.webp" alt="Logo Lelang Kebaikan Cigatas" width={1420} height={945} className="h-12 w-auto" priority />
            </div>
            <AuctionIllustration />
            <p className="mt-4 text-center text-[11px] font-extrabold uppercase tracking-[0.18em] text-emerald-700">
              Selamat Datang
            </p>
            <h2 className="mt-1 text-center text-[21px] font-extrabold leading-tight text-ink">
              Lelang Kebaikan Cigatas
            </h2>
            <p className="mt-1 text-center text-[13px] font-bold italic text-emerald-700">
              Satu Kepedulian, Banyak Kebaikan
            </p>
            <p className="mt-0.5 text-center text-[11.5px] font-semibold text-emerald-700/80">
              Lelang Kebaikan Bersama · Bersama dalam Kebaikan
            </p>
            <p className="mt-2.5 text-center text-[13.5px] leading-relaxed text-stone-600">
              Wadah gotong royong digital untuk memenuhi kebutuhan kegiatan bersama. Pilih barang atau tenaga
              yang masih dibutuhkan, atau berbagi melalui Infaq Dana.
            </p>
            <ul className="mt-4 space-y-2">
              <Point icon={<HandHeart className="h-4 w-4" />} text="Terbuka untuk umum — siapa pun dapat ikut berbagi." />
              <Point icon={<Sparkles className="h-4 w-4" />} text="Status dan progres mengikuti bantuan yang sudah diterima dan dicatat." />
              <Point icon={<BellRing className="h-4 w-4" />} text="Dengan izin aktif, notifikasi dapat muncul jika didukung browser, koneksi, dan setelan perangkat." />
              <Point icon={<HandHeart className="h-4 w-4" />} text="Boleh tampil sebagai Hamba Allah atau tanpa nama. Kebaikan bukan lomba." />
            </ul>
            <button onClick={() => setStep(1)} className="btn-primary mt-5 w-full justify-center py-3.5 text-[15px]">
              Lihat Cara Ikut Lelang <ChevronRight className="h-4 w-4" />
            </button>
            <p className="mt-2.5 text-center text-[11.5px] font-semibold text-stone-400">
              Gratis · Tanpa akun · Pengajuan bantuan meminta nama & WhatsApp
            </p>
          </div>
        )}

        {/* ---------- 2. Cara ikut lelang ---------- */}
        {step === 1 && (
          <div className="animate-fade-in">
            <h2 className="text-center text-[20px] font-extrabold leading-tight text-ink">Tiga Langkah Ikut Lelang</h2>
            <p className="mt-1.5 text-center text-[13px] leading-relaxed text-stone-600">
              Tidak perlu pengalaman. Cukup pilih, tawarkan, lalu serahkan bantuan Anda.
            </p>
            <ol className="mt-4 space-y-2.5">
              <Step
                no={1}
                icon={<Search className="h-4 w-4" />}
                title="Pilih kebutuhan"
                desc="Buka kegiatan yang sedang berlangsung, lalu telusuri daftar kebutuhan yang masih dibuka."
              />
              <Step
                no={2}
                icon={<HandHeart className="h-4 w-4" />}
                title="Tekan “Ikut Lelang”"
                desc="Isi nama panggilan dan nomor WhatsApp, lalu jumlah barang atau waktu tenaga. Nomor WhatsApp wajib untuk tindak lanjut pengajuan. Tidak ada pembayaran uang pada lelang kebutuhan ini. Simpan kode lacak yang muncul."
              />
              <Step
                no={3}
                icon={<PackageCheck className="h-4 w-4" />}
                title="Serahkan & pantau"
                desc="Bantuan Anda tercatat, progres kebutuhan bergerak, dan hasilnya dapat dilihat semua orang di halaman rekap."
              />
            </ol>
            <p className="mt-3 rounded-xl bg-amber-50 px-3.5 py-2.5 text-[12px] leading-relaxed text-amber-900 ring-1 ring-amber-100">
              Ingin membantu dengan uang? Gunakan <b>Infaq Dana</b> di halaman kegiatan: transfer melalui
              bank, lalu konfirmasi. Setiap kebaikan, baik barang, tenaga, maupun dana, sama berarti.
            </p>
            <div className="mt-4">
              <AuctionIllustration compact />
            </div>
            <div className="mt-5 flex gap-2">
              <button onClick={() => setStep(0)} className="btn-secondary px-4 py-3 text-[14px]">
                Kembali
              </button>
              <button onClick={() => setStep(2)} className="btn-primary flex-1 justify-center py-3 text-[15px]">
                Lanjut <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* ---------- 3. Kabar kebaikan + aktivasi ---------- */}
        {step === 2 && (
          <div className="animate-fade-in">
            <h2 className="text-center text-[20px] font-extrabold leading-tight text-ink">Kabar Kebaikan di Layar Anda</h2>
            <p className="mt-1.5 text-center text-[13px] leading-relaxed text-stone-600">
              Kabar aktivitas lelang, kebutuhan terpenuhi, informasi baru, dan ucapan Infaq Dana yang ditampilkan publik dapat muncul di browser atau PWA Anda.
            </p>
            <div className="mt-3.5 space-y-2.5 rounded-[22px] bg-gradient-to-b from-emerald-800 to-emerald-950 p-3.5">
              <NotificationPreview />
              <NotificationPreview
                title="🎉 Air Mineral 10 Dus Terpenuhi!"
                body="Alhamdulillah, kebutuhan sudah tersalurkan. 19:41:07 · Sabtu, 5 Desember 2026"
                delay="0.25s"
              />
              <NotificationPreview
                title="🌿 Kabar Infaq Dana"
                body="Ucapan terima kasih baru tampil. Jumlah infaq tetap dirahasiakan."
                delay="0.5s"
              />
              <div className="flex items-center gap-1.5 px-1 pt-0.5 text-[11px] font-bold text-emerald-100/80">
                <span className="animate-dot h-1.5 w-1.5 rounded-full bg-gold" />
                <span className="animate-dot h-1.5 w-1.5 rounded-full bg-gold" style={{ animationDelay: "0.15s" }} />
                <span className="animate-dot h-1.5 w-1.5 rounded-full bg-gold" style={{ animationDelay: "0.3s" }} />
                <span className="ml-1">kabar berikutnya menyusul…</span>
              </div>
            </div>

            <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-white px-3.5 py-3 ring-1 ring-emerald-900/5">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                <BellRing className="h-4 w-4" />
              </span>
              <p className="text-[12.5px] font-semibold leading-relaxed text-stone-600">
                Aktifkan notifikasi agar Anda tidak melewatkan kesempatan berbagi. Tekan tombol di bawah, lalu pilih{" "}
                <strong className="text-ink">Izinkan</strong>.
              </p>
            </div>

            <label className="label mt-4" htmlFor="onb-nama">
              Nama panggilan Anda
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
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-stone-400">
              Dipakai saat Anda ikut lelang. Nomor WhatsApp dan jumlah uang tidak pernah ditampilkan dalam notifikasi.
            </p>

            {status === "unsupported" && (
              <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[12.5px] font-semibold leading-relaxed text-amber-800">
                Browser ini belum mendukung Web Push. Coba browser modern yang mendukung notifikasi, lalu izinkan situs ini.
              </p>
            )}
            {status === "denied" && (
              <div className="mt-3 rounded-xl bg-rose-50 px-3 py-2.5 text-[12.5px] font-semibold leading-relaxed text-rose-700">
                <p className="flex items-center gap-1.5 font-extrabold">
                  <BellOff className="h-4 w-4" /> Izin notifikasi masih diblokir
                </p>
                <ol className="mt-1.5 list-decimal space-y-0.5 pl-4">
                  <li>Ketuk ikon setelan di samping alamat situs.</li>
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
              {status === "denied" ? "Coba Aktifkan Lagi" : "Aktifkan Notifikasi"}
            </button>
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <button onClick={() => setStep(1)} className="text-[13px] font-bold text-stone-500 hover:underline">
                Kembali
              </button>
              {bolehTunda && (
                <button onClick={later} className="text-[13px] font-bold text-stone-500 hover:underline">
                  Lewati sementara
                </button>
              )}
            </div>
            <p className="mt-3 text-center text-[11.5px] leading-relaxed text-stone-400">
              Dapat dimatikan kapan saja melalui menu Pengaturan.
            </p>
          </div>
        )}

        {/* ---------- 4. Siap berbagi ---------- */}
        {step === 3 && (
          <div className="animate-fade-in text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg">
              <Check className="h-8 w-8" strokeWidth={3} />
            </div>
            <h2 className="mt-3 text-[21px] font-extrabold leading-tight text-ink">Anda Siap Berbagi Kebaikan</h2>
            <p className="mt-2 text-[13.5px] leading-relaxed text-stone-600">
              Notifikasi aktif di perangkat ini. Kabar lelang, informasi baru, pengingat acara, dan ucapan Infaq Dana yang ditampilkan publik dapat dikirim melalui Web Push. Penerimaan bergantung pada dukungan browser, koneksi, izin, dan setelan perangkat.
              Mari mulai dari satu kebaikan kecil hari ini.
            </p>
            <div className="mt-4">
              <AuctionIllustration compact />
            </div>
            <button onClick={finish} className="btn-primary mt-5 w-full justify-center py-3.5 text-[15px]">
              <HandHeart className="h-4 w-4" /> Mulai Ikut Lelang
            </button>
            <p className="mt-2.5 text-[12px] font-bold italic text-emerald-700">
              Dari Kita, Untuk Kita — Berbagi, Menguatkan, Meraih Ridha Allah
            </p>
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

/** Satu langkah tutorial bernomor, dengan ikon dan penjelasan singkat. */
function Step({ no, icon, title, desc }: { no: number; icon: React.ReactNode; title: string; desc: string }) {
  return (
    <li className="flex items-start gap-3 rounded-2xl bg-white px-3.5 py-3 ring-1 ring-emerald-900/5">
      <span className="relative mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
        {icon}
        <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-gold text-[9px] font-extrabold text-emerald-950 ring-2 ring-white">
          {no}
        </span>
      </span>
      <span className="min-w-0">
        <span className="block text-[13.5px] font-extrabold leading-tight text-ink">{title}</span>
        <span className="mt-0.5 block text-[12.5px] font-semibold leading-relaxed text-stone-600">{desc}</span>
      </span>
    </li>
  );
}

/** Ajakan memasang aplikasi untuk pengunjung yang masih membuka lewat tab browser. */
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
        <Image src="/icon-192.png" alt="" width={36} height={36} className="h-9 w-9 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-extrabold leading-tight">Pasang Lelang Kebaikan</p>
          <p className="text-[11.5px] font-semibold leading-tight text-emerald-100/85">
            {ios
              ? "Jika ingin memasang: Bagikan → Tambahkan ke Layar Utama."
              : android
                ? "Buka lelang lebih cepat dari layar utama (opsional)."
                : "Akses situs dari layar utama (opsional)."}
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
