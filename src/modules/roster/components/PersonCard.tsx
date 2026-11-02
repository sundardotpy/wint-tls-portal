// One person's card on the board.
import { Avatar } from "@/core/ui/Avatar";
import { LevelTag, Tag } from "@/core/ui/Tag";
import { cn } from "@/core/ui/cn";
import type { RosterRow } from "../types";

export function metaFor(r: RosterRow): string {
  if (r.role === "supervisor") return r.pod?.length ? `Supervising ${r.pod.length}: ${r.pod.join(", ")}` : "Supervising";
  const parts: string[] = [];
  parts.push(r.shift === "12_to_9" ? "12 to 9" : "10 to 7");
  if (r.availability === "first_half") parts.push("1st half");
  if (r.availability === "second_half") parts.push("2nd half");
  if (r.tlName) parts.push(`Team: ${r.tlName}`);
  if (r.team === "tl" && r.pod?.length) parts.push(`Supervising ${r.pod.length}: ${r.pod.join(", ")}`);
  return parts.join(" · ");
}

/** Without onOpen the card is read-only: same look, no click, no hover. */
export function PersonCard({ row, onOpen }: { row: RosterRow; onOpen?: (r: RosterRow) => void }) {
  const tl = row.team === "tl";
  const className = cn(
    "flex w-full items-center gap-2.5 rounded-[10px] border px-2.5 py-2 text-left",
    onOpen && "transition-colors hover:border-brand-500 focus-visible:outline-2 focus-visible:outline-brand-600",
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
        <span title={metaFor(row)} className="block truncate text-[11px] text-ink-2">{metaFor(row)}</span>
      </span>
      <span className="flex shrink-0 gap-1">
        {row.isLate && <Tag kind="late">Late</Tag>}
        {row.status === "half_day" && <Tag kind="half">Half</Tag>}
        {row.status === "extra_day" && <Tag kind="extra">Extra</Tag>}
      </span>
    </>
  );
  return onOpen
    ? <button type="button" onClick={() => onOpen(row)} className={className}>{body}</button>
    : <div className={className}>{body}</div>;
}
