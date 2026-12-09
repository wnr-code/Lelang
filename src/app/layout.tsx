import type { Metadata, Viewport } from "next";
import "@fontsource/plus-jakarta-sans/400.css";
import "@fontsource/plus-jakarta-sans/500.css";
import "@fontsource/plus-jakarta-sans/600.css";
import "@fontsource/plus-jakarta-sans/700.css";
import "@fontsource/plus-jakarta-sans/800.css";
import "@fontsource/amiri/arabic-400.css";
import "@fontsource/amiri/arabic-700.css";
import "./globals.css";
import { MobileNav } from "@/components/mobile-nav";
import { NavProgress } from "@/components/nav-progress";
import { SwRegister } from "@/components/sw-register";
import { PwaOnboarding } from "@/components/pwa-onboarding";
import { NotificationAudioBridge } from "@/components/notification-audio-bridge";

export const metadata: Metadata = {
  metadataBase: new URL("https://lelang.cgs.my.id"),
  title: {
    default: "Lelang Kebaikan Cigatas — Satu Kepedulian, Banyak Kebaikan",
    template: "%s · Lelang Kebaikan Cigatas",
  },
  description:
    "Papan gotong royong digital komunitas Cigatas. Berbagi barang dan tenaga melalui lelang, atau salurkan infaq melalui transfer.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Cigatas", statusBarStyle: "default" },
  openGraph: {
    title: "Lelang Kebaikan Bersama Cigatas",
    description: "Satu Kepedulian, Banyak Kebaikan. Papan gotong royong digital komunitas Cigatas. #UlahTinggalAngger",
    url: "https://lelang.cgs.my.id",
    siteName: "Lelang Kebaikan Cigatas",
    locale: "id_ID",
    type: "website",
    images: [{ url: "/images/banner-lelang-kebaikan.png?v=2", width: 1200, height: 630, alt: "Lelang Kebaikan Bersama Cigatas — #UlahTinggalAngger" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Lelang Kebaikan Bersama Cigatas",
    description: "Satu Kepedulian, Banyak Kebaikan. Papan gotong royong digital komunitas Cigatas. #UlahTinggalAngger",
    images: ["/images/banner-lelang-kebaikan.png?v=2"],
  },
};

export const viewport: Viewport = {
  themeColor: "#078A48",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body className="min-h-dvh font-sans">
        <NavProgress />
        {children}
        <MobileNav />
        <PwaOnboarding />
        <SwRegister />
        <NotificationAudioBridge />
      </body>
    </html>
  );
}
