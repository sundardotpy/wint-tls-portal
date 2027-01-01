// Reads one week of the roster sheet through Composio, has OpenCode Go read the cells, previews the changes and writes
// them. Rows a TL edited in the portal are never touched.
import "server-only";
import { createHash } from "node:crypto";
import { pool } from "@/core/db";
import { getControls, getSetting } from "@/core/config";
import { mondayOf, addDays, todayIST } from "@/core/dates";
import { openComposioLive } from "@/modules/composio/live";
import { readTool } from "@/modules/composio/read";
import { DEFAULT_MODEL, interpretCells } from "./ai";
import { parseSheet, sheetNotes, type SheetCell } from "./grid";
import type { ParsedCell } from "./parse";
import { buildDay, combos, fingerprint, type Entry } from "./plan";
import { tlChanges, type TeamPerson, type TlChange } from "./teams";
import { findNewPeople, newPersonLabel, type NewPerson } from "./new-people";

// Admin > Controls sets the sheet, its range (the newest months sit on the left) and the fewest matches that count as a real
// roster rather than a broken read.
const minPeople = async () => (await getControls()).ROSTER_MIN_PEOPLE;

/** Only what is needed, as Composio cuts command output at 40,000 characters: the week block holding `date`, its month's "New Team" table, and typed notes. */
function weekJq(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  const is = `test("^0?${d}[-/.]0?${m}[-/.]${y}$")`;
  const dated = `test("^[0-9]{1,2}[-/.][0-9]{1,2}[-/.][0-9]{4}$")`;
  return `[.sheets[0].data[0].rowData | to_entries[] | .key as $r | (.value.values // []) | to_entries[] | select(.value.formattedValue) | [$r, .key, .value.formattedValue, (.value.effectiveFormat.backgroundColor // {} | [(.red//0),(.green//0),(.blue//0)] | map(.*255|round))]] as $c
    | ([$c[] | select(.[2] | ${is})] | first) as $h
    | if $h == null then [] else
        ([$c[] | select(.[0] == $h[0] and (.[2] | ${dated})) | .[1]]) as $cols
        | (reduce range(6) as $i ($h[1]; . as $x | if $x > 0 and ($cols | index([$x - 1])) != null then $x - 1 else $x end)) as $lo
        | ([$c[] | select(.[0] > $h[0] and .[1] >= $lo and .[1] <= $lo + 6 and (.[2] | test("^ *new team *$";"i")))] | first) as $t
        | ([$c[] | select(.[2] | test("week off|not available| is off";"i")) | [.[0], .[1]]]) as $n
        | [$c[] | . as $x | select(
            ($x[1] >= $lo and $x[1] <= $lo + 6 and (($x[0] >= $h[0] and $x[0] < $h[0] + 70) or ($t != null and $x[0] >= $t[0] and $x[0] < $t[0] + 14)))
            or any($n[]; .[0] == $x[0] and (.[1] == $x[1] or .[1] == $x[1] + 1)))]
      end`.replace(/\s+/g, " ");
}

export async function readWeek(date: string) {
  const [mcp, c] = await Promise.all([openComposioLive(), getControls()]);
  const raw = await readTool<[number, number, string, number[]][]>(mcp, "GOOGLESHEETS_GET_SPREADSHEET_INFO",
    { spreadsheet_id: c.ROSTER_SHEET_ID, ranges: [c.ROSTER_SHEET_RANGE], fields: "sheets.data.rowData.values(formattedValue,effectiveFormat.backgroundColor)" }, weekJq(date));
  // ponytail: the jq only runs when Composio files the reply away, which this range always is. Fetch a smaller range if that changes.
  if (!Array.isArray(raw)) throw new Error("Composio returned the sheet in an unexpected shape.");
  const cells: SheetCell[] = raw.map(([r, c, v, rgb]) => [r, c, v, "#" + rgb.map((x) => x.toString(16).padStart(2, "0")).join("")]);
  const monday = mondayOf(date);
  const sheet = parseSheet(cells);
  const days = sheet.days.filter((d) => d.date >= monday && d.date <= addDays(monday, 6));
  if (!days.length) throw new Error(`The sheet has no week with ${date}.`);
  // An old week's table is how teams were then, so it never changes who reports to whom now.
  const canAddPeople = monday >= mondayOf(todayIST());
  return { days, pods: canAddPeople ? sheet.pods : [], notes: sheetNotes(cells), canAddPeople };
}

