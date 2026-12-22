// What a DataTable shows: rows narrowed by search and filter, then sorted. Pure, so it can be tested.
export type Cell = { sort: string | number; view: React.ReactNode };
/** A row with `detail` can be clicked: it opens in a panel headed by `title`. One with `href` opens that in a new tab. */
export type Row = { id: string | number; search: string; filter?: string | string[]; cells: Cell[]; title?: React.ReactNode; detail?: React.ReactNode; href?: string };
export type Sort = { column: number; desc: boolean } | null;

export const rowMatchesFilter = (r: Pick<Row, "filter">, f: string | null) =>
  !f || (Array.isArray(r.filter) ? r.filter.includes(f) : r.filter === f);

export function arrange(rows: Row[], query: string, filter: string | null, sort: Sort) {
  const q = query.trim().toLowerCase();
  const kept = rows.filter((r) => (!q || r.search.toLowerCase().includes(q)) && rowMatchesFilter(r, filter));
  if (!sort) return kept;
  const dir = sort.desc ? -1 : 1;
  return kept.sort((a, b) => {
    const x = a.cells[sort.column].sort, y = b.cells[sort.column].sort;
    return dir * (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y)));
  });
}
