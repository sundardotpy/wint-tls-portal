// One person's card on the board.
import { Avatar } from "@/core/ui/Avatar";
import { LevelTag, Tag } from "@/core/ui/Tag";
import { cn } from "cn";
import { Item } from "@/components/ui/item";
import type { RosterRow } from "../types";

export function metaFor(r: RosterRow): string {
  if (r.role === "supervisor") return "Supervising";
  const parts: string[] = [];
  parts.push(r.shift === "12_to_9" ? "12 to 9" : "10 to 7");
  if (r.availability === "first_half") parts.push("1st half");
  if (r.availability === "second_half") parts.push("2nd half");
  if (r.tlName) parts.push(`Team: ${r.tlName}`);
  return parts.join(" · ");
}

/** Without onOpen the card is read-only: same look, no click, no hover. */
export function PersonCard({ row, onOpen }: { row: RosterRow; onOpen?: (r: RosterRow) => void }) {
  const tl = row.team === "tl";
  const className = cn(
    "w-full rounded-md",
    tl ? "border-brand-100 bg-brand-50" : "border-line bg-surface",
  );
  const body = (
    <>
      <Avatar name={row.name} src={row.avatarUrl} strong={tl} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-[13px] font-semibold">{row.name}</span>
          {row.team === "ir" && <LevelTag level={row.level} />}
          {row.source === "app" && <span title={`Edited by ${row.updatedBy ?? "a TL"}`} className="size-1.5 shrink-0 rounded-full bg-brand-600" />}
        </span>
        <span className="block truncate text-[11px] text-ink-2">{metaFor(row)}</span>
      </span>
      <span className="flex shrink-0 gap-1">
        {row.isLate && <Tag kind="late">Late</Tag>}
        {row.status === "half_day" && <Tag kind="half">Half</Tag>}
        {row.status === "extra_day" && <Tag kind="extra">Extra</Tag>}
      </span>
    </>
  );
  return onOpen
    ? <Item asChild size="sm" className={cn(className, "hover:border-brand-500")}><button type="button" onClick={() => onOpen(row)}>{body}</button></Item>
    : <Item size="sm" className={className}>{body}</Item>;
}
