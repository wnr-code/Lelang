"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  Home, CalendarDays, ClipboardList, Package, Gift, BarChart3, Settings, LogOut, Lightbulb,
  LayoutGrid, Megaphone, HandCoins, ReceiptText, Globe,
} from "lucide-react";
import { BottomSheet } from "@/components/bottom-sheet";
import { isActiveNavPath } from "@/lib/admin-navigation";

const ITEMS = [
  { href: "/panitia", label: "Dashboard", icon: Home },
  { href: "/panitia/kegiatan", label: "Kelola Kegiatan", icon: CalendarDays },
  { href: "/panitia/pengajuan", label: "Kelola Pengajuan", icon: ClipboardList, badge: true },
  { href: "/panitia/usulan", label: "Kelola Usulan", icon: Lightbulb, badgeProposal: true },
  { href: "/panitia/kebutuhan", label: "Kelola Kebutuhan", icon: Package },
  { href: "/panitia/barang", label: "Kelola Barang", icon: Gift },
  { href: "/panitia/infaq-dana", label: "Infaq Dana", icon: HandCoins },
  { href: "/panitia/infaq-dana/rekap", label: "Rekap Bendahara", icon: ReceiptText },
  { href: "/panitia/informasi", label: "Kelola Pengumuman", icon: Megaphone },
  { href: "/panitia/laporan", label: "Laporan", icon: BarChart3 },
  { href: "/panitia/pengaturan", label: "Pengaturan", icon: Settings },
];

const ALL_ADMIN_HREFS = ITEMS.map(({ href }) => href);

function isActive(pathname: string, href: string) {
  return isActiveNavPath(pathname, href, ALL_ADMIN_HREFS);
}

