"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Lightbulb, Send } from "lucide-react";
import { submitProposalAction } from "@/lib/actions";
import { NICKNAME_KEY, CONTACT_KEY } from "@/components/member-settings";
import { UNIT_OPTIONS, ITEM_CATEGORY_LABEL, ITEM_CATEGORY_ORDER } from "@/lib/types";
import { AntiSpamFields } from "@/components/anti-spam";
import { SubmissionSuccess } from "@/components/submission-success";
import { saveReceipt } from "@/lib/receipts";
import { BottomSheet } from "@/components/bottom-sheet";
import { reportActionError } from "@/lib/action-error";

/**
 * Form usulan item baru dari anggota (tanpa login), dibuka sebagai bottom sheet
 * Android. `compact` = tombol pil kecil "Usulkan Item" untuk ditaruh di samping
 * judul "Butuh PJ" pada papan lelang; isinya tetap form lengkap yang sama.
 * Id field memakai useId supaya dua instance (atas & bawah) tidak bertabrakan.
 */
export function ProposalForm({
  eventId,
  panitiaWa = "",
  compact = false,
}: {
  eventId: number;
  panitiaWa?: string;
  compact?: boolean;
}) {
  const uid = useId();
  const fid = (n: string) => `${uid}-${n}`;
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [code, setCode] = useState("");
  const [nickname, setNickname] = useState("");
  const [contact, setContact] = useState("");
  const [itemName, setItemName] = useState("");
  const router = useRouter();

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
    fd.set("event_id", String(eventId));
    startTransition(async () => {
      try {
        const res = await submitProposalAction(null, fd);
        if (res.ok) {
          setCode(res.code || "");
          if (res.code) saveReceipt({ code: res.code, kind: "usulan", itemName });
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
      <button
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={
          compact
            ? "press inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-white px-2.5 py-1.5 text-[11px] font-extrabold text-emerald-700 ring-1 ring-emerald-600/25 transition hover:bg-emerald-50 active:scale-[0.97]"
            : "btn-secondary w-full"
        }
      >
        <Lightbulb className={compact ? "h-3.5 w-3.5 shrink-0" : "h-4 w-4"} /> {compact ? "Usulkan Item" : "Usulkan Item Baru"}
      </button>

      <BottomSheet open={open} onClose={close} title={code ? "Usulan Terkirim" : "Usulkan Item Baru"}>
        {code ? (
          <SubmissionSuccess code={code} kind="usulan" itemName={itemName} nickname={nickname} panitiaWa={panitiaWa} onClose={close} />
        ) : (
          <form onSubmit={handleSubmit} className="relative">
            <AntiSpamFields />
            <p className="mb-3 text-[12px] leading-relaxed text-stone-500">
              Barang belum ada di daftar? Usulkan di sini. Panitia meninjau dulu sebelum jadi kebutuhan resmi.
            </p>
            <div className="space-y-3">
              <div>
                <label className="label" htmlFor={fid("prop-name")}>Nama barang yang diusulkan</label>
                <input id={fid("prop-name")} name="name" required maxLength={100} value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="mis. Terpal / Tikar Bambu" className="input" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="label" htmlFor={fid("prop-qty")}>Jumlah</label>
                  <input id={fid("prop-qty")} name="qty" type="number" min="0.1" step="any" placeholder="mis. 4" className="input" />
                </div>
                <div>
                  <label className="label" htmlFor={fid("prop-unit")}>Satuan</label>
                  <select id={fid("prop-unit")} name="unit" defaultValue="Pcs" className="input">
                    {UNIT_OPTIONS.map((u) => <option key={u} value={u}>{u}</option>)}
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="label" htmlFor={fid("prop-qtylabel")}>Atau keterangan jumlah (opsional)</label>
                <input id={fid("prop-qtylabel")} name="qty_label" maxLength={80} placeholder="mis. Secukupnya / 2 gulung" className="input" />
              </div>
              <div>
                <label className="label" htmlFor={fid("prop-cat")}>Kategori</label>
                <select id={fid("prop-cat")} name="category" defaultValue="barang" className="input">
                  {ITEM_CATEGORY_ORDER.map((c) => <option key={c} value={c}>{ITEM_CATEGORY_LABEL[c]}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor={fid("prop-nick")}>Nama panggilan (Ikhwan/Akhwat)</label>
                <input id={fid("prop-nick")} name="nickname" required maxLength={80} value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="Nama Ikhwan/Akhwat" className="input" />
              </div>
              <div>
                <label className="label" htmlFor={fid("prop-note")}>Keterangan</label>
                <textarea id={fid("prop-note")} name="note" maxLength={1000} rows={2} placeholder="mis. Untuk alas duduk jamaah, bisa saya pinjamkan" className="input resize-none" />
              </div>
              <div>
                <label className="label" htmlFor={fid("prop-contact")}>Nomor WhatsApp (opsional)</label>
                <input id={fid("prop-contact")} name="contact" type="tel" inputMode="tel" maxLength={80} value={contact} onChange={(e) => setContact(e.target.value)} placeholder="mis. 0812xxxx (bila perlu dihubungi)" className="input" />
              </div>

              {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600">{error}</p>}
              <button type="submit" disabled={pending} className="btn-primary w-full">
                {pending ? "Mengirim..." : <><Send className="h-4 w-4" /> Kirim Usulan</>}
              </button>
              <p className="text-center text-[12px] text-stone-400">
                Usulan tidak otomatis jadi kebutuhan resmi — menunggu persetujuan panitia.
              </p>
            </div>
          </form>
        )}
      </BottomSheet>
    </>
  );
}
