"use client";
// Styled dropdown select used in place of the native one.

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "./cn";

export type Option = { value: string; label: string };

type Props = {
  options: Option[];
  /** Controlled: pass value and onChange. Uncontrolled (plain forms): pass defaultValue and a name. */
  value?: string;
  defaultValue?: string;
  onChange?: (v: string) => void;
  /** Written to a hidden input, so the select works inside an ordinary form. */
  name?: string;
  required?: boolean;
  placeholder?: string;
  size?: "md" | "sm";
  className?: string;
  "aria-label"?: string;
};

/** A styled replacement for the browser's select, whose pop-up cannot be themed. Keyboard: arrows, Enter, Escape, and typing to jump. Long lists get a search box. */
export function Select({ value, defaultValue, onChange, options, name, required, placeholder, size = "md", className, "aria-label": ariaLabel }: Props) {
  const [inner, setInner] = useState(defaultValue ?? "");
  const current = value ?? inner;
  const [open, setOpen] = useState(false);
  const [hot, setHot] = useState(0);
  const [q, setQ] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  const searchable = options.length > 12;
  const shown = q ? options.filter((o) => o.label.toLowerCase().includes(q.toLowerCase())) : options;
  const selected = options.find((o) => o.value === current);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);
  useEffect(() => { if (open) list.current?.querySelector<HTMLElement>(`[data-i="${hot}"]`)?.scrollIntoView({ block: "nearest" }); }, [hot, open]);

  const show = () => { setQ(""); setHot(Math.max(0, options.findIndex((o) => o.value === current))); setOpen(true); };
  const pick = (v: string) => { setInner(v); onChange?.(v); setOpen(false); };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { if (open) { e.stopPropagation(); setOpen(false); } return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return show();
      setHot((h) => (h + (e.key === "ArrowDown" ? 1 : shown.length - 1)) % Math.max(1, shown.length));
    } else if (e.key === "Enter" && open) { e.preventDefault(); if (shown[hot]) pick(shown[hot].value); }
    else if (e.key === " " && open && !searchable) { e.preventDefault(); if (shown[hot]) pick(shown[hot].value); }
    else if (!searchable && open && e.key.length === 1 && !e.metaKey && !e.ctrlKey) {
      const i = options.findIndex((o, n) => n > hot && o.label.toLowerCase().startsWith(e.key.toLowerCase()));
      const j = i >= 0 ? i : options.findIndex((o) => o.label.toLowerCase().startsWith(e.key.toLowerCase()));
      if (j >= 0) setHot(j);
    }
  };

  return (
    <div ref={ref} className="relative min-w-0" onKeyDown={key}>
      {name && <input type="hidden" name={name} value={current} />}
      {required && name && <input tabIndex={-1} aria-hidden required value={current} onChange={() => {}} className="pointer-events-none absolute inset-x-0 bottom-0 h-px opacity-0" />}
      <button type="button" role="combobox" aria-expanded={open} aria-haspopup="listbox" aria-controls={id} aria-label={ariaLabel}
        onClick={() => (open ? setOpen(false) : show())}
        className={cn("flex w-full items-center gap-2 rounded-[14px] border border-line bg-surface px-3.5 text-left text-base outline-none transition-colors hover:bg-sunken focus-visible:border-ink md:text-sm",
          size === "md" ? "min-h-12" : "min-h-11 rounded-[12px] px-3 md:min-h-10", open && "border-ink", className)}>
        <span className={cn("flex-1 truncate", !selected && "text-ink-3")}>{selected?.label ?? placeholder ?? ""}</span>
        <ChevronDown className={cn("size-4 shrink-0 text-ink-3 transition-transform duration-200", open && "rotate-180")} />
      </button>
      {open && (
        <div className="pop absolute left-0 right-0 top-[calc(100%+6px)] z-30 min-w-44 overflow-hidden rounded-[16px] border border-line bg-surface shadow-xl">
          {searchable && (
            <label className="flex items-center gap-2 border-b border-line px-3.5">
              <Search className="size-4 shrink-0 text-ink-3" />
              <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setHot(0); }} placeholder="Search" aria-label="Search options"
                className="min-h-11 w-full bg-transparent text-base outline-none md:text-sm" />
            </label>
          )}
          <ul id={id} ref={list} role="listbox" className="max-h-64 overflow-y-auto p-1.5">
            {shown.map((o, i) => (
              <li key={o.value} data-i={i} role="option" aria-selected={o.value === current} onMouseEnter={() => setHot(i)} onClick={() => pick(o.value)}
                className={cn("flex cursor-pointer items-center gap-2 rounded-[10px] px-3 py-2.5 text-sm", i === hot && "bg-sunken", o.value === current && "font-semibold")}>
                <Check className={cn("size-4 shrink-0", o.value === current ? "text-brand-600" : "opacity-0")} strokeWidth={2} />
                <span className="truncate">{o.label}</span>
              </li>
            ))}
            {!shown.length && <li className="px-3 py-3 text-sm text-ink-3">No match</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
