import Link from "next/link";
import { ChevronDown, Globe } from "lucide-react";
import { isPanitia } from "@/lib/auth";
import { logoutAction } from "@/lib/actions";
import { getDashboardCounts, getActionQueue } from "@/lib/queries";
import { BrandMark, Avatar } from "@/components/ui";
import { SiteFooter } from "@/components/site-footer";
import { NotifBell } from "@/components/notif-bell";
import { AdminNav, AdminSidebar } from "@/components/admin-nav";

export const dynamic = "force-dynamic";

export default async function PanitiaLayout({ children }: { children: React.ReactNode }) {
  const authed = await isPanitia();
  if (!authed) return <>{children}</>;
  const [counts, queue] = await Promise.all([getDashboardCounts(), getActionQueue()]);

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-40 border-b border-emerald-900/5 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-[74px] max-w-6xl items-center gap-2 px-4">
          <div className="min-w-0 flex-1">
            <BrandMark href="/panitia" />
          </div>
          <NotifBell count={queue.active} href="/panitia/notifikasi" label="Pengajuan menunggu" />
          <Link
            href="/"
            title="Lihat situs publik"
            aria-label="Buka situs publik"
            className="hidden h-10 w-10 items-center justify-center rounded-full text-emerald-800 transition hover:bg-emerald-50 sm:flex"
          >
            <Globe className="h-5 w-5" strokeWidth={1.9} />
          </Link>
          <Link
            href="/panitia/pengaturan"
            className="flex shrink-0 items-center gap-2 rounded-full bg-white py-1 pl-1 pr-2.5 ring-1 ring-emerald-900/10 transition hover:bg-emerald-50"
          >
            <span className="relative">
              <Avatar name="Admin Panitia" className="h-9 w-9 text-[12px]" />
              <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
            </span>
            <span className="hidden text-[12px] font-extrabold leading-tight text-ink sm:block">
              Admin<br />Panitia
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-stone-400" />
          </Link>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-6xl gap-5 px-4 py-5">
        <AdminSidebar pendingCount={queue.active} proposalCount={counts.proposalsPending} logoutAction={logoutAction} />
        <main className="min-w-0 flex-1 pb-24 lg:pb-8">{children}</main>
      </div>

      <SiteFooter />
      <AdminNav pendingCount={queue.active} proposalCount={counts.proposalsPending} logoutAction={logoutAction} />
    </div>
  );
}
