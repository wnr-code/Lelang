"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  UserRound, Phone, Save, Trash2, SearchCheck, Megaphone, Info, Archive, ShieldCheck, ChevronRight, Check, LayoutGrid, BookOpenText,
} from "lucide-react";
import { NotificationSettings } from "@/components/notification-settings";
import { SettingsDisclosure } from "@/components/settings-disclosure";
import { NICKNAME_KEY, CONTACT_KEY } from "@/lib/member-prefs";

// Sumber kunci ada di lib agar onboarding/push tidak menarik seluruh layar ini.
export { NICKNAME_KEY, CONTACT_KEY } from "@/lib/member-prefs";

const LINKS = [
  { href: "/lacak", title: "Lacak Bantuan Saya", desc: "Cek status dengan kode CGT-xxxxxx", icon: SearchCheck },
  { href: "/informasi", title: "Informasi & Agenda", desc: "Pengumuman dan pengajian rutin", icon: Megaphone },
  { href: "/tutorial", title: "Panduan Anggota", desc: "Tutorial langkah demi langkah", icon: BookOpenText },
  { href: "/tentang", title: "Profil, Struktur & Kontak", desc: "Tentang Korwil Cigatas", icon: Info },
  { href: "/arsip", title: "Riwayat Kegiatan", desc: "Arsip & laporan kegiatan terdahulu", icon: Archive },
  { href: "/panitia", title: "Masuk sebagai Panitia", desc: "Khusus pengurus (kata sandi)", icon: ShieldCheck },
];

export function MemberSettings() {
  const [nickname, setNickname] = useState("");
  const [contact, setContact] = useState("");
  const [saved, setSaved] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      setNickname(localStorage.getItem(NICKNAME_KEY) || "");
      setContact(localStorage.getItem(CONTACT_KEY) || "");
    } catch {}
    setReady(true);
  }, []);

  function save() {
    try {
      localStorage.setItem(NICKNAME_KEY, nickname.trim().slice(0, 80));
      localStorage.setItem(CONTACT_KEY, contact.trim().slice(0, 80));
      setSaved(true);
      setTimeout(() => setSaved(false), 2200);
    } catch {}
  }

  function clear() {
    try {
      localStorage.removeItem(NICKNAME_KEY);
      localStorage.removeItem(CONTACT_KEY);
    } catch {}
    setNickname("");
    setContact("");
  }

  return (
    <div className="space-y-5">
      <SettingsDisclosure
        icon={UserRound}
        title="Data diri untuk pengajuan"
        description="Isi sekali agar formulir bantuan lebih cepat."
      >
        <div className="space-y-4">
          <p className="flex items-start gap-2 rounded-xl bg-emerald-50/70 px-3 py-2.5 text-[11px] font-medium leading-relaxed text-emerald-900/75 ring-1 ring-emerald-100">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            Disimpan di HP ini dan tidak tampil di halaman publik. Nomor WhatsApp digunakan panitia untuk tindak lanjut pengajuan.
          </p>

          <div className="space-y-3.5">
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label className="text-[12px] font-bold text-stone-600" htmlFor="set-nickname">Nama panggilan</label>
                <span className="text-[10px] font-semibold text-stone-400">Ikhwan/Akhwat</span>
              </div>
              <input
                id="set-nickname"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                maxLength={80}
                placeholder="Nama panggilan"
                autoComplete="nickname"
                className="input h-12 rounded-xl px-3.5 py-2 text-sm"
                disabled={!ready}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[12px] font-bold text-stone-600" htmlFor="set-contact">Nomor WhatsApp</label>
              <input
                id="set-contact"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                maxLength={80}
                placeholder="Contoh: 08xx xxxx xxxx"
                className="input h-12 rounded-xl px-3.5 py-2 text-sm"
                disabled={!ready}
              />
              <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-stone-400">
                <Phone className="h-3.5 w-3.5 shrink-0" /> Hanya untuk follow-up oleh panitia.
              </p>
            </div>
          </div>

          <div className="grid gap-2 pt-0.5 sm:grid-cols-[minmax(0,1fr)_auto]">
            <button
              type="button"
              onClick={save}
              disabled={!ready}
              className="btn-primary min-h-11 w-full justify-center rounded-xl px-4 py-2.5 text-[13px]"
            >
              {saved ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
              {saved ? "Tersimpan" : "Simpan perubahan"}
            </button>
            <button
              type="button"
              onClick={clear}
              disabled={!ready}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50/60 px-4 py-2.5 text-[13px] font-bold text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              <Trash2 className="h-4 w-4" /> Hapus data tersimpan
            </button>
          </div>
        </div>
      </SettingsDisclosure>

      <NotificationSettings />

      <SettingsDisclosure
        icon={LayoutGrid}
        title="Menu & informasi"
        description="Lacak bantuan, lihat agenda, profil, dan riwayat kegiatan."
      >
        <nav aria-label="Menu dan informasi">
          <ul className="divide-y divide-stone-100">
            {LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="flex items-center gap-3 py-3.5 transition hover:opacity-80">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                    <l.icon className="h-5 w-5" strokeWidth={1.9} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-ink">{l.title}</span>
                    <span className="block truncate text-[12px] text-stone-400">{l.desc}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-stone-300" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </SettingsDisclosure>

      <SettingsDisclosure
        icon={Info}
        title="Tentang Aplikasi"
        description="Informasi tentang layanan Lelang Kebaikan Cigatas."
      >
        <p className="text-[12px] leading-relaxed text-stone-500">
          Lelang Kebaikan Cigatas · Korwil Cigatas. Anggota tidak perlu akun atau login; formulir pengajuan bantuan meminta nama
          panggilan dan nomor WhatsApp. Kebutuhan lelang berupa barang, sembako, dan tenaga; Infaq Dana memiliki alur terpisah.
          Setiap pengajuan ditinjau panitia sebelum bantuan dicatat sebagai diterima.
        </p>
      </SettingsDisclosure>
    </div>
  );
}
