"use client";
// Table view of the roster. Read-only when no click handler is given.

import { MoreHorizontal } from "lucide-react";
import { CHANNEL_SHORT, STATUS_LABEL, isWorking } from "@/core/channels";
import { Avatar } from "@/core/ui/Avatar";
import { LevelTag, Tag, STATUS_TAG } from "@/core/ui/Tag";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table as UiTable, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { RosterRow } from "../types";

export function Table({ rows, onOpen }: { rows: RosterRow[]; onOpen?: (r: RosterRow) => void }) {
  const editable = !!onOpen; // read-only: no click-to-edit, no Source column
  return (
    <Card className="gap-0 overflow-hidden py-0">
        <UiTable className="min-w-[760px]">
          <TableHeader>
            <TableRow>
              {(editable ? ["Person", "Channels", "Shift", "Status", "Late", "Source", ""] : ["Person", "Channels", "Shift", "Status", "Late"]).map((h) => <TableHead key={h}>{h || <span className="sr-only">Edit</span>}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.entryId} onClick={onOpen && (() => onOpen(r))} className={cn(editable && "cursor-pointer hover:bg-canvas", r.source === "app" && "bg-brand-50")}>
                <TableCell>
                  <span className="flex items-center gap-2.5">
                    <Avatar name={r.name} src={r.avatarUrl} strong={r.team === "tl"} />
                    <span className="font-semibold">{r.name}</span>
                    {r.team === "ir" && <LevelTag level={r.level} />}
                    {r.team === "tl" && <Tag kind="tl">TL</Tag>}
                    {r.team !== "tl" && r.team !== "ir" && <Tag>{r.team === "leadership" ? "Senior TL" : r.team === "manager" ? "Manager" : r.team === "quality" ? "QA" : r.team === "operations" ? "Ops" : "L&D"}</Tag>}
                  </span>
                </TableCell>
                <TableCell>
                  <span className="flex flex-wrap gap-1.5">
                    {r.channels.length ? r.channels.map((c) => <Tag key={c}>{CHANNEL_SHORT[c]}</Tag>) : <span className="text-ink-3">None</span>}
                  </span>
                </TableCell>
                <TableCell>{isWorking(r.status) ? (r.shift === "12_to_9" ? <Tag kind="shift">12 to 9</Tag> : <span className="text-ink-2">10 to 7</span>) : null}</TableCell>
                <TableCell>
                  {r.status === "working" ? <span className="flex items-center gap-1.5 font-medium"><span className="size-2 rounded-full bg-brand-500" />Working</span>
                    : r.status === "week_off" ? <span className="text-ink-3">Week off</span>
                    : <Tag kind={STATUS_TAG[r.status]}>{STATUS_LABEL[r.status]}{r.availability === "first_half" ? " · 1st" : r.availability === "second_half" ? " · 2nd" : ""}</Tag>}
                </TableCell>
                <TableCell>{r.isLate && <Tag kind="late">Late</Tag>}</TableCell>
                {editable && <TableCell>{r.source === "app" ? <Tag kind="edited">Edited{r.updatedBy ? ` · ${r.updatedBy}` : ""}</Tag> : <span className="text-ink-3">Sheet</span>}</TableCell>}
                {editable && <TableCell className="py-1"><Button variant="quiet" size="icon-sm" aria-label={`Edit ${r.name}`} aria-haspopup="dialog"><MoreHorizontal className="size-5" /></Button></TableCell>}
              </TableRow>
            ))}
          </TableBody>
        </UiTable>
      <p className="border-t border-line px-4 py-3 text-xs text-ink-3">Showing {rows.length} · TLs first, then A to Z.{editable && " Click a row to edit."}</p>
    </Card>
  );
}
