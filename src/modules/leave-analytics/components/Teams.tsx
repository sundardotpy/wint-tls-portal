// Teams tab: leave days and leave rate per TL's team.
import { Avatar } from "@/core/ui/Avatar";
import type { PodStats } from "../model";
import { Bar, Card, Empty, Stat, StatGroup } from "./ui";

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export function Teams({ pods }: { pods: PodStats[] }) {
  if (!pods.length) return <Empty>No roster rows in this period.</Empty>;
  const total = pods.reduce((a, p) => a + p.leave, 0);
  const maxRate = Math.max(...pods.map((p) => p.leaveRate), 1);
  const heaviest = [...pods].filter((p) => p.pod !== "TLs").sort((a, b) => b.leaveRate - a.leaveRate)[0];
  return (
    <div className="flex flex-col gap-5">
      <StatGroup>
        <Stat value={fmt(total)} label="Leave days, all teams" tone="leave" />
        <Stat value={pods.filter((p) => p.pod !== "TLs" && p.pod !== "Unassigned").length} label="TL teams" />
        {heaviest && <Stat value={`${heaviest.leaveRate}%`} label={`Highest leave rate · ${heaviest.pod}'s team`} />}
      </StatGroup>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {pods.map((p) => (
          <Card key={p.pod}>
            <div className="mb-4 flex items-center gap-3">
              <Avatar name={p.pod} size={36} strong={p.pod !== "TLs" && p.pod !== "Unassigned"} />
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-[15px] font-semibold">{p.pod === "TLs" ? "Team leads" : p.pod === "Unassigned" ? "No TL assigned" : `${p.pod}'s team`}</h3>
                <p className="text-[12px] text-ink-2">{p.people} {p.people === 1 ? "person" : "people"}</p>
              </div>
              <div className="text-right">
                <p className="text-[26px] font-light leading-8 text-leave">{fmt(p.leave)}</p>
                <p className="text-[11px] text-ink-2">leave days</p>
              </div>
            </div>
            <Bar pct={(p.leaveRate / maxRate) * 100} className="bg-leave" />
            <p className="mt-1.5 text-[12px] text-ink-2">{p.leaveRate}% of working days lost · {fmt(p.perPerson)} per person</p>
            <dl className="mt-4 grid grid-cols-4 gap-2 text-center">
              {[["Half days", p.halfDays], ["Extra days", p.extraDays], ["Lates", p.lates], ["Same-day", p.sameDayRequests]].map(([l, v]) => (
                <div key={l as string} className="rounded-[12px] bg-sunken px-1 py-2">
                  <dd className="text-[16px] font-medium leading-5">{v}</dd>
                  <dt className="text-[10px] text-ink-2">{l}</dt>
                </div>
              ))}
            </dl>
            {p.top.length > 0 && (
              <p className="mt-4 text-[12px] leading-5 text-ink-2">
                Most leave: {p.top.map((t) => `${t.name} (${fmt(t.leave)})`).join(", ")}
              </p>
            )}
          </Card>
        ))}
      </div>
      <p className="text-[11px] text-ink-3">Leave rate is leave days divided by days the team worked plus leave days. Same-day counts leave requests raised on or after the day itself.</p>
    </div>
  );
}
