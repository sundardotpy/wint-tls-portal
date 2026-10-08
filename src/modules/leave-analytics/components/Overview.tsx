// Overview tab: headline numbers, leave by month, weekday pattern, level and peak days.
import { dayParts, shortDate } from "@/core/dates";
import { cn } from "@/core/ui/cn";
import type { Overview as O } from "../overview";
import { Bar, Card, Empty } from "./ui";

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthName = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;

function Kpi({ label, value, sub, dark, flag }: { label: string; value: string; sub: string; dark?: boolean; flag?: boolean }) {
  return (
    <div className={cn("flex flex-col justify-between rounded-[24px] border p-5", dark ? "col-span-2 border-transparent bg-ink p-6 text-surface md:col-span-1" : "border-line bg-surface")}>
      <p className={cn(dark ? "text-[15px] font-semibold" : "text-[13px] text-ink-2")}>{label}</p>
      <p className={cn("display mt-2 leading-none", dark ? "mt-4 text-[84px]" : "text-[34px]", flag && !dark && "text-leave")}>{value}</p>
      <p className={cn("mt-2 text-[12px]", dark ? "opacity-70" : "text-ink-2")}>{sub}</p>
    </div>
  );
}

function List({ rows, empty }: { rows: { name: string; pod: string; value: string; share?: number }[]; empty: string }) {
  if (!rows.length) return <Empty>{empty}</Empty>;
  return (
    <ol className="flex flex-col gap-2.5">
      {rows.map((r, i) => (
        <li key={r.name + i} className="flex flex-col gap-1">
          <div className="flex items-baseline gap-2 text-[13px]">
            <span className="w-4 text-ink-3 tabular-nums">{i + 1}</span>
            <span className="font-medium">{r.name}</span>
            <span className="text-[12px] text-ink-3">{r.pod}</span>
            <span className="ml-auto tabular-nums">{r.value}</span>
          </div>
          {r.share !== undefined && <span className="pl-6"><Bar pct={r.share} /></span>}
        </li>
      ))}
    </ol>
  );
}

