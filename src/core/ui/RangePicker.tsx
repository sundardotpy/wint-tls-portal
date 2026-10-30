"use client";
// A date-range picker in a popover: two months side by side (one on a phone), Monday first. Tap a start day, tap an end day, Apply.

import { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { dayParts, shortDate } from "@/core/dates";
import { cn } from "./cn";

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
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => { if (open) { setDraft({ from, to }); setView(shift(monthOf(to), -1)); } }, [open, from, to]);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) onOpenChange(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onOpenChange(false); };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open, onOpenChange]);

  const right = shift(view, 1);
  const last = monthOf(max);
  const atEnd = right.y > last.y || (right.y === last.y && right.m >= last.m);
  const label = `${shortDate(from)} – ${shortDate(to)} ${dayParts(to).year}`;

  return (
    <div ref={box} className="relative">
      <button type="button" aria-expanded={open} onClick={() => onOpenChange(!open)}
        className="flex min-h-9 items-center gap-2 rounded-full border border-line bg-surface px-4 text-[13px] font-medium hover:bg-sunken">
        <CalendarDays className="size-4 text-ink-2" />{label}
      </button>
      {open && (
        <div role="dialog" aria-label="Pick dates" className="absolute left-0 top-full z-30 mt-2 w-[min(92vw,22rem)] rounded-[24px] border border-line bg-surface p-5 shadow-xl md:w-[40rem]">
          <div className="mb-3 flex items-center gap-2">
            <button type="button" aria-label="Earlier months" onClick={() => setView(shift(view, -1))} className="rounded-full border border-line p-2 hover:bg-sunken"><ChevronLeft className="size-4" /></button>
            <div className="grid flex-1 md:grid-cols-2">
              <h3 className="hidden text-center text-[14px] font-semibold md:block">{MONTHS[view.m]} {view.y}</h3>
              <h3 className="text-center text-[14px] font-semibold">{MONTHS[right.m]} {right.y}</h3>
            </div>
            <button type="button" aria-label="Later months" disabled={atEnd} onClick={() => setView(shift(view, 1))} className="rounded-full border border-line p-2 hover:bg-sunken disabled:opacity-30 disabled:hover:bg-transparent"><ChevronRight className="size-4" /></button>
          </div>
          <div className="grid gap-x-8 md:grid-cols-2">
            <Month {...view} draft={draft} max={max} onPick={(d) => setDraft(pickDay(draft, d))} className="hidden md:block" />
            <Month {...right} draft={draft} max={max} onPick={(d) => setDraft(pickDay(draft, d))} />
          </div>
          <div className="mt-4 flex items-center gap-2 border-t border-line pt-4 text-[14px]">
            <button type="button" onClick={() => setDraft({ from: null, to: null })} className="mr-auto px-2 py-1.5 font-semibold">Clear</button>
            <button type="button" onClick={() => onOpenChange(false)} className="px-3 py-1.5 font-semibold">Cancel</button>
            <button type="button" disabled={!draft.from} onClick={() => draft.from && onApply(draft.from, draft.to ?? draft.from)}
              className="rounded-[14px] bg-ink px-5 py-2 font-semibold text-surface disabled:opacity-40">Apply</button>
          </div>
        </div>
      )}
    </div>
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
            <button key={day} type="button" disabled={day > max} aria-label={day} aria-pressed={inside} onClick={() => onPick(day)}
              className={cn("mx-auto flex size-9 items-center justify-center rounded-[10px] text-[14px] transition-colors disabled:text-ink-3/40",
                edge ? "bg-brand-600 font-semibold text-on-brand" : inside ? "bg-brand-100 text-ink" : "hover:bg-sunken", day === max && !edge && "font-bold")}>{i + 1}</button>
          );
        })}
      </div>
    </div>
  );
}
