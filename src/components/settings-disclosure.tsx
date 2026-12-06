import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import type { LucideIcon } from "lucide-react";

type SettingsDisclosureProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  children: ReactNode;
};

/** A compact, keyboard-accessible settings section that starts closed. */
export function SettingsDisclosure({
  icon: Icon,
  title,
  description,
  children,
}: SettingsDisclosureProps) {
  return (
    <details className="card group overflow-hidden rounded-[24px]">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-4 transition-colors hover:bg-stone-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600 sm:px-5 [&::-webkit-details-marker]:hidden">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
          <Icon className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <h2 className="text-[15px] font-extrabold text-ink">{title}</h2>
          </span>
          <span className="mt-1 block text-xs leading-relaxed text-stone-500">{description}</span>
        </span>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-stone-50 text-stone-400 transition-colors group-open:bg-emerald-50 group-open:text-emerald-700">
          <ChevronDown className="h-4 w-4 transition-transform duration-200 group-open:rotate-180" aria-hidden="true" />
        </span>
      </summary>
      <div className="border-t border-stone-100 px-4 py-4 sm:px-5 sm:py-5">{children}</div>
    </details>
  );
}
