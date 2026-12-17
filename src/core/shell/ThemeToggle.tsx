"use client";
// Light and dark theme switch.

import { Moon, Sun } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export function ThemeToggle({ bare }: { bare?: boolean } = {}) {
  const [dark, setDark] = useState(false);
  const clicks = useRef(0);
  const resetClicks = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => setDark(document.documentElement.dataset.theme === "dark"), []);
  useEffect(() => () => clearTimeout(resetClicks.current), []);
  return (
    <button
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={() => {
        const next = dark ? "light" : "dark";
        document.documentElement.dataset.theme = next;
        try { localStorage.setItem("wtl-theme", next); } catch {}
        setDark(!dark);

        clicks.current += 1;
        clearTimeout(resetClicks.current);
        if (clicks.current >= 3) {
          clicks.current = 0;
          resetClicks.current = undefined;
          window.dispatchEvent(new Event("wtl:theme-logo-jump"));
        } else {
          resetClicks.current = setTimeout(() => { clicks.current = 0; resetClicks.current = undefined; }, 1500);
        }
      }}
      className={bare
        ? "flex size-9 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-surface hover:text-ink"
        : "flex size-10 items-center justify-center rounded-[14px] border border-line bg-surface text-ink-2 hover:bg-sunken"}
    >
      {dark ? <Sun className="size-[18px]" strokeWidth={1.6} /> : <Moon className="size-[18px]" strokeWidth={1.6} />}
    </button>
  );
}
