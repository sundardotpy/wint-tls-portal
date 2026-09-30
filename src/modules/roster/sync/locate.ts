// Finds where a day lives in the "Roster CX Team" tab. Weeks are 7 column blocks; a header row holds the
// dates (dd/mm/yyyy or dd-mm-yyyy), the row below holds weekday names, and people follow until a
// headcount row (all numbers) or the next block's date row.

export type DayBlock = {
  dateRow: number;      // 0-based row of the date header
  col: number;          // 0-based column of the target date's cell
  startCol: number;     // 0-based column of the block's Monday
  firstRow: number;     // 0-based first people row
  endRow: number;       // 0-based, exclusive
};

const DATE_RE = /^\s*(\d{1,2})[/-](\d{1,2})[/-](\d{4})\s*$/;

/** YYYY-MM-DD of a header cell, or null when the cell is not a date. */
export function cellDate(v: string | undefined): string | null {
  const m = v ? DATE_RE.exec(v) : null;
  if (!m) return null;
  return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

/** Monday = 0 ... Sunday = 6 */
export const weekdayIndex = (iso: string) => (new Date(iso + "T00:00:00Z").getUTCDay() + 6) % 7;

export function findDayBlock(values: string[][], iso: string): DayBlock | null {
  let dateRow = -1, col = -1;
  outer: for (let r = 0; r < values.length; r++) {
    const row = values[r] ?? [];
    for (let c = 0; c < row.length; c++) {
      if (cellDate(row[c]) === iso) { dateRow = r; col = c; break outer; }
    }
  }
  if (dateRow < 0) return null;
  const startCol = col - weekdayIndex(iso);
  const firstRow = dateRow + 2; // skip the weekday names
  let endRow = firstRow;
  for (let r = firstRow; r < values.length; r++) {
    const cells = (values[r] ?? []).slice(startCol, startCol + 7).map((x) => (x ?? "").trim());
    const filled = cells.filter(Boolean);
    if (filled.length > 0 && filled.every((x) => /^\d+$/.test(x))) break;            // headcount row
    if (cells.some((x) => cellDate(x) !== null)) break;                               // next week's header
    endRow = r + 1;
  }
  return { dateRow, col, startCol, firstRow, endRow };
}
