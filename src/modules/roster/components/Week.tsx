"use client";
// Week view: one row per person, one cell per day.

import { CHANNEL_SHORT, type Status } from "@/core/channels";
import { addDays, dayParts } from "@/core/dates";
import { Avatar } from "@/core/ui/Avatar";
import { LevelTag, Tag } from "@/core/ui/Tag";
import { cn } from "@/core/ui/cn";
import type { RosterRow } from "../types";

function Cell({ r }: { r?: RosterRow }) {
  if (!r) return <span className="text-[11px] text-ink-3">·</span>;
  const s: Status = r.status;
  if (s === "week_off") return <span className="text-xs text-ink-3">Off</span>;
  if (s === "leave") return <Tag kind="leave">Leave</Tag>;
  if (s === "sabbatical") return <Tag kind="sabbatical">Sabbatical</Tag>;
  if (s === "maternity") return <Tag kind="maternity">Maternity</Tag>;
  if (s === "extra_day") return <Tag kind="extra">Extra</Tag>;
  if (s === "half_day") return <Tag kind="half">{r.availability === "first_half" ? "1st half" : r.availability === "second_half" ? "2nd half" : "Half"}</Tag>;
  return (
    <span className="flex flex-wrap items-center justify-center gap-1">
      {r.shift === "12_to_9" ? <Tag kind="shift">12 to 9</Tag> : <Tag>{r.channels.length ? r.channels.map((c) => CHANNEL_SHORT[c]).join(", ") : "10 to 7"}</Tag>}
      {r.isLate && <Tag kind="late">L</Tag>}
    </span>
  );
}

export function Week({ rows, monday, today, onOpen }: { rows: RosterRow[]; monday: string; today: string; onOpen?: (r: RosterRow) => void }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const people = new Map<number, { name: string; avatarUrl: string | null; team: string; level: string | null; byDate: Map<string, RosterRow> }>();
  for (const r of rows) {
    if (!people.has(r.personId)) people.set(r.personId, { name: r.name, avatarUrl: r.avatarUrl, team: r.team, level: r.level, byDate: new Map() });
    people.get(r.personId)!.byDate.set(r.date, r);
  }
  const groups: [string, string[]][] = [["Team Leads", ["tl", "leadership", "manager"]], ["IRs", ["ir"]], ["Other teams", ["quality", "operations", "lnd"]]];
  return (
    <div className="overflow-hidden rounded-[14px] border border-line bg-surface">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] table-fixed text-[13px]">
          <colgroup><col className="w-[210px]" />{days.map((d) => <col key={d} />)}</colgroup>
          <thead>
            <tr className="border-b border-line bg-canvas">
              <th className="px-4 py-2 text-left text-[11px] font-semibold tracking-wide text-ink-3">PERSON</th>
              {days.map((d) => {
                const p = dayParts(d); const t = d === today;
                return (
                  <th key={d} className={cn("border-l border-line px-2 py-2 text-center", t && "bg-brand-50")}>
                    <span className={cn("block text-[11px] font-semibold", t ? "text-brand-700" : "text-ink-3")}>{p.dow}</span>
                    <span className={cn("block text-[15px] font-bold", t && "text-brand-700")}>{p.day}</span>
                    {t && <span className="block text-[10px] font-semibold text-brand-700">Today</span>}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {groups.map(([label, teams]) => {
              const list = [...people.entries()].filter(([, p]) => teams.includes(p.team));
              if (!list.length) return null;
              return [
                <tr key={label} className="border-b border-line bg-canvas"><td colSpan={8} className="px-4 py-1.5 text-xs font-semibold text-ink-2">{label} · {list.length}</td></tr>,
                ...list.map(([id, p]) => (
                  <tr key={id} className="border-b border-line last:border-0">
                    <td className="px-4 py-2">
                      <span className="flex items-center gap-2.5"><Avatar name={p.name} src={p.avatarUrl} strong={p.team === "tl"} size={26} /><span className="truncate font-semibold">{p.name}</span>{p.team === "ir" && <LevelTag level={p.level} />}</span>
                    </td>
                    {days.map((d) => {
                      const r = p.byDate.get(d);
                      return (
                        <td key={d} className={cn("border-l border-line p-0 text-center", d === today && "bg-brand-50/60")}>
                          {onOpen ? (
                            <button disabled={!r} onClick={() => r && onOpen(r)} className="flex min-h-11 w-full items-center justify-center px-1.5 py-1.5 hover:bg-sunken disabled:cursor-default disabled:hover:bg-transparent">
                              <Cell r={r} />
                            </button>
                          ) : (
                            <span className="flex min-h-11 w-full items-center justify-center px-1.5 py-1.5"><Cell r={r} /></span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                )),
              ];
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">
        <span className="mr-auto text-xs text-ink-3">Click any cell to edit that person for that day.</span>
        <Tag kind="leave">Leave</Tag><Tag kind="half">Half day</Tag><Tag kind="extra">Extra day</Tag><Tag kind="sabbatical">Sabbatical</Tag><Tag kind="maternity">Maternity</Tag><Tag kind="shift">12 to 9</Tag><Tag kind="late">Late</Tag>
      </div>
    </div>
  );
}
