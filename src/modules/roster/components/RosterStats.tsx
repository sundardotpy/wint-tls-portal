// Counts shown above the roster.
import { isWorking } from "@/core/channels";
import { Stat } from "@/core/ui/Stat";
import type { RosterRow } from "../types";

/** The headline numbers for one day: who is working, on leave, off, late, on the 12 to 9 shift, or on a half day. */
export function RosterStats({ rows }: { rows: RosterRow[] }) {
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
  return (
    <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:gap-3 md:px-0">
      <Stat className="min-w-[104px] flex-1" value={stats.working} label={`Working · ${stats.tls} TLs`} />
      <Stat className="min-w-[104px] flex-1" value={stats.leave} label="On leave" />
      <Stat className="min-w-[104px] flex-1" value={stats.off} label="Week off" />
      <Stat className="min-w-[104px] flex-1" value={stats.late} label="Late" />
      <Stat className="min-w-[104px] flex-1" value={stats.shift} label="12-9 shift" />
      <Stat className="min-w-[104px] flex-1" value={stats.half} label="Half day" />
    </div>
  );
}
