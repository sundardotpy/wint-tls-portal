"use client";
// The portal's segmented control: RubberSegment in the page palette, so every switch looks and moves the same. The thumb stretches
// across the gap and squashes into place, and can be dragged. NavSegmented is the same control where each choice is a page.

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { cn } from "./cn";
import RubberSegment from "./RubberSegment";

export type SegmentedItem = { value: string; label: React.ReactNode; icon?: React.ReactNode };
type Props = {
  items: SegmentedItem[];
  value: string;
  onChange: (value: string) => void;
  /** Read out to screen readers. */
  label: string;
  /** Squarer corners, for controls that sit inside a card or panel. The default has pill ends. */
  square?: boolean;
  /** Stretch to the width of the row, with equal slots. */
  fill?: boolean;
  size?: "sm" | "md" | "lg";
  /** Layout classes for the control's wrapper (margins, alignment). */
  className?: string;
};

const HEIGHT = { sm: 28, md: 36, lg: 44 };

export function Segmented({ items, value, onChange, label, square, fill, size = "md", className }: Props) {
  // The pick shows at once; the parent's value catches up when its state or route does.
  const [shown, setShown] = useState(value);
  useEffect(() => setShown(value), [value]);
  return (
    <div className={cn("no-scrollbar -my-1 max-w-full py-1", fill ? "w-full" : "overflow-x-auto", className)}>
    <RubberSegment aria-label={label} items={items} value={shown} onChange={(v) => { setShown(v); onChange(v); }}
      trackColor="var(--bg-sunken)" thumbColor="var(--bg-surface)" textColor="var(--text)" activeTextColor="var(--text)"
      size={size} radius={square ? 10 : HEIGHT[size] / 2} inset={square ? 3 : 4} equalSlots={!!fill}
      stretch={100} squash={3} speed={1} glide={75} draggable className={cn("rubber-segment--portal", fill && "rubber-segment--fill")} />
    </div>
  );
}

export function NavSegmented({ items, ...rest }: Omit<Props, "onChange" | "items"> & { items: (SegmentedItem & { href: string })[] }) {
  const router = useRouter();
  return <Segmented {...rest} items={items} onChange={(v) => { const to = items.find((i) => i.value === v)?.href; if (to) router.push(to); }} />;
}
