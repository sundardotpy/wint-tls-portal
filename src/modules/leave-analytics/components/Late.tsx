// Late tab: late days per week and weekday, who is marked late, and late logins and early logoffs announced in Slack.
import { dayParts, shortDate } from "@/core/dates";
import { Tag } from "@/core/ui/Tag";
import { WEEKDAYS, type AttendanceStats, type LateStats } from "../model";
import { Bar, Card, Empty, Stat, StatGroup } from "./ui";

export function Late({ stats, attendance }: { stats: LateStats; attendance?: AttendanceStats }) {
  if (!stats.weeks.length) return <Empty>No roster rows in this period.</Empty>;
  const maxWeek = Math.max(...stats.weeks.map((w) => w.lates), 1);
  const maxDay = Math.max(...stats.byWeekday, 1);
  const topPerson = stats.people[0];
  return (
    <div className="flex flex-col gap-5">
      <StatGroup>
        <Stat value={stats.total} label="Late days marked" tone="leave" />
        <Stat value={`${stats.rate}%`} label="Of days worked" />
        <Stat value={stats.trend === null ? "n/a" : `${stats.trend > 0 ? "+" : ""}${stats.trend}%`} label="Last 4 weeks vs the 4 before" />
        {topPerson && <Stat value={topPerson.lates} label={`Most lates · ${topPerson.name}`} />}
      </StatGroup>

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

      {attendance && attendance.lateLogins + attendance.earlyLogoffs > 0 && <SlackAttendance a={attendance} />}
    </div>
  );
}

function SlackAttendance({ a }: { a: AttendanceStats }) {
  const maxWeek = Math.max(...a.weeks.map((w) => w.lateLogins + w.earlyLogoffs), 1);
  return (
    <Card title="Announced in Slack" hint="Late logins and early logoffs people posted in the attendance channel, by week starting Monday. Dark is late login, light is early logoff.">
      <div className="flex gap-3">
        <Stat value={a.lateLogins} label="Late logins" />
        <Stat value={a.earlyLogoffs} label="Early logoffs" />
      </div>
      <div className="mt-5 flex h-36 items-end gap-[3px] overflow-x-auto">
        {a.weeks.map((w) => (
          <div key={w.monday} className="flex min-w-[10px] flex-1 flex-col justify-end" title={`${dayParts(w.monday).day} ${dayParts(w.monday).month}: ${w.lateLogins} late logins, ${w.earlyLogoffs} early logoffs`}>
            <span className="block w-full bg-brand-600/35" style={{ height: `${(w.earlyLogoffs / maxWeek) * 110}px` }} />
            <span className="block w-full rounded-b-[3px] bg-brand-600" style={{ height: `${(w.lateLogins / maxWeek) * 110}px` }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-ink-3"><span>{a.weeks[0] ? `${dayParts(a.weeks[0].monday).day} ${dayParts(a.weeks[0].monday).month}` : ""}</span><span>{a.weeks.length ? `${dayParts(a.weeks[a.weeks.length - 1].monday).day} ${dayParts(a.weeks[a.weeks.length - 1].monday).month}` : ""}</span></div>
      <h3 className="mb-2 mt-6 text-[13px] font-semibold">Most announcements, current team</h3>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] text-left text-[13px]">
          <thead className="text-[11px] font-semibold text-ink-3"><tr><th className="pb-2 font-semibold">Person</th><th className="pb-2 font-semibold">Team</th><th className="pb-2 text-right font-semibold">Late logins</th><th className="pb-2 text-right font-semibold">Early logoffs</th><th className="pb-2 text-right font-semibold">Avg minutes</th></tr></thead>
          <tbody>
            {a.people.slice(0, 12).map((p) => (
              <tr key={p.name} className="border-t border-line">
                <td className="py-2.5 font-semibold">{p.name}</td>
                <td className="py-2.5 text-ink-2">{p.pod === "TLs" ? "Team lead" : p.pod}</td>
                <td className="py-2.5 text-right tabular-nums">{p.lateLogins}</td>
                <td className="py-2.5 text-right tabular-nums">{p.earlyLogoffs}</td>
                <td className="py-2.5 text-right tabular-nums text-ink-2">{p.avgMins || "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
