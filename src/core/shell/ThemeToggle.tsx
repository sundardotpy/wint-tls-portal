"use client";
// Light and dark theme switch.

import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

export function ThemeToggle({ bare }: { bare?: boolean } = {}) {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.dataset.theme === "dark"), []);
  return (
    <button
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={() => {
        const next = dark ? "light" : "dark";
        document.documentElement.dataset.theme = next;
        try { localStorage.setItem("wtl-theme", next); } catch {}
        setDark(!dark);
      }}
      className={bare
        ? "flex size-9 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-surface hover:text-ink"
        : "flex size-10 items-center justify-center rounded-[14px] border border-line bg-surface text-ink-2 hover:bg-sunken"}
    >
      {dark ? <Sun className="size-[18px]" strokeWidth={1.6} /> : <Moon className="size-[18px]" strokeWidth={1.6} />}
    </button>
  );
}
