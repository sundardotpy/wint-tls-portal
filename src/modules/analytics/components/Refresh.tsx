"use client";
// Reads the page again. Robylon is cached for a minute, so numbers change at most that often.
// Numbers over 3 minutes old are no longer live, so the button turns to the inverse colour.
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

const STALE_AFTER = 3 * 60_000;

export function Refresh({ readAt }: { readAt: number | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  // The clock is checked every few seconds, not timed once, so a laptop waking from sleep catches up.
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(tick);
  }, []);
  const stale = readAt !== null && now - readAt > STALE_AFTER;
  return (
    <Button variant={stale ? "default" : "outline"} title={stale ? "These numbers are over 3 minutes old" : undefined}
      disabled={pending} onClick={() => start(() => router.refresh())}>{pending ? "Reading…" : "Refresh"}</Button>
  );
}
