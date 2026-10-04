// Applies a webhook payload: for each day, match names to people, parse the cells, and replace that day in the
// database in one transaction. Contract from migration 1: delete the date's roster_entries (assignments cascade),
// insert the new rows, let the trigger set each assignment's role.
import { addDays } from "../../../core/dates";
import { effectiveShift } from "../../../core/channels";
import { isResigned, matchPerson, parseCell, type Channel, type ParsedCell, type PersonRef, type Team } from "./parse";
import { toFill, type PayloadInput, type RowInput } from "./payload";

export type Db = { query: (text: string, params?: unknown[]) => Promise<{ rows: any[] }> }; // eslint-disable-line @typescript-eslint/no-explicit-any

export type ApplyOptions = {
  today: string;            // YYYY-MM-DD in IST
  minRows: number;          // leave a day alone when fewer people than this come through
  windowBefore: number;     // accepted days before today
  windowAfter: number;      // accepted days after today
};

export type DayResult = {
  date: string;
  written: number;
  changed: number;          // people whose status, shift, half, late flag or channels differ from what was in the database
  changedNames: string[];   // first 15
  statuses: Record<string, number>;
  unknown: string[];        // names that match nobody in people
  skipped?: string;         // why nothing was written
};

type Entry = { person: PersonRef; parsed: ParsedCell };

export function buildDay(rows: RowInput[], people: PersonRef[]) {
  const entries = new Map<number, Entry>();
  const unknown = new Set<string>();
  for (const r of rows) {
    if (isResigned(r.n)) continue;
    const m = matchPerson(r.n, people);
    if (!m) { unknown.add(r.n.replace(/\s+/g, " ")); continue; }
    if (entries.has(m.person.id)) continue; // the same person listed twice: first row wins
    entries.set(m.person.id, { person: m.person, parsed: parseCell(r.t, toFill(r.c), m.person.team as Team, m.spelling) });
  }
  return { entries: [...entries.values()], unknown: [...unknown] };
}

const fingerprint = (x: ParsedCell) => [x.status, x.shift, x.availability, x.isLate ? "L" : "", [...x.channels].sort().join(",")].join("|");

async function existing(db: Db, date: string) {
  const r = await db.query(
    `select p.id, p.name, e.status::text as status, e.shift::text as shift, e.availability::text as availability, e.is_late as late,
            coalesce(string_agg(a.channel::text, ',' order by a.channel), '') as channels
       from roster_entries e join people p on p.id = e.person_id
       left join roster_assignments a on a.entry_id = e.id
      where e.date = $1 group by p.id, p.name, e.id`, [date]);
  return new Map<number, { name: string; fp: string }>(
    r.rows.map((x) => [x.id, { name: x.name, fp: [x.status, x.shift, x.availability, x.late ? "L" : "", x.channels].join("|") }]),
  );
}

export async function applyPayload(db: Db, payload: PayloadInput, opt: ApplyOptions): Promise<DayResult[]> {
  const p = await db.query("select id, name, team::text as team, aliases from people where is_active");
  const people = p.rows as PersonRef[];
  const results: DayResult[] = [];

  for (const day of payload.days) {
    const base: DayResult = { date: day.date, written: 0, changed: 0, changedNames: [], statuses: {}, unknown: [] };
    if (day.date < addDays(opt.today, -opt.windowBefore) || day.date > addDays(opt.today, opt.windowAfter)) {
      results.push({ ...base, skipped: `date is outside ${opt.windowBefore} days before to ${opt.windowAfter} days after today` });
      continue;
    }
    const built = buildDay(day.rows, people);
    const unknown = built.unknown;
    // 12 to 9 is a weekday shift: on Saturday and Sunday everyone works 10 to 7.
    const entries = built.entries.map((e) => ({ ...e, parsed: { ...e.parsed, shift: effectiveShift(day.date, e.parsed.shift) } }));
    const statuses: Record<string, number> = {};
    for (const e of entries) statuses[e.parsed.status] = (statuses[e.parsed.status] ?? 0) + 1;
    if (entries.length < opt.minRows) {
      results.push({ ...base, statuses, unknown, skipped: `only ${entries.length} people matched (minimum ${opt.minRows}); the day was left untouched` });
      continue;
    }

    const before = await existing(db, day.date);
    const changedNames: string[] = [];
    for (const e of entries) {
      const old = before.get(e.person.id);
      if (!old || old.fp !== fingerprint(e.parsed)) changedNames.push(e.person.name);
    }
    for (const [id, old] of before) if (!entries.some((e) => e.person.id === id)) changedNames.push(old.name);

    if (!payload.dryRun) await writeDay(db, day.date, entries);
    results.push({ date: day.date, written: entries.length, changed: changedNames.length, changedNames: changedNames.slice(0, 15), statuses, unknown });
  }
  return results;
}

async function writeDay(db: Db, date: string, entries: Entry[]) {
  await db.query("begin");
  try {
    await db.query("delete from roster_entries where date = $1", [date]);
    const ins = await db.query(
      `insert into roster_entries (person_id, date, shift, status, availability, is_late, note, synced_at)
       select u.p, $1::date, u.s::shift_kind, u.st::day_status, u.a::half_kind, u.l, u.n, now()
         from unnest($2::int[], $3::text[], $4::text[], $5::text[], $6::bool[], $7::text[]) as u(p, s, st, a, l, n)
       returning id, person_id`,
      [
        date,
        entries.map((e) => e.person.id),
        entries.map((e) => e.parsed.shift),
        entries.map((e) => e.parsed.status),
        entries.map((e) => e.parsed.availability),
        entries.map((e) => e.parsed.isLate),
        entries.map((e) => e.parsed.note),
      ],
    );
    const idByPerson = new Map<number, string>(ins.rows.map((r: { id: string; person_id: number }) => [r.person_id, r.id]));
    const ids: string[] = [], chans: Channel[] = [];
    for (const e of entries) for (const c of e.parsed.channels) { ids.push(idByPerson.get(e.person.id)!); chans.push(c); }
    if (ids.length) {
      await db.query(
        `insert into roster_assignments (entry_id, date, channel)
         select u.e, $1::date, u.c::channel_kind from unnest($2::bigint[], $3::text[]) as u(e, c)`,
        [date, ids, chans],
      );
    }
    await db.query("commit");
  } catch (err) {
    await db.query("rollback").catch(() => {});
    throw err;
  }
}

/** Best effort history of each sync (table from migration 6); a missing table never breaks the sync. */
export async function logRun(db: Db, source: string, dryRun: boolean, results: DayResult[]) {
  for (const r of results) {
    try {
      await db.query(
        `insert into roster_sync_runs (source, date, dry_run, written, changed, unknown, statuses, skipped)
         values ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [source, r.date, dryRun, r.written, r.changed, r.unknown, JSON.stringify(r.statuses), r.skipped ?? null],
      );
    } catch { /* history is optional */ }
  }
}
