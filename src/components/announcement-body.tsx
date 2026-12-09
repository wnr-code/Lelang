import { Fragment } from "react";
import { CalendarDays, CreditCard, ExternalLink, Landmark, Megaphone, MessageCircle, Phone, UserRound } from "lucide-react";
import { getAnnouncementContactTarget } from "@/lib/announcement-contact";
import { parseAnnouncementLinks } from "@/lib/announcement-links";
import { parseAnnouncementBlocks, type AnnouncementBlock, type AnnouncementPaymentField } from "@/lib/announcement-format";

type AnnouncementBodyProps = {
  body: string;
  className?: string;
};

function RichText({ text }: { text: string }) {
  const segments = parseAnnouncementLinks(text);
  return segments.map((segment, index) => {
    if (segment.type === "link") {
      return (
        <a
          key={`link-${index}`}
          href={segment.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Buka tautan eksternal ${segment.value}`}
          className="my-1 inline-flex max-w-full items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 align-middle text-[13px] font-bold leading-relaxed text-emerald-800 transition-colors hover:border-emerald-300 hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        >
          <ExternalLink className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
          <span className="min-w-0 line-clamp-2 break-all text-left">{segment.value}</span>
        </a>
      );
    }

    return segment.value.split(/(\n)/u).map((part, partIndex) =>
      part === "\n"
        ? <br key={`break-${index}-${partIndex}`} />
        : <Fragment key={`text-${index}-${partIndex}`}>{part}</Fragment>,
    );
  });
}

function PaymentRow({ row }: { row: AnnouncementPaymentField }) {
  const label = row.kind === "bank" ? "Bank" : row.kind === "account" ? "No. rekening" : "Atas nama";
  const Icon = row.kind === "bank" ? Landmark : row.kind === "account" ? CreditCard : UserRound;
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-emerald-100 bg-emerald-50/60 px-3 py-2.5">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
      <div className="min-w-0">
        <dt className="text-[10px] font-bold uppercase tracking-[0.08em] text-stone-500">{label}</dt>
        <dd className={`mt-0.5 break-words text-[13px] text-ink ${row.kind === "account" ? "font-mono font-extrabold tabular-nums tracking-wide" : "font-bold"}`}>
          <RichText text={row.value} />
        </dd>
      </div>
    </div>
  );
}

function AnnouncementBlockView({ block }: { block: AnnouncementBlock }) {
  if (block.type === "greeting") {
    return (
      <figure className="overflow-hidden rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 via-white to-emerald-50 px-3.5 py-3.5 text-center shadow-sm">
        <figcaption className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-emerald-700">
          {block.variant === "opening" ? "Salam pembuka" : "Salam penutup"}
        </figcaption>
        <p lang="ar" dir="rtl" className="mt-1 font-arabic text-[28px] font-bold leading-[1.9] text-emerald-900 sm:text-[32px]">
          {block.text}
        </p>
      </figure>
    );
  }

  if (block.type === "date") {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-white px-3.5 py-3 shadow-sm">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
          <CalendarDays className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-emerald-700">Tanggal acara</p>
          <p className="mt-0.5 text-sm font-extrabold leading-relaxed text-ink"><RichText text={block.text} /></p>
        </div>
      </div>
    );
  }

  if (block.type === "payment") {
    return (
      <section className="rounded-2xl border border-emerald-200 bg-white p-3.5 shadow-sm" aria-label="Informasi rekening">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <Landmark className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-xs font-extrabold text-ink">Rekening tujuan</h3>
            <p className="text-[10px] text-stone-500">Informasi penyaluran yang dicantumkan panitia</p>
          </div>
        </div>
        <dl className="mt-3 space-y-2">
          {block.rows.map((row, index) => <PaymentRow key={`${row.kind}-${index}`} row={row} />)}
        </dl>
      </section>
    );
  }

  if (block.type === "phone") {
    const { channel, href } = getAnnouncementContactTarget(block.text);
    const isWhatsApp = channel === "whatsapp";
    const ContactIcon = isWhatsApp ? MessageCircle : Phone;
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-700 ring-1 ring-emerald-100">
          <ContactIcon className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-emerald-700">{isWhatsApp ? "Konfirmasi via WhatsApp" : "Telepon"}</p>
          {href ? (
            <a
              href={href}
              target={isWhatsApp ? "_blank" : undefined}
              rel={isWhatsApp ? "noopener noreferrer" : undefined}
              aria-label={isWhatsApp ? `Buka WhatsApp untuk ${block.text}` : `Telepon ${block.text}`}
              className="mt-0.5 inline-block break-words text-sm font-extrabold text-ink underline decoration-emerald-300 decoration-2 underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              {block.text}
            </a>
          ) : (
            <p className="mt-0.5 break-words text-sm font-bold text-ink"><RichText text={block.text} /></p>
          )}
        </div>
      </div>
    );
  }

  return <p className="whitespace-pre-line text-[13px] leading-7 text-stone-700"><RichText text={block.text} /></p>;
}

export function AnnouncementBody({ body, className = "" }: AnnouncementBodyProps) {
  const blocks = parseAnnouncementBlocks(body);

  return (
    <div className={className}>
      <div className="rounded-[22px] border border-emerald-100 bg-gradient-to-br from-white via-white to-emerald-50/70 p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white shadow-sm">
            <Megaphone className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-emerald-700">Informasi Korwil Cigatas</p>
            <p className="text-[10px] text-stone-500">Pengumuman resmi untuk anggota</p>
          </div>
        </div>

        <div className="space-y-3.5">
          {blocks.map((block, index) => <AnnouncementBlockView key={`${block.type}-${index}`} block={block} />)}
        </div>

        <div className="mt-4 flex items-center gap-2 border-t border-emerald-100 pt-3 text-[10px] font-semibold text-emerald-800">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
          Bersama dalam kebaikan · Cigatas
        </div>
      </div>
    </div>
  );
}
