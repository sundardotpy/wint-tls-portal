"use client";
// The portal's segmented control, on shadcn's ToggleGroup. NavSegmented looks the same, and each choice is a link to a page.
import Link from "next/link";
import { useEffect, useState } from "react";
import { cn } from "cn";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

export type SegmentedItem = { value: string; label: React.ReactNode; icon?: React.ReactNode };
type Props = {
  items: SegmentedItem[];
  value: string;
  onChange: (value: string) => void;
  /** Read out to screen readers. */
  label: string;
  /** A grey track with a lifted choice, for views and settings. The default is a row of separate pills. */
  square?: boolean;
  /** Stretch to the width of the row, with equal slots. */
  fill?: boolean;
  size?: "sm" | "md";
  /** Layout classes for the control's wrapper (margins, alignment). */
  className?: string;
};
type Look = Pick<Props, "square" | "fill" | "size">;

const scroller = "no-scrollbar max-w-full overflow-x-auto";
// The pills keep a little room inside the scroller, or it would cut off their shadow.
const track = ({ square, fill }: Look) => cn("flex w-max gap-1", square ? "rounded-lg bg-sunken p-1" : "py-0.5", fill && "w-full");
const item = ({ square, fill, size }: Look, on: boolean) => cn(
  "inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap font-medium transition-colors hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
  size === "sm" ? "h-7 min-w-7 px-2.5 text-xs pointer-coarse:h-9" : "h-[30px] px-3 text-[13px] pointer-coarse:h-10",
  square ? "rounded-[6px] text-ink-2" : "rounded-full border border-line bg-surface text-ink-3 shadow-card", fill && "min-w-0 flex-1",
  on && (square ? "bg-surface text-ink shadow-sm dark:bg-white/10" : "bg-fill text-ink shadow-none"),
);

/** The pick shows at once; the parent's value catches up when its state or route does. */
function useShown(value: string) {
  const [shown, setShown] = useState(value);
  useEffect(() => setShown(value), [value]);
  return [shown, setShown] as const;
}

export function Segmented({ items, value, onChange, label, className, ...look }: Props) {
  const [shown, setShown] = useShown(value);
  return (
    <div className={cn(scroller, look.fill && "w-full", className)}>
      {/* An empty value is a click on the choice already made. */}
      <ToggleGroup type="single" aria-label={label} spacing={1} value={shown} onValueChange={(v) => { if (v) { setShown(v); onChange(v); } }} className={track(look)}>
        {items.map((i) => (
          <ToggleGroupItem key={i.value} value={i.value} className={cn(item(look, i.value === shown), look.square ? "hover:bg-transparent data-[state=on]:bg-surface dark:data-[state=on]:bg-white/10" : "hover:bg-surface data-[state=on]:bg-fill", "data-[state=on]:text-ink")}>{i.icon}{i.label}</ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

export function NavSegmented({ items, value, label, className, ...look }: Omit<Props, "onChange" | "items"> & { items: (SegmentedItem & { href: string })[] }) {
  const [shown, setShown] = useShown(value);
  return (
    <nav aria-label={label} className={cn(scroller, look.fill && "w-full", className)}>
      <div className={track(look)}>
        {items.map((i) => (
          <Link key={i.value} href={i.href} aria-current={i.value === shown ? "page" : undefined} className={item(look, i.value === shown)}
            onClick={(e) => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey) setShown(i.value); }}>{i.icon}{i.label}</Link>
        ))}
      </div>
    </nav>
  );
}