// The same cell means the same thing, so an answer is kept: the write uses exactly what the preview showed.
// ponytail: per server instance. If a restart changes an answer, the hash check asks for a new preview.
const answers = new Map<string, Omit<ParsedCell, "note">>();

/**
 * Plans the week holding `date`, or with `oneDay` only that day, so the AI has fewer cells to read. `addPeople` treats names nobody
 * has as new people: only for the week a TL previews, since a typo or a wrong sheet looks just like a new joiner.
 */
async function plan(date: string, { oneDay = false, addPeople = false } = {}) {
  const [week, p] = await Promise.all([readWeek(date), pool.query('select id::int as id, name, team::text as team, aliases, tl_id::int as "tlId", is_active from people')]);
  const { pods, notes, canAddPeople } = week;
  const days = oneDay ? week.days.filter((d) => d.date === date) : week.days;
  if (!days.length) throw new Error(`The sheet has no column for ${date}.`);
  const rows = p.rows as (TeamPerson & { is_active: boolean })[];
  const active = rows.filter((x) => x.is_active).map(({ is_active: _, ...x }) => x);
  const newPeople = addPeople && canAddPeople ? findNewPeople(pods, days, active, rows) : [];
  const people: TeamPerson[] = [
    ...active,
    ...newPeople.map((x) => ({ id: x.id, name: x.name, team: x.team, aliases: x.aliases, tlId: x.tlId })),
  ];
  const all = combos(days, people);
  const asked = [...all].filter(([k]) => !answers.has(k));
  let aiNote: string | null = null;
  if (asked.length) {
    const [key, model] = await Promise.all([getSetting("OPENCODE_API_KEY"), getSetting("OPENCODE_MODEL")]);
    if (!key) aiNote = "No OpenCode Go key is set, so the cells were read by the written rules only.";
    else try {
      const got = await interpretCells(asked.map(([, c]) => c), { key, model: model || DEFAULT_MODEL });
      got.forEach((v, i) => { if (v) answers.set(asked[i][0], v); });
      const missed = got.filter((v) => !v).length;
      if (missed) aiNote = `OpenCode Go gave no usable answer for ${missed} ${missed === 1 ? "kind of cell; the written rules read it" : "kinds of cell; the written rules read those"}.`;
    } catch (e) {
      aiNote = `${e instanceof Error ? e.message : "OpenCode Go failed."} The written rules read the cells.`;
    }
  }
  const built = days.map((d) => buildDay(d, people, answers));
  const teams = tlChanges(pods, people).filter((c) => c.id > 0);
  const hash = createHash("sha256").update(JSON.stringify([
    teams,
    built.map((d) => [d.date, d.entries.map((e) => [e.person.id, fingerprint(e.parsed)])]),
    newPeople.map((x) => [x.id, x.name, x.team, x.tlId, x.aliases]),
  ])).digest("hex").slice(0, 16);
  return { built, hash, aiNote, kinds: all.size, teams, notes, newPeople };
}

/** People the portal already had. Names about to be added do not count, or a wrong sheet would pass as a full roster. */
const matched = (day: { entries: Entry[] }) => day.entries.filter((e) => e.person.id > 0).length;

async function diff(date: string, entries: Entry[]) {
  const r = await pool.query(`
    select p.id::int as id, p.name, e.source::text as source, e.status::text as status, e.shift::text as shift, e.availability::text as availability, e.is_late as late,
           coalesce(array_agg(a.channel::text order by a.channel::text) filter (where a.id is not null), '{}') as channels
      from roster_entries e join people p on p.id = e.person_id
      left join roster_assignments a on a.entry_id = e.id
     where e.date = $1 group by p.id, p.name, e.id`, [date]);
  const before = new Map((r.rows as { id: number; name: string; source: string; status: string; shift: string; availability: string; late: boolean; channels: string[] }[])
    .map((x) => [x.id, { ...x, fp: [x.status, x.shift, x.availability, x.late ? "L" : "", x.channels.join(",")].join("|") }]));
  const kept = [...before.values()].filter((x) => x.source === "app");
  const write = entries.filter((e) => before.get(e.person.id)?.source !== "app");
  const changed = write.filter((e) => before.get(e.person.id)?.fp !== fingerprint(e.parsed)).map((e) => e.person.name);
  return { write, changed, kept: kept.map((x) => x.name) };
}

