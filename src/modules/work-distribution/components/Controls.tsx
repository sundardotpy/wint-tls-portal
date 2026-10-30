"use client";
// The task dropdown, the time-frame pills and the custom dates of Work distribution. Everything lives in the URL.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CHANNEL_SHORT } from "@/core/channels";
import { RangePicker } from "@/core/ui/RangePicker";
import { Select } from "@/core/ui/Select";
import { cn } from "@/core/ui/cn";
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
      <div role="group" aria-label="Time frame" className="no-scrollbar flex gap-1 overflow-x-auto rounded-full bg-sunken p-1">
        {RANGES.map((r) => (
          <button key={r.key} type="button" aria-pressed={range === r.key} onClick={() => { go({ range: r.key, from, to }); if (r.key === "custom") setOpen(true); }}
            className={cn("shrink-0 rounded-full px-3.5 py-1.5 text-sm transition-colors", range === r.key ? "bg-surface font-semibold shadow-sm" : "font-medium text-ink-2 hover:text-ink")}>{r.label}</button>
        ))}
      </div>
      {range === "custom" && <RangePicker from={from} to={to} max={today} open={open} onOpenChange={setOpen} onApply={(f, t) => { setOpen(false); go({ from: f, to: t }); }} />}
    </div>
  );
}
