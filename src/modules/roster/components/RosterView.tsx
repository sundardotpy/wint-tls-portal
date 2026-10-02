"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AlertTriangle, CalendarDays, LayoutGrid, List, Search } from "lucide-react";
import { isWorking } from "@/core/channels";
import { cn } from "@/core/ui/cn";
import { Board } from "./Board";
import { Table } from "./Table";
import { Week } from "./Week";
import { OverridePanel } from "./OverridePanel";
import { PullCard } from "./PullCard";
import { findPulls } from "../pulls";
import { dayParts } from "@/core/dates";
import type { RosterRow, Staffing, Violation } from "../types";

export type View = "board" | "table" | "week";
type Filter = "all" | "tls" | "late" | "shift" | "edited" | "pod";

const FILTERS: { k: Filter; l: string }[] = [
  { k: "all", l: "All" }, { k: "pod", l: "My pod" }, { k: "tls", l: "TLs" },
  { k: "late", l: "Late" }, { k: "shift", l: "12-9" }, { k: "edited", l: "Edited" },
];

function Stat({ value, label }: { value: number | string; label: string }) {
  return (
    <div className="min-w-[104px] flex-1 rounded-xl border border-line bg-surface px-3.5 py-2.5 md:px-4 md:py-3">
      <p className="text-lg font-bold leading-7 md:text-2xl">{value}</p>
      <p className="text-[11px] font-medium text-ink-2 md:text-xs">{label}</p>
    </div>
  );
}

