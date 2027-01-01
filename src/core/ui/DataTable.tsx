"use client";
// The portal's data table: search, filter chips with counts, sortable headers, a sticky header and a row count. Cells arrive
// already drawn (so a server component can build them) together with the value each one sorts by.
import { ChevronDown, ChevronsUpDown, ChevronUp, Info } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Hint } from "./Hint";
import { SidePanel } from "./SidePanel";
import { arrange, rowMatchesFilter, type Row, type Sort } from "./table-rows";
import { SearchInput } from "./SearchInput";

const ALL = "All";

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
    <Card className="gap-0 overflow-hidden py-0">
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
        <SearchInput value={query} onChange={setQuery} label={`Search ${noun}`} className="min-w-0 flex-1 sm:max-w-[260px]" />
        {!!filters.length && (
          // An empty value is a click on the chip that is already on.
          <ToggleGroup type="single" variant="chip" size="sm" spacing={1.5} aria-label="Filter" value={filter ?? ALL} onValueChange={(v) => v && setFilter(v === ALL ? null : v)} className="flex-wrap">
            {[ALL, ...filters].map((f) => (
              <ToggleGroupItem key={f} value={f}>{f} <span className="font-medium tabular-nums opacity-70">{f === ALL ? rows.length : rows.filter((r) => rowMatchesFilter(r, f)).length}</span></ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
      </div>
      <Table containerClassName="max-h-[560px] overflow-auto" className="min-w-[640px] border-separate border-spacing-0 text-left">
        <TableHeader>
          <TableRow>
            {columns.map((c, i) => {
              const on = sort?.column === i ? sort : null;
              const Arrow = !on ? ChevronsUpDown : on.desc ? ChevronDown : ChevronUp;
              return (
                <TableHead key={c.label} scope="col" aria-sort={on ? (on.desc ? "descending" : "ascending") : undefined}
                  className={cn("sticky top-0 z-10 border-b py-1", c.right && "text-right")}>
                  <Hint text={c.hint}>
                    <Button type="button" variant="quiet" size="sm" onClick={() => setSort({ column: i, desc: on ? !on.desc : false })}
                      className={cn("-mx-2 gap-1 rounded-md px-2", c.right && "flex-row-reverse")}>
                      {c.label}
                      {c.hint && <Info className="text-ink-3" aria-hidden />}
                      <Arrow className={on ? "text-ink" : "text-ink-3"} aria-hidden />
                    </Button>
                  </Hint>
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((r) => (
            <TableRow key={r.id} className={cn("hover:bg-canvas", (r.detail || r.href) && "cursor-pointer")}
              onClick={(e) => {
                if (r.detail) setOpenId(r.id);
                // A click on a link inside the row already goes there; keep it to one tab.
                else if (r.href && !(e.target as Element).closest("a")) window.open(r.href, "_blank", "noopener,noreferrer");
              }}>
              {r.cells.map((cell, i) => (
                <TableCell key={i} className={cn("border-b", columns[i].right && "text-right tabular-nums")}>
                  {/* The first cell is a button, so a keyboard can open the row too. */}
                  {i === 0 && r.detail ? <button type="button" aria-haspopup="dialog" className="rounded-md text-left focus-visible:outline-2 focus-visible:outline-ring">{cell.view}</button> : cell.view}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {!shown.length && <p className="px-4 py-8 text-center text-[13px] text-ink-2">{rows.length ? `No ${noun} match.` : empty}</p>}
      <p className="border-t border-line px-4 py-2.5 text-xs text-ink-3">Showing {shown.length} of {rows.length} {noun}</p>
      <SidePanel open={!!open?.detail} onClose={() => setOpenId(null)} title={open?.title}>{open?.detail}</SidePanel>
    </Card>
  );
}
