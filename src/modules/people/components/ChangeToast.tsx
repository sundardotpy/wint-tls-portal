"use client";
// The weekly check's toast: names who the roster sheet no longer has, or has in another team, and links to the edits.
// Closing it, or opening Current CX, hides it until the next check. The suggestions themselves stay on Current CX until they are dealt with.
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserPen, X } from "lucide-react";
import { Button } from "@/components/ui/button";

const SEEN = "wtl-people-check";

export function ChangeToast({ id, names }: { id: string; names: string[] }) {
  const path = usePathname();
  const [open, setOpen] = useState(false); // closed on the server: only the browser knows what was already seen
  const close = () => { try { localStorage.setItem(SEEN, id); } catch {} setOpen(false); };
  useEffect(() => {
    if (path === "/people") { try { localStorage.setItem(SEEN, id); } catch {} setOpen(false); return; }
    try { setOpen(localStorage.getItem(SEEN) !== id); } catch { setOpen(true); }
  }, [id, path]);
  if (!open) return null;
  const n = names.length;
  return (
    <div role="status" className="fixed inset-x-4 bottom-24 z-50 flex animate-in items-start gap-3 rounded-lg border border-line bg-surface p-4 shadow-menu fade-in-0 slide-in-from-bottom-2 md:inset-x-auto md:bottom-6 md:right-6 md:w-96">
      <UserPen aria-hidden className="mt-0.5 size-[18px] shrink-0 text-ink-2" />
      <div className="min-w-0 flex-1 text-[13px]">
        <p className="font-semibold">{n === 1 ? "1 person may need an update" : `${n} people may need an update`}</p>
        <p className="mt-0.5 text-ink-2">The roster sheet has changed for {names.slice(0, 3).join(", ")}{n > 3 ? ` and ${n - 3} more` : ""}.</p>
        <Button asChild size="sm" className="mt-3"><Link href="/people">Review and edit</Link></Button>
      </div>
      <Button type="button" variant="quiet" size="icon-sm" aria-label="Close until the next check" onClick={close}><X className="size-4" /></Button>
    </div>
  );
}
