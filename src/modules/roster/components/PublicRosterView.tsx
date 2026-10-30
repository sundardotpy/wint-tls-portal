"use client";
// The roster as associates see it at /view/<key>: board, table and week with filters and search, no editing.

import Link from "next/link";
import { useMemo, useState } from "react";
import { Calendar, CalendarDays, ChevronLeft, ChevronRight, LayoutGrid, List, Search } from "lucide-react";
import { addDays, longDate, shortDate } from "@/core/dates";
import { ThemeToggle } from "@/core/shell/ThemeToggle";
import { Logo } from "@/core/ui/Logo";
import { Tag } from "@/core/ui/Tag";
import { cn } from "@/core/ui/cn";
import { SlideTrack } from "@/core/ui/SlideTrack";
import { PublicNav } from "./PublicNav";
import { Board } from "./Board";
import { RosterStats } from "./RosterStats";
import { Table } from "./Table";
import { Week } from "./Week";
import type { RosterRow } from "../types";

export type PublicView = "board" | "table" | "week";
type Filter = "all" | "tls" | "late" | "shift";

// The same roster as the portal, read only: no "My team" or "Edited" filters, no editing, no pull list, no ops warnings.
const FILTERS: { k: Filter; l: string }[] = [{ k: "all", l: "All" }, { k: "tls", l: "TLs" }, { k: "late", l: "Late" }, { k: "shift", l: "12-9" }];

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
  const arrow = "flex size-11 items-center justify-center rounded-xl border border-line bg-surface md:size-9 md:rounded-md md:border-0 md:bg-transparent";

  return (
    <>
      <header className="flex items-center gap-3 px-5 pb-1 pt-5 md:px-8">
        <Logo className="h-6 shrink-0" />
        <div className="mr-auto min-w-0">
          <h1 className="display text-[44px]">Roster</h1>
          <p className="mt-1 truncate text-[13px] text-ink-2">Who is working, on what</p>
        </div>
        <PublicNav base={base} current="roster" />
        <Tag>View only</Tag>
        <ThemeToggle />
      </header>

      <div className="flex flex-col gap-4 px-4 pb-10 pt-4 md:gap-5 md:px-8 md:pt-6">
        <div className="flex items-center gap-2">
          <div className="flex flex-1 items-center gap-2 md:flex-none md:gap-1 md:rounded-[14px] md:border md:border-line md:bg-surface md:px-1.5 md:py-1">
            {prevOff
              ? <span aria-hidden className={cn(arrow, "opacity-30")}><ChevronLeft className="size-5 text-ink-2" /></span>
              : <Link aria-label={week ? "Previous week" : "Previous day"} href={href(prev)} className={cn(arrow, "hover:bg-sunken")}><ChevronLeft className="size-5 text-ink-2" /></Link>}
            <span className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-2 text-sm font-semibold md:min-h-0 md:flex-none md:border-0 md:bg-transparent md:px-2">
              <Calendar className="size-5 text-brand-600" />{!week && date === today ? `Today · ${shortDate(date)}` : label}
            </span>
            {nextOff
              ? <span aria-hidden className={cn(arrow, "opacity-30")}><ChevronRight className="size-5 text-ink-2" /></span>
              : <Link aria-label={week ? "Next week" : "Next day"} href={href(next)} className={cn(arrow, "hover:bg-sunken")}><ChevronRight className="size-5 text-ink-2" /></Link>}
          </div>
          {date !== today && <Link href={href(today)} className="inline-flex min-h-11 items-center rounded-lg border border-line-strong bg-surface px-4 text-sm font-semibold hover:bg-sunken md:min-h-10">Today</Link>}
        </div>

        {rows.length === 0 && !week ? (
          <div className="rounded-[14px] border border-dashed border-line-strong bg-surface px-6 py-12 text-center">
            <p className="text-base font-semibold">No roster for this day yet</p>
            <p className="mt-1 text-sm text-ink-3">The roster is loaded from the team sheet each morning. Try another date.</p>
          </div>
        ) : !week && <RosterStats rows={rows} />}

        <div className="flex flex-wrap items-center gap-2 md:gap-3">
          <SlideTrack active={view} className="flex gap-0.5 rounded-[10px] bg-sunken p-[3px]" role="tablist" aria-label="View">
            {([["board", "Board", LayoutGrid], ["table", "Table", List], ["week", "Week", CalendarDays]] as const).map(([v, l, Icon]) => (
              <Link key={v} data-key={v} href={href(date, v)} role="tab" aria-selected={view === v}
                className={cn("relative z-10 flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] transition-colors active:scale-[0.98]", view === v ? "font-semibold" : "font-medium text-ink-2 hover:text-ink")}>
                <Icon className={cn("size-4", view === v ? "text-brand-600" : "text-ink-3")} />{l}
              </Link>
            ))}
          </SlideTrack>
          <div className="no-scrollbar -mx-4 order-last flex w-[calc(100%+2rem)] gap-2 overflow-x-auto px-4 md:order-none md:mx-0 md:w-auto md:px-0">
            {FILTERS.map((f) => (
              <button key={f.k} onClick={() => setFilter(f.k)} aria-pressed={filter === f.k}
                className={cn("min-h-9 shrink-0 rounded-full px-3.5 text-[13px] font-medium", filter === f.k ? "bg-brand-600 text-on-brand" : "border border-line bg-surface text-ink-2")}>
                {f.l}
              </button>
            ))}
          </div>
          <label className="ml-auto flex min-h-10 w-full items-center gap-2 rounded-[10px] border border-line bg-surface px-3 sm:w-60">
            <Search className="size-4 text-ink-3" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search person" aria-label="Search person"
              className="w-full bg-transparent text-base outline-none placeholder:text-ink-3 md:text-[13px]" />
          </label>
        </div>

        {filtered && !week && rows.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink-2">
            <span>Showing <b className="font-semibold text-ink">{shown.length}</b> of {rows.length}</span>
            <button onClick={() => { setFilter("all"); setQ(""); }} className="font-semibold text-brand-700 hover:underline">Clear</button>
          </div>
        )}

        {view === "board" && rows.length > 0 && <Board rows={shown} staffing={[]} violations={[]} filtered={filtered} />}
        {view === "table" && rows.length > 0 && <Table rows={shown} />}
        {week && <Week rows={shownWeek} monday={monday} today={today} />}
      </div>
    </>
  );
}
