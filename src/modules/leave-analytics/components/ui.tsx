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

export function Stat({ value, label, tone }: { value: string | number; label: string; tone?: "leave" | "brand" }) {
  return (
    <div className="flex-1 rounded-[18px] border border-line bg-surface px-4 py-3">
      <p className={cn("text-[28px] font-light leading-9", tone === "leave" && "text-leave", tone === "brand" && "text-brand-600")}>{value}</p>
      <p className="text-[12px] text-ink-2">{label}</p>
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