/** Sidebar panitia (layar besar) — meniru tata letak referensi Android. */
export function AdminSidebar({
  pendingCount,
  proposalCount = 0,
  logoutAction,
}: {
  pendingCount: number;
  proposalCount?: number;
  logoutAction: () => Promise<void>;
}) {
  const pathname = usePathname();
  return (
    <aside className="hidden w-[236px] shrink-0 lg:block">
      <div className="sticky top-[86px] overflow-hidden rounded-[22px] bg-white shadow-[0_6px_20px_rgba(7,91,53,0.07)] ring-1 ring-emerald-900/5">
        <nav className="space-y-1 p-3">
          {ITEMS.map(({ href, label, icon: Icon, badge, badgeProposal }) => {
            const active = isActive(pathname, href);
            const count = badgeProposal ? proposalCount : pendingCount;
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`press flex items-center gap-3 rounded-full px-3.5 py-3 text-[14px] font-bold ${
                  active
                    ? "bg-gradient-to-r from-emerald-800 to-emerald-600 text-white shadow-[0_6px_18px_-4px_rgba(7,91,53,0.45)]"
                    : "text-ink hover:bg-emerald-50"
                }`}
              >
                <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? "text-white" : "text-emerald-700"}`} strokeWidth={2} />
                <span className="flex-1 truncate">{label}</span>
                {(badge || badgeProposal) && count > 0 && (
                  <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[11px] font-extrabold text-white">
                    {count > 9 ? "9+" : count}
                  </span>
                )}
              </Link>
            );
          })}
          <form action={logoutAction}>
            <button
              type="submit"
              className="press flex w-full items-center gap-3 rounded-full px-3.5 py-3 text-[14px] font-bold text-ink hover:bg-rose-50 hover:text-rose-600"
            >
              <LogOut className="h-[18px] w-[18px] shrink-0 text-emerald-700" strokeWidth={2} />
              Logout
            </button>
          </form>
        </nav>
        <div className="relative">
          <Image
            src="/images/sidebar-mosque.webp"
            alt="Ilustrasi masjid dan dedaunan hijau"
            width={700}
            height={938}
            className="h-auto w-full"
          />
          <p className="absolute inset-x-0 bottom-[26%] text-center text-[14px] font-bold italic leading-snug text-emerald-800">
            Bersama dalam<br />Kebaikan
          </p>
        </div>
      </div>
    </aside>
  );
}

const MAIN_NAV = [
  { href: "/panitia", label: "Dashboard", icon: Home },
  { href: "/panitia/pengajuan", label: "Pengajuan", icon: ClipboardList, badge: true },
  { href: "/panitia/barang", label: "Barang", icon: Gift },
  { href: "/panitia/laporan", label: "Laporan", icon: BarChart3 },
];
const MORE_NAV = [
  { href: "/panitia/kegiatan", label: "Kelola Kegiatan", desc: "Buat & atur kegiatan", icon: CalendarDays },
  { href: "/panitia/kebutuhan", label: "Kelola Kebutuhan", desc: "Daftar barang & tenaga", icon: Package },
  { href: "/panitia/usulan", label: "Kelola Usulan", desc: "Setujui usulan item baru", icon: Lightbulb, badgeProposal: true },
  { href: "/panitia/infaq-dana", label: "Infaq Dana", desc: "Catat tunai dan transfer", icon: HandCoins },
  { href: "/panitia/infaq-dana/rekap", label: "Rekap Bendahara", desc: "Saldo, penggunaan & penerimaan", icon: ReceiptText },
  { href: "/panitia/informasi", label: "Kelola Pengumuman", desc: "Tulis atau ubah pengumuman publik", icon: Megaphone },
  { href: "/panitia/pengaturan", label: "Pengaturan", desc: "Sistem, kontak & ekspor", icon: Settings },
  { href: "/", label: "Situs Publik", desc: "Buka halaman utama", icon: Globe },
];

/** Navigasi bawah panitia (Android) — maksimal 5 menu; sisanya di sheet "Lainnya". */
export function AdminNav({
  pendingCount = 0,
  proposalCount = 0,
  logoutAction,
}: {
  pendingCount?: number;
  proposalCount?: number;
  logoutAction?: () => Promise<void>;
}) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  if (!pathname.startsWith("/panitia") || pathname.startsWith("/panitia/login")) return null;
  const moreActive = MORE_NAV.some(({ href }) => href !== "/" && isActive(pathname, href));

  return (
    <>
      <nav className="nav-float lg:hidden" aria-label="Navigasi panitia">
        <div className="nav-shell">
          {MAIN_NAV.map(({ href, label, icon: Icon, badge }) => {
            const active = isActive(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`nav-item ${active ? "text-emerald-800" : "text-stone-400"}`}
              >
                <span className={`nav-pill ${active ? "opacity-100 scale-100" : "opacity-0 scale-50"}`} aria-hidden="true" />
                <Icon
                  className={`nav-icon h-[21px] w-[21px] ${active ? "scale-110 -translate-y-px" : "scale-100"}`}
                  strokeWidth={active ? 2.4 : 1.9}
                />
                <span className="relative leading-none">{label}</span>
                {badge && pendingCount > 0 && (
                  <span className="nav-badge">{pendingCount > 9 ? "9+" : pendingCount}</span>
                )}
              </Link>
            );
          })}
          <button
            onClick={() => setMoreOpen(true)}
            aria-expanded={moreOpen}
            className={`nav-item ${moreActive ? "text-emerald-800" : "text-stone-400"}`}
          >
            <span className={`nav-pill ${moreActive ? "opacity-100 scale-100" : "opacity-0 scale-50"}`} aria-hidden="true" />
            <LayoutGrid
              className={`nav-icon h-[21px] w-[21px] ${moreActive ? "scale-110 -translate-y-px" : "scale-100"}`}
              strokeWidth={moreActive ? 2.4 : 1.9}
            />
            <span className="relative leading-none">Lainnya</span>
            {proposalCount > 0 && (
              <span className="nav-badge">{proposalCount > 9 ? "9+" : proposalCount}</span>
            )}
          </button>
        </div>
      </nav>

      <BottomSheet open={moreOpen} onClose={() => setMoreOpen(false)} title="Menu Lainnya">
        <div className="grid grid-cols-2 gap-2.5">
          {MORE_NAV.map(({ href, label, desc, icon: Icon, badgeProposal }) => {
            const active = href !== "/" && isActive(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setMoreOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`press relative flex flex-col gap-1.5 rounded-[22px] px-3.5 py-3.5 ring-1 ${
                  active ? "bg-emerald-100 ring-emerald-300" : "bg-emerald-50/70 ring-emerald-100 hover:bg-emerald-100"
                }`}
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white"><Icon className="h-5 w-5" /></span>
                <span className="text-[13px] font-extrabold text-ink">{label}</span>
                <span className="text-[11px] leading-snug text-stone-500">{desc}</span>
                {badgeProposal && proposalCount > 0 && (
                  <span className="absolute right-2 top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-extrabold text-white">
                    {proposalCount > 9 ? "9+" : proposalCount}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
        {logoutAction && (
          <form action={logoutAction} className="mt-3">
            <button type="submit" className="press flex w-full items-center justify-center gap-2 rounded-full bg-rose-50 px-4 py-3 text-[14px] font-extrabold text-rose-600 ring-1 ring-rose-100">
              <LogOut className="h-4 w-4" /> Logout
            </button>
          </form>
        )}
      </BottomSheet>
    </>
  );
}
