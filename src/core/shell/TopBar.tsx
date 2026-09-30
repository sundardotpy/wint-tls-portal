import Link from "next/link";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, fmtMinutes, longDate, shortDate, todayIST } from "../dates";
import { ThemeToggle } from "./ThemeToggle";
import { Avatar } from "../ui/Avatar";
import { buttonClass } from "../ui/Button";

type OnSlot = { current: { name: string; avatarUrl: string | null; end: number }; next: { name: string } | null } | null;

export function TopBar({
  title, subtitle, date, hrefFor, onSlot, dateLabel, step = 1,
}: {
  title: string;
  subtitle: string;
  date: string;
  hrefFor: (date: string) => string;
  onSlot: OnSlot;
  dateLabel?: string;
  step?: number;
}) {
  const today = todayIST();
  const label = dateLabel ?? longDate(date);
  return (
    <>
      {/* Desktop */}
      <header className="sticky top-0 z-20 hidden items-center gap-3 border-b border-line bg-surface px-8 py-3.5 md:flex">
        <div className="mr-auto">
          <h1 className="text-xl font-bold">{title}</h1>
          <p className="text-xs text-ink-3">{subtitle}</p>
        </div>
        <div className="flex items-center gap-1 rounded-[10px] border border-line bg-surface px-1.5 py-1">
          <Link aria-label={step === 7 ? "Previous week" : "Previous day"} href={hrefFor(addDays(date, -step))} className="flex size-8 items-center justify-center rounded-md hover:bg-sunken"><ChevronLeft className="size-5 text-ink-2" /></Link>
          <span className="flex items-center gap-2 px-2 text-sm font-semibold"><Calendar className="size-5 text-brand-600" />{label}</span>
          <Link aria-label={step === 7 ? "Next week" : "Next day"} href={hrefFor(addDays(date, step))} className="flex size-8 items-center justify-center rounded-md hover:bg-sunken"><ChevronRight className="size-5 text-ink-2" /></Link>
        </div>
        <Link href={hrefFor(today)} className={buttonClass("secondary")}>Today</Link>
        {onSlot && (
          <span className="flex items-center gap-2 rounded-full border border-brand-100 bg-brand-50 py-2 pl-2.5 pr-3.5 text-xs">
            <span className="size-2 animate-pulse rounded-full bg-brand-500" />
            <span className="font-medium text-ink-2">On slot now</span>
            <span className="font-semibold text-brand-700">{onSlot.current.name} · till {fmtMinutes(onSlot.current.end).replace(" AM", "").replace(" PM", "")}</span>
          </span>
        )}
        <ThemeToggle />
      </header>

      {/* Mobile */}
      <header className="md:hidden">
        <div className="flex items-center gap-2.5 px-4 pb-3 pt-4">
          <span className="flex size-[30px] items-center justify-center rounded-lg bg-brand-600 text-xs font-bold text-on-brand">TL</span>
          <h1 className="mr-auto text-[22px] font-bold">{title}</h1>
          <ThemeToggle />
        </div>
        <div className="flex items-center gap-2 px-4 pb-3">
          <Link aria-label={step === 7 ? "Previous week" : "Previous day"} href={hrefFor(addDays(date, -step))} className="flex size-11 items-center justify-center rounded-xl border border-line bg-surface"><ChevronLeft className="size-5 text-ink-2" /></Link>
          <Link href={hrefFor(today)} className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-line bg-surface text-sm font-semibold">
            <Calendar className="size-5 text-brand-600" />
            {date === today ? `Today · ${shortDate(date)}` : dateLabel ?? shortDate(date)}
          </Link>
          <Link aria-label={step === 7 ? "Next week" : "Next day"} href={hrefFor(addDays(date, step))} className="flex size-11 items-center justify-center rounded-xl border border-line bg-surface"><ChevronRight className="size-5 text-ink-2" /></Link>
        </div>
        {onSlot && (
          <div className="mx-4 mb-3 flex items-center gap-3 rounded-[14px] bg-brand-600 px-3.5 py-3 text-on-brand">
            <Avatar name={onSlot.current.name} src={onSlot.current.avatarUrl} size={36} className="bg-surface text-brand-700" />
            <div className="mr-auto">
              <p className="text-[10px] font-semibold opacity-80">ON SLOT NOW</p>
              <p className="text-[15px] font-semibold">{onSlot.current.name} · till {fmtMinutes(onSlot.current.end)}</p>
            </div>
            {onSlot.next && (
              <div className="text-right">
                <p className="text-[10px] font-semibold opacity-80">Next</p>
                <p className="text-[13px] font-semibold">{onSlot.next.name}</p>
              </div>
            )}
          </div>
        )}
      </header>
    </>
  );
}
