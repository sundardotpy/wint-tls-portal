"use client";
// Table view of the roster. Read-only when no click handler is given.

import { MoreHorizontal } from "lucide-react";
import { CHANNEL_SHORT, STATUS_LABEL, isWorking } from "@/core/channels";
import { Avatar } from "@/core/ui/Avatar";
import { LevelTag, Tag, STATUS_TAG } from "@/core/ui/Tag";
import { cn } from "@/core/ui/cn";
import type { RosterRow } from "../types";

export function Table({ rows, onOpen }: { rows: RosterRow[]; onOpen?: (r: RosterRow) => void }) {
  const editable = !!onOpen; // read-only: no click-to-edit, no Source column
  return (
    <div className="overflow-hidden rounded-[14px] border border-line bg-surface">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-[13px]">
          <thead className="bg-canvas text-[11px] font-semibold tracking-wide text-ink-3">
            <tr className="border-b border-line">
              {(editable ? ["PERSON", "CHANNELS", "SHIFT", "STATUS", "LATE", "SOURCE", ""] : ["PERSON", "CHANNELS", "SHIFT", "STATUS", "LATE"]).map((h) => <th key={h} className="px-4 py-2.5">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.entryId} onClick={onOpen && (() => onOpen(r))} className={cn("border-b border-line last:border-0", editable && "cursor-pointer hover:bg-canvas", r.source === "app" && "bg-brand-50")}>
                <td className="px-4 py-2.5">
                  <span className="flex items-center gap-2.5">
                    <Avatar name={r.name} src={r.avatarUrl} strong={r.team === "tl"} />
                    <span className="font-semibold">{r.name}</span>
                    {r.team === "ir" && <LevelTag level={r.level} />}
                    {r.team === "tl" && <Tag kind="tl">TL</Tag>}
                    {r.team !== "tl" && r.team !== "ir" && <Tag>{r.team === "leadership" ? "Senior TL" : r.team === "manager" ? "Manager" : r.team === "quality" ? "QA" : r.team === "operations" ? "Ops" : "L&D"}</Tag>}
                  </span>
                </td>
                <td className="px-4 py-2.5">
                  <span className="flex flex-wrap gap-1.5">
                    {r.channels.length ? r.channels.map((c) => <Tag key={c}>{CHANNEL_SHORT[c]}</Tag>) : <span className="text-ink-3">None</span>}
                  </span>
                </td>
                <td className="px-4 py-2.5">{isWorking(r.status) ? (r.shift === "12_to_9" ? <Tag kind="shift">12 to 9</Tag> : <span className="text-ink-2">10 to 7</span>) : null}</td>
                <td className="px-4 py-2.5">
                  {r.status === "working" ? <span className="flex items-center gap-1.5 font-medium"><span className="size-2 rounded-full bg-brand-500" />Working</span>
                    : r.status === "week_off" ? <span className="text-ink-3">Week off</span>
                    : <Tag kind={STATUS_TAG[r.status]}>{STATUS_LABEL[r.status]}{r.availability === "first_half" ? " · 1st" : r.availability === "second_half" ? " · 2nd" : ""}</Tag>}
                </td>
                <td className="px-4 py-2.5">{r.isLate && <Tag kind="late">Late</Tag>}</td>
                {editable && <td className="px-4 py-2.5">{r.source === "app" ? <Tag kind="edited">Edited{r.updatedBy ? ` · ${r.updatedBy}` : ""}</Tag> : <span className="text-ink-3">Sheet</span>}</td>}
                {editable && <td className="px-4 py-2.5 text-ink-3"><MoreHorizontal className="size-5" /></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-line px-4 py-3 text-xs text-ink-3">Showing {rows.length} · TLs first, then A to Z.{editable && " Click a row to edit."}</p>
    </div>
  );
}
