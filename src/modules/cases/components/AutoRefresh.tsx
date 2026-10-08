"use client";
// Re-reads the page's data every few seconds while the tab is visible, so new replies show without a refresh.

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Re-reads the page's server data every few seconds while the tab is visible, so new replies show up without a manual refresh. Form text is kept. */
export function AutoRefresh({ everyMs = 15_000 }: { everyMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, everyMs);
    return () => clearInterval(id);
  }, [router, everyMs]);
  return null;
}
