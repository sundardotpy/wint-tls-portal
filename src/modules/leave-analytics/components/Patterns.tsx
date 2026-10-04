import { shortDate } from "@/core/dates";
import { Tag } from "@/core/ui/Tag";
import type { Patterns as PatternData } from "../model";
import { Card, Empty } from "./ui";

const teamName = (pod: string) => (pod === "TLs" ? "Team lead" : pod);

export function Patterns({ data }: { data: PatternData }) {
  const { weekdayHabits, afterHoliday, streaks } = data;
  const lift = afterHoliday.normalDayAverage > 0 ? afterHoliday.leaveOnThoseDays / afterHoliday.normalDayAverage : 0;
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="Same weekday, again and again" hint="At least 3 leave days, with half or more on one weekday.">
        {weekdayHabits.length === 0 ? <Empty>No one has a clear weekday habit yet.</Empty> : (
          <ul className="flex flex-col">
            {weekdayHabits.slice(0, 12).map((h) => (
              <li key={h.name} className="flex items-center gap-3 border-t border-line py-2.5 first:border-0 first:pt-0">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold">{h.name}</p>
                  <p className="text-[11px] text-ink-2">{teamName(h.pod)}</p>
                </div>
                <Tag kind="extra">{h.weekday}</Tag>
                <span className="w-24 text-right text-[12px] text-ink-2">{h.count} of {h.total} leaves</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="The day after a holiday" hint={afterHoliday.holidays ? `${afterHoliday.holidays} holiday${afterHoliday.holidays === 1 ? "" : "s"} with roster data after ${afterHoliday.holidays === 1 ? "it" : "them"}.` : undefined}>
        {afterHoliday.holidays === 0 ? <Empty>No holiday falls in this period with a day after it on the roster.</Empty> : (
          <>
            <p className="mb-4 rounded-[14px] bg-sunken px-4 py-3 text-[13px] leading-5">
              Leave on those days averaged <strong>{afterHoliday.leaveOnThoseDays}</strong> a day, against <strong>{afterHoliday.normalDayAverage}</strong> on a normal day
              {lift > 0 && <> ({lift >= 1 ? `${lift.toFixed(1)}x higher` : `${(1 / lift).toFixed(1)}x lower`})</>}.
            </p>
            {afterHoliday.people.length === 0 ? <Empty>Nobody took leave the day after a holiday.</Empty> : (
              <ul className="flex flex-col">
                {afterHoliday.people.slice(0, 10).map((p) => (
                  <li key={p.name} className="flex items-center gap-3 border-t border-line py-2.5 first:border-0 first:pt-0">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold">{p.name}</p>
                      <p className="text-[11px] text-ink-2">{teamName(p.pod)}</p>
                    </div>
                    <span className="text-right text-[12px] text-ink-2">{p.dates.map(shortDate).join(", ")}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Card>

      <Card title="Long stretches of leave" className="lg:col-span-2" hint="Three or more full leave days in a row. These are the hardest to cover.">
        {streaks.length === 0 ? <Empty>No one has taken three leave days in a row.</Empty> : (
          <ul className="grid gap-x-8 sm:grid-cols-2">
            {streaks.slice(0, 12).map((b) => (
              <li key={b.name + b.from} className="flex items-center gap-3 border-t border-line py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold">{b.name}</p>
                  <p className="text-[11px] text-ink-2">{teamName(b.pod)}</p>
                </div>
                <span className="text-[12px] text-ink-2">{shortDate(b.from)} to {shortDate(b.to)}</span>
                <Tag kind="leave">{b.days} days</Tag>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
