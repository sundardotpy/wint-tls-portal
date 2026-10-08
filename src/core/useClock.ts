"use client";
// Live IST clock for client components. The server renders with the time it knew; the browser then ticks each minute and
// again when the tab comes back.

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { nowMinutesIST, todayIST } from "./dates";

export type Clock = { today: string; minute: number };

/**
 * The current IST date and minute, kept live in the browser. The server renders with `initial`; from then on the
 * browser ticks at every minute boundary and again whenever the tab comes back (browsers pause timers in hidden
 * tabs). With refreshOnNewDay the page also reloads its data when midnight passes while it is open.
 */
export function useClock(initial: Clock, opt: { refreshOnNewDay?: boolean } = {}): Clock {
  const [now, setNow] = useState<Clock>(initial);
  const router = useRouter();
  const refreshed = useRef(initial.today);

  useEffect(() => {
    const tick = () => { const d = new Date(); setNow({ today: todayIST(d), minute: nowMinutesIST(d) }); };
    tick();
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(() => { tick(); schedule(); }, 60_000 - (Date.now() % 60_000) + 50); // just after the next minute starts
    };
    schedule();
    const onShow = () => { if (document.visibilityState === "visible") tick(); };
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("focus", tick);
    return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", onShow); window.removeEventListener("focus", tick); };
  }, []);

  useEffect(() => {
    if (opt.refreshOnNewDay && now.today !== refreshed.current) { refreshed.current = now.today; router.refresh(); }
  }, [now.today, opt.refreshOnNewDay, router]);

  return now;
}