export async function previewWeek(date: string) {
  const { built, hash, aiNote, kinds, teams, notes, newPeople } = await plan(date, { addPeople: true });
  const min = await minPeople();
  const days = await Promise.all(built.map(async (d) => {
    const x = await diff(d.date, d.entries);
    const skipped = matched(d) < min;
    return { date: d.date, people: skipped ? matched(d) : d.entries.length, changed: x.changed.length, kept: x.kept.length, skipped };
  }));
  const unknown = [...new Set(built.flatMap((d) => d.unknown))];
  const differences = [...new Map(built.flatMap((d) => d.differences).map((x) => [JSON.stringify(x), x])).values()];
  return {
    days, unknown, differences, aiNote, kinds, hash, teams: teams.map((x) => `${x.name} → ${x.tl}`), notes,
    newPeople: days.some((d) => !d.skipped) ? newPeople.map(newPersonLabel) : [], // nobody is added when no day is written
  };
}

export async function applyWeek(date: string, hash: string) {
  const p = await plan(date, { addPeople: true });
  if (p.hash !== hash) return { ok: false as const, message: "The sheet or the reading changed since the preview. Preview again." };
  const min = await minPeople();
  const valid = p.built.filter((day) => matched(day) >= min);
  const added = valid.length ? await addNewPeople(p.newPeople) : { ids: new Map<number, number>(), added: [] as NewPerson[] };
  let written = 0;
  for (const day of valid) written += (await saveDay({ ...day, entries: remapEntries(day.entries, added.ids) })).written;
  const teams = remapTeams(p.teams, added.ids);
  await writeTls(teams);
  const message = [
    `Wrote ${written} roster rows${teams.length ? ` and moved ${teams.length} people to a new TL` : ""}.`,
    added.added.length ? `Added to Current CX: ${added.added.map(newPersonLabel).join(", ")}.` : "",
  ].filter(Boolean).join(" ");
  return { ok: true as const, message };
}

/** One click, no preview: writes `date` from the sheet. Who reports to whom is left for a previewed week. */
export async function applyDay(date: string) {
  const { built, aiNote, teams } = await plan(date, { oneDay: true });
  const [day] = built;
  if (day.entries.length < await minPeople()) return { ok: false as const, message: `Only ${day.entries.length} people on the sheet matched for today, so nothing was written.` };
  const { written, changed, kept } = await saveDay(day);
  const message = [
    `Today is synced: ${written} rows, ${changed} changed${kept ? `, ${kept} portal edits kept` : ""}.`,
    day.unknown.length ? `Not matched to anyone: ${day.unknown.join(", ")}. Preview the week to add new people.` : "",
    teams.length ? `TL changes are waiting on the sheet; preview the week to apply them.` : "",
    aiNote ?? "",
  ].filter(Boolean).join(" ");
  return { ok: true as const, message };
}

/** For the scheduler: writes `date` and the days left in its week. Rows edited in the portal are kept, and TL changes are left to the weekly check. */
export async function applyRest(date: string) {
  const [{ built, aiNote }, min] = await Promise.all([plan(date), minPeople()]);
  const days = built.filter((d) => d.date >= date && d.entries.length >= min);
  if (!days.length) throw new Error(`No day from ${date} had ${min} people matched, so nothing was written.`);
  const saved: Awaited<ReturnType<typeof saveDay>>[] = [];
  for (const d of days) saved.push(await saveDay(d));
  const sum = (k: "written" | "changed" | "kept") => saved.reduce((n, d) => n + d[k], 0);
  return { from: days[0].date, to: days[days.length - 1].date, written: sum("written"), changed: sum("changed"), portalEditsKept: sum("kept"), ...(aiNote && { note: aiNote }) };
}

/** Adds the new names to Current CX, TLs first so associates can point at them, and maps temporary ids to real ones. */
async function addNewPeople(people: NewPerson[]) {
  const ids = new Map<number, number>();
  const added: NewPerson[] = [];
  if (!people.length) return { ids, added };
  const ordered = [...people].sort((a, b) => (a.team === b.team ? a.id - b.id : a.team === "tl" ? -1 : 1));
  const joinedOn = todayIST();
  const db = await pool.connect();
  try {
    await db.query("begin");
    for (const p of ordered) {
      let tlId = p.tlId;
      if (tlId !== null && tlId < 0) tlId = ids.get(tlId) ?? null;
      if (tlId !== null) {
        const tl = await db.query("select 1 from people where id = $1 and team = 'tl' and is_active", [tlId]);
        if (!tl.rowCount) tlId = null;
      }
      const ins = await db.query(
        `insert into people (name, team, level, tl_id, joined_on, aliases, is_calling_team, week_off_type)
         values ($1, $2::team_kind, null, $3, $4::date, $5::text[], false, 'rotating')
         on conflict (name) do nothing
         returning id`,
        [p.name, p.team, tlId, joinedOn, p.aliases],
      );
      if (ins.rowCount) {
        const id = Number(ins.rows[0].id);
        ids.set(p.id, id);
        added.push(p);
        if (p.team === "ir") await db.query("insert into people_task_training (person_id, channel) values ($1, 'chat'), ($1, 'calls')", [id]);
        await db.query("insert into people_log (person_id, action, detail, changed_by) values ($1, 'added', $2, 'roster sheet')", [id, p.team]);
      } else {
        // Added by someone else since the preview. Only reuse them if they are active; an inactive person is not brought back.
        const ex = await db.query("select id::int as id, is_active from people where name = $1", [p.name]);
        if (ex.rows[0]?.is_active) ids.set(p.id, ex.rows[0].id);
      }
    }
    await db.query("commit");
  } catch (err) {
    await db.query("rollback").catch(() => {});
    throw err;
  } finally {
    db.release();
  }
  return { ids, added };
}

