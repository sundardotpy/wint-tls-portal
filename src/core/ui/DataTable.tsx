"use client";
// The portal's data table: search, filter chips with counts, sortable headers, a sticky header and a row count. Cells arrive
// already drawn (so a server component can build them) together with the value each one sorts by.
import { ChevronDown, ChevronsUpDown, ChevronUp, Info, Search } from "lucide-react";
import { useState } from "react";
import { cn } from "./cn";
import { Sheet } from "./Sheet";
import { arrange, rowMatchesFilter, type Row, type Sort } from "./table-rows";

export type Column = { label: string; hint?: string; right?: boolean };

export function DataTable({ columns, rows, filters = [], sortBy = null, empty, noun }: {
  columns: Column[]; rows: Row[]; filters?: string[]; sortBy?: Sort; empty: string; noun: string;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>(sortBy);
  const [openId, setOpenId] = useState<Row["id"] | null>(null);
  const shown = arrange(rows, query, filter, sort);
  const open = rows.find((r) => r.id === openId);
  return (
    <div className="overflow-hidden rounded-[18px] border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
        <label className="flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-[10px] border border-line bg-canvas px-3 focus-within:outline-2 focus-within:outline-brand-600 sm:max-w-[260px]">
          <Search className="size-4 shrink-0 text-ink-3" aria-hidden />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" aria-label={`Search ${noun}`} className="w-full bg-transparent text-[13px] outline-none" />
        </label>
        {!!filters.length && (
          <div role="group" aria-label="Filter" className="flex flex-wrap gap-1.5">
            {[null, ...filters].map((f) => (
              <button key={f ?? "All"} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}
                className={cn("min-h-8 rounded-full border px-3 text-[12px] font-semibold", filter === f ? "border-ink bg-ink text-surface" : "border-line text-ink-2 hover:bg-sunken")}>
                {f ?? "All"} <span className="ml-0.5 font-medium tabular-nums opacity-70">{f ? rows.filter((r) => rowMatchesFilter(r, f)).length : rows.length}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="max-h-[560px] overflow-auto">
        <table className="w-full min-w-[640px] border-separate border-spacing-0 text-left text-[13px]">
          <thead>
            <tr>
              {columns.map((c, i) => {
                const on = sort?.column === i ? sort : null;
                const Arrow = !on ? ChevronsUpDown : on.desc ? ChevronDown : ChevronUp;
                return (
                  <th key={c.label} scope="col" aria-sort={on ? (on.desc ? "descending" : "ascending") : undefined}
                    className={cn("sticky top-0 z-10 border-b border-line bg-canvas px-4 py-2 text-[12px] font-semibold text-ink-2", c.right && "text-right")}>
                    <button type="button" title={c.hint} onClick={() => setSort({ column: i, desc: on ? !on.desc : false })}
                      className={cn("inline-flex min-h-7 items-center gap-1 whitespace-nowrap rounded-md", c.right && "flex-row-reverse")}>
                      {c.label}
                      {c.hint && <Info className="size-3.5 text-ink-3" aria-label={c.hint} />}
                      <Arrow className={cn("size-3.5", on ? "text-ink" : "text-ink-3")} aria-hidden />
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id} className={cn("hover:bg-canvas", (r.detail || r.href) && "cursor-pointer")}
                onClick={(e) => {
                  if (r.detail) setOpenId(r.id);
                  // A click on a link inside the row already goes there; keep it to one tab.
                  else if (r.href && !(e.target as Element).closest("a")) window.open(r.href, "_blank", "noopener,noreferrer");
                }}>
                {r.cells.map((cell, i) => (
                  <td key={i} className={cn("border-b border-line px-4 py-2.5", columns[i].right && "text-right tabular-nums")}>
                    {/* The first cell is a button, so a keyboard can open the row too. */}
                    {i === 0 && r.detail ? <button type="button" aria-haspopup="dialog" className="rounded-md text-left focus-visible:outline-2 focus-visible:outline-brand-600">{cell.view}</button> : cell.view}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!shown.length && <p className="px-4 py-8 text-center text-[13px] text-ink-2">{rows.length ? `No ${noun} match.` : empty}</p>}
      </div>
      <p className="border-t border-line px-4 py-2.5 text-xs text-ink-3">Showing {shown.length} of {rows.length} {noun}</p>
      <Sheet open={!!open?.detail} onClose={() => setOpenId(null)} title={open?.title}>{open?.detail}</Sheet>
    </div>
  );
}
