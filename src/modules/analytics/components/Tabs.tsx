"use client";
// Switches between the Analytics tables. All stay mounted, so a search or sort survives the switch.
import { useState } from "react";
import { Segmented } from "@/core/ui/Segmented";

export function Tabs({ tabs }: { tabs: { value: string; label: string; content: React.ReactNode }[] }) {
  const [value, setValue] = useState(tabs[0].value);
  return (
    <div className="flex flex-col gap-3">
      <Segmented label="Tables" items={tabs.map((t) => ({ value: t.value, label: t.label }))} value={value} onChange={setValue} square className="self-start" />
      {tabs.map((t) => <div key={t.value} hidden={t.value !== value}>{t.content}</div>)}
    </div>
  );
}
