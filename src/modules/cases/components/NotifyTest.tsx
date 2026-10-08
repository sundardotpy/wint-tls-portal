"use client";
// Turns browser alerts on and shows a test notification, to tell a browser problem from a feed problem.

import { useState } from "react";
import { BellRing } from "lucide-react";
import { useNotify } from "@/core/shell/SlotNotifier";

const STATE_TEXT = { on: "Browser alerts are on.", off: "Browser alerts are off. The test button turns them on.", blocked: "Notifications are blocked for this site. Allow them in the browser's site settings (lock icon in the address bar), then reload.", unsupported: "This browser does not support notifications." } as const;

/** Turns browser alerts on (asking permission on the first click) and shows a test notification, so you can tell whether the problem is the browser or the feed. */
export function NotifyTest() {
  const { state, toggle } = useNotify();
  const [result, setResult] = useState("");
  const test = async () => {
    setResult("");
    if (typeof Notification === "undefined") return setResult("This browser does not support notifications.");
    if (state === "off" || Notification.permission === "default") await toggle();
    if (Notification.permission !== "granted") return setResult("Permission was not granted, so no notification can show.");
    try {
      new Notification("Test: new reply from a VIP", { body: "If you can read this, case alerts will reach you while a portal tab is open.", tag: "case-test", icon: "/wint-logo.png" });
      setResult("Test sent. If nothing appeared, check macOS System Settings > Notifications > your browser, and that Focus / Do Not Disturb is off.");
    } catch (e) {
      setResult(`The browser refused the notification: ${e instanceof Error ? e.message : "unknown error"}`);
    }
  };
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={test} className="inline-flex h-9 items-center gap-2 rounded-xl border border-line px-3 text-[13px] font-semibold text-ink-2 transition-colors hover:bg-sunken"><BellRing className="size-4" />Test notification</button>
        <span className="text-[13px] text-ink-3">{STATE_TEXT[state]}</span>
      </div>
      {result && <p role="status" className="text-[13px] text-ink-3">{result}</p>}
    </div>
  );
}
