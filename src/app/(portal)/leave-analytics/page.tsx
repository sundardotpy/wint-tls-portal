import Link from "next/link";
import { addDays, dayParts, mondayOf, shortDate, todayIST } from "@/core/dates";
import { cn } from "@/core/ui/cn";
import { getDayRows, getHolidays, getRequests } from "@/modules/leave-analytics/queries";
import { forecastWeek, heatWeeks, lateStats, patterns, podStats } from "@/modules/leave-analytics/model";
import { Forecast } from "@/modules/leave-analytics/components/Forecast";
import { Teams } from "@/modules/leave-analytics/components/Teams";
import { Late } from "@/modules/leave-analytics/components/Late";
import { Patterns } from "@/modules/leave-analytics/components/Patterns";

const VIEWS = [
  { key: "forecast", label: "Forecast" },
  { key: "teams", label: "Teams" },
  { key: "late", label: "Late marking" },
  { key: "patterns", label: "Patterns" },
] as const;
type View = (typeof VIEWS)[number]["key"];

// Roster history starts here. Earlier months are not loaded yet.
const DATA_FROM = "2026-08-01";

export default async function LeaveAnalyticsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const view: View = VIEWS.some((v) => v.key === sp.view) ? (sp.view as View) : "forecast";
  const today = todayIST();
  const nextMonday = addDays(mondayOf(today), 7);
  const lastDone = addDays(today, -1); // today is not finished, so it is left out of the history

  const [rows, holidays, requests] = await Promise.all([
    getDayRows(DATA_FROM, addDays(nextMonday, 6)),
    getHolidays(),
    getRequests(DATA_FROM, today),
  ]);
  const history = rows.filter((r) => r.date <= lastDone);
  const first = history[0]?.date;
  const weeks = first ? Math.max(1, Math.round((Date.parse(lastDone) - Date.parse(first)) / (7 * 864e5))) : 0;

  const forecast = forecastWeek(rows, holidays, today, nextMonday);
  const heat = heatWeeks(rows, holidays, today);

  return (
    <div className="px-5 pb-10 md:px-8">
      <header className="flex flex-wrap items-end gap-x-6 gap-y-2 pb-5 pt-4 md:pt-5">
        <div className="mr-auto">
          <h1 className="display text-[48px] md:text-[44px]">Leave analytics</h1>
          <p className="mt-1 text-[13px] text-ink-2">
            {first ? `${shortDate(first)} ${dayParts(first).year} to ${shortDate(lastDone)} · ${weeks} week${weeks === 1 ? "" : "s"} of roster` : "No roster history yet"}
          </p>
        </div>
      </header>

      <nav aria-label="Analytics views" className="no-scrollbar -mx-5 mb-5 flex gap-2 overflow-x-auto px-5 md:mx-0 md:px-0">
        {VIEWS.map((v) => (
          <Link key={v.key} href={`/leave-analytics?view=${v.key}`} aria-current={v.key === view ? "page" : undefined}
            className={cn("shrink-0 rounded-full px-4 py-2 text-sm transition-colors", v.key === view ? "bg-ink font-semibold text-surface" : "border border-line bg-surface font-medium text-ink-2 hover:bg-sunken")}>
            {v.label}
          </Link>
        ))}
      </nav>

      {view === "forecast" && <Forecast days={forecast.days} weeksOfHistory={forecast.weeksOfHistory} history={heat.weeks} max={heat.max} today={today} />}
      {view === "teams" && <Teams pods={podStats(history, requests, DATA_FROM, lastDone)} />}
      {view === "late" && <Late stats={lateStats(history, DATA_FROM, lastDone)} />}
      {view === "patterns" && <Patterns data={patterns(history, holidays, DATA_FROM, lastDone)} />}
    </div>
  );
}
