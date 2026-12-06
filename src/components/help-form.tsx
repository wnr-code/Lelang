"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Send, Package, HandHeart, Clock3, StickyNote } from "lucide-react";
import { submitHelpAction } from "@/lib/actions";
import { NICKNAME_KEY, CONTACT_KEY } from "@/lib/member-prefs";
import { UNIT_OPTIONS } from "@/lib/types";
import { AntiSpamFields } from "@/components/anti-spam";
import { SubmissionSuccess } from "@/components/submission-success";
import { BottomSheet } from "@/components/bottom-sheet";
import type { ItemWithStatus } from "@/lib/types";
import { reportActionError } from "@/lib/action-error";
import { saveReceipt } from "@/lib/receipts";
import { PublicNameChoice } from "@/components/public-name-choice";

export function HelpForm({ item, eventSlug, panitiaWa = "", compact = false }: { item: ItemWithStatus; eventSlug: string; panitiaWa?: string; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [code, setCode] = useState("");
  const [nickname, setNickname] = useState("");
  const [contact, setContact] = useState("");
  const router = useRouter();

  const isTenaga = item.kind === "tenaga";
  const hasNumericTarget = item.target_qty != null;
  const unitChoices = [...new Set([item.unit, ...UNIT_OPTIONS].filter(Boolean))];

  useEffect(() => {
    try {
      setNickname(localStorage.getItem(NICKNAME_KEY) || "");
      setContact(localStorage.getItem(CONTACT_KEY) || "");
    } catch {}
  }, []);

  function close() {
    setOpen(false);
    setError("");
    setCode("");
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const fd = new FormData(e.currentTarget);
    fd.set("item_id", String(item.id));
    startTransition(async () => {
      try {
        const res = await submitHelpAction(null, fd);
        if (res.ok) {
          setCode(res.code || "");
          // Simpan resi di perangkat agar bisa dilacak lagi setelah sheet ditutup.
          if (res.code) saveReceipt({ code: res.code, kind: "infaq", itemName: item.name });
          try {
            localStorage.setItem(NICKNAME_KEY, nickname.trim().slice(0, 80));
            localStorage.setItem(CONTACT_KEY, contact.trim().slice(0, 80));
          } catch {}
          router.refresh();
        } else {
          setError(res.error);
        }
      } catch (e) {
        setError(reportActionError(e));
      }
    });
  }

  return (
    <>
      <button onClick={() => setOpen(true)} className={`btn-primary w-full ${compact ? "px-3 py-2.5 text-[13px]" : ""}`}>
        {isTenaga ? <HandHeart className="h-4 w-4" /> : <Send className="h-4 w-4" />}
        {compact ? (isTenaga ? "Ikut Lelang Tenaga" : "Ikut Lelang") : isTenaga ? "Saya Siap Membantu Tenaga" : "Ikut Lelang"}
      </button>

      <BottomSheet open={open} onClose={close} title={code ? "Pengajuan Terkirim" : `${isTenaga ? "Bantuan Tenaga" : "Infaq Barang"}: ${item.name}`}>
        {code ? (
          <SubmissionSuccess code={code} kind="infaq" itemName={item.name} nickname={nickname} panitiaWa={panitiaWa} onClose={close} />
        ) : (
          <form onSubmit={handleSubmit} className="relative">
            <AntiSpamFields />
            <span className="chip mb-3 bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
              {isTenaga ? <HandHeart className="h-3 w-3" /> : <Package className="h-3 w-3" />}
              {isTenaga ? "Tenaga / kesediaan" : "Barang / sembako"}
            </span>

            {/* Catatan panitia berlaku untuk barang maupun tenaga — dulu hanya
                muncul di cabang tenaga, sehingga catatan barang tidak terbaca. */}
            {item.note?.trim() && (
              <div className="mb-3 rounded-xl bg-amber-50 px-3.5 py-2.5 ring-1 ring-amber-200">
                <p className="flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-wide text-amber-700">
                  <StickyNote className="h-3 w-3" /> Catatan panitia
                </p>
                <p className="mt-1 whitespace-pre-line text-[12.5px] leading-relaxed text-ink">{item.note}</p>
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="label" htmlFor={`nickname-${item.id}`}>Nama panggilan (Ikhwan/Akhwat)</label>
                <input id={`nickname-${item.id}`} name="nickname" required maxLength={80} value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="Nama Ikhwan/Akhwat" className="input" />
              </div>

              <PublicNameChoice compact />

              {isTenaga ? (
                <>
                  <div>
                    <label className="label">Jenis bantuan</label>
                    <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800 ring-1 ring-emerald-200">{item.name}</p>
                  </div>
                  <div>
                    <label className="label" htmlFor={`avail-${item.id}`}>Waktu ketersediaan (wajib)</label>
                    <input id={`avail-${item.id}`} name="availability" required maxLength={150} placeholder="mis. Sabtu, 07.00–12.00 WIB" className="input" />
                    <p className="mt-1 flex items-center gap-1 text-[12px] text-stone-400">
                      <Clock3 className="h-3 w-3" /> Tulis hari & jam agar panitia bisa mengatur jadwal.
                    </p>
                  </div>
                  <div>
                    <label className="label" htmlFor={`qty-${item.id}`}>Jumlah orang (opsional)</label>
                    <input id={`qty-${item.id}`} name="qty" type="number" min="1" step="1" placeholder="mis. 1" className="input" />
                    <input type="hidden" name="unit" value="Orang" />
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="label" htmlFor={`qty-${item.id}`}>Jumlah barang</label>
                      {hasNumericTarget ? (
                        <input id={`qty-${item.id}`} name="qty" type="number" min="0.1" step="any" required placeholder="mis. 5" className="input" />
                      ) : (
                        <input id={`qty-${item.id}`} name="qty_label" required maxLength={80} placeholder="mis. 2 dus" className="input" />
                      )}
                    </div>
                    <div>
                      <label className="label" htmlFor={`unit-${item.id}`}>Satuan</label>
                      <select id={`unit-${item.id}`} name="unit" defaultValue={item.unit || "Kg"} className="input">
                        {unitChoices.map((u) => <option key={u} value={u}>{u}</option>)}
                        <option value="Lainnya">Lainnya</option>
                      </select>
                    </div>
                  </div>
                  <p className="-mt-1 text-[12px] text-stone-400">
                    Target: {item.target_label}. Boleh patungan & sebagian sesuai kemampuan — penyerahan bisa bertahap, koordinasikan dengan panitia.
                  </p>
                  <p className="-mt-1 text-[12px] font-semibold text-emerald-700">
                    Bisa ikut beberapa item sekaligus — tiap item dapat resi lacak sendiri.
                  </p>
                </>
              )}

              <div>
                <label className="label" htmlFor={`message-${item.id}`}>Catatan (opsional)</label>
                <textarea id={`message-${item.id}`} name="message" maxLength={2000} rows={2} placeholder={isTenaga ? "mis. Bisa bantu masak dan bersih-bersih" : "mis. Siap diantar Sabtu sore"} className="input resize-none" />
              </div>

              <div>
                <label className="label" htmlFor={`contact-${item.id}`}>Nomor WhatsApp (wajib)</label>
                <input id={`contact-${item.id}`} name="contact" type="tel" inputMode="tel" required maxLength={80} value={contact} onChange={(e) => setContact(e.target.value)} placeholder="mis. 0812xxxx (untuk follow up panitia)" className="input" />
                <p className="mt-1 text-[12px] text-stone-400">Wajib diisi agar panitia bisa menghubungimu. Hanya terlihat oleh panitia.</p>
              </div>

              {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600">{error}</p>}
              <button type="submit" disabled={pending} className="btn-primary w-full">
                {pending ? "Mengirim..." : "Kirim Pengajuan"}
              </button>
              <p className="text-center text-[12px] text-stone-400">
                Pengajuan belum dihitung sebagai diterima sampai panitia memverifikasi.
              </p>
            </div>
          </form>
        )}
      </BottomSheet>
    </>
  );
}
