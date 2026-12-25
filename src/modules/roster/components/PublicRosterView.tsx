"use client";
// The roster as associates see it at /view/<key>: board, table and week with filters and search, no editing.

import Link from "next/link";
import { useMemo, useState } from "react";
import { Calendar, CalendarDays, ChevronLeft, ChevronRight, LayoutGrid, List } from "lucide-react";
import { addDays, longDate, shortDate } from "@/core/dates";
import { ThemeToggle } from "@/core/shell/ThemeToggle";
import { Logo } from "@/core/ui/Logo";
import { Tag } from "@/core/ui/Tag";
import { Button } from "@/components/ui/button";
import { Empty, EmptyTitle } from "@/components/ui/empty";
import { NavSegmented, Segmented } from "@/core/ui/Segmented";
import { PublicNav } from "./PublicNav";
import { Board } from "./Board";
import { RosterStats } from "./RosterStats";
import { Table } from "./Table";
import { Week } from "./Week";
import type { RosterRow } from "../types";
import { SearchInput } from "@/core/ui/SearchInput";

export type PublicView = "board" | "table" | "week";
type Filter = "all" | "tls" | "late" | "shift";

// The same roster as the portal, read only: no "My team" or "Edited" filters, no editing, no pull list, no ops warnings.
const FILTERS: { k: Filter; l: string }[] = [{ k: "all", l: "All" }, { k: "tls", l: "TLs" }, { k: "late", l: "Late" }, { k: "shift", l: "12-9" }];

/** A step to another day or week; greyed out past the ends of the roster. */
function Arrow({ off, to, label, children }: { off: boolean; to: string; label: string; children: React.ReactNode }) {
  return (
    <Button variant="outline" size="icon" className="size-11 md:size-9" disabled={off} aria-label={label} asChild={!off}>
      {off ? children : <Link href={to}>{children}</Link>}
    </Button>
  );
}

export function PublicRosterView({ base, date, today, view, rows, weekRows, monday, min, max }: {
  base: string; date: string; today: string; view: PublicView;
  rows: RosterRow[]; weekRows: RosterRow[]; monday: string; min: string; max: string;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");

  const match = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (r: RosterRow) => {
      if (needle && !r.name.toLowerCase().includes(needle)) return false;
      switch (filter) {
        case "tls": return r.team === "tl" || r.team === "leadership" || r.team === "manager";
        case "late": return r.isLate;
        case "shift": return r.shift === "12_to_9";
        default: return true;
      }
    };
  }, [filter, q]);
  const shown = rows.filter(match);
  const shownWeek = weekRows.filter(match);
  const filtered = filter !== "all" || q.trim() !== "";

  const href = (d: string, v: PublicView = view) => `${base}?date=${d}&view=${v}`;
  const week = view === "week";
  const prev = week ? addDays(monday, -7) : addDays(date, -1);
  const next = week ? addDays(monday, 7) : addDays(date, 1);
  const prevOff = (week ? addDays(prev, 6) : prev) < min;
  const nextOff = next > max;
  const label = week ? `${shortDate(monday)} to ${shortDate(addDays(monday, 6))}` : longDate(date);

  return (
    <>
      <header className="sticky top-0 z-20 flex min-h-12 items-center gap-3 border-b border-line bg-canvas px-4 py-1.5 md:px-6">
        <Logo className="h-5 shrink-0" />
        <div className="mr-auto min-w-0">
          <h1 className="text-[17px] font-semibold tracking-[-0.01em] md:text-[15px]">Roster</h1>
          <p className="truncate text-xs text-ink-3">Who is working, on what</p>
        </div>
        <PublicNav base={base} current="roster" />
        <Tag>View only</Tag>
        <ThemeToggle />
      </header>

      <div className="flex flex-col gap-4 px-4 pb-10 pt-4 md:gap-5 md:px-6 md:pt-5">
        <div className="flex items-center gap-2">
          <div className="flex flex-1 items-center gap-2 md:flex-none">
            <Arrow off={prevOff} to={href(prev)} label={week ? "Previous week" : "Previous day"}><ChevronLeft className="size-5" /></Arrow>
            <span className="flex min-h-11 flex-1 items-center justify-center gap-2 px-2 text-sm font-semibold md:min-h-9 md:min-w-[15rem] md:flex-none">
              <Calendar className="size-5 text-brand-600" />{!week && date === today ? `Today · ${shortDate(date)}` : label}
            </span>
            <Arrow off={nextOff} to={href(next)} label={week ? "Next week" : "Next day"}><ChevronRight className="size-5" /></Arrow>
          </div>
          {date !== today && <Button variant="outline" className="min-h-11 md:min-h-9" asChild><Link href={href(today)}>Today</Link></Button>}
        </div>

        {rows.length === 0 && !week ? (
          <Empty><EmptyTitle>No roster for this day yet</EmptyTitle><p>The roster is loaded from the team sheet each morning. Try another date.</p></Empty>
        ) : !week && <RosterStats rows={rows} />}

        <div className="flex flex-wrap items-center gap-2 md:gap-3">
          <NavSegmented label="View" square value={view}
            items={([["board", "Board", LayoutGrid], ["table", "Table", List], ["week", "Week", CalendarDays]] as const).map(([v, l, Icon]) => ({ value: v, label: l, icon: <Icon className="size-4" />, href: href(date, v) }))} />
          <Segmented label="Filter the roster" className="order-last md:order-none" items={FILTERS.map((f) => ({ value: f.k, label: f.l }))} value={filter} onChange={(v) => setFilter(v as typeof filter)} />
          <SearchInput value={q} onChange={setQ} label="Search person" className="ml-auto w-full sm:w-60" />
        </div>

        {filtered && !week && rows.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink-2">
            <span>Showing <b className="font-semibold text-ink">{shown.length}</b> of {rows.length}</span>
            <Button variant="link" className="text-[13px]" onClick={() => { setFilter("all"); setQ(""); }}>Clear</Button>
          </div>
        )}

        {view === "board" && rows.length > 0 && <Board rows={shown} violations={[]} filtered={filtered} />}
        {view === "table" && rows.length > 0 && <Table rows={shown} />}
        {week && <Week rows={shownWeek} monday={monday} today={today} />}
      </div>
    </>
  );
}
