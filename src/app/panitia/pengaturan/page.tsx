import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Settings, Database, HardDrive, ShieldCheck, Download, Info, LogOut, ExternalLink, CheckCircle2, MessageCircle,
} from "lucide-react";
import { isPanitia } from "@/lib/auth";
import { logoutAction } from "@/lib/actions";
import { isSupabaseConfigured } from "@/lib/supabase";
import { isWorkerd } from "@/lib/storage";
import { getDashboardCounts, getPanitiaWa } from "@/lib/queries";
import { PanitiaWaForm } from "@/components/panitia-wa-form";
import { MAX_PER_WINDOW } from "@/lib/spam";
import { FULFILLMENT_DEADLINE_LABEL } from "@/lib/event-time";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pengaturan Panitia" };

export default async function PanitiaPengaturanPage() {
  if (!(await isPanitia())) redirect("/panitia/login");
  const worker = isWorkerd();
  const supabase = isSupabaseConfigured();
  const counts = await getDashboardCounts();
  const panitiaWa = await getPanitiaWa();

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
          <Settings className="h-6 w-6" strokeWidth={1.9} />
        </span>
        <div>
          <h1 className="text-xl font-extrabold text-ink">Pengaturan</h1>
          <p className="text-xs text-stone-500">Status sistem, kontak panitia, dan ekspor data.</p>
        </div>
      </div>

      {/* Status sistem */}
      <section className="card px-5 py-5">
        <h2 className="mb-3 text-sm font-extrabold text-ink">Status Sistem</h2>
        <div className="space-y-2.5">
          <Row icon={Database} label="Database" value={supabase ? "Supabase (terpusat)" : "SQLite (preview lokal)"} ok={supabase || !worker} />
          <Row icon={HardDrive} label="Penyimpanan foto" value={worker ? "Cloudflare R2 · bucket liqo" : "Filesystem data/uploads (preview)"} ok />
          <Row icon={ShieldCheck} label="Sesi panitia" value="Login kata sandi + cookie bertanda tangan" ok />
          <Row icon={CheckCircle2} label="Data tercatat" value={`${counts.members} anggota · ${counts.items} kebutuhan · ${counts.archived} arsip`} ok />
        </div>
        <a href="/api/health" target="_blank" className="btn-secondary mt-4 w-full py-2 text-xs">
          <ExternalLink className="h-3.5 w-3.5" /> Buka pemeriksaan sistem (/api/health)
        </a>
      </section>

      {/* Kontak WhatsApp panitia */}
      <section className="card px-5 py-5">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-ink">
          <MessageCircle className="h-4 w-4 text-emerald-700" /> Kontak WhatsApp Panitia
        </h2>
        <PanitiaWaForm initial={panitiaWa} />
      </section>

      {/* Aturan aplikasi */}
      <section className="card px-5 py-5">
        <h2 className="mb-2 flex items-center gap-2 text-sm font-extrabold text-ink">
          <Info className="h-4 w-4 text-emerald-700" /> Aturan Kerja Panitia
        </h2>
        <ul className="space-y-1.5 text-[13px] leading-relaxed text-stone-600">
          <li>• <b>Setujui</b> di Pengajuan → <b>tandai diterima</b> di Barang &amp; Patungan. Progres publik hanya naik setelah diterima fisik.</li>
          <li>• Target pemenuhan <b>{FULFILLMENT_DEADLINE_LABEL}</b> sampai 23.59 WIB; batas akhir penyerahan saat acara dimulai.</li>
          <li>• Nomor WhatsApp anggota <b>hanya terlihat panitia</b>, tidak pernah tampil di publik.</li>
          <li>• <b>Infaq Dana</b> dicatat manual setelah rekening diperiksa. Nominal hanya untuk panitia dan tidak mengubah progres lelang.</li>
          <li>• Batas form publik: <b>{MAX_PER_WINDOW} pengajuan/jam</b> per nomor atau IP.</li>
          <li>• Foto maksimal <b>5 MB</b>, dikompres otomatis ke WebP.</li>
        </ul>
        <Link href="/tentang" className="btn-ghost mt-2 px-0 text-xs text-emerald-700">
          Penjelasan lengkap untuk anggota ada di halaman Tentang →
        </Link>
      </section>

      {/* Data & ekspor */}
      <section className="card px-5 py-5">
        <h2 className="mb-2 flex items-center gap-2 text-sm font-extrabold text-ink">
          <Download className="h-4 w-4 text-emerald-700" /> Data & Ekspor
        </h2>
        <Link href="/panitia/infaq-dana" className="btn-secondary mt-3 w-full py-2 text-xs">
          Buka Pencatatan Infaq Dana
        </Link>
        <Link href="/panitia/laporan" className="btn-primary mt-3 w-full py-2 text-xs">
          <Download className="h-3.5 w-3.5" /> Buka Laporan & Ekspor
        </Link>
      </section>

      <section className="card flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div>
          <p className="text-sm font-extrabold text-ink">Keluar dari panitia</p>
          <p className="text-[12px] text-stone-400">Sesi ditutup di perangkat ini.</p>
        </div>
        <form action={logoutAction}>
          <button type="submit" className="btn-danger px-4 py-2 text-xs">
            <LogOut className="h-3.5 w-3.5" /> Logout
          </button>
        </form>
      </section>
    </div>
  );
}

function Row({
  icon: Icon, label, value, ok,
}: {
  icon: React.ComponentType<{ className?: string }>; label: string; value: string; ok: boolean;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-stone-50 px-3.5 py-2.5">
      <Icon className={`h-4 w-4 shrink-0 ${ok ? "text-emerald-600" : "text-amber-500"}`} />
      <span className="w-[120px] shrink-0 text-[12px] font-bold uppercase tracking-wide text-stone-500">{label}</span>
      <span className="min-w-0 flex-1 text-[13px] font-semibold text-ink">{value}</span>
    </div>
  );
}
