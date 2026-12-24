"use client";
// "Pull emails and chats" card: people who worked the email or chat queue yesterday but are off it today, with the reason, and
// the queue's current coverage. Clicking a person opens their day.

import { useState } from "react";
import { CHANNEL_LABEL } from "@/core/channels";
import { Avatar } from "@/core/ui/Avatar";
import { Tag, type TagKind } from "@/core/ui/Tag";
import { cn } from "cn";
import { Card } from "@/components/ui/card";
import { Item } from "@/components/ui/item";
import { Segmented } from "@/core/ui/Segmented";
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
  const cls = "min-h-11 w-full bg-canvas";
  return item.today
    ? <Item asChild variant="outline" size="sm" className={cls}><button type="button" onClick={() => onOpen(item.today!)}>{inner}</button></Item>
    : <Item variant="outline" size="sm" className={cls}>{inner}</Item>;
}

export function PullCard({ pulls, staffing, yesterdayLabel, hasYesterday, onOpen }: {
  pulls: Pulls; staffing: Staffing[]; yesterdayLabel: string; hasYesterday: boolean; onOpen: (r: NonNullable<PullItem["today"]>) => void;
}) {
  const [tab, setTab] = useState<PullChannel>("email");
  const items = pulls[tab];
  const cov = coverage(staffing.find((s) => s.channel === tab));
  return (
    <Card asChild className="gap-0 px-4 py-3.5"><section aria-label="Pull emails and chats">
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <div>
          <h2 className="text-sm font-semibold">Pull emails &amp; chats</h2>
          <p className="text-[11px] text-ink-3">Worked it on {yesterdayLabel}, off it today</p>
        </div>
        <Segmented label="Queue" square size="sm" className="ml-auto" value={tab} onChange={(v) => setTab(v as PullChannel)}
          items={PULL_CHANNELS.map((c) => ({ value: c, label: <>{CHANNEL_LABEL[c].replace(" (BOT)", "")}<span className={cn("rounded-full px-1.5 py-px text-[10px]", pulls[c].length ? "bg-extra-bg text-extra" : "bg-canvas text-ink-3")}>{pulls[c].length}</span></> }))} />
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
    </section></Card>
  );
}
