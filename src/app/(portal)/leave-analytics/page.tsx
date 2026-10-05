import Link from "next/link";
import { dayParts, shortDate } from "@/core/dates";
import { cn } from "@/core/ui/cn";
import { getUserKey } from "@/core/ai-keys";
import { requireSession } from "@/core/auth";
import { toQuery } from "@/modules/leave-analytics/filters";
import { loadAnalytics } from "@/modules/leave-analytics/data";
import { AiAnalysis } from "@/modules/leave-analytics/components/AiAnalysis";
import { FilterBar } from "@/modules/leave-analytics/components/FilterBar";
import { Balances } from "@/modules/leave-analytics/components/Balances";
import { Late } from "@/modules/leave-analytics/components/Late";
import { Overview } from "@/modules/leave-analytics/components/Overview";
import { ReadMe } from "@/modules/leave-analytics/components/Story";
import { Teams } from "@/modules/leave-analytics/components/Teams";

const VIEWS = [
  { key: "overview", label: "Overview" },
  { key: "teams", label: "Teams" },
  { key: "late", label: "Late marking" },
  { key: "balances", label: "Leave balance" },
  { key: "ai", label: "Forecast & patterns · AI" },
] as const;
type View = (typeof VIEWS)[number]["key"];

// What the AI run sends, listed for the "What gets sent" card.
const SENDS = [
  "Next week's expected leave per day from our model, with booked leave and holidays",
  "Daily leave totals for the last 8 weeks and monthly totals",
  "Weekday habits, leave after holidays, and long runs of leave",
  "Same-day announcers and late-marking totals",
  "Leave rate by level and who is below zero on balance",
];

export default async function LeaveAnalyticsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const view: View = VIEWS.some((v) => v.key === sp.view) ? (sp.view as View) : "overview";
  const session = await requireSession();
  const a = await loadAnalytics(sp);
  const hasKey = view === "ai" ? Boolean(await getUserKey(session.name, "ollama")) : false;
  const f = a.filters;
  const scopeLabel = [`${shortDate(f.from)} to ${shortDate(f.to)}`, f.team === "all" ? "everyone" : f.team, f.person ? a.options.people.find((p) => p.id === f.person)?.name ?? "one person" : "all people"].join(" · ");
  const about = (v: string) => a.story.filter((i) => i.view === v);

  return (
    <div className="px-5 pb-10 md:px-8">
      <header className="flex flex-wrap items-end gap-x-6 gap-y-2 pb-5 pt-4 md:pt-5">
        <div className="mr-auto">
          <h1 className="display text-[48px] md:text-[44px]">Leave analytics</h1>
          <p className="mt-1 text-[13px] text-ink-2">
            {`${shortDate(f.from)} ${dayParts(f.from).year} to ${shortDate(f.to)}${f.team === "all" ? "" : ` · ${f.team}`} · ${f.from > a.bounds.first ? "pick a wider period to see more history" : "full history"}`}
          </p>
        </div>
      </header>

      <nav aria-label="Analytics views" className="no-scrollbar -mx-5 mb-5 flex gap-2 overflow-x-auto px-5 md:mx-0 md:px-0">
        {VIEWS.map((v) => (
          <Link key={v.key} href={`/leave-analytics?${toQuery(f, a.bounds, { view: v.key })}`} aria-current={v.key === view ? "page" : undefined}
            className={cn("shrink-0 rounded-full px-4 py-2 text-sm transition-colors", v.key === view ? "bg-ink font-semibold text-surface" : "border border-line bg-surface font-medium text-ink-2 hover:bg-sunken")}>
            {v.label}
          </Link>
        ))}
      </nav>

      <FilterBar view={view} filters={f} today={a.today} bounds={a.bounds} teams={a.options.teams} people={a.options.people} hidePeriod={view === "balances"} />

      {view === "overview" && <Overview o={a.overview} />}
      {view === "teams" && (<><ReadMe insights={about("teams")} /><Teams pods={a.pods} /></>)}
      {view === "late" && (<><ReadMe insights={about("late")} /><Late stats={a.late} attendance={a.attendance} /></>)}
      {view === "balances" && (<><ReadMe insights={about("balances")} /><Balances stats={a.balances} tenure={a.tenure} asOf={a.asOf} /></>)}
      {view === "ai" && <AiAnalysis hasKey={hasKey} today={a.today} sends={SENDS} scopeLabel={scopeLabel} scope={{ from: f.from, to: f.to, team: f.team, person: f.person ? String(f.person) : "" }} />}
    </div>
  );
}
