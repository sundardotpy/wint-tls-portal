import { dayParts, shortDate } from "@/core/dates";
import { cn } from "@/core/ui/cn";
import { Tag } from "@/core/ui/Tag";
import type { ForecastDay, HeatWeek } from "../model";
import { WEEKDAYS } from "../model";
import { Card, Empty, heat, heatText } from "./ui";

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export function Forecast({ days, weeksOfHistory, history, max, today }: { days: ForecastDay[]; weeksOfHistory: number; history: HeatWeek[]; max: number; today: string }) {
  if (!history.length) return <Empty>No roster history yet, so there is nothing to forecast from.</Empty>;
  const peak = days.reduce((a, b) => (b.expected > a.expected ? b : a), days[0]);
  return (
    <div className="flex flex-col gap-5">
      <Card
        title={`Next week · ${shortDate(days[0].date)} to ${shortDate(days[6].date)}`}
        hint={`Busiest day is expected to be ${peak.weekday} ${dayParts(peak.date).day}, with about ${fmt(peak.expected)} leave days.`}
      >
        <div className="grid grid-cols-7 gap-1.5 md:gap-3">
          {days.map((d) => (
            <div key={d.date} className="flex min-w-0 flex-col items-center gap-1.5 rounded-[16px] px-1 py-3 md:py-4"
              style={{ background: heat(d.level), color: heatText(d.level) }}>
              <span className="text-[11px] font-semibold opacity-80">{d.weekday}</span>
              <span className="text-[24px] font-light leading-7 md:text-[34px] md:leading-9">{fmt(d.expected)}</span>
              <span className="hidden text-[11px] opacity-75 md:block">{fmt(d.low)} to {fmt(d.high)}</span>
              <span className="hidden text-[11px] font-medium opacity-80 md:block">{d.booked > 0 ? `${fmt(d.booked)} booked` : "none booked"}</span>
              {d.booked > 0 && <span className="size-1.5 rounded-full bg-current opacity-70 md:hidden" title={`${fmt(d.booked)} booked`} />}
            </div>
          ))}
        </div>
        <ul className="mt-4 flex flex-col gap-1.5 text-[12px] text-ink-2">
          {days.filter((d) => d.holiday || d.afterHoliday).map((d) => (
            <li key={d.date} className="flex items-center gap-2">
              <Tag kind="extra">{d.holiday ? "Holiday" : "After a holiday"}</Tag>
              {d.weekday} {dayParts(d.date).day}: {d.holiday ?? "the day after a holiday, so leave can run higher than the weekday average"}
            </li>
          ))}
          <li>
            Based on {weeksOfHistory} week{weeksOfHistory === 1 ? "" : "s"} of roster. Recent weeks count more, holidays are left out, and a day is never
            forecast below the leave already on the roster. Treat it as a guide: with this little history, one busy week moves it a lot.
          </li>
        </ul>
      </Card>

      <Card title="Leave by day" hint="Leave days per day, darker is busier. A dot marks a holiday. The dashed row is next week's forecast.">
        <div>
          <div className="grid grid-cols-[46px_repeat(7,minmax(0,1fr))] gap-1 md:grid-cols-[64px_repeat(7,minmax(0,1fr))] md:gap-1.5">
            <span />
            {WEEKDAYS.map((w) => <span key={w} className="pb-1 text-center text-[11px] font-semibold text-ink-3">{w}</span>)}
            {history.map((w) => (
              <Row key={w.monday} week={w} />
            ))}
            <span className="flex items-center text-[10px] font-semibold leading-3 text-brand-700 md:text-[11px]">Next wk</span>
            {days.map((d) => (
              <span key={d.date} title={`${shortDate(d.date)} · forecast ${fmt(d.expected)}`}
                className="flex h-9 items-center justify-center rounded-[10px] border border-dashed border-ink-3 text-[12px] font-medium"
                style={{ background: heat(d.level), color: heatText(d.level) }}>{fmt(d.expected)}</span>
            ))}
          </div>
        </div>
        <p className="mt-3 text-[11px] text-ink-3">Busiest day so far: {fmt(max)} leave days. Today is {shortDate(today)}.</p>
      </Card>
    </div>
  );
}

function Row({ week }: { week: HeatWeek }) {
  const p = dayParts(week.monday);
  return (
    <>
      <span className="flex items-center text-[11px] font-medium text-ink-2">{p.day} {p.month}</span>
      {week.days.map((d) => (
        <span key={d.date} title={`${shortDate(d.date)}${d.holiday ? ` · ${d.holiday}` : ""}${d.leave === null ? " · no data" : ` · ${fmt(d.leave)} leave days`}`}
          className={cn("relative flex h-9 items-center justify-center rounded-[8px] text-[11px] font-medium md:rounded-[10px] md:text-[12px]", d.leave === null && "border border-dashed border-line text-ink-3")}
          style={d.leave === null ? undefined : { background: heat(d.level), color: heatText(d.level) }}>
          {d.leave === null ? "·" : fmt(d.leave)}
          {d.holiday && <span aria-hidden className="absolute right-1 top-1 size-1.5 rounded-full bg-extra" />}
        </span>
      ))}
    </>
  );
}