/** The first thing people see: basic numbers that answer the everyday leave questions. */
export function Overview({ o }: { o: O }) {
  const k = o.kpis;
  const maxMonth = Math.max(1, ...o.months.map((m) => m.leave));
  const maxWd = Math.max(0.1, ...o.weekdays.map((w) => w.average));
  const maxLevel = Math.max(1, ...o.levels.map((l) => l.rate));
  const maxPeak = Math.max(1, ...o.peakDays.map((p) => p.leave));
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-[1.7fr_1fr_1fr_1fr] md:gap-4">
        <Kpi dark label="Leave days taken" value={fmt(k.leaveDays)} sub={`${k.leaveRate}% of scheduled days · ${k.headcount} people on the floor`} />
        <Kpi label="Leave requests" value={String(k.requests)} sub={`${k.sameDay} raised on the day (${k.sameDayShare}%)`} />
        <Kpi label="Late logins" value={`${k.lateRate}%`} sub="of days worked, from the roster" />
        <Kpi label="Overdrawn balances" value={String(k.overdrawn)} sub={k.overdrawn ? "took more leave than they have" : "nobody below zero"} flag={k.overdrawn > 0} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card title="Leave by month" hint="Total leave days each month. The tag shows the single busiest day in that month.">
          {o.months.length === 0 ? <Empty>No leave in this period.</Empty> : (
            <div className="flex h-[220px] items-end gap-2 md:gap-3">
              {o.months.map((m) => (
                <div key={m.month} className="flex h-full min-w-0 flex-1 flex-col justify-end gap-1.5 text-center">
                  <span className="truncate text-[11px] text-ink-2">{shortDate(m.peak.date)} · {fmt(m.peak.leave)}</span>
                  <span className="rounded-[14px] bg-brand-600/90" style={{ height: `${Math.max(6, (m.leave / maxMonth) * 70)}%` }} title={`${monthName(m.month)}: ${fmt(m.leave)} leave days, ${fmt(m.perDay)} a day on average`} />
                  <span className="text-[12px] font-semibold tabular-nums">{fmt(m.leave)}</span>
                  <span className="text-[11px] text-ink-2">{MONTHS[Number(m.month.slice(5, 7)) - 1]}</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="Which weekday is heaviest" hint="Average people on leave per weekday, and the share of those scheduled. Week offs are not leave. Holidays and people who left are left out.">
          <ul className="flex flex-col gap-2.5">
            {o.weekdays.map((w) => (
              <li key={w.weekday} className="flex items-center gap-3 text-[13px]">
                <span className="w-9 text-ink-2">{w.weekday}</span>
                <span className="flex-1"><Bar pct={(w.average / maxWd) * 100} className={w.average === maxWd ? "bg-leave" : undefined} /></span>
                <span className="w-24 text-right text-[12px] tabular-nums">{fmt(w.average)} out · {fmt(w.rate)}%</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        <Card title="Most people out in a day" hint="The five heaviest days so far.">
          <ol className="flex flex-col gap-2.5">
            {o.peakDays.map((p) => (
              <li key={p.date} className="flex flex-col gap-1">
                <div className="flex items-baseline gap-2 text-[13px]">
                  <span className="font-medium">{p.weekday} {dayParts(p.date).day} {MONTHS[Number(p.date.slice(5, 7)) - 1]}</span>
                  {p.holiday && <span className="text-[12px] text-ink-3">{p.holiday}</span>}
                  <span className="ml-auto tabular-nums">{fmt(p.leave)}</span>
                </div>
                <Bar pct={(p.leave / maxPeak) * 100} className="bg-leave" />
              </li>
            ))}
          </ol>
        </Card>
        <Card title="Took the most leave" hint="Leave days this year, current staff.">
          <List rows={o.mostLeave.map((p) => ({ name: p.name, pod: p.pod, value: `${fmt(p.leave)} days` }))} empty="No leave yet." />
        </Card>
        <Card title="Raised the most requests" hint="Full and half day requests, rejected ones left out.">
          <List rows={o.mostRequests.map((p) => ({ name: p.name, pod: p.pod, value: `${p.requests} (${p.sameDay} same day)` }))} empty="No requests yet." />
        </Card>
        <Card title="Announce leave on the day" hint="Requests raised on or after the leave date. Share is of their own requests.">
          <List rows={o.sameDayPeople.map((p) => ({ name: p.name, pod: p.pod, value: `${p.sameDay} of ${p.requests}`, share: p.share }))} empty="Nobody has raised leave on the day." />
        </Card>
        <Card title="Worked the fewest days" hint="Share of scheduled days actually worked. Needs 40 scheduled days.">
          <List rows={o.leastWorked.map((p) => ({ name: p.name, pod: p.pod, value: `${p.share}% · ${fmt(p.worked)} days`, share: p.share }))} empty="Not enough history yet." />
        </Card>
        <Card title="By level" hint="Leave days as a share of scheduled days.">
          {o.levels.length === 0 ? <Empty>No levels on record.</Empty> : (
            <ul className="flex flex-col gap-3">
              {o.levels.map((l) => (
                <li key={l.level} className="flex flex-col gap-1">
                  <div className="flex items-baseline gap-2 text-[13px]"><span className="font-medium">{l.level}</span><span className="text-[12px] text-ink-3">{l.people} people · {fmt(l.leave)} days</span><span className="ml-auto tabular-nums">{l.rate}%</span></div>
                  <Bar pct={(l.rate / maxLevel) * 100} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {o.overdrawn.length > 0 && (
        <Card title="Negative leave balance" hint="These people have taken more leave than they have. Details are on the Leave balance tab.">
          <div className="flex flex-wrap gap-2">
            {o.overdrawn.map((b) => (
              <span key={b.name} className="rounded-full bg-leave-bg px-3 py-1.5 text-[13px] text-leave">{b.name} · {fmt(b.available)} <span className="opacity-70">{b.pod}</span></span>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
