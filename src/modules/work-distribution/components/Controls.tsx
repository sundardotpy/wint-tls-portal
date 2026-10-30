"use client";
// The task dropdown, the time-frame pills and the custom dates of Work distribution. Everything lives in the URL.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CHANNEL_SHORT } from "@/core/channels";
import { RangePicker } from "@/core/ui/RangePicker";
import { Segmented } from "@/core/ui/Segmented";
import { Select } from "@/core/ui/Select";
import { TRAINED_TASKS } from "@/modules/people/types";
import { RANGES, type RangeKey } from "../range";

export type View = "all" | (typeof TRAINED_TASKS)[number];

export function Controls({ view, range, from, to, today }: { view: View; range: RangeKey; from: string; to: string; today: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const go = (p: { view?: View; range?: RangeKey; from?: string; to?: string }) => {
    const q = new URLSearchParams({ task: p.view ?? view, range: p.range ?? range });
    if ((p.range ?? range) === "custom") { q.set("from", p.from ?? from); q.set("to", p.to ?? to); }
    router.push(`/leave-analytics/work-distribution?${q}`);
  };
  return (
    <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3">
      <Select aria-label="Task" size="sm" className="w-48" value={view} onChange={(v) => go({ view: v as View })}
        options={[{ value: "all", label: "All tasks" }, ...TRAINED_TASKS.map((t) => ({ value: t, label: CHANNEL_SHORT[t] }))]} />
      <Segmented label="Time frame" value={range} items={RANGES.map((r) => ({ value: r.key, label: r.label }))}
        onChange={(v) => { go({ range: v as RangeKey, from, to }); if (v === "custom") setOpen(true); }} />
      {range === "custom" && <RangePicker from={from} to={to} max={today} open={open} onOpenChange={setOpen} onApply={(f, t) => { setOpen(false); go({ from: f, to: t }); }} />}
    </div>
  );
}
