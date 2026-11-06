// Header bar for the pages that draw their own: logo, date controls, notifications, settings and theme.
import Link from "next/link";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, longDate, shortDate, todayIST } from "../dates";
import { ThemeToggle } from "./ThemeToggle";
import { NotifyButton } from "./SlotNotifier";
import { SettingsButton } from "./SettingsButton";
import { Logo } from "../ui/Logo";
import { buttonClass } from "../ui/Button";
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
  return (
    <>
      {/* Desktop */}
      <header className="sticky top-0 z-20 hidden items-center gap-3 bg-canvas/90 px-8 pb-4 pt-5 backdrop-blur md:flex">
        <div className="mr-auto">
          <h1 className="display text-[44px]">{title}</h1>
          {subtitle && <p className="mt-1 text-[13px] text-ink-2">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-1 rounded-[14px] border border-line bg-surface px-1.5 py-1">
          <Link aria-label={step === 7 ? "Previous week" : "Previous day"} href={hrefFor(addDays(date, -step))} className="flex size-8 items-center justify-center rounded-md hover:bg-sunken"><ChevronLeft className="size-5 text-ink-2" /></Link>
          <span className="flex items-center gap-2 px-2 text-sm font-semibold"><Calendar className="size-5 text-brand-600" />{label}</span>
          <Link aria-label={step === 7 ? "Next week" : "Next day"} href={hrefFor(addDays(date, step))} className="flex size-8 items-center justify-center rounded-md hover:bg-sunken"><ChevronRight className="size-5 text-ink-2" /></Link>
        </div>
        <Link href={hrefFor(today)} className={buttonClass("secondary")}>Today</Link>
        <OnSlotNow slots={slots} now={now} variant="pill" />
      </header>

      {/* Mobile */}
      <header className="md:hidden">
        <div className="flex items-center gap-2.5 px-4 pb-3 pt-4">
          <Logo className="h-6 shrink-0" />
          <span className="display mr-auto text-[22px]">CX TL Portal</span>
          <NotifyButton className="flex size-10 items-center justify-center rounded-[14px] border border-line bg-surface text-ink-2 disabled:opacity-40" />
          <SettingsButton className="flex size-10 items-center justify-center rounded-[14px] border border-line bg-surface text-ink-2" />
          <ThemeToggle />
        </div>
        <div className="px-5 pb-1 pt-3">
          <h1 className="display text-[48px]">{title}</h1>
          {subtitle && <p className="mt-1 text-[13px] text-ink-2">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-2 px-4 py-3">
          <Link aria-label={step === 7 ? "Previous week" : "Previous day"} href={hrefFor(addDays(date, -step))} className="flex size-11 items-center justify-center rounded-[14px] border border-line bg-surface"><ChevronLeft className="size-5 text-ink-2" /></Link>
          <Link href={hrefFor(today)} className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-line bg-surface text-sm font-semibold">
            <Calendar className="size-5 text-brand-600" />
            {date === today ? `Today · ${shortDate(date)}` : dateLabel ?? shortDate(date)}
          </Link>
          <Link aria-label={step === 7 ? "Next week" : "Next day"} href={hrefFor(addDays(date, step))} className="flex size-11 items-center justify-center rounded-[14px] border border-line bg-surface"><ChevronRight className="size-5 text-ink-2" /></Link>
        </div>
        <OnSlotNow slots={slots} now={now} variant="banner" />
      </header>
    </>
  );
}
