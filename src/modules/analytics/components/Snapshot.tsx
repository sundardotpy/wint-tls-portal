"use client";
// The last Analytics screen, kept in this browser and shown in place of the skeleton while the next read is on its way.
// It is a picture of the page, not the page: nothing in it can be clicked.
import { useEffect, useRef, useState } from "react";

const KEY = "wtl:analytics-snapshot";
const ID = "analytics-snapshot";
const PAD = "px-5 pb-10 md:px-8";
const when = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Wraps the page and saves what it shows after each new read. Pass no `readAt` when there is nothing worth keeping. */
export function KeepSnapshot({ readAt, children }: { readAt: number | null; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!readAt) return;
    // A moment after mounting, so what only the browser draws (the highlight on the selected tab) is in the copy.
    const later = setTimeout(() => {
      if (!ref.current) return;
      const note = `<p role="status" class="fixed bottom-24 right-5 z-30 rounded-full bg-ink px-4 py-2 text-[12px] font-semibold text-surface shadow-lg md:bottom-5">Updating… showing ${when.format(readAt)}</p>`;
      try { localStorage.setItem(KEY, note + ref.current.innerHTML); } catch { /* storage full or off: the skeleton shows instead */ }
    }, 1000);
    return () => clearTimeout(later);
  }, [readAt]);
  return <div ref={ref} className={PAD}>{children}</div>;
}

const read = () => {
  if (typeof window === "undefined") return null;
  try { return localStorage.getItem(KEY); } catch { return null; }
};

/** The loading screen: the saved page if this browser has one, else `children`. */
export function LastSnapshot({ children }: { children: React.ReactNode }) {
  const [html] = useState(read);
  if (html) return <div inert className={PAD} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: html }} />;
  return (
    <>
      <div id={ID} suppressHydrationWarning>{children}</div>
      {/* On a full reload React has not started yet, so this fills the page in before it is painted (see Next's
          "preventing flash before hydration" guide). On a move inside the app the branch above does it. */}
      <script type={typeof window === "undefined" ? "text/javascript" : "text/plain"} suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: `try{var h=localStorage.getItem("${KEY}"),e=document.getElementById("${ID}");if(h&&e){e.inert=true;e.className="${PAD}";e.innerHTML=h}}catch(x){}` }} />
    </>
  );
}
