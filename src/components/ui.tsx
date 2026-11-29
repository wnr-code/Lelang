import Link from "next/link";
import Image from "next/image";
import { UserRound, Check, PackageCheck } from "lucide-react";
import { NotifBell } from "@/components/notif-bell";
import { FooterLeaves } from "@/components/footer-leaves";
import type { ItemStatus, SubmissionStatus } from "@/lib/types";
import { ITEM_STATUS_LABEL, SUBMISSION_STATUS_LABEL, PROPOSAL_STATUS_LABEL } from "@/lib/types";
import type { ProposalStatus } from "@/lib/types";

/** Logo + nama + subjudul resmi: CIGATAS · Korwil Cigatas · Bersama dalam Kebaikan. */
export function BrandMark({ size = "md", href = "/" }: { size?: "sm" | "md"; href?: string }) {
  return (
    <Link href={href} className="flex min-w-0 items-center gap-2.5" aria-label="Lelang Kebaikan Cigatas — beranda">
      <Image
        src="/images/logo-cigatas.webp"
        alt="Logo Cigatas"
        width={1420}
        height={945}
        className={size === "sm" ? "h-9 w-auto shrink-0" : "h-11 w-auto shrink-0"}
        priority
      />
      <span className="min-w-0 leading-tight">
        <span className={`block font-extrabold tracking-tight text-emerald-800 ${size === "sm" ? "text-base" : "text-lg"}`}>
          CIGATAS
        </span>
        <span className="block truncate text-[11px] font-semibold text-ink/70">Korwil Cigatas</span>
        <span className="block truncate text-[11px] italic text-emerald-700">Bersama dalam Kebaikan</span>
      </span>
    </Link>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return <BrandMark size={compact ? "sm" : "md"} />;
}

export function PublicFooter() {
  return (
    <footer className="mt-10 pb-24 sm:pb-6">
      <div className="mx-auto max-w-3xl px-4">
        <nav className="mb-4 flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs font-bold text-emerald-700">
          <Link href="/tentang" className="hover:underline">Tentang</Link>
          <Link href="/narahubung" className="hover:underline">Narahubung</Link>
          <Link href="/arsip" className="hover:underline">Arsip Kegiatan</Link>
          <Link href="/lacak" className="hover:underline">Lacak Bantuan</Link>
          <Link href="/panitia" className="hover:underline">Panitia</Link>
        </nav>
        <div className="relative overflow-hidden rounded-[22px] shadow-[0_8px_24px_rgba(7,91,53,0.18)]">
          <FooterLeaves />
          <div className="relative px-6 py-7 text-center">
            <p lang="ar" dir="rtl" className="text-2xl leading-relaxed text-white">اللهُ يَجْزِيكُمْ خَيْرًا</p>
            <p className="mt-1 text-[12px] italic text-emerald-50">“Semoga Allah membalas kebaikan Anda”</p>
          </div>
        </div>
        <p className="mt-4 text-center text-[12px] leading-relaxed text-stone-400">
          Lelang Kebaikan Cigatas · Korwil Cigatas<br />
          Tidak ada nominal uang di halaman publik. Bantuan berbentuk barang, sembako & tenaga.
        </p>
      </div>
    </footer>
  );
}

export function ItemStatusChip({ status }: { status: ItemStatus }) {
  const styles: Record<ItemStatus, string> = {
    fulfilled: "bg-emerald-100 text-emerald-800",
    process: "bg-amber-100 text-amber-800",
    open: "bg-sky-100 text-sky-800",
    closed: "bg-stone-100 text-stone-600",
  };
  const dots: Record<ItemStatus, string> = {
    fulfilled: "bg-emerald-500",
    process: "bg-amber-500",
    open: "bg-sky-500",
    closed: "bg-stone-400",
  };
  return (
    <span className={`chip ${styles[status]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dots[status]}`} />
      {ITEM_STATUS_LABEL[status]}
    </span>
  );
}

export function SubmissionStatusChip({ status }: { status: SubmissionStatus }) {
  const cls: Record<SubmissionStatus, string> = {
    pending: "bg-amber-100 text-amber-800",
    approved: "bg-teal-100 text-teal-800",
    needs_confirmation: "bg-sky-100 text-sky-800",
    rejected: "bg-rose-100 text-rose-700",
    done: "bg-emerald-600 text-white",
  };
  return (
    <span className={`chip ${cls[status] ?? cls.pending}`}>
      {status === "approved" && <Check className="h-3 w-3" />}
      {status === "done" && <PackageCheck className="h-3 w-3" />}
      {SUBMISSION_STATUS_LABEL[status] ?? "Menunggu konfirmasi"}
    </span>
  );
}

export function ProposalStatusChip({ status }: { status: ProposalStatus }) {
  const cls: Record<ProposalStatus, string> = {
    pending: "bg-amber-100 text-amber-800",
    approved: "bg-emerald-100 text-emerald-800",
    rejected: "bg-rose-100 text-rose-700",
  };
  return <span className={`chip ${cls[status] ?? cls.pending}`}>{PROPOSAL_STATUS_LABEL[status] ?? "Menunggu persetujuan"}</span>;
}

export function ProgressBar({ value, max, className = "" }: { value: number; max: number; className?: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className={`h-2 w-full overflow-hidden rounded-full bg-stone-100 ${className}`}>
      <div className="h-full rounded-full bg-gradient-to-r from-emerald-700 to-emerald-500 transition-all duration-500" style={{ width: `${pct}%` }} />
    </div>
  );
}

/**
 * Bar progres ganda: lapisan emas = komitmen (disetujui, belum tentu diterima),
 * lapisan hijau = sudah diterima fisik. Menjaga prinsip janji ≠ diterima.
 */
export function CommitBar({ committed, received, max, className = "" }: { committed: number; received: number; max: number; className?: string }) {
  const cPct = max > 0 ? Math.min(100, Math.round((committed / max) * 100)) : 0;
  const rPct = max > 0 ? Math.min(100, Math.round((received / max) * 100)) : 0;
  return (
    <div className={`relative h-2.5 w-full overflow-hidden rounded-full bg-stone-100 ${className}`}>
      <div className="absolute inset-y-0 left-0 rounded-full bg-amber-300 transition-all duration-500" style={{ width: `${cPct}%` }} />
      <div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-emerald-700 to-emerald-500 transition-all duration-500" style={{ width: `${rPct}%` }} />
    </div>
  );
}

export function EmptyState({ icon, title, subtitle }: { icon?: React.ReactNode; title: string; subtitle?: string }) {
  return (
    <div className="card flex flex-col items-center gap-2 px-6 py-10 text-center">
      {icon && <div className="text-emerald-200">{icon}</div>}
      <p className="text-sm font-bold text-stone-600">{title}</p>
      {subtitle && <p className="max-w-xs text-xs text-stone-400">{subtitle}</p>}
    </div>
  );
}

/** Avatar vektor inisial (tanpa foto orang), warna konsisten per nama. */
export function Avatar({ name, className = "h-10 w-10 text-xs" }: { name: string; className?: string }) {
  const tones = [
    "bg-emerald-100 text-emerald-800",
    "bg-sky-100 text-sky-800",
    "bg-amber-100 text-amber-800",
    "bg-violet-100 text-violet-800",
    "bg-rose-100 text-rose-700",
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) % 997;
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "?";
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full font-extrabold ${tones[hash % tones.length]} ${className}`}>
      {initials}
    </span>
  );
}

/** "2 jam yang lalu" dari teks waktu UTC "YYYY-MM-DD HH:MM:SS". */
export function relativeTime(s: string): string {
  const d = new Date(s.includes("T") ? s : s.replace(" ", "T") + "Z");
  if (Number.isNaN(d.getTime())) return s;
  const diff = Date.now() - d.getTime();
  const min = Math.round(diff / 60000);
  if (min < 1) return "baru saja";
  if (min < 60) return `${min} menit lalu`;
  const hour = Math.round(min / 60);
  if (hour < 24) return `${hour} jam lalu`;
  const day = Math.round(hour / 24);
  if (day < 30) return `${day} hari lalu`;
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

export function formatDate(dateStr: string | null): string {
  if (!dateStr) return "Tanggal menyusul";
  const d = new Date(dateStr + (dateStr.length === 10 ? "T00:00:00" : ""));
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}
