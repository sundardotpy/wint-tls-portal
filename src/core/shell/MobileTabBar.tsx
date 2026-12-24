"use client";
// Phone tab bar for the live modules, minus the ones hidden in Settings > Tabs. A tinted capsule slides to the tapped
// tab.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { navModules } from "@/modules/registry";
import { MODULE_ICON } from "./icons";
import { cn } from "cn";

/** Phone tab bar. The tinted capsule behind the icon slides to the tab you tap, starting at the tap rather than when the page arrives. */
export function MobileTabBar({ hidden }: { hidden: string[] }) {
  const path = usePathname();
  const tabs = navModules(hidden).filter((m) => !m.desktopOnly);
  const current = tabs.find((m) => path.startsWith(m.href))?.key ?? null;
  const [target, setTarget] = useState<string | null>(null);
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [ready, setReady] = useState(false);
  const bar = useRef<HTMLElement>(null);
  const shown = target ?? current;

  useEffect(() => { setTarget(null); }, [path]);
  useEffect(() => {
    const measure = () => {
      const nav = bar.current;
      const cap = shown ? nav?.querySelector<HTMLElement>(`[data-key="${shown}"] [data-cap]`) : null;
      if (!nav || !cap) return setBox(null);
      const a = nav.getBoundingClientRect(), b = cap.getBoundingClientRect();
      setBox({ x: b.left - a.left, y: b.top - a.top, w: b.width, h: b.height });
    };
    measure();
    const t = setTimeout(() => setReady(true), 50);
    window.addEventListener("resize", measure);
    return () => { clearTimeout(t); window.removeEventListener("resize", measure); };
  }, [shown]);

  return (
    <nav ref={bar} aria-label="Modules" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-surface pb-[max(env(safe-area-inset-bottom),12px)] pt-2.5 md:hidden">
      {box && (
        <span aria-hidden className={cn("absolute left-0 top-0 rounded-full bg-brand-50", ready && "transition-[transform,width] duration-300 ease-[cubic-bezier(0.3,1.2,0.4,1)] motion-reduce:transition-none")}
          style={{ width: box.w, height: box.h, transform: `translate(${box.x}px, ${box.y}px)` }} />
      )}
      {tabs.map((m) => {
        const Icon = MODULE_ICON[m.icon];
        const on = m.key === shown;
        return (
          <Link key={m.key} href={m.href} data-key={m.key} aria-current={m.key === current ? "page" : undefined} onClick={() => setTarget(m.key)}
            className="relative z-10 flex min-h-11 flex-1 flex-col items-center justify-center gap-1 active:scale-[0.96]">
            <span data-cap className={cn("flex h-[30px] w-14 items-center justify-center rounded-full", on && !box && "bg-brand-50")}>
              <Icon className={cn("size-5 transition-colors duration-200", on ? "text-ink" : "text-ink-3")} />
            </span>
            <span className={cn("text-[11px] transition-colors duration-200", on ? "font-semibold text-ink" : "font-medium text-ink-3")}>{m.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
