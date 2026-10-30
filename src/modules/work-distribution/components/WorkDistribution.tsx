// Work distribution view: one row per associate, one column per task, with days held against the fair share.
import Link from "next/link";
import { CHANNEL_SHORT } from "@/core/channels";
import { Tag } from "@/core/ui/Tag";
import { cn } from "@/core/ui/cn";
import { Bar, Card, Empty, Stat, StatGroup } from "@/modules/leave-analytics/components/ui";
import { TRAINED_TASKS } from "@/modules/people/types";
import { UNDER_SERVED, summarize, type AgentDays } from "../distribution";

const label = (t: (typeof TRAINED_TASKS)[number]) => CHANNEL_SHORT[t];

export function WorkDistribution({ agents }: { agents: AgentDays[] }) {
  const sums = summarize(agents);
  const anyTrained = sums.some((s) => s.trainedCount > 0);
  const flagged = new Set(sums.flatMap((s) => s.underServed)).size;
  const grid = "grid grid-cols-[minmax(0,1.4fr)_repeat(4,minmax(0,1fr))_3.5rem] items-center gap-x-3 gap-y-1";

  return (
    <div className="flex flex-col gap-4">
      <StatGroup>
        <Stat lead value={anyTrained ? flagged : "–"} tone={flagged ? "leave" : "brand"} label="Associates under-served on a task they are trained for" />
        <Stat value={agents.length} label="Active associates" />
        {sums.map((s) => <Stat key={s.task} value={s.total} label={`${label(s.task)} days`} />)}
      </StatGroup>

      {!anyTrained && (
        <Empty>Nobody is marked as trained yet. Tick the tasks in <Link href="/people" className="font-semibold underline">Current CX › Tasks Trained</Link> and the comparison fills in.</Empty>
      )}

      <Card title="Days on each task" hint={`A day counts once per task, whatever the shift. Fair share is the task's days among trained associates, split evenly. Amber is under ${UNDER_SERVED * 100}% of that share; red is none at all.`}>
        <div className="overflow-x-auto">
          <div className="min-w-[640px]">
            <div className={cn(grid, "border-b border-line pb-2 text-[11px] font-semibold text-ink-2")}>
              <span>Associate</span>
              {sums.map((s) => (
                <span key={s.task}>{label(s.task)}<br /><span className="font-normal">{s.trainedCount} trained · fair {s.fair.toFixed(1)}</span></span>
              ))}
              <span className="text-right">Worked</span>
            </div>
            {agents.map((a) => (
              <div key={a.id} className={cn(grid, "border-b border-line py-2 last:border-0")}>
                <span className="min-w-0"><span className="block truncate text-[14px] font-semibold">{a.name}</span><span className="block truncate text-[11px] text-ink-2">Team {a.pod}</span></span>
                {sums.map((s) => {
                  const n = a.days[s.task];
                  const isTrained = a.trained.includes(s.task);
                  const low = s.underServed.includes(a.id);
                  return (
                    <span key={s.task} className={cn("flex flex-col gap-1", !isTrained && "opacity-60")}>
                      <span className="flex items-center gap-1.5 text-[13px]">
                        <span className={cn("font-semibold", low && (n === 0 ? "text-leave" : "text-extra"))}>{n}</span>
                        {!isTrained && n > 0 && s.trainedCount > 0 && <Tag kind="neutral" title="Held this task without being marked trained">untrained</Tag>}
                      </span>
                      {isTrained ? <Bar pct={s.max ? (n / s.max) * 100 : 0} className={cn(low && (n === 0 ? "bg-leave" : "bg-extra"))} /> : <span className="h-1.5" />}
                    </span>
                  );
                })}
                <span className="text-right text-[13px] text-ink-2">{a.daysWorked}</span>
              </div>
            ))}
            {agents.length === 0 && <Empty>No active associates.</Empty>}
          </div>
        </div>
      </Card>
    </div>
  );
}
