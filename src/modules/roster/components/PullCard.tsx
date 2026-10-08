"use client";
// "Pull emails and chats" card: people who worked the email or chat queue yesterday but are off it today, with the reason, and
// the queue's current coverage. Clicking a person opens their day.

import { useState } from "react";
import { CHANNEL_LABEL } from "@/core/channels";
import { Avatar } from "@/core/ui/Avatar";
import { Tag, type TagKind } from "@/core/ui/Tag";
import { cn } from "@/core/ui/cn";
import { SlideTrack } from "@/core/ui/SlideTrack";
import { PULL_CHANNELS, type PullChannel, type PullItem, type PullReason, type Pulls } from "../pulls";
import type { Staffing } from "../types";

const REASON_TAG: Record<PullReason, TagKind> = {
  week_off: "neutral", leave: "leave", sabbatical: "sabbatical", maternity: "maternity", not_on_roster: "neutral", moved: "shift", half_day: "half",
};
const REASON_LABEL: Record<PullReason, string> = {
  week_off: "Week off", leave: "Leave", sabbatical: "Sabbatical", maternity: "Maternity", not_on_roster: "Not on roster", moved: "Moved", half_day: "Half day",
};

function coverage(s: Staffing | undefined) {
  if (!s) return null;
  return { text: `${s.doers} on today` };
}

function Row({ item, onOpen }: { item: PullItem; onOpen: (r: NonNullable<PullItem["today"]>) => void }) {
  const half = item.halfDay === "first_half" ? "first half" : item.halfDay === "second_half" ? "second half" : null;
  const inner = (
    <>
      <Avatar name={item.name} src={item.avatarUrl} />
      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate text-[13px] font-semibold">{item.name}</span>
        <span className="block truncate text-[11px] text-ink-3">{item.detail}{half ? ` (${half})` : ""}{item.tlName ? ` · Team: ${item.tlName}` : ""}</span>
      </span>
      <Tag kind={REASON_TAG[item.reason]}>{REASON_LABEL[item.reason]}</Tag>
    </>
  );
  const cls = "flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-line bg-canvas px-3 py-2";
  return item.today
    ? <button onClick={() => onOpen(item.today!)} className={cn(cls, "transition-colors hover:bg-sunken")}>{inner}</button>
    : <div className={cls}>{inner}</div>;
}

export function PullCard({ pulls, staffing, yesterdayLabel, hasYesterday, onOpen }: {
  pulls: Pulls; staffing: Staffing[]; yesterdayLabel: string; hasYesterday: boolean; onOpen: (r: NonNullable<PullItem["today"]>) => void;
}) {
  const [tab, setTab] = useState<PullChannel>("email");
  const items = pulls[tab];
  const cov = coverage(staffing.find((s) => s.channel === tab));
  return (
    <section aria-label="Pull emails and chats" className="rounded-[14px] border border-line bg-surface px-4 py-3.5">
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <div>
          <h2 className="text-sm font-semibold">Pull emails &amp; chats</h2>
          <p className="text-[11px] text-ink-3">Worked it on {yesterdayLabel}, off it today</p>
        </div>
        <SlideTrack active={tab} role="tablist" aria-label="Queue" className="ml-auto flex gap-0.5 rounded-[10px] bg-sunken p-[3px]">
          {PULL_CHANNELS.map((c) => (
            <button key={c} data-key={c} role="tab" aria-selected={tab === c} onClick={() => setTab(c)}
              className={cn("relative z-10 min-h-8 rounded-lg px-3 text-xs font-semibold transition-colors active:scale-[0.98]", tab === c ? "text-ink" : "text-ink-2 hover:text-ink")}>
              {CHANNEL_LABEL[c].replace(" (BOT)", "")} <span className={cn("ml-1 rounded-full px-1.5 py-px text-[10px]", pulls[c].length ? "bg-extra-bg text-extra" : "bg-canvas text-ink-3")}>{pulls[c].length}</span>
            </button>
          ))}
        </SlideTrack>
      </div>
      {cov && <p className="mb-2.5 text-[11px] font-medium text-ink-3">{CHANNEL_LABEL[tab].replace(" (BOT)", "")} today: {cov.text}</p>}
      {!hasYesterday ? (
        <p className="py-3 text-xs text-ink-3">There is no roster for {yesterdayLabel}, so there is nothing to compare with.</p>
      ) : items.length === 0 ? (
        <p className="py-3 text-xs text-ink-3">Nothing to pull. Everyone who did {CHANNEL_LABEL[tab].replace(" (BOT)", "").toLowerCase()} on {yesterdayLabel} is still on it.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
          {items.map((it) => <li key={it.personId}><Row item={it} onOpen={onOpen} /></li>)}
        </ul>
      )}
    </section>
  );
}
