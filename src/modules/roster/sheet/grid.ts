// Reads the "Roster CX Team" grid into per-day rows. Pure functions, no I/O, so the layout rules are unit tested.
//
// Layout: a month is a column group of 7 day columns with a blank column between groups. Inside a month the weeks are
// stacked: a row of 7 dates, a row of weekday names, then one row per person until a row of plain numbers (the headcount).
// Each person row holds the person's name inside every day cell ("Harsh (ORM)").
import type { Fill } from "./parse";

/** [row, column, text, background]: zero based, only cells with text, background left out when white. */
export type SheetCell = [number, number, string, string?];
/** n: the person as the sheet spells them; t: that day's cell text, empty for a week off; c: its colour. */
export type RowInput = { n: string; t: string; c?: Fill };
export type SheetDay = { date: string; rows: RowInput[] };
/** One column of the "New Team" table: a TL's name and the people under it. */
export type Pod = { tl: string; members: string[] };

const DATE = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/;
const END_OF_WEEK = /^(week \d+|tls 12-9 sequence|new team|calling team)$/i; // labels and side tables around the weeks, never people
const MIN_RUN = 5; // a header is at least 5 date cells side by side (a week is 7)

export function parseSheetDate(s: string): string | null {
  const m = s.trim().match(DATE);
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const iso = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const back = new Date(iso + "T00:00:00Z");
  return back.getUTCFullYear() === y && back.getUTCMonth() + 1 === mo && back.getUTCDate() === d ? iso : null;
}

/** "#rrggbb" to Google's 0..1 colour with zero parts left out. White and unreadable values count as no colour. */
export function hexToFill(hex: string | undefined): Fill {
  const m = hex?.trim().match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return undefined;
  const [r, g, b] = [1, 2, 3].map((i) => parseInt(m[i], 16) / 255);
  if (r === 1 && g === 1 && b === 1) return undefined;
  return { ...(r ? { red: r } : {}), ...(g ? { green: g } : {}), ...(b ? { blue: b } : {}) };
}

export function parseSheet(cells: SheetCell[]): { days: SheetDay[]; pods: Pod[]; blocks: number; problems: string[] } {
  const grid = new Map<string, { v: string; bg?: string }>();
  const byRow = new Map<number, number[]>();
  for (const [r, c, v, bg] of cells) {
    const t = v.trim();
    if (!t) continue;
    grid.set(`${r},${c}`, { v: t, bg });
    byRow.set(r, [...(byRow.get(r) ?? []), c]);
  }
  const rows = [...byRow.keys()].sort((a, b) => a - b);
  const at = (r: number, c: number) => grid.get(`${r},${c}`);

  // The TL to team table starts at a cell "New Team", right under the last week, so weeks must end there.
  const marker = rows.find((r) => byRow.get(r)!.some((c) => /^new team$/i.test(at(r, c)!.v)));

  const pods: Pod[] = [];
  if (marker !== undefined) {
    const head = rows.find((r) => r > marker);
    for (const c of byRow.get(head ?? -1) ?? []) {
      const members: string[] = [];
      for (let r = head! + 1; at(r, c) && !/^\d+$/.test(at(r, c)!.v); r++) members.push(at(r, c)!.v.replace(/\s*-\s*L\d\s*$/i, "").replace(/\s+/g, " "));
      pods.push({ tl: at(head!, c)!.v.replace(/\s+/g, " "), members });
    }
  }

  // 1. header rows: runs of consecutive date cells
  type Block = { row: number; cols: number[]; dates: string[] };
  const blocks: Block[] = [];
  for (const r of rows) {
    const dated = (byRow.get(r) ?? []).filter((c) => parseSheetDate(at(r, c)!.v)).sort((a, b) => a - b);
    let run: number[] = [];
    const flush = () => { if (run.length >= MIN_RUN) blocks.push({ row: r, cols: run, dates: run.map((c) => parseSheetDate(at(r, c)!.v)!) }); run = []; };
    for (const c of dated) { if (run.length && c !== run[run.length - 1] + 1) flush(); run.push(c); }
    flush();
  }

  // 2. people under each header, up to the headcount row or the next header over the same columns
  const out = new Map<string, RowInput[]>();
  const problems: string[] = [];
  for (const b of blocks) {
    const lo = b.cols[0], hi = b.cols[b.cols.length - 1];
    const nextHeader = blocks.filter((x) => x.row > b.row && x.cols[0] <= hi && x.cols[x.cols.length - 1] >= lo).map((x) => x.row).sort((a, c) => a - c)[0] ?? Infinity;
    for (const r of rows) {
      if (r <= b.row + 1 || r >= Math.min(nextHeader, marker ?? Infinity)) continue; // r = header + 1 is the weekday names
      const texts = b.cols.map((c) => at(r, c));
      const filled = texts.filter((x): x is { v: string; bg?: string } => Boolean(x));
      if (!filled.length) continue;
      if (filled.length >= 3 && filled.every((x) => /^\d+$/.test(x.v))) break; // headcount row: the block ends here
      const name = filled.find((x) => x.v !== "-")?.v;
      if (name && END_OF_WEEK.test(name)) break;
      if (!name) continue;
      b.cols.forEach((c, i) => {
        const cell = texts[i];
        if (cell?.v === "-") return; // not on the roster that day (new joiner)
        const day = out.get(b.dates[i]) ?? [];
        day.push({ n: name.replace(/\s+/g, " ").slice(0, 60), t: (cell?.v ?? "").replace(/\s+/g, " ").slice(0, 200), c: hexToFill(cell?.bg) });
        out.set(b.dates[i], day);
      });
    }
  }
  for (const b of blocks) for (const d of b.dates) if (!out.has(d)) problems.push(`no people found under the header for ${d}`);
  return { pods, days: [...out].map(([date, r]) => ({ date, rows: r })).sort((a, b) => a.date.localeCompare(b.date)), blocks: blocks.length, problems };
}

const NOTE = /week off|not available|\bis off\b/i;

/** Free text typed about week offs and absences, with the name from the cell to the left when the line has none. Not stored. */
export function sheetNotes(cells: SheetCell[]): string[] {
  const at = new Map(cells.map(([r, c, v]) => [`${r},${c}`, v]));
  return cells.filter(([, , v]) => NOTE.test(v)).map(([r, c, v]) => {
    const who = /^\s*wants\b/i.test(v) ? at.get(`${r},${c - 1}`)?.trim().split("\n").pop() : undefined;
    return who ? `${who.trim()}: ${v.trim()}` : v.trim();
  });
}
