import Link from "next/link";
import { addDays, dayParts, mondayOf, shortDate, todayIST } from "@/core/dates";
import { cn } from "@/core/ui/cn";
import { getActiveHeadcount, getAttendanceEvents, getBalances, getDayRows, getHolidays, getJoined, getRequests } from "@/modules/leave-analytics/queries";
import { attendanceStats, balanceStats, forecastWeek, heatWeeks, lateStats, patterns, podStats, tenureBands, weekdayAverages } from "@/modules/leave-analytics/model";
import { buildStory } from "@/modules/leave-analytics/insights";
import { Balances } from "@/modules/leave-analytics/components/Balances";
import { ReadMe, Story } from "@/modules/leave-analytics/components/Story";
import { Forecast } from "@/modules/leave-analytics/components/Forecast";
import { Teams } from "@/modules/leave-analytics/components/Teams";
import { Late } from "@/modules/leave-analytics/components/Late";
import { Patterns } from "@/modules/leave-analytics/components/Patterns";

const VIEWS = [
  { key: "story", label: "The story" },
  { key: "forecast", label: "Forecast" },
  { key: "teams", label: "Teams" },
  { key: "late", label: "Late marking" },
  { key: "patterns", label: "Patterns" },
  { key: "balances", label: "Leave balance" },
] as const;
type View = (typeof VIEWS)[number]["key"];

// Roster history starts here. Earlier months are not loaded yet.
const DATA_FROM = "2026-08-01";

export default async function LeaveAnalyticsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const view: View = VIEWS.some((v) => v.key === sp.view) ? (sp.view as View) : "story";
  const today = todayIST();
  const nextMonday = addDays(mondayOf(today), 7);
  const lastDone = addDays(today, -1); // today is not finished, so it is left out of the history

  const [rows, holidays, requests, balanceRows, headcount, joined, events] = await Promise.all([
    getDayRows(DATA_FROM, addDays(nextMonday, 6)),
    getHolidays(),
    getRequests(DATA_FROM, today),
    getBalances(Number(today.slice(0, 4))),
    getActiveHeadcount(),
    getJoined(),
    getAttendanceEvents("2026-01-01", lastDone),
  ]);
  const history = rows.filter((r) => r.date <= lastDone);
  const first = history[0]?.date;
  const weeks = first ? Math.max(1, Math.round((Date.parse(lastDone) - Date.parse(first)) / (7 * 864e5))) : 0;

  const forecast = forecastWeek(rows, holidays, today, nextMonday, headcount);
  const heat = heatWeeks(rows, holidays, today);
  const pods = podStats(history, requests, DATA_FROM, lastDone);
  const current = history.filter((r) => r.isActive !== false); // lists of people to talk to only name current staff
  const late = lateStats(current, DATA_FROM, lastDone);
  const pat = patterns(current, holidays, DATA_FROM, lastDone);
  const asOf = balanceRows[0]?.asOf ?? today;
  const balances = balanceStats(balanceRows, Number(asOf.slice(5, 7)));
  const tenure = tenureBands(current, joined);
  const attendance = attendanceStats(events);
  const story = buildStory({ headcount, forecast: forecast.days, weeksOfHistory: forecast.weeksOfHistory, weekdays: weekdayAverages(history, holidays, today), pods, requests, late, patterns: pat, balances, tenure, attendance });
  const about = (v: string) => story.filter((i) => i.view === v);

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

      {view === "story" && <Story insights={story} week={shortDate(nextMonday)} />}
      {view === "forecast" && (<><ReadMe insights={about("forecast")} /><Forecast days={forecast.days} weeksOfHistory={forecast.weeksOfHistory} history={heat.weeks} max={heat.max} today={today} /></>)}
      {view === "teams" && (<><ReadMe insights={about("teams")} /><Teams pods={pods} /></>)}
      {view === "late" && (<><ReadMe insights={about("late")} /><Late stats={late} attendance={attendance} /></>)}
      {view === "patterns" && (<><ReadMe insights={about("patterns")} /><Patterns data={pat} /></>)}
      {view === "balances" && (<><ReadMe insights={about("balances")} /><Balances stats={balances} tenure={tenure} asOf={asOf} /></>)}
    </div>
  );
}
