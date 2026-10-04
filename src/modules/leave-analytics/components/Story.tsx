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
      {insight.action && (
        <p className="mt-3 rounded-[14px] bg-sunken px-3.5 py-2.5 text-[13px] leading-5"><strong className="font-semibold">What to do: </strong>{insight.action}</p>
      )}
    </article>
  );
}

/** The summary tab: the points that matter this week, in plain words, most urgent first. */
export function Story({ insights, week }: { insights: Insight[]; week: string }) {
  const watch = insights.filter((i) => i.tone === "watch").length;
  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-[24px] bg-ink p-6 text-surface md:p-8">
        <p className="text-[12px] font-semibold opacity-70">This week in one line</p>
        <p className="display mt-2 text-[30px] leading-[1.1] md:text-[38px]">
          {watch === 0 ? "Nothing needs a decision right now." : `${watch} thing${watch === 1 ? "" : "s"} need${watch === 1 ? "s" : ""} your attention before ${week}.`}
        </p>
        <p className="mt-3 max-w-2xl text-[13px] leading-5 opacity-75">Each card says what the numbers show, how big it is, and what to do about it. The other tabs hold the charts behind them.</p>
      </section>
      <div className="grid gap-4 md:grid-cols-2">
        {insights.map((i) => <InsightCard key={i.id} insight={i} />)}
      </div>
    </div>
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
