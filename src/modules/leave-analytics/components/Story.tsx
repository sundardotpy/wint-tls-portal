// Plain-language insight cards, and the ReadMe on how to read the numbers.
import { cn } from "@/core/ui/cn";
import type { Insight } from "../insights";

const TONE = {
  watch: { label: "Needs attention", dot: "bg-leave", chip: "bg-leave-bg text-leave" },
  info: { label: "Good to know", dot: "bg-ink-3", chip: "bg-sunken text-ink-2" },
  good: { label: "Looks fine", dot: "bg-brand-600", chip: "bg-brand-50 text-brand-700" },
} as const;

export function InsightCard({ insight, className }: { insight: Insight; className?: string }) {
  const t = TONE[insight.tone];
  return (
    <article className={cn("rounded-[22px] border border-line bg-surface p-5", className)}>
      <span className={cn("mb-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold", t.chip)}>
        <span className={cn("size-1.5 rounded-full", t.dot)} />{t.label}
      </span>
      <h3 className="text-[16px] font-semibold leading-6">{insight.headline}</h3>
      <p className="mt-1.5 text-[13px] leading-5 text-ink-2">{insight.detail}</p>
    </article>
  );
}

/** Shown at the top of a chart tab: what the picture below means. */
export function ReadMe({ insights }: { insights: Insight[] }) {
  if (!insights.length) return null;
  return (
    <div className="mb-5 grid gap-4 md:grid-cols-2">
      {insights.map((i) => <InsightCard key={i.id} insight={i} />)}
    </div>
  );
}
