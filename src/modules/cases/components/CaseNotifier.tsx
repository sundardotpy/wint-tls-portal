"use client";
// Polls /api/cases/feed every 30 seconds and shows a browser notification for each new VIP reply. Uses the same bell as
// slot alerts.

import { useEffect } from "react";
import { enabled } from "@/core/shell/SlotNotifier";

const SEEN = "wtl-case-seen";
const EVERY_MS = 30_000;

/** Headless: while a portal tab is open, polls for new VIP replies in tracked case threads (the same ones that alert the TL channel) and shows a browser notification for each. Uses the same bell toggle as slot alerts. */
export function CaseNotifier() {
  useEffect(() => {
    const tick = async () => {
      if (!enabled()) return; // keeps polling in background tabs: that is when a notification matters most
      let seen: string | null = null;
      try { seen = localStorage.getItem(SEEN); } catch {}
      try {
        const r = await fetch(`/api/cases/feed${seen ? `?after=${encodeURIComponent(seen)}` : ""}`, { cache: "no-store" });
        if (!r.ok) return;
        const d = (await r.json()) as { max: number; items: { id: number; caseId: number; title: string; author: string; text: string }[] };
        try { localStorage.setItem(SEEN, String(d.max)); } catch {}
        for (const i of d.items) {
          try {
            const n = new Notification(`${i.title}: new reply from ${i.author}`, { body: i.text, tag: `case-msg-${i.id}`, icon: "/wint-logo.png" });
            n.onclick = () => { window.focus(); window.location.href = `/cases/${i.caseId}`; };
          } catch { /* some mobile browsers only allow notifications from a service worker */ }
        }
      } catch { /* offline: try again next tick */ }
    };
    tick();
    const id = setInterval(tick, EVERY_MS);
    return () => clearInterval(id);
  }, []);
  return null;
}
