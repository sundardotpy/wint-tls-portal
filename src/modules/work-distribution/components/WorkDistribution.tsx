// Work distribution views: "All tasks" (one row per task: how fair the split is and who to give it to next) and a single
// task (every trained associate's days against their even-split target, grouped by how far behind they are).
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { CHANNEL_SHORT } from "@/core/channels";
import { cn } from "@/core/ui/cn";
import { Card, Empty } from "./ui";
import type { TrainedTask } from "@/modules/people/types";
import { analyse, analyseAll, todayFor, type AgentDays, type Status, type TaskAnalysis, type TaskRow, type Today } from "../distribution";

/** The five groups a trained associate can fall in, most urgent first. "None yet" and "under half" read as one: well behind. */
const GROUPS = [
  { key: "well", label: "Well behind", dot: "bg-leave", text: "text-leave", of: ["none", "under"] },
  { key: "below", label: "A bit behind", dot: "bg-extra", text: "text-extra", of: ["below"] },
  { key: "on", label: "On track", dot: "bg-brand-600", text: "text-brand-700", of: ["on"] },
  { key: "ahead", label: "Ahead", dot: "bg-ink-3/45", text: "text-ink-2", of: ["ahead"] },
  { key: "few", label: "Too few days to judge", dot: "bg-line-strong", text: "text-ink-3", of: ["few"] },
] as const satisfies readonly { key: string; label: string; dot: string; text: string; of: readonly Status[] }[];
type Group = (typeof GROUPS)[number];
const groupOf = (s: Status): Group => GROUPS.find((g) => (g.of as readonly Status[]).includes(s))!;

const query = (task: string, qs: string) => `/work-distribution?task=${task}&${qs}`;
const wellBehind = (a: TaskAnalysis) => a.rows.filter((r) => groupOf(r.status).key === "well").length;
const n1 = (x: number) => (Math.round(x * 10) / 10).toString();
/** The even-split target, rounded: "~3". Under half a day it reads "<1", not "~0", so "+1" never sits next to a target of 0. */
const target = (x: number) => (x > 0 && x < 0.5 ? "<1" : `~${Math.round(x)}`);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The split of one task's trained associates across the five groups, as one bar. */
function Mix({ rows, className }: { rows: TaskRow[]; className?: string }) {
  const counts = GROUPS.map((g) => ({ g, n: rows.filter((r) => groupOf(r.status) === g).length })).filter((c) => c.n);
  return (
    <span role="img" aria-label={counts.map((c) => `${c.n} ${c.g.label.toLowerCase()}`).join(", ") || "nobody trained"} className={cn("flex h-2 gap-0.5 overflow-hidden rounded-full bg-sunken", className)}>
      {counts.map((c) => <span key={c.g.key} className={c.g.dot} style={{ flexGrow: c.n }} />)}
    </span>
  );
}

