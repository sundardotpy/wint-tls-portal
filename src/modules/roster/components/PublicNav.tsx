// Navigation for the public read-only pages.
import Link from "next/link";
import { CalendarDays, Wrench } from "lucide-react";
import { cn } from "@/core/ui/cn";
import { NavSegmented } from "@/core/ui/Segmented";

const ITEMS = [["roster", "Roster", "", CalendarDays], ["tools", "Tools", "/tools", Wrench]] as const;

/** Roster and Tools, the two pages of the view-only link: a pill in the header on a laptop, a tab bar at the bottom on a phone. */
export function PublicNav({ base, current }: { base: string; current: "roster" | "tools" }) {
  return (
    <>
      <div className="hidden md:block">
        <NavSegmented label="View-only pages" value={current} items={ITEMS.map(([k, l, path]) => ({ value: k, label: l, href: base + path }))} />
      </div>
      <nav aria-label="View-only pages" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-surface pb-[max(env(safe-area-inset-bottom),12px)] pt-2.5 md:hidden">
        {ITEMS.map(([k, l, path, Icon]) => (
          <Link key={k} href={base + path} aria-current={current === k ? "page" : undefined} className="flex min-h-11 flex-1 flex-col items-center justify-center gap-1">
            <span className={cn("flex h-[30px] w-14 items-center justify-center rounded-full", current === k && "bg-brand-50")}><Icon className={cn("size-5", current === k ? "text-ink" : "text-ink-3")} /></span>
            <span className={cn("text-[11px]", current === k ? "font-semibold text-ink" : "font-medium text-ink-3")}>{l}</span>
          </Link>
        ))}
      </nav>
    </>
  );
}
