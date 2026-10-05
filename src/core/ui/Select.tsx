"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "./cn";

export type Option = { value: string; label: string };

/** A styled replacement for the browser's select, whose pop-up cannot be themed. Keyboard: arrows, Enter, Escape. */
export function Select({ value, onChange, options, className, "aria-label": ariaLabel }: { value: string; onChange: (v: string) => void; options: Option[]; className?: string; "aria-label"?: string }) {
  const [open, setOpen] = useState(false);
  const [hot, setHot] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const current = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);

  const pick = (v: string) => { onChange(v); setOpen(false); };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { if (open) { e.stopPropagation(); setOpen(false); } return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) { setHot(Math.max(0, options.findIndex((o) => o.value === value))); setOpen(true); return; }
      setHot((h) => (h + (e.key === "ArrowDown" ? 1 : options.length - 1)) % options.length);
    } else if ((e.key === "Enter" || e.key === " ") && open) { e.preventDefault(); pick(options[hot].value); }
  };

  return (
    <div ref={ref} className="relative" onKeyDown={key}>
      <button type="button" role="combobox" aria-expanded={open} aria-haspopup="listbox" aria-label={ariaLabel}
        onClick={() => { setHot(Math.max(0, options.findIndex((o) => o.value === value))); setOpen((o) => !o); }}
        className={cn("flex min-h-12 w-full items-center gap-2 rounded-[14px] border border-line bg-surface px-3.5 text-left text-sm transition-colors hover:bg-sunken", open && "border-ink", className)}>
        <span className="flex-1 truncate">{current?.label ?? ""}</span>
        <ChevronDown className={cn("size-4 shrink-0 text-ink-3 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <ul role="listbox" className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 max-h-64 overflow-y-auto rounded-[16px] border border-line bg-surface p-1.5 shadow-xl">
          {options.map((o, i) => (
            <li key={o.value} role="option" aria-selected={o.value === value} onMouseEnter={() => setHot(i)} onClick={() => pick(o.value)}
              className={cn("flex cursor-pointer items-center gap-2 rounded-[10px] px-3 py-2.5 text-sm", i === hot && "bg-sunken", o.value === value && "font-semibold")}>
              <Check className={cn("size-4 shrink-0", o.value === value ? "text-brand-600" : "opacity-0")} strokeWidth={2} />
              {o.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
