"use client";
// Browser alerts. SlotNotifier warns before a query slot starts; useNotify and NotifyButton are the shared bell that
// turns browser alerts on for both slots and case replies.

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, BellOff } from "lucide-react";
import { fmtMinutes } from "../dates";
import { NOTIFY_LEAD_MIN, slotsDueSoon, type SlotLite } from "../onslot";
import { useClock, type Clock } from "../useClock";

const PREF = "wtl-notify";
export const enabled = () => {
  try { return typeof Notification !== "undefined" && Notification.permission === "granted" && localStorage.getItem(PREF) !== "off"; } catch { return false; }
};

/**
 * Headless: shows a browser notification NOTIFY_LEAD_MIN minutes before each of today's published slots starts.
 * It lives in the portal layout, so it keeps working on every page while the tab is open. It also re-reads the
 * board every few minutes, so a slot published after the page loaded is picked up.
 */
export function SlotNotifier({ slots, now, user }: { slots: SlotLite[]; now: Clock; user: string }) {
  const clock = useClock(now);
  const router = useRouter();
  const done = useRef(new Set<string>());

  useEffect(() => {
    if (clock.today !== now.today || !enabled()) return;
    for (const s of slotsDueSoon(slots, clock.minute)) {
      const key = `${clock.today}|${s.start}|${s.name}`;
      if (done.current.has(key)) continue;
      done.current.add(key);
      const mine = s.name === user;
      const wait = s.start - clock.minute;
      try {
        new Notification(mine ? "Your query slot is about to start" : `${s.name}'s query slot is about to start`, {
          body: `${wait <= 1 ? "Starts in 1 minute" : `Starts in ${wait} minutes`} · ${fmtMinutes(s.start)} to ${fmtMinutes(s.end)}`,
          tag: key, // the same slot never stacks twice
          icon: "/wint-logo.png",
        });
      } catch { /* some mobile browsers only allow notifications from a service worker */ }
    }
  }, [clock, now.today, slots, user]);

  useEffect(() => {
    const id = setInterval(() => { if (enabled() && document.visibilityState === "visible") router.refresh(); }, 5 * 60_000);
    return () => clearInterval(id);
  }, [router]);

  return null;
}

export type NotifyState = "unsupported" | "off" | "on" | "blocked";

/** Shared by the top-bar bell and the settings dialog: asks for permission the first time, then switches the alerts on and off. */
export function useNotify() {
  const [state, setState] = useState<NotifyState>("unsupported");
  useEffect(() => {
    const read = () => {
      if (typeof Notification === "undefined") return;
      setState(Notification.permission === "denied" ? "blocked" : enabled() ? "on" : "off");
    };
    read();
    window.addEventListener("wtl:notify-changed", read);
    return () => window.removeEventListener("wtl:notify-changed", read);
  }, []);

  const toggle = async () => {
    if (state === "blocked" || state === "unsupported") return;
    if (state === "on") { try { localStorage.setItem(PREF, "off"); } catch {} setState("off"); window.dispatchEvent(new Event("wtl:notify-changed")); return; }
    const p = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    if (p === "granted") {
      try { localStorage.setItem(PREF, "on"); } catch {}
      setState("on");
      try { new Notification("Slot alerts are on", { body: `You'll get a heads-up ${NOTIFY_LEAD_MIN} minutes before each slot starts.`, icon: "/wint-logo.png" }); } catch {}
    } else setState(p === "denied" ? "blocked" : "off");
    window.dispatchEvent(new Event("wtl:notify-changed"));
  };
  return { state, toggle };
}

/** Bell in the top bar. */
export function NotifyButton({ className }: { className?: string }) {
  const { state, toggle } = useNotify();
  if (state === "unsupported") return null;
  const label = state === "on" ? "Browser alerts are on. Click to turn off" : state === "blocked" ? "Notifications are blocked in your browser settings" : "Browser alerts for slots and case replies";
  return (
    <button onClick={toggle} aria-label={label} title={label} aria-pressed={state === "on"} disabled={state === "blocked"}
      className={className ?? "flex size-9 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-surface hover:text-ink disabled:opacity-40"}>
      {state === "on" ? <Bell className="size-[19px] fill-brand-600 text-brand-600" strokeWidth={2.4} /> : state === "blocked" ? <BellOff className="size-[18px]" strokeWidth={1.6} /> : <Bell className="size-[18px]" strokeWidth={1.6} />}
    </button>
  );
}