/** Replaces temporary negative ids with the ids assigned when the new people were added, dropping any that were not added. */
function remapEntries(entries: Entry[], ids: Map<number, number>): Entry[] {
  return entries.flatMap((e) => {
    if (e.person.id >= 0) return [e];
    const id = ids.get(e.person.id);
    return id === undefined ? [] : [{ ...e, person: { ...e.person, id } }];
  });
}

function remapTeams(teams: TlChange[], ids: Map<number, number>): TlChange[] {
  return teams.flatMap((c) => {
    if (c.id < 0) return [];
    const tlId = c.tlId < 0 ? ids.get(c.tlId) : c.tlId;
    return tlId === undefined ? [] : [{ ...c, tlId }];
  });
}

async function saveDay(day: ReturnType<typeof buildDay>) {
  const { write, changed, kept } = await diff(day.date, day.entries);
  await writeDay(day.date, write);
  await pool.query(`insert into roster_sync_runs (source, date, dry_run, written, changed, unknown, statuses, skipped) values ('composio', $1, false, $2, $3, $4, '{}', $5)`,
    [day.date, write.length, changed.length, day.unknown, kept.length ? `${kept.length} rows edited in the portal were kept` : null]);
  return { written: write.length, changed: changed.length, kept: kept.length };
}

async function writeTls(changes: TlChange[]) {
  for (const c of changes) {
    await pool.query("update people set tl_id = $2 where id = $1", [c.id, c.tlId]);
    await pool.query("insert into people_log (person_id, action, detail, changed_by) values ($1, 'edited', $2, 'roster sheet')", [c.id, `TL ${c.tl} (from the roster sheet)`]);
  }
}

/** Replaces the rows of the people read from the sheet, in one transaction. Rows with source 'app' stay as the TL left them, and so does anyone whose name did not match. */
async function writeDay(date: string, entries: Entry[]) {
  const db = await pool.connect();
  try {
    await db.query("begin");
    await db.query("delete from roster_entries where date = $1 and source <> 'app' and person_id = any($2::int[])", [date, entries.map((e) => e.person.id)]);
    const ins = await db.query(
      `insert into roster_entries (person_id, date, shift, status, availability, is_late, note, synced_at)
       select u.p, $1::date, u.s::shift_kind, u.st::day_status, u.a::half_kind, u.l, u.n, now()
         from unnest($2::int[], $3::text[], $4::text[], $5::text[], $6::bool[], $7::text[]) as u(p, s, st, a, l, n)
       on conflict (person_id, date) do nothing
       returning id, person_id`,
      [date, entries.map((e) => e.person.id), entries.map((e) => e.parsed.shift), entries.map((e) => e.parsed.status),
        entries.map((e) => e.parsed.availability), entries.map((e) => e.parsed.isLate), entries.map((e) => e.parsed.note)],
    );
    const idOf = new Map((ins.rows as { id: string; person_id: number }[]).map((r) => [Number(r.person_id), r.id]));
    const links = entries.flatMap((e) => (idOf.has(e.person.id) ? e.parsed.channels.map((c) => [idOf.get(e.person.id)!, c] as const) : []));
    if (links.length) {
      await db.query(`insert into roster_assignments (entry_id, date, channel) select u.e, $1::date, u.c::channel_kind from unnest($2::bigint[], $3::text[]) as u(e, c)`,
        [date, links.map((x) => x[0]), links.map((x) => x[1])]);
    }
    await db.query("commit");
  } catch (err) {
    await db.query("rollback").catch(() => {});
    throw err;
  } finally {
    db.release();
  }
}
