// The weekly check: who is active in the portal but gone from the sheet, or in another TL's team there. It only suggests; a TL makes the edit.
import "server-only";
import { cache } from "react";
import { pool } from "@/core/db";
import { getControls } from "@/core/config";
import { addDays, todayIST } from "@/core/dates";
import { matchDay } from "./plan";
import { matchPerson } from "./parse";
import { readWeek } from "./sync";
import { peopleChanges, stillOpen, type CheckPerson, type PeopleChange } from "./teams";

export type Suggestions = { id: string; day: string; items: PeopleChange[]; unknown: string[] };

const activePeople = async () => (await pool.query(`
  select p.id::int as id, p.name, p.team::text as team, p.aliases, p.tl_id::int as "tlId",
         (select to_char(max(e.date), 'YYYY-MM-DD') from roster_entries e where e.person_id = p.id and e.source = 'sheet' and e.date <= $1) as "lastOn"
    from people p where p.is_active`, [todayIST()])).rows as CheckPerson[];

export async function checkPeople() {
  const today = todayIST();
  // Two weeks, because a week that crosses a month is split on the sheet and a blank row carries no name. Next week may not be there yet; when it is, its team table is the newer one.
  const [week, next, people, c] = await Promise.all([readWeek(today), readWeek(addDays(today, 7)).catch(() => null), activePeople(), getControls()]);
  const days = [...week.days, ...(next?.days ?? [])];
  if (days.length < 5) throw new Error(`The sheet only has ${days.length} days from this week on, too few to tell who left.`);
  const read = days.map((d) => matchDay(d.rows, people));
  const onSheet = new Set(read.flatMap((d) => d.matched.map((m) => m.person.id)));
  if (onSheet.size < c.ROSTER_MIN_PEOPLE) throw new Error(`Only ${onSheet.size} people on the sheet matched, so nobody was marked as gone.`);
  const items = peopleChanges(onSheet, next?.pods.length ? next.pods : week.pods, people);
  const unknown = [...new Set(read.flatMap((d) => d.unknown))];
  return { reply: { suggestions: items.length, unmatchedNames: unknown.length }, keep: { items }, unknown };
}

/** The last check's suggestions that nobody has dealt with yet. Null when there are none, or they cannot be read: this must never take a page down. */
export const openSuggestions = cache(async (): Promise<Suggestions | null> => {
  try {
    const run = (await pool.query("select id::text as id, to_char(ran_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as day, statuses, unknown from roster_sync_runs where source = 'people-check' and skipped is null order by ran_at desc limit 1")).rows[0];
    if (!run) return null;
    const people = await activePeople();
    const items = stillOpen(run.statuses.items as PeopleChange[], people);
    return items.length ? { id: run.id, day: run.day, items, unknown: (run.unknown as string[]).filter((n) => !matchPerson(n, people)) } : null;
  } catch {
    return null;
  }
});
