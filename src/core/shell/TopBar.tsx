// Header bar for the pages that draw their own: logo, date controls, notifications, settings and theme.
import Link from "next/link";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, longDate, shortDate, todayIST } from "../dates";
import { ThemeToggle } from "./ThemeToggle";
import { NotifyButton } from "./SlotNotifier";
import { SettingsButton } from "./SettingsButton";
import { Logo } from "../ui/Logo";
import { Button } from "@/components/ui/button";
import { OnSlotNow } from "./OnSlotNow";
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
      {/* Desktop */}
      <header className="sticky top-0 z-20 hidden items-center gap-3 bg-canvas px-8 pb-4 pt-5 md:flex">
        <div className="mr-auto">
          <h1 className="display text-[44px]">{title}</h1>
          {subtitle && <p className="mt-1 text-[13px] text-ink-2">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-1 rounded-lg border border-line bg-surface px-1.5 py-1">
          <Button variant="quiet" size="icon-sm" asChild><Link aria-label={before} href={hrefFor(addDays(date, -step))}><ChevronLeft className="size-5" /></Link></Button>
          {/* As wide as the longest date, so the arrows stay under the pointer while you step through days. */}
          <span className="flex min-w-[15rem] items-center justify-center gap-2 px-2 text-sm font-semibold"><Calendar className="size-5 text-brand-600" />{label}</span>
          <Button variant="quiet" size="icon-sm" asChild><Link aria-label={after} href={hrefFor(addDays(date, step))}><ChevronRight className="size-5" /></Link></Button>
        </div>
        <Button variant="outline" asChild><Link href={hrefFor(today)}>Today</Link></Button>
        <OnSlotNow slots={slots} now={now} variant="pill" />
      </header>

      {/* Mobile */}
      <header className="md:hidden">
        <div className="flex items-center gap-2.5 px-4 pb-3 pt-4">
          <Logo className="h-6 shrink-0" />
          <span className="display mr-auto text-[22px]">CX TL Portal</span>
          <NotifyButton />
          <SettingsButton />
          <ThemeToggle />
        </div>
        <div className="px-5 pb-1 pt-3">
          <h1 className="display text-[48px]">{title}</h1>
          {subtitle && <p className="mt-1 text-[13px] text-ink-2">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-2 px-4 py-3">
          <Button variant="outline" size="icon" className="size-11" asChild><Link aria-label={before} href={hrefFor(addDays(date, -step))}><ChevronLeft className="size-5" /></Link></Button>
          <Button variant="outline" className="min-h-11 flex-1" asChild><Link href={hrefFor(today)}>
            <Calendar className="size-5 text-brand-600" />
            {date === today ? `Today · ${shortDate(date)}` : dateLabel ?? shortDate(date)}
          </Link></Button>
          <Button variant="outline" size="icon" className="size-11" asChild><Link aria-label={after} href={hrefFor(addDays(date, step))}><ChevronRight className="size-5" /></Link></Button>
        </div>
        <OnSlotNow slots={slots} now={now} variant="banner" />
      </header>
    </>
  );
}