/** What the colours mean, and what "+3" means. Shown once per view. */
function Legend({ rows }: { rows?: TaskRow[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-ink-2">
      {GROUPS.map((g) => {
        const n = rows?.filter((r) => groupOf(r.status) === g).length;
        if (rows && !n) return null;
        return <li key={g.key} className="flex items-center gap-1.5"><span className={cn("size-2 rounded-full", g.dot)} />{g.label}{rows ? <b className="font-semibold text-ink">{n}</b> : null}</li>;
      })}
      <li className="text-ink-3"><b className="font-semibold text-ink-2">+3</b> = days to add to reach an even split</li>
    </ul>
  );
}

export function Overview({ agents, qs }: { agents: AgentDays[]; qs: string }) {
  const all = analyseAll(agents);
  const behind = all.reduce((s, a) => s + wellBehind(a), 0);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2.5">
        <p className="max-w-[75ch] text-[15px] leading-6 text-ink-2">
          {behind
            ? <><b className="font-semibold text-leave">{plural(behind, "gap", "gaps")}</b> where a trained associate got under half their fair share of a task, out of {agents.length} active associates.</>
            : <>Every trained associate is getting at least half their fair share. {agents.length} active associates.</>}
        </p>
        <Legend />
      </div>

      <section aria-label="Tasks" className="overflow-hidden rounded-[24px] border border-line bg-surface">
        <div className="hidden grid-cols-[11rem_minmax(0,1fr)_minmax(0,1.15fr)_1.25rem] gap-6 border-b border-line bg-canvas px-5 py-2.5 text-[11px] font-semibold tracking-wide text-ink-3 md:grid">
          <span>TASK</span><span>HOW FAIR THE SPLIT IS</span><span>GIVE IT NEXT TO</span><span />
        </div>
        <ul>
          {all.map((a) => {
            const label = CHANNEL_SHORT[a.task];
            return (
              <li key={a.task} className="border-b border-line last:border-0">
                <Link href={query(a.task, qs)} aria-label={`Open ${label}`}
                  className="group grid grid-cols-[minmax(0,1fr)_1.25rem] items-center gap-x-6 gap-y-3 px-5 py-4 transition-colors duration-150 hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-none md:grid-cols-[11rem_minmax(0,1fr)_minmax(0,1.15fr)_1.25rem]">
                  <span className="min-w-0">
                    <span className="block text-[15px] font-semibold">{label}</span>
                    <span className="block text-[12px] text-ink-2">{a.trainedCount} trained · {n1(a.rate * 10)} per 10 days</span>
                  </span>
                  <ChevronRight className="size-4 text-ink-3 transition-transform duration-150 group-hover:translate-x-0.5 md:order-last" aria-hidden />
                  <span className="col-span-2 flex min-w-0 flex-col gap-1.5 md:col-span-1">
                    {a.trainedCount ? <Mix rows={a.rows} /> : null}
                    <span className="text-[12px] text-ink-2">
                      {a.trainedCount
                        ? <><b className={cn("font-semibold", wellBehind(a) ? "text-leave" : "text-ink")}>{wellBehind(a)}</b> well behind · {a.behind.length - wellBehind(a)} a bit behind · {a.total} {label} days</>
                        : "Nobody is trained on this yet."}
                    </span>
                  </span>
                  <span className="col-span-2 min-w-0 text-[13px] md:col-span-1">
                    {a.behind.length === 0
                      ? <span className="text-ink-3">{a.trainedCount ? "Nobody is far behind." : "Tick it in Current CX › Tasks Trained."}</span>
                      : <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                          {a.behind.slice(0, 3).map((r) => (
                            <span key={r.agent.id} className="whitespace-nowrap"><span className="font-semibold">{r.agent.name}</span> <span className={cn("font-semibold", groupOf(r.status).text)}>+{r.gap}</span></span>
                          ))}
                          {a.behind.length > 3 && <span className="text-[12px] text-ink-3">+{a.behind.length - 3} more</span>}
                        </span>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

/** The Today column: on this task already, suggested for it, busy elsewhere, free or off. */
function TodayCell({ t }: { t: Today }) {
  if (t.kind === "suggested") return <span className="whitespace-nowrap rounded-full bg-brand-50 px-2 py-0.5 text-[12px] font-semibold text-brand-700">Suggested</span>;
  if (t.kind === "on") return <span className="whitespace-nowrap text-[12px] font-semibold text-ink">On it</span>;
  if (t.kind === "elsewhere") return <span className="whitespace-nowrap text-[12px] text-ink-2">{t.picked ? `Suggested ${CHANNEL_SHORT[t.task as TrainedTask] ?? t.task}` : `On ${CHANNEL_SHORT[t.task as TrainedTask] ?? t.task}`}</span>;
  return <span className="whitespace-nowrap text-[12px] text-ink-3">{t.kind === "free" ? "Free" : "Off"}</span>;
}

export function TaskView({ agents, task, onToday, picked }: { agents: AgentDays[]; task: TrainedTask; onToday: Map<number, string[]>; picked: Map<string, string> }) {
  const a = analyse(agents, task);
  // Hidden until today's roster is in, so it never reads "Off" for everyone.
  const showToday = onToday.size > 0;
  const label = CHANNEL_SHORT[task];
  if (!a.trainedCount) return <Empty>Nobody is trained on {label} yet. Tick it in <Link href="/people" className="font-semibold underline">Current CX › Tasks Trained</Link>.</Empty>;
  const scale = Math.max(1, ...a.rows.map((r) => Math.max(r.days, r.expected)));
  const well = wellBehind(a);
  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-3 rounded-[24px] border border-line bg-surface p-5 md:p-6">
        <p className="text-[15px] leading-6">
          <b className={cn("font-semibold", well ? "text-leave" : "text-brand-700")}>{well} of {a.trainedCount}</b> trained associates {well === 1 ? "is" : "are"} well behind on {label}.
          <span className="text-ink-2"> {a.total} {label} days in this period, {n1(a.rate * 10)} per 10 days worked.</span>
        </p>
        <Mix rows={a.rows} className="h-2.5" />
        <Legend rows={a.rows} />
      </section>

      {a.shortOfTurns && (
        <Empty>Only {plural(a.turns, `${label} day`, `${label} days`)} for {a.trainedCount} trained people, so not everyone can have had a turn yet. Try a longer time frame.</Empty>
      )}

      <section aria-label={`${label} days, trained associates`} className="overflow-hidden rounded-[24px] border border-line bg-surface">
        <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-5 pb-3 pt-5 md:px-6">
          <h2 className="text-[15px] font-semibold">{label} days, trained associates</h2>
          <p className="flex items-center gap-3 text-[12px] text-ink-2">
            <span className="flex items-center gap-1.5"><span className="h-2 w-5 rounded-full bg-ink-3" />days they got</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-0.5 rounded bg-ink" />even-split target</span>
            {showToday && <span title="Suggested is the same pick as the 9 AM Slack post, from today's roster as it stands now">Today: <b className="font-semibold text-brand-700">Suggested</b> for {label}</span>}
          </p>
        </header>
        {GROUPS.map((g) => {
          const rows = a.rows.filter((r) => groupOf(r.status) === g);
          if (!rows.length) return null;
          return (
            <div key={g.key}>
              <h3 className="flex items-center gap-2 border-y border-line bg-canvas px-5 py-2 text-[12px] font-semibold md:px-6">
                <span className={cn("size-2 rounded-full", g.dot)} aria-hidden />{g.label}<span className="font-normal text-ink-3">{rows.length}</span>
              </h3>
              <ul>
                {rows.map((r) => (
                  <li key={r.agent.id} className={cn("grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-b border-line px-5 py-2.5 last:border-0 md:px-6",
                    showToday ? "md:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_6.5rem_3rem_7rem]" : "md:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_6.5rem_3rem]")}>
                    <span className="col-start-1 row-start-1 min-w-0">
                      <span className="block truncate text-[14px] font-semibold">{r.agent.name}</span>
                      <span className="block truncate text-[12px] text-ink-2">Team {r.agent.pod} · {plural(r.agent.daysWorked, "day", "days")} worked</span>
                    </span>
                    <span role="img" aria-label={`${r.days} ${label} days, target ${target(r.expected)}`} className="relative col-span-2 row-start-2 block h-2.5 rounded-full bg-sunken md:col-span-1 md:col-start-2 md:row-start-1">
                      <span className={cn("absolute inset-y-0 left-0 rounded-full", g.dot)} style={{ width: `${(r.days / scale) * 100}%`, minWidth: r.days ? 6 : 0 }} />
                      {r.expected > 0 && <span className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded bg-ink" style={{ left: `${(r.expected / scale) * 100}%` }} />}
                    </span>
                    <span className="col-start-2 row-start-1 text-right text-[13px] md:col-start-3"><b className="font-semibold">{r.days}</b> <span className="text-ink-2">of {target(r.expected)}</span>{r.gap ? <b className={cn("ml-2 font-semibold md:hidden", g.text)}>+{r.gap}</b> : null}</span>
                    <span className={cn("hidden text-right text-[13px] font-semibold md:col-start-4 md:row-start-1 md:block", g.text)}>{r.gap ? `+${r.gap}` : ""}</span>
                    {showToday && <span className="col-span-2 row-start-3 md:col-span-1 md:col-start-5 md:row-start-1 md:text-right"><TodayCell t={todayFor(r, task, onToday, picked)} /></span>}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </section>

      {a.untrained.length > 0 && (
        <Card title={`Held ${label} without being marked trained`} hint="Not compared above. Mark them trained in Current CX if that is right.">
          <p className="text-[13px] text-ink-2">{a.untrained.map((u) => `${u.name} (${u.days})`).join(", ")}</p>
        </Card>
      )}
    </div>
  );
}
