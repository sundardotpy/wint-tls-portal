"use client";
// The signed-in user menu: an avatar that opens a small dropdown with settings, notifications, API keys and sign out.
// Lives in the left nav on a laptop and in the phone header on a small screen.

import { useEffect, useRef, useState } from "react";
import { Bell, KeyRound, LogOut, Settings } from "lucide-react";
import { Avatar } from "../ui/Avatar";
import { cn } from "../ui/cn";
import { logout } from "@/app/login/actions";
import { openSettings } from "./settings-events";

/** The avatar opens a small menu: settings, API keys, sign out. */
export function UserMenu({ user, avatarUrl, className }: { user: string; avatarUrl?: string | null; className?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const item = "flex w-full items-center gap-3 rounded-[12px] px-3 py-2.5 text-left text-[14px] hover:bg-sunken";
  return (
    <div ref={ref} className={cn("relative", className)}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label="Account menu" title="Account"
        className={cn("cursor-pointer rounded-full ring-2 ring-transparent ring-offset-2 ring-offset-sunken transition-all duration-200 hover:scale-105 hover:ring-brand-600/40 hover:shadow-md active:scale-95 focus-visible:outline-none focus-visible:ring-brand-600", open && "ring-brand-600/60")}>
        <Avatar name={user} src={avatarUrl} size={38} strong className="rounded-full text-[14px]" />
      </button>
      {open && (
        <div role="menu" className="absolute bottom-[calc(100%+10px)] left-0 z-40 w-60 rounded-[20px] border border-line bg-surface p-2 shadow-xl">
          <p className="px-3 pb-2 pt-2.5 text-[15px] font-semibold">{user}</p>
          <div className="border-t border-line pt-1">
            <button role="menuitem" className={item} onClick={() => { setOpen(false); openSettings("account"); }}><Settings className="size-[18px] text-ink-2" strokeWidth={1.6} />Settings</button>
            <button role="menuitem" className={item} onClick={() => { setOpen(false); openSettings("prefs"); }}><Bell className="size-[18px] text-ink-2" strokeWidth={1.6} />Notifications</button>
            <button role="menuitem" className={item} onClick={() => { setOpen(false); openSettings("keys"); }}><KeyRound className="size-[18px] text-ink-2" strokeWidth={1.6} />API keys</button>
            <form action={logout}><button role="menuitem" className={item}><LogOut className="size-[18px] text-ink-2" strokeWidth={1.6} />Logout</button></form>
          </div>
        </div>
      )}
    </div>
  );
}
