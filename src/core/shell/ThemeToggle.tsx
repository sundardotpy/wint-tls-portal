"use client";
// Light and dark theme switch.

import { Moon, Sun } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";

export function ThemeToggle({ bare }: { bare?: boolean } = {}) {
  const clicks = useRef(0);
  const resetClicks = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(resetClicks.current), []);
  return (
    <Button type="button" variant={bare ? "quiet" : "outline"} size={bare ? "icon-sm" : "icon"} aria-label="Switch between light and dark mode"
      onClick={() => {
        const root = document.documentElement;
        const next = root.dataset.theme === "dark" ? "light" : "dark";
        root.classList.add("theme-switching");
        root.dataset.theme = next;
        requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("theme-switching")));
        try { localStorage.setItem("wtl-theme", next); } catch {}

        clicks.current += 1;
        clearTimeout(resetClicks.current);
        if (clicks.current >= 3) {
          clicks.current = 0;
          resetClicks.current = undefined;
          window.dispatchEvent(new Event("wtl:theme-logo-jump"));
        } else {
          resetClicks.current = setTimeout(() => { clicks.current = 0; resetClicks.current = undefined; }, 1500);
        }
      }}>
      {/* Both icons are drawn and CSS picks one, so the right one is there from the first paint. */}
      <Sun className="hidden size-[18px] dark:block" strokeWidth={1.6} />
      <Moon className="size-[18px] dark:hidden" strokeWidth={1.6} />
    </Button>
  );
}
