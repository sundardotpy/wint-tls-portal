// Title bar for the pages about one day or week: the date controls and who is on query slot, beside the title on a laptop
// and under it on a phone.
import Link from "next/link";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, longDate, shortDate, todayIST } from "../dates";
import { Button } from "@/components/ui/button";
import { OnSlotNow } from "./OnSlotNow";
import { PageHead } from "./PageHead";
import type { SlotLite } from "../onslot";
import type { Clock } from "../useClock";

export function TopBar({
  title, subtitle, date, hrefFor, slots, now, dateLabel, step = 1,
}: {
  title: string;
  subtitle?: string;
  date: string;
  hrefFor: (date: string) => string;
  /** Today's published slots and the server's clock; the browser keeps "on slot now" current from here. */
  slots: SlotLite[];
  now: Clock;
  dateLabel?: string;
  step?: number;
}) {
  const today = todayIST();
  const label = dateLabel ?? longDate(date);
  const [before, after] = step === 7 ? ["Previous week", "Next week"] : ["Previous day", "Next day"];
  return (
    <>
      <PageHead title={title} sub={subtitle}>
        <div className="hidden flex-wrap items-center justify-end gap-2 md:flex">
          <OnSlotNow slots={slots} now={now} variant="pill" />
          <div className="flex items-center rounded-full border border-line bg-surface px-0.5 shadow-card">
            <Button variant="quiet" size="icon-sm" className="rounded-full" asChild><Link aria-label={before} href={hrefFor(addDays(date, -step))}><ChevronLeft /></Link></Button>
            {/* As wide as the longest date, so the arrows stay under the pointer while you step through days. */}
            <span className="flex min-w-[13.5rem] items-center justify-center gap-2 px-1 text-[13px] font-medium"><Calendar className="size-4 text-ink-3" />{label}</span>
            <Button variant="quiet" size="icon-sm" className="rounded-full" asChild><Link aria-label={after} href={hrefFor(addDays(date, step))}><ChevronRight /></Link></Button>
          </div>
          <Button variant="outline" asChild><Link href={hrefFor(today)}>Today</Link></Button>
        </div>
      </PageHead>

      <div className="md:hidden">
        <div className="flex items-center gap-2 px-4 py-3">
          <Button variant="outline" size="icon" className="size-11" asChild><Link aria-label={before} href={hrefFor(addDays(date, -step))}><ChevronLeft className="size-5" /></Link></Button>
          <Button variant="outline" className="min-h-11 flex-1" asChild><Link href={hrefFor(today)}>
            <Calendar className="size-4 text-ink-3" />
            {date === today ? `Today · ${shortDate(date)}` : dateLabel ?? shortDate(date)}
          </Link></Button>
          <Button variant="outline" size="icon" className="size-11" asChild><Link aria-label={after} href={hrefFor(addDays(date, step))}><ChevronRight className="size-5" /></Link></Button>
        </div>
        <OnSlotNow slots={slots} now={now} variant="banner" />
      </div>
    </>
  );
}
