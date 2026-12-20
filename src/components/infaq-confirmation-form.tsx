"use client";

import { useState, type FormEvent } from "react";
import { MessageCircle } from "lucide-react";
import {
  INFAQ_BANK_ACCOUNTS,
  INFAQ_CONFIRM_WA_DISPLAY,
  infaqWhatsappLink,
} from "@/lib/infaq-dana";

type InfaqEventOption = { slug: string; title: string };

type InfaqConfirmationFormProps = {
  events: InfaqEventOption[];
  initialEventSlug?: string;
  today: string;
};

const nameDisplayChoices = {
  show: "Tampilkan nama",
  hamba: "Hamba Allah",
  hidden: "Tidak menampilkan nama",
} as const;

export function InfaqConfirmationForm({
  events,
  initialEventSlug,
  today,
}: InfaqConfirmationFormProps) {
  const [purpose, setPurpose] = useState(
    initialEventSlug && events.some((event) => event.slug === initialEventSlug)
      ? `event:${initialEventSlug}`
      : "general",
  );
  const [nameDisplayChoice, setNameDisplayChoice] = useState("");
  const [fallbackHref, setFallbackHref] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const value = (name: string) => String(values.get(name) ?? "").trim();
    const selectedPurpose = value("purpose");
    let purposeLabel = "Infaq umum";

    if (selectedPurpose === "other") {
      purposeLabel = `Kegiatan lain: ${value("otherActivity")}`;
    } else if (selectedPurpose.startsWith("event:")) {
      const slug = selectedPurpose.slice("event:".length);
      purposeLabel = events.find((item) => item.slug === slug)?.title ?? "Kegiatan lain";
    }

    const bank = INFAQ_BANK_ACCOUNTS.find((item) => item.name === value("bankName"));
    const amount = Number(value("amount"));
    const amountLabel = `Rp${amount.toLocaleString("id-ID")}`;
    const choice = value("nameDisplayChoice") as keyof typeof nameDisplayChoices;
    const link = infaqWhatsappLink({
      purpose: purposeLabel,
      donorName: value("donorName"),
      transferDate: value("transferDate"),
      amount: amountLabel,
      bankAccount: bank ? `${bank.name} ${bank.number} a.n. ${bank.holder}` : value("bankName"),
      nameDisplayChoice: nameDisplayChoices[choice] ?? "Tidak menampilkan nama",
      displayName: value("displayName"),
    });

    setFallbackHref(null);
    const chat = window.open(link, "_blank");
    if (chat) {
      chat.opener = null;
    } else {
      setFallbackHref(link);
    }
  }

  return (
    <section
      className="mt-4 rounded-2xl border border-emerald-100 bg-white px-4 py-4 shadow-sm"
      aria-labelledby="infaq-confirmation-title"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
          <MessageCircle className="h-5 w-5" />
        </span>
        <div>
          <h2 id="infaq-confirmation-title" className="text-[15px] font-extrabold text-ink">
            Konfirmasi transfer
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-stone-500">
            Isi detail berikut. Pesan konfirmasi akan disiapkan untuk WhatsApp Bendahara {INFAQ_CONFIRM_WA_DISPLAY}.
          </p>
        </div>
      </div>

      <form className="mt-4 space-y-3.5" onSubmit={handleSubmit}>
        <div>
          <label htmlFor="infaq-purpose" className="mb-1.5 block text-xs font-bold text-stone-700">
            Tujuan infaq
          </label>
          <select
            id="infaq-purpose"
            name="purpose"
            className="input"
            value={purpose}
            onChange={(event) => setPurpose(event.target.value)}
            required
          >
            <option value="general">Infaq umum</option>
            {events.length > 0 && (
              <optgroup label="Pilih kegiatan">
                {events.map((item) => (
                  <option key={item.slug} value={`event:${item.slug}`}>
                    {item.title}
                  </option>
                ))}
              </optgroup>
            )}
            <option value="other">Kegiatan lain (tulis sendiri)</option>
          </select>
          {purpose === "other" && (
            <input
              name="otherActivity"
              type="text"
              className="input mt-2"
              placeholder="Nama atau tujuan kegiatan"
              aria-label="Nama atau tujuan kegiatan lain"
              maxLength={100}
              required
            />
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="infaq-donor-name" className="mb-1.5 block text-xs font-bold text-stone-700">
              Nama pengirim
            </label>
            <input
              id="infaq-donor-name"
              name="donorName"
              type="text"
              className="input"
              autoComplete="name"
              maxLength={80}
              placeholder="Nama sesuai transfer"
              required
            />
          </div>
          <div>
            <label htmlFor="infaq-transfer-date" className="mb-1.5 block text-xs font-bold text-stone-700">
              Tanggal transfer
            </label>
            <input
              id="infaq-transfer-date"
              name="transferDate"
              type="date"
              className="input"
              defaultValue={today}
              required
            />
          </div>
          <div>
            <label htmlFor="infaq-amount" className="mb-1.5 block text-xs font-bold text-stone-700">
              Jumlah transfer
            </label>
            <input
              id="infaq-amount"
              name="amount"
              type="number"
              className="input"
              inputMode="numeric"
              min="1"
              max="999999999999"
              step="1"
              placeholder="Contoh: 150000"
              required
            />
            <p className="mt-1 text-[11px] leading-relaxed text-stone-400">
              Untuk membantu pengecekan; jumlah tidak ditampilkan di halaman publik.
            </p>
          </div>
          <div>
            <label htmlFor="infaq-bank" className="mb-1.5 block text-xs font-bold text-stone-700">
              Rekening yang dituju
            </label>
            <select id="infaq-bank" name="bankName" className="input" defaultValue="" required>
              <option value="" disabled>Pilih rekening</option>
              {INFAQ_BANK_ACCOUNTS.map((bank) => (
                <option key={bank.name} value={bank.name}>
                  {bank.name} · {bank.number}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="infaq-name-display" className="mb-1.5 block text-xs font-bold text-stone-700">
            Nama di halaman ucapan terima kasih
          </label>
          <select
            id="infaq-name-display"
            name="nameDisplayChoice"
            className="input"
            value={nameDisplayChoice}
            onChange={(event) => setNameDisplayChoice(event.target.value)}
            required
          >
            <option value="" disabled>Pilih sesuai keinginan</option>
            <option value="show">Tampilkan nama</option>
            <option value="hamba">Tampilkan sebagai Hamba Allah</option>
            <option value="hidden">Tidak menampilkan nama</option>
          </select>
          {nameDisplayChoice === "show" && (
            <input
              name="displayName"
              type="text"
              className="input mt-2"
              placeholder="Nama yang boleh ditampilkan"
              aria-label="Nama yang boleh ditampilkan"
              maxLength={80}
              required
            />
          )}
        </div>

        <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-[11.5px] leading-relaxed text-amber-900 ring-1 ring-amber-200">
          <b>Untuk bukti transfer:</b> tautan WhatsApp tidak dapat menyertakan lampiran secara otomatis. Setelah WhatsApp terbuka, unggah bukti transfer sendiri di chat.
        </p>

        <button type="submit" className="btn-primary w-full py-3">
          <MessageCircle className="h-4 w-4" /> Siapkan konfirmasi di WhatsApp
        </button>
        {fallbackHref && (
          <p className="text-center text-xs text-stone-500">
            WhatsApp tidak terbuka?{" "}
            <a href={fallbackHref} target="_blank" rel="noopener noreferrer" className="font-bold text-emerald-700 underline">
              Buka pesan konfirmasi
            </a>
          </p>
        )}
      </form>
    </section>
  );
}
