import { ANONYMOUS_PUBLIC_NAME, PUBLIC_VISIBILITY_LABEL, type PublicVisibility } from "@/lib/public-name";

/**
 * Tiga pilihan nama publik yang sama di semua formulir.
 * Nama asli tetap hanya untuk panitia; "tanpa nama" tidak muncul di daftar
 * publik, sementara hitungan kebaikannya tetap masuk.
 */
export function PublicNameChoice({
  name = "public_visibility",
  defaultValue = "named",
  compact = false,
  namedHint = "Gunakan nama panggilan yang saya isi.",
  onChange,
}: {
  name?: string;
  defaultValue?: PublicVisibility;
  compact?: boolean;
  namedHint?: string;
  onChange?: (value: PublicVisibility) => void;
}) {
  const options: Array<{ value: PublicVisibility; hint: string }> = [
    { value: "named", hint: namedHint },
    { value: "anonymous", hint: `Tampil sebagai “${ANONYMOUS_PUBLIC_NAME}”.` },
    { value: "hidden", hint: "Tidak masuk daftar nama publik." },
  ];
  return (
    <fieldset className={`rounded-xl bg-emerald-50/70 ring-1 ring-emerald-100 ${compact ? "px-3 py-2.5" : "px-3.5 py-3"}`}>
      <legend className="px-1 text-[12px] font-extrabold text-emerald-900">Nama pada catatan publik</legend>
      <div className={compact ? "space-y-1.5" : "space-y-2"}>
        {options.map((o) => (
          <label key={o.value} className="flex cursor-pointer items-start gap-2.5 text-[12px] leading-snug text-stone-600">
            <input
              type="radio"
              name={name}
              value={o.value}
              defaultChecked={defaultValue === o.value}
              onChange={() => onChange?.(o.value)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-700"
            />
            <span>
              <span className="font-bold text-ink">{PUBLIC_VISIBILITY_LABEL[o.value]}</span>
              <span className="block text-[11px] text-stone-400">{o.hint}</span>
            </span>
          </label>
        ))}
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-stone-400">
        Nama asli dan nomor WhatsApp hanya untuk panitia. Pilihan tanpa nama tidak mengurangi hitungan kebaikan.
      </p>
    </fieldset>
  );
}
