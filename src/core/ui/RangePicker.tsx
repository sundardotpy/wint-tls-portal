"use client";
// A date-range picker in a popover: two months side by side (one on a phone), Monday first. Tap a start day, tap an end day, Apply.

import { useEffect, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { dayParts, shortDate } from "@/core/dates";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

type Draft = { from: string | null; to: string | null };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DOW = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
const monthOf = (s: string) => ({ y: +s.slice(0, 4), m: +s.slice(5, 7) - 1 });
const shift = (v: { y: number; m: number }, n: number) => { const d = new Date(Date.UTC(v.y, v.m + n, 1)); return { y: d.getUTCFullYear(), m: d.getUTCMonth() }; };

/** First tap sets the start, second sets the end (swapped if it is earlier), a third starts over. */
export function pickDay(d: Draft, day: string): Draft {
  if (!d.from || d.to) return { from: day, to: null };
  return day < d.from ? { from: day, to: d.from } : { from: d.from, to: day };
}

export function RangePicker({ from, to, max, open, onOpenChange, onApply }: {
  from: string; to: string; max: string; open: boolean; onOpenChange: (o: boolean) => void; onApply: (from: string, to: string) => void;
}) {
  const [draft, setDraft] = useState<Draft>({ from, to });
  const [view, setView] = useState(() => shift(monthOf(to), -1)); // the left month; the right one is the month of `to`

  useEffect(() => { if (open) { setDraft({ from, to }); setView(shift(monthOf(to), -1)); } }, [open, from, to]);
  const right = shift(view, 1);
  const last = monthOf(max);
  const atEnd = right.y > last.y || (right.y === last.y && right.m >= last.m);
  const label = `${shortDate(from)} – ${shortDate(to)} ${dayParts(to).year}`;

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild><Button type="button" variant="outline" className="min-h-9 rounded-full text-[13px] font-medium"><CalendarDays className="text-ink-2" />{label}</Button></PopoverTrigger>
      <PopoverContent align="start" aria-label="Pick dates" collisionPadding={12} className="w-[min(92vw,22rem)] p-5 md:w-[40rem]">
          <div className="mb-3 flex items-center gap-2">
            <Button type="button" variant="outline" size="icon-sm" aria-label="Earlier months" onClick={() => setView(shift(view, -1))}><ChevronLeft /></Button>
            <div className="grid flex-1 md:grid-cols-2">
              <h3 className="hidden text-center text-[14px] font-semibold md:block">{MONTHS[view.m]} {view.y}</h3>
              <h3 className="text-center text-[14px] font-semibold">{MONTHS[right.m]} {right.y}</h3>
            </div>
            <Button type="button" variant="outline" size="icon-sm" aria-label="Later months" disabled={atEnd} onClick={() => setView(shift(view, 1))}><ChevronRight className="size-4" /></Button>
          </div>
          <div className="grid gap-x-8 md:grid-cols-2">
            <Month {...view} draft={draft} max={max} onPick={(d) => setDraft(pickDay(draft, d))} className="hidden md:block" />
            <Month {...right} draft={draft} max={max} onPick={(d) => setDraft(pickDay(draft, d))} />
          </div>
          <div className="mt-4 flex items-center gap-2 border-t border-line pt-4 text-[14px]">
            <Button type="button" variant="quiet" onClick={() => setDraft({ from: null, to: null })} className="mr-auto">Clear</Button>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="button" disabled={!draft.from} onClick={() => draft.from && onApply(draft.from, draft.to ?? draft.from)}>Apply</Button>
          </div>
      </PopoverContent>
    </Popover>
  );
}

function Month({ y, m, draft, max, onPick, className }: { y: number; m: number; draft: Draft; max: string; onPick: (d: string) => void; className?: string }) {
  const lead = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return (
    <div className={className}>
      <div className="grid grid-cols-7 border-b border-line pb-2 text-center text-[12px] font-medium text-ink-2">{DOW.map((d) => <span key={d}>{d}</span>)}</div>
      <div className="grid grid-cols-7 gap-y-1 pt-2">
        {Array.from({ length: lead }, (_, i) => <span key={`x${i}`} />)}
        {Array.from({ length: days }, (_, i) => {
          const day = iso(y, m, i + 1);
          const end = draft.to ?? draft.from;
          const edge = day === draft.from || day === end;
          const inside = !!draft.from && !!end && day >= draft.from && day <= end;
          return (
            <Button key={day} type="button" variant="quiet" disabled={day > max} aria-label={day} aria-pressed={inside} onClick={() => onPick(day)}
              className={cn("mx-auto size-9 min-h-0 rounded-md p-0 font-normal text-ink",
                edge ? "bg-brand-600 font-semibold text-on-brand hover:bg-brand-600 hover:text-on-brand" : inside && "bg-brand-100", day === max && !edge && "font-bold")}>{i + 1}</Button>
          );
        })}
      </div>
    </div>
  );
}
