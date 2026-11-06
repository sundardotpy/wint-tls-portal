"use client";
// The task tabs, the time-frame pills, the custom dates and the dates in view on Work distribution. Everything lives in the URL.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CHANNEL_SHORT } from "@/core/channels";
import { RangePicker } from "@/core/ui/RangePicker";
import { Segmented } from "@/core/ui/Segmented";
import { TRAINED_TASKS } from "@/modules/people/types";
import { RANGES, type RangeKey } from "../range";

export type View = "all" | (typeof TRAINED_TASKS)[number];

export function Controls({ view, range, from, to, today, span }: { view: View; range: RangeKey; from: string; to: string; today: string; span: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const go = (p: { view?: View; range?: RangeKey; from?: string; to?: string }) => {
    const q = new URLSearchParams({ task: p.view ?? view, range: p.range ?? range });
    if ((p.range ?? range) === "custom") { q.set("from", p.from ?? from); q.set("to", p.to ?? to); }
    router.push(`/work-distribution?${q}`);
  };
  return (
    <div className="mb-6 flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:gap-x-5">
      <Segmented label="Task" value={view} onChange={(v) => go({ view: v as View })}
        items={[{ value: "all", label: "All tasks" }, ...TRAINED_TASKS.map((t) => ({ value: t, label: CHANNEL_SHORT[t] }))]} />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Segmented label="Time frame" size="sm" value={range} items={RANGES.map((r) => ({ value: r.key, label: r.label }))}
          onChange={(v) => { go({ range: v as RangeKey, from, to }); if (v === "custom") setOpen(true); }} />
        {range === "custom"
          ? <RangePicker from={from} to={to} max={today} open={open} onOpenChange={setOpen} onApply={(f, t) => { setOpen(false); go({ from: f, to: t }); }} />
          : <span className="text-[12px] text-ink-2">{span}</span>}
      </div>
    </div>
  );
}
