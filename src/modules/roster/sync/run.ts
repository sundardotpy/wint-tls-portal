// The 9:40 AM sync: for each date, read the day from the Google Sheet and replace that day in Neon.
// Contract (migration 1): delete roster_entries for the date (assignments cascade), insert the new rows,
// match names through people.name / people.aliases, let the trigger fill the assignment role.
import { Client } from "pg";
import { findDayBlock, weekdayIndex } from "./locate";
import { isResigned, matchPerson, parseCell, type Channel, type PersonRef, type ParsedCell, type Team } from "./parse";
import { accessToken, colLetter, readGrid, readValues, type GridCell, type ServiceAccount } from "./sheet";

export type SyncConfig = {
  sa: ServiceAccount;
  sheetId: string;
  tab: string;
  databaseUrl: string;
  dates: string[];          // YYYY-MM-DD
  dryRun: boolean;
  minRows: number;          // refuse to overwrite a day when the sheet yields fewer people than this
};

export type DayResult = {
  date: string;
  written: number;
  statuses: Record<string, number>;
  unknown: string[];        // names on the sheet that match nobody in people
  skipped?: string;         // why nothing was written
};

type Entry = { person: PersonRef; parsed: ParsedCell };

export function buildDay(rows: GridCell[][], iso: string, people: PersonRef[]) {
  const dow = weekdayIndex(iso);
  const entries = new Map<number, Entry>();
  const unknown = new Set<string>();
  for (const cells of rows) {
    const first = cells.find((c) => c.text.trim());
    if (!first) continue;
    if (isResigned(first.text)) continue;
    const m = matchPerson(first.text, people);
    if (!m) { unknown.add(first.text.trim().replace(/\s+/g, " ")); continue; }
    if (entries.has(m.person.id)) continue; // the same person listed twice: first row wins
    const c = cells[dow];
    entries.set(m.person.id, { person: m.person, parsed: parseCell(c?.text, c?.fill, m.person.team as Team, m.spelling) });
  }
  return { entries: [...entries.values()], unknown: [...unknown] };
}

export async function syncRoster(cfg: SyncConfig): Promise<DayResult[]> {
  const token = await accessToken(cfg.sa);
  const tab = `'${cfg.tab}'`;
  const scan = await readValues(token, cfg.sheetId, `${tab}!A1:BZ1500`);

  const db = new Client({ connectionString: cfg.databaseUrl });
  await db.connect();
  try {
    const p = await db.query("select id, name, team::text as team, aliases from people where is_active");
    const people = p.rows as PersonRef[];
    const gridCache = new Map<string, GridCell[][]>();
    const results: DayResult[] = [];

    for (const date of cfg.dates) {
      const block = findDayBlock(scan, date);
      if (!block) { results.push({ date, written: 0, statuses: {}, unknown: [], skipped: "date not found on the sheet" }); continue; }

      const range = `${tab}!${colLetter(block.startCol)}${block.firstRow + 1}:${colLetter(block.startCol + 6)}${block.endRow}`;
      let grid = gridCache.get(range);
      if (!grid) { grid = await readGrid(token, cfg.sheetId, range, 7); gridCache.set(range, grid); }

      const { entries, unknown } = buildDay(grid, date, people);
      const statuses: Record<string, number> = {};
      for (const e of entries) statuses[e.parsed.status] = (statuses[e.parsed.status] ?? 0) + 1;

      if (entries.length < cfg.minRows) {
        results.push({ date, written: 0, statuses, unknown, skipped: `only ${entries.length} people parsed (minimum ${cfg.minRows}); left the day untouched` });
        continue;
      }
      if (!cfg.dryRun) await writeDay(db, date, entries);
      results.push({ date, written: entries.length, statuses, unknown });
    }
    return results;
  } finally {
    await db.end();
  }
}

export async function writeDay(db: Client, date: string, entries: Entry[]) {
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
