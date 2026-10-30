// Route /leave-analytics/leave: reads the filters and the selected view from the URL, loads the data (loadAnalytics, loadTl)
// and renders the matching analytics view.
import Link from "next/link";
import { dayParts, shortDate } from "@/core/dates";
import { cn } from "@/core/ui/cn";
import { getUserKey } from "@/core/ai-keys";
import { requireSession } from "@/core/auth";
import { toQuery } from "@/modules/leave-analytics/filters";
import { loadTl } from "@/modules/leave-analytics/tl-data";
import { LazyAi } from "@/modules/leave-analytics/components/LazyAi";
import { AnalyticsPicker } from "@/modules/leave-analytics/components/AnalyticsPicker";
import { FilterBar } from "@/modules/leave-analytics/components/FilterBar";
import { BalancesView, CalendarView, QualityFooter, SameDayView, SlackView, SnapshotView } from "@/modules/leave-analytics/components/Tl";

const VIEWS = [
  { key: "snapshot", label: "Snapshot" },
  { key: "calendar", label: "Calendar & coverage" },
  { key: "sameday", label: "Same-day requests" },
  { key: "balances", label: "Balances" },
  { key: "late", label: "Late & early" },
  { key: "ai", label: "Forecast & patterns · AI" },
] as const;
type View = (typeof VIEWS)[number]["key"];

// What the AI run sends, listed for the "What gets sent" card.
const SENDS = [
  "Next week's expected leave per day from our model, with booked leave and holidays",
  "Daily leave totals for the last 8 weeks and monthly totals",
  "Weekday habits, leave after holidays, and long runs of leave",
  "Coverage for the next 14 days, and same-day requests by weekday, person and month end",
  "Half-day habits, and leave that sits next to a week off or holiday",
  "Late and early totals, by shift and repeat names",
  "Leave rate by level and who is below zero on balance",
];

export default async function LeaveAnalyticsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const view: View = VIEWS.some((v) => v.key === sp.view) ? (sp.view as View) : "snapshot";
  const session = await requireSession();
  const a = await loadTl(sp, session.name);
  const hasKey = view === "ai" ? Boolean(await getUserKey(session.name, "ollama")) : false;
  const f = a.filters;
  const scopeLabel = [`${shortDate(f.from)} to ${shortDate(f.to)}`, a.scopeLabel].join(" · ");

  return (
    <div className="px-5 pb-10 md:px-8">
      <div className="pt-4 md:pt-5"><AnalyticsPicker current="leave" /></div>
      <header className="flex flex-wrap items-end gap-x-6 gap-y-2 pb-5">
        <div className="mr-auto">
          <h1 className="display text-[48px] md:text-[44px]">Leave analytics</h1>
          <p className="mt-1 text-[13px] text-ink-2">
            {`${shortDate(f.from)} ${dayParts(f.from).year} to ${shortDate(f.to)} · ${a.scopeLabel}`}
          </p>
        </div>
      </header>

      <nav aria-label="Analytics views" className="no-scrollbar -mx-5 mb-5 flex gap-2 overflow-x-auto px-5 md:mx-0 md:px-0">
        {VIEWS.map((v) => (
          <Link key={v.key} href={`/leave-analytics/leave?${toQuery(f, a.bounds, { view: v.key })}`} aria-current={v.key === view ? "page" : undefined}
            className={cn("shrink-0 rounded-full px-4 py-2 text-sm transition-all duration-150 active:scale-[0.97]", v.key === view ? "bg-ink font-semibold text-surface" : "border border-line bg-surface font-medium text-ink-2 hover:bg-sunken")}>
            {v.label}
          </Link>
        ))}
      </nav>

      <FilterBar view={view} filters={f} today={a.today} bounds={a.bounds} teams={a.options.teams} people={a.options.people} hidePeriod={view === "balances"} />

      <div key={view} className="rise">
      {view === "snapshot" && <SnapshotView s={a.snapshot} scope={a.scopeLabel} />}
      {view === "calendar" && <CalendarView grid={a.grid} dates={a.periodDates} coverage={a.coverage} ahead={a.coverageAhead} upcoming={a.upcoming} holidays={a.holidays} today={a.today} />}
      {view === "sameday" && <SameDayView d={a.sameDay} />}
      {view === "balances" && <BalancesView b={a.balances} />}
      {view === "late" && <SlackView s={a.slack} />}
      {view === "ai" && <LazyAi hasKey={hasKey} today={a.today} sends={SENDS} scopeLabel={scopeLabel} scope={{ from: f.from, to: f.to, team: f.team, person: f.person ? String(f.person) : "" }} />}
      </div>
      {view !== "ai" && <QualityFooter q={a.quality} />}
    </div>
  );
}
