"use client";

import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { CHANNEL_LABEL, STATUS_LABEL, TEAM_LABEL, isWorking, type Channel } from "@/core/channels";
import { Tag, STATUS_TAG } from "@/core/ui/Tag";
import { cn } from "@/core/ui/cn";
import { PersonCard } from "./PersonCard";
import type { RosterRow, Staffing } from "../types";

const ORDER: Channel[] = ["email", "chat", "calls", "orm", "sip", "repayment"];

/** A person chip in the availability lists: a button when the roster is editable, plain text when it is read-only. */
function Pill({ row, onOpen, children }: { row: RosterRow; onOpen?: (r: RosterRow) => void; children: React.ReactNode }) {
  const cls = "flex min-h-9 items-center gap-2 rounded-full border border-line bg-canvas py-1 pl-3 pr-1.5 text-xs font-medium";
  return onOpen ? <button onClick={() => onOpen(row)} className={cls}>{children}</button> : <span className={cls}>{children}</span>;
}

const VISIBLE = 5;          // doers visible before the list scrolls
const ROW = 62;             // person card height (54) + gap (8)

function ChannelCard({ channel, rows, staffing, flagged, filtered, onOpen }: {
  channel: Channel; rows: RosterRow[]; staffing?: Staffing; flagged: string[]; filtered: boolean; onOpen?: (r: RosterRow) => void;
}) {
  const [atEnd, setAtEnd] = useState(false);
  const sup = rows.filter((r) => r.role === "supervisor");
  const doers = rows.filter((r) => r.role === "doer");
  const range = staffing?.typicalLow != null && staffing.typicalHigh != null
    ? staffing.typicalLow === staffing.typicalHigh ? `needs ${staffing.typicalLow}` : `usual ${staffing.typicalLow} to ${staffing.typicalHigh}`
    : null;
  const outside = staffing?.typicalLow != null && (doers.length < staffing.typicalLow || (staffing.typicalHigh != null && doers.length > staffing.typicalHigh));
  const scrolls = doers.length > VISIBLE;
  return (
    <section aria-label={CHANNEL_LABEL[channel]} className="flex flex-col gap-2 rounded-[14px] border border-line bg-surface p-3">
      <header className="flex items-center gap-2 px-1 pb-1">
        <h2 className="text-sm font-semibold">{CHANNEL_LABEL[channel]}</h2>
        <span className="rounded-full bg-sunken px-[7px] py-px text-[11px] font-semibold text-ink-2">{doers.length}</span>
        {range && <span className={cn("text-[11px]", outside ? "font-semibold text-extra" : "text-ink-3")}>{range}</span>}
        {flagged.length > 0 && <span title={flagged.join(", ")} className="ml-auto"><AlertTriangle className="size-4 text-extra" /></span>}
      </header>
      {rows.length === 0 && <p className="px-1 py-3 text-xs text-ink-3">{filtered ? `No match on ${CHANNEL_LABEL[channel]}.` : `Nobody on ${CHANNEL_LABEL[channel]} yet.`}</p>}
      {/* Supervising TLs stay pinned; the doers list scrolls after five. */}
      {sup.map((r) => <PersonCard key={r.entryId} row={r} onOpen={onOpen} />)}
      {doers.length > 0 && (
        <div className="relative">
          <ul
            aria-label={`${CHANNEL_LABEL[channel]} team`}
            tabIndex={scrolls ? 0 : undefined}
            onScroll={(e) => { const el = e.currentTarget; setAtEnd(el.scrollTop + el.clientHeight >= el.scrollHeight - 4); }}
            style={scrolls ? { maxHeight: VISIBLE * ROW - 8 } : undefined}
            className={cn("flex flex-col gap-2", scrolls && "overflow-y-auto overscroll-contain pr-1 [scrollbar-width:thin] focus-visible:outline-2 focus-visible:outline-brand-600")}
          >
            {doers.map((r) => <li key={r.entryId}><PersonCard row={r} onOpen={onOpen} /></li>)}
          </ul>
          {scrolls && !atEnd && <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-8 rounded-b-[10px] bg-gradient-to-t from-surface to-transparent" />}
        </div>
      )}
      {scrolls && <p className="px-1 text-[11px] font-medium text-ink-3">{atEnd ? `All ${doers.length} shown` : `Scroll for ${doers.length - VISIBLE} more`}</p>}
    </section>
  );
}

export function Board({ rows, staffing, violations, onOpen, filtered, beforeOthers }: {
  rows: RosterRow[]; staffing: Staffing[]; violations: { channel: string; rule: string; detail: string }[]; onOpen?: (r: RosterRow) => void; filtered: boolean;
  /** Rendered between the channel cards and "Other teams" (the pull card). */
  beforeOthers?: React.ReactNode;
}) {
  const byChannel = (c: Channel) => rows.filter((r) => isWorking(r.status) && r.channels.includes(c));
  const unassigned = rows.filter((r) => (r.team === "ir" || r.team === "tl") && isWorking(r.status) && r.channels.length === 0);
  const others = rows.filter((r) => r.team !== "ir" && r.team !== "tl");
  const off = rows.filter((r) => (r.team === "ir" || r.team === "tl") && !isWorking(r.status));

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {ORDER.map((c) => (
          <ChannelCard key={c} channel={c} rows={byChannel(c)} staffing={staffing.find((s) => s.channel === c)}
            flagged={violations.filter((v) => v.channel === c).map((v) => v.rule)} filtered={filtered} onOpen={onOpen} />
        ))}
        {unassigned.length > 0 && (
          <section className="flex flex-col gap-2 rounded-[14px] border border-dashed border-line-strong bg-surface p-3">
            <header className="flex items-center gap-2 px-1 pb-1">
              <h2 className="text-sm font-semibold">No channel yet</h2>
              <span className="rounded-full bg-sunken px-[7px] py-px text-[11px] font-semibold text-ink-2">{unassigned.length}</span>
            </header>
            {unassigned.map((r) => <PersonCard key={r.entryId} row={r} onOpen={onOpen} />)}
          </section>
        )}
      </div>

      {beforeOthers}

      {others.length > 0 && (
        <section className="rounded-[14px] border border-line bg-surface px-4 py-3.5">
          <h2 className="mb-2.5 text-sm font-semibold">Other teams · availability only</h2>
          <div className="flex flex-wrap gap-2">
            {others.map((r) => (
              <Pill key={r.entryId} onOpen={onOpen} row={r}>
                {r.name} <span className="text-ink-3">{TEAM_LABEL[r.team]}</span>
                {isWorking(r.status) ? <Tag kind="edited">In</Tag> : <Tag kind={STATUS_TAG[r.status] ?? "neutral"}>{STATUS_LABEL[r.status]}</Tag>}
              </Pill>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-[14px] border border-line bg-surface px-4 py-3.5">
        <h2 className="mb-2.5 text-sm font-semibold">Not working today · {off.length}</h2>
        {off.length === 0 ? <p className="text-xs text-ink-3">Everyone is in.</p> : (
          <div className="flex flex-wrap gap-2">
            {off.map((r) => (
              <Pill key={r.entryId} onOpen={onOpen} row={r}>
                {r.name}{r.team === "tl" ? " · TL" : ""}
                <Tag kind={STATUS_TAG[r.status] ?? "neutral"}>{STATUS_LABEL[r.status]}</Tag>
              </Pill>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
