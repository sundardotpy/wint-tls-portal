"use client";
// Browser alerts. SlotNotifier warns before a query slot starts; useNotify and NotifyButton are the shared bell that
// turns browser alerts on for both slots and case replies.

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, BellOff } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Hint } from "../ui/Hint";
import { fmtMinutes } from "../dates";
import { slotsDueSoon, type SlotLite } from "../onslot";
import { useClock, type Clock } from "../useClock";

const PREF = "wtl-notify";
export const enabled = () => {
  try { return typeof Notification !== "undefined" && Notification.permission === "granted" && localStorage.getItem(PREF) !== "off"; } catch { return false; }
};

/**
 * Headless: shows a browser notification `lead` minutes (Admin > Controls) before each of today's published slots starts.
 * It lives in the portal layout, so it keeps working on every page while the tab is open. It also re-reads the
 * board every few minutes, so a slot published after the page loaded is picked up.
 */
export function SlotNotifier({ slots, now, user, lead }: { slots: SlotLite[]; now: Clock; user: string; lead: number }) {
  const clock = useClock(now);
  const router = useRouter();
  const done = useRef(new Set<string>());

  useEffect(() => {
    if (clock.today !== now.today || !enabled()) return;
    for (const s of slotsDueSoon(slots, clock.minute, lead)) {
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
  }, [clock, now.today, slots, user, lead]);

  useEffect(() => {
    const id = setInterval(() => { if (enabled() && document.visibilityState === "visible") router.refresh(); }, 5 * 60_000);
    return () => clearInterval(id);
  }, [router]);

  return null;
}

export type NotifyState = "unsupported" | "off" | "on" | "blocked";

/** Shared by the top-bar bell and the settings dialog: asks for permission the first time, then switches the alerts on and off. */
export function useNotify() {
  const [state, setState] = useState<NotifyState>("off");
  useEffect(() => {
    const read = () => {
      if (typeof Notification === "undefined") return setState("unsupported");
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
      try { new Notification("Slot alerts are on", { body: "You'll get a heads-up shortly before each slot starts.", icon: "/wint-logo.png" }); } catch {}
    } else setState(p === "denied" ? "blocked" : "off");
    window.dispatchEvent(new Event("wtl:notify-changed"));
  };
  return { state, toggle };
}

/** The bell in the nav and the phone header. Always drawn, so the buttons next to it never move. */
export function NotifyButton({ bare }: { bare?: boolean }) {
  const { state, toggle } = useNotify();
  const dead = state === "blocked" || state === "unsupported";
  const label = state === "on" ? "Browser alerts are on. Click to turn off" : state === "blocked" ? "Notifications are blocked in your browser settings"
    : state === "unsupported" ? "This browser has no notifications" : "Browser alerts for slots and case replies";
  const Icon = dead ? BellOff : Bell;
  return (
    <Hint text={label}>
      <Button type="button" variant={bare ? "quiet" : "outline"} size={bare ? "icon-sm" : "icon"} onClick={toggle} aria-label={label} aria-pressed={state === "on"} disabled={dead}>
        <Icon className={cn("size-[18px]", state === "on" && "fill-brand-600 text-brand-600")} strokeWidth={state === "on" ? 2.4 : 1.6} />
      </Button>
    </Hint>
  );
}
