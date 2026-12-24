// Turns sheet rows into roster entries, using the AI's reading of each cell and the written rules as the check. Pure.
import { effectiveShift } from "@/core/channels";
import type { Combo } from "./ai";
import type { RowInput, SheetDay } from "./grid";
import { isIgnored, matchPerson, parseCell, tagsOf, type ParsedCell, type PersonRef } from "./parse";
import type { Team } from "@/core/channels";

export type Entry = { person: PersonRef; parsed: ParsedCell };
type Matched = { person: PersonRef; row: RowInput; spelling: string };

const hex = (row: RowInput) => "#" + [row.c?.red, row.c?.green, row.c?.blue].map((x) => Math.round((row.c ? x ?? 0 : 1) * 255).toString(16).padStart(2, "0")).join("");

/** Every word of every name, so a cell that mentions a second person ("swap with Vedant") does not send it. Initials stay: they look like tags. */
const nameWords = (people: PersonRef[]) => new Set(people.flatMap((p) => [p.name, ...p.aliases]).flatMap((s) => s.toLowerCase().split(/\s+/)).filter((w) => w.length > 2));

const comboOf = ({ person, row, spelling }: Matched, names: Set<string>): Combo => ({
  team: person.team,
  tags: tagsOf(row.t, spelling).replace(/[A-Za-z]+/g, (w) => (names.has(w.toLowerCase()) ? "" : w)).replace(/\s+/g, " ").trim(),
  colour: hex(row),
});

export function matchDay(rows: RowInput[], people: PersonRef[]) {
  const matched = new Map<number, Matched>();
  const unknown = new Set<string>();
  for (const row of rows) {
    if (isIgnored(row.n)) continue;
    const m = matchPerson(row.n, people);
    if (!m) unknown.add(row.n);
    else if (!matched.has(m.person.id)) matched.set(m.person.id, { person: m.person, row, spelling: m.spelling });
  }
  return { matched: [...matched.values()], unknown: [...unknown] };
}

/** Every different kind of filled cell across the days, keyed so an answer can be looked up again. A blank cell is a week off and is not asked. */
export function combos(days: SheetDay[], people: PersonRef[]) {
  const out = new Map<string, Combo>();
  const names = nameWords(people);
  for (const day of days) for (const m of matchDay(day.rows, people).matched) {
    if (!m.row.t) continue;
    const c = comboOf(m, names);
    out.set(JSON.stringify(c), c);
  }
  return out;
}

export const fingerprint = (x: Omit<ParsedCell, "note">) => [x.status, x.shift, x.availability, x.isLate ? "L" : "", [...x.channels].sort().join(",")].join("|");

export function buildDay(day: SheetDay, people: PersonRef[], read: Map<string, Omit<ParsedCell, "note">>) {
  const { matched, unknown } = matchDay(day.rows, people);
  const names = nameWords(people);
  /** Cells the AI and the written rules read differently, for a person to look at. */
  const differences: { tags: string; colour: string; team: string; ai: string; rules: string }[] = [];
  const entries: Entry[] = matched.map((m) => {
    const rules = parseCell(m.row.t, m.row.c, m.person.team as Team, m.spelling);
    const ai = m.row.t ? read.get(JSON.stringify(comboOf(m, names))) : undefined;
    if (ai && fingerprint(ai) !== fingerprint(rules)) differences.push({ ...comboOf(m, names), ai: fingerprint(ai), rules: fingerprint(rules) });
    const parsed = ai ? { ...ai, note: rules.note } : rules;
    // 12 to 9 is a weekday shift: on Saturday and Sunday everyone works 10 to 7.
    return { person: m.person, parsed: { ...parsed, shift: effectiveShift(day.date, parsed.shift) } };
  });
  return { date: day.date, entries, unknown, differences };
}
