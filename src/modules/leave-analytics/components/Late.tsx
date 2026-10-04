import { dayParts, shortDate } from "@/core/dates";
import { Tag } from "@/core/ui/Tag";
import { WEEKDAYS, type LateStats } from "../model";
import { Bar, Card, Empty, Stat } from "./ui";

export function Late({ stats }: { stats: LateStats }) {
  if (!stats.weeks.length) return <Empty>No roster rows in this period.</Empty>;
  const maxWeek = Math.max(...stats.weeks.map((w) => w.lates), 1);
  const maxDay = Math.max(...stats.byWeekday, 1);
  const topPerson = stats.people[0];
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-3">
        <Stat value={stats.total} label="Late days marked" tone="leave" />
        <Stat value={`${stats.rate}%`} label="Of days worked" />
        <Stat value={stats.trend === null ? "n/a" : `${stats.trend > 0 ? "+" : ""}${stats.trend}%`} label="Last 4 weeks vs the 4 before" />
        {topPerson && <Stat value={topPerson.lates} label={`Most lates · ${topPerson.name}`} />}
      </div>

      <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
        <Card title="Lates per week" hint="Days marked late (L or EL in the roster sheet), by week starting Monday.">
          <div className="flex h-44 items-end gap-2">
            {stats.weeks.map((w) => (
              <div key={w.monday} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
                <span className="text-[11px] font-medium">{w.lates}</span>
                <span className="block w-full rounded-t-[8px] bg-brand-600/80" style={{ height: `${Math.max(3, (w.lates / maxWeek) * 120)}px` }} title={`${w.lates} of ${w.worked} days worked`} />
                <span className="text-[10px] text-ink-3">{dayParts(w.monday).day} {dayParts(w.monday).month}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card title="By weekday" hint="Which days people log in late.">
          <ul className="flex flex-col gap-2.5">
            {WEEKDAYS.map((d, i) => (
              <li key={d} className="grid grid-cols-[36px_1fr_28px] items-center gap-3 text-[12px]">
                <span className="text-ink-2">{d}</span>
                <Bar pct={(stats.byWeekday[i] / maxDay) * 100} />
                <span className="text-right font-medium">{stats.byWeekday[i]}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card title="Who is marked late" hint="Everyone with at least one late day, most first. Rate is lates as a share of days that person worked.">
        {stats.people.length === 0 ? <Empty>Nobody was marked late in this period.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[460px] text-left text-[13px]">
              <thead className="text-[11px] font-semibold text-ink-3">
                <tr><th className="pb-2 font-semibold">Person</th><th className="pb-2 font-semibold">Team</th><th className="pb-2 text-right font-semibold">Lates</th><th className="pb-2 text-right font-semibold">Rate</th><th className="pb-2 text-right font-semibold">Last late</th></tr>
              </thead>
              <tbody>
                {stats.people.slice(0, 20).map((p) => (
                  <tr key={p.name} className="border-t border-line">
                    <td className="py-2.5 font-semibold">{p.name}</td>
                    <td className="py-2.5 text-ink-2">{p.pod === "TLs" ? "Team lead" : p.pod}</td>
                    <td className="py-2.5 text-right tabular-nums">{p.lates}</td>
                    <td className="py-2.5 text-right">{p.rate >= 25 ? <Tag kind="leave">{p.rate}%</Tag> : <span className="tabular-nums">{p.rate}%</span>}</td>
                    <td className="py-2.5 text-right text-ink-2">{shortDate(p.lastLate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
