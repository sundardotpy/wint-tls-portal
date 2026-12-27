"use client";
// Board view: people grouped by channel with who is available.

import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { CHANNEL_LABEL, STATUS_LABEL, TEAM_LABEL, isWorking, type Channel } from "@/core/channels";
import { Tag, STATUS_TAG } from "@/core/ui/Tag";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PersonCard } from "./PersonCard";
import type { RosterRow } from "../types";

const ORDER: Channel[] = ["chat", "email", "calls", "orm"]; // the daily tasks; other channels are not shown as columns

/** A person chip in the availability lists: a button when the roster is editable, plain text when it is read-only. */
function Pill({ row, onOpen, children }: { row: RosterRow; onOpen?: (r: RosterRow) => void; children: React.ReactNode }) {
  const cls = "min-h-9 rounded-full bg-canvas py-1 pl-3 pr-1.5 text-xs font-medium";
  return onOpen
    ? <Button variant="outline" onClick={() => onOpen(row)} className={cls}>{children}</Button>
    : <span className={cn("flex items-center gap-2 border", cls)}>{children}</span>;
}

const VISIBLE = 5;          // doers visible before the list scrolls
const ROW = 62;             // person card height (54) + gap (8)

function ChannelCard({ channel, rows, flagged, filtered, onOpen }: {
  channel: Channel; rows: RosterRow[]; flagged: string[]; filtered: boolean; onOpen?: (r: RosterRow) => void;
}) {
  const [atEnd, setAtEnd] = useState(false);
  const sup = rows.filter((r) => r.role === "supervisor");
  const doers = rows.filter((r) => r.role === "doer");
  const scrolls = doers.length > VISIBLE;
  return (
    <Card asChild className="gap-2 p-3"><section aria-label={CHANNEL_LABEL[channel]}>
      <header className="flex items-center gap-2 px-1 pb-1">
        <h2 className="text-sm font-semibold">{CHANNEL_LABEL[channel]}</h2>
        <Badge variant="secondary">{doers.length}</Badge>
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
    </section></Card>
  );
}

export function Board({ rows, violations, onOpen, filtered, beforeOthers }: {
  rows: RosterRow[]; violations: { channel: string; rule: string; detail: string }[]; onOpen?: (r: RosterRow) => void; filtered: boolean;
  /** Rendered between the channel cards and "Other teams" (the pull card). */
  beforeOthers?: React.ReactNode;
}) {
  const byChannel = (c: Channel) => rows.filter((r) => isWorking(r.status) && r.channels.includes(c));
  const unassigned = rows.filter((r) => (r.team === "ir" || r.team === "tl") && isWorking(r.status) && !r.channels.some((c) => ORDER.includes(c)));
  const others = rows.filter((r) => r.team !== "ir" && r.team !== "tl");
  const off = rows.filter((r) => (r.team === "ir" || r.team === "tl") && !isWorking(r.status));

  return (
    <div className="flex flex-col gap-4">
      <div className="motion-stagger grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {ORDER.map((c) => (
          <ChannelCard key={c} channel={c} rows={byChannel(c)}
            flagged={violations.filter((v) => v.channel === c).map((v) => v.rule)} filtered={filtered} onOpen={onOpen} />
        ))}
        {unassigned.length > 0 && (
          <Card asChild className="gap-2 border-dashed border-line-strong p-3"><section>
            <header className="flex items-center gap-2 px-1 pb-1">
              <h2 className="text-sm font-semibold">No daily task yet</h2>
              <Badge variant="secondary">{unassigned.length}</Badge>
            </header>
            {unassigned.map((r) => <PersonCard key={r.entryId} row={r} onOpen={onOpen} />)}
          </section></Card>
        )}
      </div>

      {beforeOthers}

      {others.length > 0 && (
        <Card asChild className="gap-0 px-4 py-3.5"><section>
          <h2 className="mb-2.5 text-sm font-semibold">Other teams · availability only</h2>
          <div className="flex flex-wrap gap-2">
            {others.map((r) => (
              <Pill key={r.entryId} onOpen={onOpen} row={r}>
                {r.name} <span className="text-ink-3">{TEAM_LABEL[r.team]}</span>
                {isWorking(r.status) ? <Tag kind="edited">In</Tag> : <Tag kind={STATUS_TAG[r.status] ?? "neutral"}>{STATUS_LABEL[r.status]}</Tag>}
              </Pill>
            ))}
          </div>
        </section></Card>
      )}

      <Card asChild className="gap-0 px-4 py-3.5"><section>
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
      </section></Card>
    </div>
  );
}