export function RosterView({ date, today, view, user, rows, prevRows, prevDate, weekRows, monday, staffing, violations }: {
  date: string; today: string; view: View; user: string;
  rows: RosterRow[]; prevRows: RosterRow[]; prevDate: string; weekRows: RosterRow[]; monday: string;
  staffing: Staffing[]; violations: Violation[];
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<RosterRow | null>(null);

  const match = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (r: RosterRow) => {
      if (needle && !r.name.toLowerCase().includes(needle)) return false;
      switch (filter) {
        case "tls": return r.team === "tl" || r.team === "leadership";
        case "late": return r.isLate;
        case "shift": return r.shift === "12_to_9";
        case "edited": return r.source === "app";
        case "pod": return r.tlName === user || r.name === user;
        default: return true;
      }
    };
  }, [filter, q, user]);

  const shown = rows.filter(match);
  const filtered = filter !== "all" || q.trim() !== "";
  const podSize = rows.filter((r) => r.tlName === user).length;
  const FILTER_NAME: Record<Filter, string> = { all: "All", pod: `My pod (${user})`, tls: "TLs", late: "Late", shift: "12-9 shift", edited: "Edited" };
  const shownWeek = weekRows.filter(match);
  // Pull list: IRs on emails or chat the day before who are off that queue today. Honours the same filters as the board.
  const pulls = useMemo(() => {
    const all = findPulls(prevRows, rows);
    const keep = (i: { today: RosterRow | null; yesterday: RosterRow }) => match(i.today ?? i.yesterday);
    return { email: all.email.filter(keep), chat: all.chat.filter(keep) };
  }, [prevRows, rows, match]);
  const pd = dayParts(prevDate);
  const prevLabel = `${pd.dow} ${pd.day} ${pd.month}`;
  const onFloor = rows.filter((r) => r.team === "ir" || r.team === "tl");
  const stats = {
    working: onFloor.filter((r) => isWorking(r.status)).length,
    tls: onFloor.filter((r) => r.team === "tl" && isWorking(r.status)).length,
    leave: onFloor.filter((r) => r.status === "leave").length,
    off: onFloor.filter((r) => r.status === "week_off").length,
    late: onFloor.filter((r) => r.isLate).length,
    shift: onFloor.filter((r) => r.shift === "12_to_9" && isWorking(r.status)).length,
    half: onFloor.filter((r) => r.status === "half_day").length,
  };
  const href = (v: View) => `/roster?date=${date}&view=${v}`;

  return (
    <div className="flex flex-col gap-4 px-4 pb-8 pt-1 md:gap-5 md:px-8 md:pt-6">
      {rows.length === 0 && view !== "week" ? (
        <div className="rounded-[14px] border border-dashed border-line-strong bg-surface px-6 py-12 text-center">
          <p className="text-base font-semibold">No roster for this day yet</p>
          <p className="mt-1 text-sm text-ink-3">The 9:40 AM sync loads each day from the sheet. Try another date.</p>
        </div>
      ) : (
        <>
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:gap-3 md:px-0">
            <Stat value={stats.working} label={`Working · ${stats.tls} TLs`} />
            <Stat value={stats.leave} label="On leave" />
            <Stat value={stats.off} label="Week off" />
            <Stat value={stats.late} label="Late" />
            <Stat value={stats.shift} label="12-9 shift" />
            <Stat value={stats.half} label="Half day" />
          </div>

          {violations.length > 0 && view !== "week" && (
            <div role="status" className="flex items-start gap-2.5 rounded-xl bg-extra-bg px-4 py-3 text-[13px] font-medium text-extra">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span>{violations.map((v) => `${v.channel.toUpperCase()}: ${v.rule}${/^\d+$/.test(v.detail) ? ` (${v.detail})` : ` · ${v.detail}`}`).join("  ·  ")}</span>
            </div>
          )}
        </>
      )}

      <div className="flex flex-wrap items-center gap-2 md:gap-3">
        <div className="flex gap-0.5 rounded-[10px] bg-sunken p-[3px]" role="tablist" aria-label="View">
          {([["board", "Board", LayoutGrid], ["table", "Table", List], ["week", "Week", CalendarDays]] as const).map(([v, l, Icon]) => (
            <Link key={v} href={href(v)} role="tab" aria-selected={view === v}
              className={cn("flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-[13px]", view === v ? "bg-surface font-semibold shadow-sm" : "font-medium text-ink-2")}>
              <Icon className={cn("size-4", view === v ? "text-brand-600" : "text-ink-3")} />{l}
            </Link>
          ))}
        </div>
        <div className="no-scrollbar -mx-4 order-last flex w-[calc(100%+2rem)] gap-2 overflow-x-auto px-4 md:order-none md:mx-0 md:w-auto md:px-0">
          {FILTERS.map((f) => (
            <button key={f.k} onClick={() => setFilter(f.k)} aria-pressed={filter === f.k}
              className={cn("min-h-9 shrink-0 rounded-full px-3.5 text-[13px] font-medium",
                filter === f.k ? "bg-brand-600 text-on-brand" : "border border-line bg-surface text-ink-2")}>
              {f.l}
            </button>
          ))}
        </div>
        <label className="ml-auto flex min-h-10 w-full items-center gap-2 rounded-[10px] border border-line bg-surface px-3 sm:w-60">
          <Search className="size-4 text-ink-3" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search person" aria-label="Search person"
            className="w-full bg-transparent text-[13px] outline-none placeholder:text-ink-3" />
        </label>
      </div>

      {filtered && view !== "week" && rows.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink-2">
          <span>Showing <b className="font-semibold text-ink">{shown.length}</b> of {rows.length} · {FILTER_NAME[filter]}{q.trim() ? ` · "${q.trim()}"` : ""}</span>
          <button onClick={() => { setFilter("all"); setQ(""); }} className="font-semibold text-brand-700 hover:underline">Clear</button>
        </div>
      )}
      {filter === "pod" && podSize === 0 && rows.length > 0 && (
        <div role="status" className="rounded-xl border border-line bg-surface px-4 py-3 text-[13px] text-ink-2">
          <b className="font-semibold text-ink">No IRs are mapped to {user} yet.</b> My pod lists the IRs whose TL is {user}. So far only Sundar&apos;s pod is set up; the rest need the IR to TL mapping filled in.
        </div>
      )}
      {view === "board" && rows.length > 0 && <Board rows={shown} staffing={staffing} violations={violations} onOpen={setOpen} filtered={filtered}
        beforeOthers={<PullCard pulls={pulls} staffing={staffing} yesterdayLabel={prevLabel} hasYesterday={prevRows.length > 0} onOpen={setOpen} />} />}
      {view === "table" && rows.length > 0 && <Table rows={shown} onOpen={setOpen} />}
      {view === "week" && <Week rows={shownWeek} monday={monday} today={today} onOpen={setOpen} />}

      <OverridePanel row={open} onClose={() => setOpen(null)} />
    </div>
  );
}
