"use client";
// The task dropdown, the time-frame pills and the custom dates of Work distribution. Everything lives in the URL.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CHANNEL_SHORT } from "@/core/channels";
import { Select } from "@/core/ui/Select";
import { cn } from "@/core/ui/cn";
import { TRAINED_TASKS } from "@/modules/people/types";
import { RANGES, type RangeKey } from "../range";

export type View = "all" | (typeof TRAINED_TASKS)[number];
const input = "min-h-9 rounded-[12px] border border-line bg-surface px-3 text-[13px] outline-none focus:border-ink";

export function Controls({ view, range, from, to, today }: { view: View; range: RangeKey; from: string; to: string; today: string }) {
  const router = useRouter();
  const [pick, setPick] = useState({ from, to });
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
          <button key={r.key} type="button" aria-pressed={range === r.key} onClick={() => go({ range: r.key, from: pick.from, to: pick.to })}
            className={cn("shrink-0 rounded-full px-3.5 py-1.5 text-sm transition-colors", range === r.key ? "bg-surface font-semibold shadow-sm" : "font-medium text-ink-2 hover:text-ink")}>{r.label}</button>
        ))}
      </div>
      {range === "custom" && (
        <form className="flex flex-wrap items-center gap-2 text-[13px] text-ink-2" onSubmit={(e) => { e.preventDefault(); go({ from: pick.from, to: pick.to }); }}>
          <input type="date" aria-label="From" value={pick.from} max={pick.to} onChange={(e) => setPick({ ...pick, from: e.target.value })} className={input} required />
          to
          <input type="date" aria-label="To" value={pick.to} min={pick.from} max={today} onChange={(e) => setPick({ ...pick, to: e.target.value })} className={input} required />
          <button className="min-h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-surface">Apply</button>
        </form>
      )}
    </div>
  );
}
