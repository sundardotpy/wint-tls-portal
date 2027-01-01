"use client";
// Switches between the Analytics tables. All stay mounted, so a search or sort survives the switch.
import { useState } from "react";
import { Segmented } from "@/core/ui/Segmented";

export function Tabs({
  tabs,
  square = true,
  initialValue,
  label = "Tables",
}: {
  tabs: { value: string; label: string; content: React.ReactNode }[];
  square?: boolean;
  initialValue?: string;
  label?: string;
}) {
  const [value, setValue] = useState(initialValue && tabs.some((t) => t.value === initialValue) ? initialValue : tabs[0].value);
  return (
    <div className="flex flex-col gap-3">
      <Segmented label={label} items={tabs.map((t) => ({ value: t.value, label: t.label }))} value={value} onChange={setValue} square={square} className="self-start" />
      {tabs.map((t) => <div key={t.value} hidden={t.value !== value}>{t.content}</div>)}
    </div>
  );
}
