"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, ClipboardList, Settings } from "lucide-react";
import { GavelBrandIcon } from "@/components/gavel-brand-icon";

const ITEMS = [
  { href: "/", label: "Beranda", icon: Home },
  { href: "/lelang", label: "Lelang", brandIcon: true },
  { href: "/arsip", label: "Riwayat", icon: ClipboardList },
  { href: "/pengaturan", label: "Pengaturan", icon: Settings },
];

/**
 * Navigasi bawah anggota — pil melayang ala Android terbaru.
 * Pil aktif tumbuh dari tengah, ikon terangkat halus, ketukan langsung merespons.
 * Sembunyi di area panitia (panitia punya navigasi sendiri).
 */
export function MobileNav() {
  const pathname = usePathname();
  if (pathname.startsWith("/panitia")) return null;
  return (
    <nav className="nav-float sm:hidden" aria-label="Navigasi utama">
      <div className="nav-shell">
        {ITEMS.map(({ href, label, icon: Icon, brandIcon }) => {
          const active =
            href === "/"
              ? pathname === "/"
              : href === "/lelang"
                ? pathname.startsWith("/lelang") || pathname.startsWith("/kegiatan")
                : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`nav-item ${active ? "text-emerald-800" : "text-stone-400"}`}
            >
              <span className={`nav-pill ${active ? "opacity-100 scale-100" : "opacity-0 scale-50"}`} aria-hidden="true" />
              {brandIcon ? (
                <GavelBrandIcon
                  size={34}
                  className={`nav-icon h-8 w-8 transition-[filter,transform] duration-300 ${active ? "scale-110 -translate-y-px" : "scale-100 grayscale opacity-55"}`}
                />
              ) : Icon ? (
                <Icon
                  className={`nav-icon h-[21px] w-[21px] ${active ? "scale-110 -translate-y-px" : "scale-100"}`}
                  strokeWidth={active ? 2.4 : 1.9}
                />
              ) : null}
              <span className="relative leading-none">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
