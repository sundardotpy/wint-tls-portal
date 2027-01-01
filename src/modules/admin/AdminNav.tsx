// The admin areas: a vertical list with a status dot on a wide screen, the sliding control on a phone.
import Link from "next/link";
import { cn } from "cn";
import { NavSegmented } from "@/core/ui/Segmented";
import { Dot } from "./panels";
import { TABS, tabHref, type Tab, type Tile, type Tone } from "./status";

const RANK: Record<Tone, number> = { warn: 2, ok: 1, off: 0 };
/** An area's dot is its worst tile: a warning wins over working, working over not set up. Areas with no tile have no dot. */
const toneOf = (tab: Tab, tiles: Tile[]): Tone | null => tiles.filter((t) => t.tab === tab).sort((a, b) => RANK[b.tone] - RANK[a.tone])[0]?.tone ?? null;

export function AdminNav({ tab, tiles }: { tab: Tab; tiles: Tile[] }) {
  return (
    <>
      <nav aria-label="Admin areas" className="sticky top-20 hidden flex-col gap-1 self-start md:flex">
        {TABS.map((t) => {
          const tone = toneOf(t.key, tiles);
          return (
            <Link key={t.key} href={tabHref(t.key)} aria-current={t.key === tab ? "page" : undefined}
              className={cn("flex min-h-8 items-center gap-2.5 rounded-md px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600",
                t.key === tab ? "bg-fill font-medium" : "font-medium text-ink-2 hover:bg-sunken hover:text-ink")}>
              {t.label}
              {tone && <span className="ml-auto flex items-center"><Dot tone={tone} /></span>}
            </Link>
          );
        })}
      </nav>
      <div className="md:hidden">
        <NavSegmented label="Admin areas" value={tab} items={TABS.map((t) => ({ value: t.key, label: t.label, href: tabHref(t.key) }))} />
      </div>
    </>
  );
}
