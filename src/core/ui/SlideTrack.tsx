"use client";
// A pill that slides behind the active item of a segmented control.

import { useEffect, useRef, useState } from "react";
import { cn } from "./cn";

type Props = {
  /** The `data-key` of the selected item. Every item inside must carry a `data-key` and `relative z-10`. */
  active: string | null;
  /** Shape of the sliding pill, e.g. "rounded-lg". */
  pill?: string;
  className?: string;
  children: React.ReactNode;
  role?: string;
  "aria-label"?: string;
  as?: "div" | "nav";
};

/** A segmented control with one pill that slides to the selected item. Links start the slide on click, before the page has changed. */
export function SlideTrack({ active, pill = "rounded-lg", className, children, as: Tag = "div", ...rest }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [ready, setReady] = useState(false);
  const shown = target ?? active;

  useEffect(() => { setTarget(null); }, [active]);
  useEffect(() => {
    const measure = () => {
      const el = shown ? ref.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(shown)}"]`) : null;
      setBox(el ? { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight } : null);
    };
    measure();
    const t = setTimeout(() => setReady(true), 50);
    const ro = new ResizeObserver(measure);
    if (ref.current) ro.observe(ref.current);
    return () => { clearTimeout(t); ro.disconnect(); };
  }, [shown]);

  return (
    <Tag ref={ref as never} {...rest} className={cn("relative", className)}
      onClickCapture={(e: React.MouseEvent) => {
        const k = (e.target as HTMLElement).closest<HTMLElement>("[data-key]")?.dataset.key;
        if (k) setTarget(k);
      }}>
      {box && (
        <span aria-hidden className={cn("absolute left-0 top-0 bg-surface shadow-sm", pill, ready && "transition-[transform,width,height] duration-300 ease-[cubic-bezier(0.3,1.2,0.4,1)] motion-reduce:transition-none")}
          style={{ width: box.w, height: box.h, transform: `translate(${box.x}px, ${box.y}px)` }} />
      )}
      {children}
    </Tag>
  );
}
