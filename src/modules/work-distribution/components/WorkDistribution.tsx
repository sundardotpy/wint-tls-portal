// Work distribution views: "All tasks" (one card per task, with who to look at first) and a single task (every trained
// associate's days against their even-split target).
import Link from "next/link";
import { CHANNEL_SHORT } from "@/core/channels";
import { cn } from "@/core/ui/cn";
import { Card, Empty, Stat, StatGroup } from "@/modules/leave-analytics/components/ui";
import type { TrainedTask } from "@/modules/people/types";
import { analyse, analyseAll, type AgentDays, type Status, type TaskAnalysis } from "../distribution";

const STATUS: Record<Status, { label: string; text: string; bar: string }> = {
  none: { label: "None yet", text: "text-leave", bar: "bg-leave" },
  under: { label: "Well behind", text: "text-leave", bar: "bg-leave" },
  below: { label: "A bit behind", text: "text-extra", bar: "bg-extra" },
  on: { label: "On track", text: "text-brand-600", bar: "bg-brand-600" },
  ahead: { label: "Ahead", text: "text-ink-2", bar: "bg-ink-3" },
  few: { label: "Too few days to judge", text: "text-ink-3", bar: "bg-ink-3" },
};
const query = (task: string, qs: string) => `/leave-analytics/work-distribution?task=${task}&${qs}`;
/** Never got it, or under half of an even split. */
const wellBehind = (a: TaskAnalysis) => a.behind.filter((r) => r.status === "none" || r.status === "under").length;
const n1 = (x: number) => (Math.round(x * 10) / 10).toString();

export function Overview({ agents, qs }: { agents: AgentDays[]; qs: string }) {
  const all = analyseAll(agents);
  const behind = all.reduce((s, a) => s + wellBehind(a), 0);
  return (
    <div className="flex flex-col gap-4">
      <StatGroup>
        <Stat lead value={behind} tone={behind ? "leave" : "brand"} label="Task gaps: trained associates getting well under their fair share" />
        <Stat value={agents.length} label="Active associates" />
      </StatGroup>
      <div className="grid gap-4 md:grid-cols-2">
        {all.map((a) => (
          <Card key={a.task} title={CHANNEL_SHORT[a.task]} hint={`${a.trainedCount} trained · ${a.total} task days · ${n1(a.rate * 10)} per 10 days worked`}>
            {a.behind.length === 0 ? (
              <p className="text-sm text-ink-2">{a.trainedCount ? "Nobody is far behind." : "Nobody is trained on this yet."}</p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {a.behind.slice(0, 3).map((r) => (
                  <li key={r.agent.id} className="flex items-baseline gap-2 text-[13px]"><span className="font-semibold">{r.agent.name}</span><span className="text-ink-2">{r.days} of ~{Math.round(r.expected)} days</span><span className={cn("ml-auto text-[12px] font-semibold", STATUS[r.status].text)}>+{r.gap}</span></li>
                ))}
                {a.behind.length > 3 && <li className="text-[12px] text-ink-3">and {a.behind.length - 3} more</li>}
              </ul>
            )}
            <Link href={query(a.task, qs)} className="mt-4 inline-block text-[13px] font-semibold underline underline-offset-2">See everyone on {CHANNEL_SHORT[a.task]}</Link>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function TaskView({ agents, task }: { agents: AgentDays[]; task: TrainedTask }) {
  const a = analyse(agents, task);
  const label = CHANNEL_SHORT[task];
  if (!a.trainedCount) return <Empty>Nobody is trained on {label} yet. Tick it in <Link href="/people" className="font-semibold underline">Current CX › Tasks Trained</Link>.</Empty>;
  const scale = Math.max(1, ...a.rows.map((r) => Math.max(r.days, r.expected)));
  return (
    <div className="flex flex-col gap-4">
      <StatGroup>
        <Stat lead value={wellBehind(a)} tone={wellBehind(a) ? "leave" : "brand"} label={`Trained on ${label} but getting well under their share`} />
        <Stat value={a.trainedCount} label="Trained" />
        <Stat value={a.total} label={`${label} days in total`} />
        <Stat value={n1(a.rate * 10)} label="Days per 10 worked" />
      </StatGroup>

      {a.shortOfTurns && (
        <Empty>Only {a.turns} {label} day{a.turns === 1 ? "" : "s"} for {a.trainedCount} trained people, so not everyone can have had a turn yet. Try a longer time frame.</Empty>
      )}

      {a.behind.length > 0 && (
        <Card title={`Give ${label} to these first`} hint="Days to add so each reaches an even split of the team's pace.">
          <ul className="flex flex-wrap gap-2">
            {a.behind.slice(0, 6).map((r) => (
              <li key={r.agent.id} className="rounded-full bg-sunken px-3.5 py-1.5 text-[13px]"><span className="font-semibold">{r.agent.name}</span> <span className={cn("font-semibold", STATUS[r.status].text)}>+{r.gap} day{r.gap === 1 ? "" : "s"}</span></li>
            ))}
          </ul>
        </Card>
      )}

      <Card title={`${label} days, trained associates`} hint="The bar is the days they got. The tick is their even-split target for the days they worked. Most behind first.">
        <ul>
          {a.rows.map((r) => {
            const s = STATUS[r.status];
            return (
              <li key={r.agent.id} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] items-center gap-x-4 gap-y-1 border-b border-line py-2.5 last:border-0 md:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_minmax(0,11rem)]">
                <span className="min-w-0"><span className="block truncate text-[14px] font-semibold">{r.agent.name}</span><span className="block text-[11px] text-ink-2">Team {r.agent.pod} · {r.agent.daysWorked} days worked</span></span>
                <span role="img" aria-label={`${r.agent.name}: ${r.days} ${label} days, target ${Math.round(r.expected)}`} className="relative block h-3.5 rounded-full bg-sunken">
                  <span className={cn("absolute inset-y-0 left-0 rounded-full", s.bar)} style={{ width: `${(r.days / scale) * 100}%`, minWidth: r.days ? 6 : 0 }} />
                  {r.expected > 0 && <span className="absolute -inset-y-1 w-0.5 rounded bg-ink" style={{ left: `${(r.expected / scale) * 100}%` }} />}
                </span>
                <span className="col-span-2 text-[12px] md:col-span-1"><span className="font-semibold">{r.days}</span> <span className="text-ink-2">of ~{Math.round(r.expected)}</span> <span className={cn("font-semibold", s.text)}>{s.label}{r.gap ? ` · +${r.gap}` : ""}</span></span>
              </li>
            );
          })}
        </ul>
      </Card>

      {a.untrained.length > 0 && (
        <Card title={`Held ${label} without being marked trained`} hint="Not compared above. Mark them trained in Current CX if that is right.">
          <p className="text-[13px] text-ink-2">{a.untrained.map((u) => `${u.name} (${u.days})`).join(", ")}</p>
        </Card>
      )}
    </div>
  );
}
