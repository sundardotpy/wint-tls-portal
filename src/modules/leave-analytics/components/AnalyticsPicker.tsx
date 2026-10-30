// The "which analytics" switch at the top of every analytics page.
import Link from "next/link";
import { cn } from "@/core/ui/cn";

const KINDS = [
  { key: "work", label: "Work distribution", href: "/leave-analytics/work-distribution" },
  { key: "leave", label: "Leave", href: "/leave-analytics/leave" },
] as const;

export function AnalyticsPicker({ current }: { current: (typeof KINDS)[number]["key"] }) {
  return (
    <nav aria-label="Choose analytics" className="mb-4 inline-flex gap-1 rounded-full bg-sunken p-1">
      {KINDS.map((k) => (
        <Link key={k.key} href={k.href} aria-current={k.key === current ? "page" : undefined}
          className={cn("rounded-full px-4 py-1.5 text-sm transition-colors", k.key === current ? "bg-surface font-semibold shadow-sm" : "font-medium text-ink-2 hover:text-ink")}>
          {k.label}
        </Link>
      ))}
    </nav>
  );
}
