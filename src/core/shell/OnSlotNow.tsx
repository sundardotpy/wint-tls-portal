"use client";
// Who is on query slot right now (pill or banner), kept current in the browser from today's published slots.

import { fmtMinutes } from "../dates";
import { pickOnSlot, type SlotLite } from "../onslot";
import { useClock, type Clock } from "../useClock";
import { Avatar } from "../ui/Avatar";

/** Who is on slot right now, kept current in the browser. `slots` are today's published slots, `now` is the server's clock at render. */
export function OnSlotNow({ slots, now, variant }: { slots: SlotLite[]; now: Clock; variant: "pill" | "banner" }) {
  const clock = useClock(now, { refreshOnNewDay: true });
  if (clock.today !== now.today) return null; // past midnight: wait for the refreshed page
  const on = pickOnSlot(slots, clock.minute);
  if (!on) return null;

  if (variant === "pill") {
    return (
      <span className="flex items-center gap-2 rounded-full border border-brand-100 bg-brand-50 py-2 pl-2.5 pr-3.5 text-xs">
        <span className="size-2 animate-pulse rounded-full bg-brand-500" />
        <span className="font-medium text-ink-2">On slot now</span>
        <span className="font-semibold text-brand-700">{on.current.name} · till {fmtMinutes(on.current.end).replace(" AM", "").replace(" PM", "")}</span>
      </span>
    );
  }
  return (
    <div className="mx-4 mb-3 flex items-center gap-3 rounded-[14px] bg-brand-600 px-3.5 py-3 text-on-brand">
      <Avatar name={on.current.name} src={on.current.avatarUrl} size={36} className="bg-surface text-brand-700" />
      <div className="mr-auto">
        <p className="text-[10px] font-semibold opacity-80">ON SLOT NOW</p>
        <p className="text-[15px] font-semibold">{on.current.name} · till {fmtMinutes(on.current.end)}</p>
      </div>
      {on.next && (
        <div className="text-right">
          <p className="text-[10px] font-semibold opacity-80">Next</p>
          <p className="text-[13px] font-semibold">{on.next.name}</p>
        </div>
      )}
    </div>
  );
}
