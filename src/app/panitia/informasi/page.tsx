import { redirect } from "next/navigation";
import { Megaphone } from "lucide-react";
import { isPanitia } from "@/lib/auth";
import { getAnnouncements } from "@/lib/queries";
import { InformationManager } from "@/components/panitia-information";

export const dynamic = "force-dynamic";
export const metadata = { title: "Kelola Informasi" };

/**
 * Halaman khusus kelola Informasi & Pengumuman publik.
 * Terpisah dari CRUD lelang (kebutuhan/pengajuan/barang) sesuai permintaan:
 * buat, edit, dan hapus informasi punya tempatnya sendiri.
 */
export default async function PanitiaInformasiPage() {
  if (!(await isPanitia())) redirect("/panitia/login");
  const announcements = await getAnnouncements();

  return (
    <div>
      <div className="mb-5 flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
          <Megaphone className="h-6 w-6" strokeWidth={1.9} />
        </span>
        <div>
          <h1 className="text-xl font-extrabold text-ink">Informasi & Pengumuman</h1>
          <p className="text-xs text-stone-500">Tulis, edit, dan hapus informasi untuk anggota — terpisah dari kelola lelang.</p>
        </div>
      </div>
      <InformationManager announcements={announcements} />
    </div>
  );
}
