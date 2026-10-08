// Shared pieces for the analytics views: Card, Stat and StatGroup (one lead figure beside quieter ones), Empty, Bar and
// the leave heat colours.
import { Children, cloneElement, type ReactElement } from "react";
import { cn } from "@/core/ui/cn";

/** Heat colours for leave: the portal's leave red mixed into the page surface. Level 0 is a quiet day. */
const HEAT = [
  "var(--bg-sunken)",
  "color-mix(in srgb, var(--leave) 16%, var(--bg-surface))",
  "color-mix(in srgb, var(--leave) 32%, var(--bg-surface))",
  "color-mix(in srgb, var(--leave) 55%, var(--bg-surface))",
  "color-mix(in srgb, var(--leave) 80%, var(--bg-surface))",
];
export const heat = (level: number) => HEAT[Math.max(0, Math.min(4, level))];
export const heatText = (level: number) => (level >= 4 ? "var(--on-brand)" : "var(--text)");

export function Card({ title, hint, children, className }: { title?: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-[24px] border border-line bg-surface p-5 md:p-6", className)}>
      {title && (
        <header className="mb-4">
          <h2 className="text-[15px] font-semibold">{title}</h2>
          {hint && <p className="mt-0.5 text-[12px] leading-5 text-ink-2">{hint}</p>}
        </header>
      )}
      {children}
    </section>
  );
}

/** One headline figure. `lead` is the one to read first: big number, bold label. The others are quieter. */
export function Stat({ value, label, tone, lead }: { value: string | number; label: string; tone?: "leave" | "brand"; lead?: boolean }) {
  const toneCls = tone === "leave" ? "text-leave" : tone === "brand" ? "text-brand-600" : "";
  return lead ? (
    <div className="flex flex-col justify-between rounded-[24px] border border-line bg-surface p-5 md:p-6">
      <p className="text-[14px] font-semibold">{label}</p>
      <p className={cn("display mt-3 text-[64px] leading-[0.9] md:text-[76px]", toneCls)}>{value}</p>
    </div>
  ) : (
    <div className="rounded-[16px] border border-line bg-surface px-4 py-3">
      <p className={cn("text-[22px] font-light leading-7", toneCls)}>{value}</p>
      <p className="text-[12px] leading-4 text-ink-2">{label}</p>
    </div>
  );
}

/** A row of Stats with one in front: the one marked `lead` (or the first) is large on the left, the rest sit in a quiet grid beside it. */
export function StatGroup({ children }: { children: React.ReactNode }) {
  const all = Children.toArray(children) as ReactElement<{ lead?: boolean }>[];
  const i = Math.max(0, all.findIndex((c) => c.props?.lead));
  const first = all[i];
  if (!first) return null;
  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)]">
      {cloneElement(first, { lead: true })}
      <div className="grid content-start gap-3 [grid-template-columns:repeat(auto-fit,minmax(150px,1fr))]">{all.filter((_, j) => j !== i)}</div>
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-[14px] bg-sunken px-4 py-6 text-center text-sm text-ink-2">{children}</p>;
}

/** A thin horizontal bar for a share, 0 to 100. */
export function Bar({ pct, className }: { pct: number; className?: string }) {
  return (
    <span className="block h-1.5 w-full overflow-hidden rounded-full bg-sunken">
      <span className={cn("block h-full rounded-full bg-brand-600", className)} style={{ width: `${Math.max(2, Math.min(100, pct))}%` }} />
    </span>
  );
}
